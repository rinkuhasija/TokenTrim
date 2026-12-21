import { describe, expect, it } from "vitest";
import { MODELS } from "@/lib/models/catalog";
import {
  INTAKE_FIELDS,
  MAX_INTAKE_CHARS,
  MAX_INTAKE_LINES,
  intakeRequestSchema,
  parseIntakeJson,
  intakeToWorkload,
} from "./intake";
import { INTAKE_SYSTEM_PROMPT, buildIntakeInput, buildIntakeJsonSchema } from "@/lib/server/intake-prompt";

function validLine(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    label: "Support assistant",
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 40000,
    inputTokensPerRequest: 1500,
    outputTokensPerRequest: 350,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cachedPrefixShare: 0.6,
    batchableShare: 0,
    inferredFields: [
      "label",
      "inputTokensPerRequest",
      "outputTokensPerRequest",
      "cachedPrefixShare",
      "qualityRequirement",
    ],
    ...overrides,
  };
}

function raw(lines: unknown[] = [validLine()]): string {
  return JSON.stringify({ lines });
}

describe("parseIntakeJson — validating LLM output", () => {
  it("accepts a valid structured response and keeps inferred field markers", () => {
    const result = parseIntakeJson(raw());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.lines).toHaveLength(1);
    const [line] = result.data.lines;
    expect(line.modelId).toBe("gpt-6.3-astra");
    expect(line.requestsPerMonth).toBe(40000);
    expect(line.inferredFields).toContain("inputTokensPerRequest");
    expect(line.inferredFields).not.toContain("requestsPerMonth");
  });

  it("accepts valid JSON wrapped in a markdown fence or surrounding prose", () => {
    const fenced = "Here is the workload:\n```json\n" + raw() + "\n```\nHope that helps!";
    expect(parseIntakeJson(fenced).ok).toBe(true);

    const prose = "Sure! " + raw() + " Done.";
    expect(parseIntakeJson(prose).ok).toBe(true);
  });

  it("rejects non-JSON output and JSON that is not the agreed shape", () => {
    expect(parseIntakeJson("I think you use GPT-6.3 Astra.").ok).toBe(false);
    expect(parseIntakeJson("{not valid json}").ok).toBe(false);
    expect(parseIntakeJson(JSON.stringify({ workload: [] })).ok).toBe(false);
    expect(parseIntakeJson("[]").ok).toBe(false);
  });

  it("rejects a line that is missing a required field", () => {
    const line = validLine();
    delete line.requestsPerMonth;
    expect(parseIntakeJson(raw([line])).ok).toBe(false);

    const noInferred = validLine();
    delete noInferred.inferredFields;
    expect(parseIntakeJson(raw([noInferred])).ok).toBe(false);
  });

  it("rejects invented model ids and providers that do not own the model", () => {
    expect(parseIntakeJson(raw([validLine({ modelId: "gpt-9-imaginary" })])).ok).toBe(false);
    expect(
      parseIntakeJson(raw([validLine({ modelId: "gpt-6.3-astra", providerId: "anthropic" })])).ok,
    ).toBe(false);
    expect(
      parseIntakeJson(raw([validLine({ modelId: "claude-fable-5-2", providerId: "anthropic" })])).ok,
    ).toBe(true);
  });

  it("rejects out-of-range, negative, or non-integer numbers", () => {
    expect(parseIntakeJson(raw([validLine({ cachedPrefixShare: 1.2 })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ batchableShare: -0.1 })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ requestsPerMonth: -5 })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ requestsPerMonth: 40000.5 })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ inputTokensPerRequest: 2_000_001 })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ outputTokensPerRequest: "350" })])).ok).toBe(false);
  });

  it("rejects unknown enums and unknown inferred field names", () => {
    expect(parseIntakeJson(raw([validLine({ taskType: "translation" })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ qualityRequirement: "best" })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ inferredFields: ["temperature"] })])).ok).toBe(false);
    expect(parseIntakeJson(raw([validLine({ label: "" })])).ok).toBe(false);
  });

  it("rejects extra properties the schema does not allow", () => {
    expect(parseIntakeJson(raw([validLine({ estimatedCost: 12 })])).ok).toBe(false);
    expect(parseIntakeJson(JSON.stringify({ lines: [validLine()], notes: "hello" })).ok).toBe(false);
  });

  it("rejects empty line lists and more than the maximum number of lines", () => {
    expect(parseIntakeJson(raw([])).ok).toBe(false);
    const tooMany = Array.from({ length: MAX_INTAKE_LINES + 1 }, (_, index) =>
      validLine({ label: `Workload ${index + 1}` }),
    );
    expect(parseIntakeJson(raw(tooMany)).ok).toBe(false);
    const atLimit = Array.from({ length: MAX_INTAKE_LINES }, (_, index) =>
      validLine({ label: `Workload ${index + 1}` }),
    );
    expect(parseIntakeJson(raw(atLimit)).ok).toBe(true);
  });
});

describe("intakeRequestSchema", () => {
  it("trims a valid description and rejects short, oversized or extra-keyed bodies", () => {
    expect(intakeRequestSchema.safeParse({ description: "  Support bot, 40k chats a month  " }).success).toBe(true);
    const parsed = intakeRequestSchema.parse({ description: "  Support bot, 40k chats a month  " });
    expect(parsed.description).toBe("Support bot, 40k chats a month");

    expect(intakeRequestSchema.safeParse({ description: "hi" }).success).toBe(false);
    expect(intakeRequestSchema.safeParse({ description: "x".repeat(MAX_INTAKE_CHARS + 1) }).success).toBe(false);
    expect(intakeRequestSchema.safeParse({ description: "x".repeat(MAX_INTAKE_CHARS) }).success).toBe(true);
    expect(
      intakeRequestSchema.safeParse({ description: "Support bot, 40k chats a month", role: "system" }).success,
    ).toBe(false);
    expect(intakeRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe("intakeToWorkload", () => {
  it("maps validated lines to form lines and removes inferredFields from the line itself", () => {
    const parsed = parseIntakeJson(
      raw([
        validLine({ inferredFields: ["label", "label", "modelId"] }),
        validLine({
          label: "Ticket tagging",
          providerId: "deepseek",
          modelId: "deepseek-flash",
          taskType: "classification",
          qualityRequirement: "cheapest",
          batchableShare: 1,
          inferredFields: ["label"],
        }),
      ]),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    let counter = 0;
    const mapped = intakeToWorkload(parsed.data, () => `line-${++counter}`);

    expect(mapped.lines).toHaveLength(2);
    expect(mapped.lines[0].id).toBe("line-1");
    expect(mapped.lines[1].id).toBe("line-2");
    expect("inferredFields" in mapped.lines[0]).toBe(false);
    expect(mapped.lines[1]).toMatchObject({
      modelId: "deepseek-flash",
      taskType: "classification",
      qualityRequirement: "cheapest",
      batchableShare: 1,
    });
    // Duplicate inferred entries are collapsed.
    expect(mapped.inferredByLine["line-1"]).toEqual(["label", "modelId"]);
    expect(mapped.inferredByLine["line-2"]).toEqual(["label"]);
  });
});

describe("prompt and JSON schema", () => {
  it("puts the strict schema in the API request and keeps every object closed", () => {
    const schema = buildIntakeJsonSchema() as {
      required: string[];
      additionalProperties: boolean;
      properties: {
        lines: {
          items: {
            required: string[];
            additionalProperties: boolean;
            properties: { modelId: { enum: string[] }; inferredFields: { items: { enum: string[] } } };
          };
        };
      };
    };
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(["lines"]);
    const item = schema.properties.lines.items;
    expect(item.additionalProperties).toBe(false);
    expect(item.required.sort()).toEqual(Object.keys(item.properties).sort());
    expect(item.properties.modelId.enum).toEqual(MODELS.map((model) => model.id));
    expect(item.properties.inferredFields.items.enum).toEqual([...INTAKE_FIELDS]);
  });

  it("lists every catalogue model id in the system prompt so the model cannot invent one", () => {
    for (const model of MODELS) {
      expect(INTAKE_SYSTEM_PROMPT).toContain(model.id);
    }
    expect(INTAKE_SYSTEM_PROMPT).toContain("Never invent an id");
    expect(INTAKE_SYSTEM_PROMPT).toContain("inferredFields");
  });

  it("sends the description as a user message after the system prompt, with no extra context", () => {
    const input = buildIntakeInput("Support bot, 40k chats a month");
    expect(input).toHaveLength(2);
    expect(input[0]).toEqual({ role: "system", content: INTAKE_SYSTEM_PROMPT });
    expect(input[1]).toEqual({ role: "user", content: "Support bot, 40k chats a month" });
  });
});
