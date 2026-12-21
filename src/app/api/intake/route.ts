import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getModel } from "@/lib/models/catalog";
import { MAX_INTAKE_CHARS, intakeRequestSchema, parseIntakeJson } from "@/lib/schema/intake";
import { INTAKE_MODEL } from "@/lib/server/intake-prompt";
import { callIntakeModel } from "@/lib/server/openai-intake";
import { readResponsesPayload } from "@/lib/server/openai-responses";
import { costOfCall, worstCaseReserveUsd, type LlmLedger } from "@/lib/server/llm-budget";
import { getLlmLedger } from "@/lib/server/ledger";

/** Vercel function ceiling; the model call itself times out well before this. */
export const maxDuration = 25;

/** Bodies above this size are rejected before parsing. */
const MAX_BODY_BYTES = 16_000;

function fail(status: number, error: string, message: string, headers?: HeadersInit): NextResponse {
  return NextResponse.json({ error, message }, { status, headers });
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Salted hash so the ledger never stores a raw IP address. */
function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "tokentrim-local-dev-salt";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

async function settleQuietly(
  ledger: LlmLedger,
  reservationId: string,
  costUsd: number,
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  try {
    await ledger.settle(reservationId, costUsd, { input: inputTokens, output: outputTokens });
  } catch (error) {
    // The reservation stays at its worst-case amount, which is conservative
    // for the daily cap; the visitor's result is already decided.
    console.error("[intake] ledger settle failed; reservation remains at worst case", error);
  }
}

const UNAVAILABLE_MESSAGE =
  "The AI intake is unavailable right now. Nothing was changed — use the manual form below and the estimate still works.";

/**
 * POST /api/intake — the only place TokenTrim calls an LLM.
 *
 * Pipeline:
 *   1. Size limit + JSON parse + Zod validation of the request.
 *   2. Config check (API key, model in catalogue) — no spend if missing.
 *   3. Ledger reserves worst-case call cost atomically: per-IP rate limit and
 *      hard $5/day cap are both enforced BEFORE the model is called.
 *   4. One bounded Responses API call with a strict JSON schema.
 *   5. Validate the model text with Zod; settle the ledger with actual usage.
 *   6. Return `{ lines }` or a specific error the UI can show while falling
 *      back to the manual form. No cost math happens here.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return fail(413, "input_too_large", `Keep the description under ${MAX_INTAKE_CHARS} characters.`);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return fail(400, "invalid_json", "Could not read the request body.");
  }
  if (rawBody.length > MAX_BODY_BYTES) {
    return fail(413, "input_too_large", `Keep the description under ${MAX_INTAKE_CHARS} characters.`);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return fail(400, "invalid_json", "Send a JSON body like { \"description\": \"...\" }.");
  }

  const parsedBody = intakeRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    const code = parsedBody.error.issues[0]?.code;
    const message =
      code === "too_big"
        ? `Keep the description under ${MAX_INTAKE_CHARS} characters — one or two sentences is plenty.`
        : code === "unrecognized_keys"
          ? "Send only the description field."
          : "Describe your workload in at least 10 characters, or use the manual form below.";
    return fail(400, "invalid_input", message);
  }
  const description = parsedBody.data.description;

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fail(
      503,
      "intake_unavailable",
      "AI intake is not configured on this deployment. Nothing was changed — the manual form below still gives you the full estimate.",
    );
  }

  const model = getModel(process.env.INTAKE_MODEL ?? INTAKE_MODEL);
  if (!model) {
    console.error("[intake] INTAKE_MODEL is not in the model catalogue");
    return fail(503, "intake_unavailable", UNAVAILABLE_MESSAGE);
  }

  let ledger: LlmLedger;
  try {
    ledger = getLlmLedger().ledger;
  } catch (error) {
    console.error("[intake] could not initialise the spend ledger", error);
    return fail(503, "intake_unavailable", UNAVAILABLE_MESSAGE);
  }

  const reserveUsd = worstCaseReserveUsd(model);
  let reservationId: string;
  try {
    const reservation = await ledger.reserve({
      ipHash: hashIp(clientIp(request)),
      modelId: model.id,
      reserveUsd,
      nowMs: Date.now(),
    });
    if (!reservation.ok) {
      if (reservation.reason === "rate_limited") {
        const minutes = Math.max(1, Math.ceil(reservation.retryAfterSeconds / 60));
        return fail(
          429,
          "rate_limited",
          `You've made several AI requests in a short time. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}, or use the manual form below.`,
          { "Retry-After": String(reservation.retryAfterSeconds) },
        );
      }
      return fail(
        429,
        "daily_cap_reached",
        "The daily AI limit has been reached. Nothing was changed — the manual form below still gives you the full estimate.",
      );
    }
    reservationId = reservation.reservationId;
  } catch (error) {
    console.error("[intake] spend ledger reserve failed; refusing to call the model", error);
    return fail(503, "intake_unavailable", UNAVAILABLE_MESSAGE);
  }

  const call = await callIntakeModel(description, { apiKey, model: model.id });
  if (!call.ok) {
    await settleQuietly(ledger, reservationId, 0, 0, 0);
    console.error(`[intake] model call failed (${call.kind}): ${call.detail}`);
    if (call.kind === "timeout") {
      return fail(
        504,
        "timeout",
        "The AI didn't answer within a few seconds, so we stopped waiting. Nothing was changed — fill in the manual form below.",
      );
    }
    return fail(502, "upstream_error", UNAVAILABLE_MESSAGE);
  }

  const read = readResponsesPayload(call.payload);
  const usage = read.usage;
  // Without usage numbers, settle at the worst-case reservation (never lower).
  const actualCost = usage ? costOfCall(model, usage.inputTokens, usage.outputTokens) : reserveUsd;
  const inputTokens = usage?.inputTokens ?? 0;
  const outputTokens = usage?.outputTokens ?? 0;

  if (!read.ok) {
    await settleQuietly(ledger, reservationId, actualCost, inputTokens, outputTokens);
    console.error(`[intake] unusable model response: ${read.reason}`);
    const message =
      read.reason === "refused"
        ? "The AI declined to process that description. Nothing was changed — fill in the manual form below."
        : read.reason === "incomplete"
          ? "The AI's answer was cut off before it finished. Nothing was changed — fill in the manual form below."
          : "The AI returned an unusable answer. Nothing was changed — fill in the manual form below.";
    return fail(422, "invalid_llm_output", message);
  }

  const parsed = parseIntakeJson(read.text);
  if (!parsed.ok) {
    await settleQuietly(ledger, reservationId, actualCost, inputTokens, outputTokens);
    console.error(`[intake] LLM output failed schema validation: ${parsed.error}`);
    return fail(
      422,
      "invalid_llm_output",
      "The AI's answer didn't fit the form, so it was discarded. Nothing was changed — fill in the manual form below.",
    );
  }

  await settleQuietly(ledger, reservationId, actualCost, inputTokens, outputTokens);
  return NextResponse.json({ lines: parsed.data.lines });
}
