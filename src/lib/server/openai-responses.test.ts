import { describe, expect, it } from "vitest";
import { readResponsesPayload } from "./openai-responses";

function completedPayload(text: string, usage: unknown = { input_tokens: 800, output_tokens: 250 }): unknown {
  return {
    status: "completed",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text }],
      },
    ],
    usage,
  };
}

describe("readResponsesPayload", () => {
  it("extracts structured output text and token usage from a completed response", () => {
    const result = readResponsesPayload(completedPayload('{"lines":[]}'));
    expect(result).toEqual({
      ok: true,
      text: '{"lines":[]}',
      usage: { inputTokens: 800, outputTokens: 250 },
    });
  });

  it("treats a refusal as a failure even when text is present", () => {
    const payload = {
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            { type: "refusal", refusal: "I can't help with that." },
            { type: "output_text", text: '{"lines":[]}' },
          ],
        },
      ],
      usage: { input_tokens: 10, output_tokens: 5 },
    };
    const result = readResponsesPayload(payload);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("refused");
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
  });

  it("treats an incomplete (truncated) response as a failure and keeps usage", () => {
    const payload = {
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
      output: [{ type: "message", content: [{ type: "output_text", text: '{"lines":[{"label":' }] }],
      usage: { input_tokens: 900, output_tokens: 1400 },
    };
    const result = readResponsesPayload(payload);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("incomplete");
    expect(result.usage).toEqual({ inputTokens: 900, outputTokens: 1400 });
  });

  it("returns a failure for malformed payloads, empty output and missing usage becomes null", () => {
    expect(readResponsesPayload(null).ok).toBe(false);
    expect(readResponsesPayload({ status: "completed" }).ok).toBe(false);
    const empty = readResponsesPayload({ status: "completed", output: [] });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.reason).toBe("empty_output");

    const noUsage = readResponsesPayload({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: '{"lines":[]}' }] }],
    });
    expect(noUsage.ok).toBe(true);
    if (noUsage.ok) expect(noUsage.usage).toBeNull();
  });
});
