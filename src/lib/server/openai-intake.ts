import {
  INTAKE_MAX_OUTPUT_TOKENS,
  INTAKE_TIMEOUT_MS,
  OPENAI_RESPONSES_URL,
  buildIntakeInput,
  buildIntakeJsonSchema,
} from "./intake-prompt";

export type IntakeCallOutcome =
  | { ok: true; payload: unknown }
  | { ok: false; kind: "timeout" | "http_error" | "network_error"; detail: string };

interface CallOptions {
  apiKey: string;
  model: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * One bounded call to the Responses API with Structured Outputs.
 *
 * - `max_output_tokens` caps the worst-case bill (the budget ledger reserves
 *   for that maximum before we call).
 * - `AbortController` enforces the timeout; the route waits at most this long
 *   before telling the visitor to use the manual form.
 * - `store: false` keeps visitor descriptions out of model-side storage.
 * - Never throws: every failure becomes a typed outcome for the route.
 */
export async function callIntakeModel(description: string, options: CallOptions): Promise<IntakeCallOutcome> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? INTAKE_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.model,
        input: buildIntakeInput(description),
        max_output_tokens: INTAKE_MAX_OUTPUT_TOKENS,
        store: false,
        text: {
          format: {
            type: "json_schema",
            name: "workload_intake",
            strict: true,
            schema: buildIntakeJsonSchema(),
          },
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        kind: "http_error",
        detail: `HTTP ${response.status}: ${detail.slice(0, 200)}`,
      };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { ok: false, kind: "network_error", detail: "Response body was not JSON" };
    }
    return { ok: true, payload };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { ok: false, kind: "timeout", detail: `No answer within ${timeoutMs}ms` };
    }
    return {
      ok: false,
      kind: "network_error",
      detail: error instanceof Error ? error.message : "Unknown network error",
    };
  } finally {
    clearTimeout(timer);
  }
}
