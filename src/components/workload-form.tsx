"use client";

import { useEffect, useMemo, useState } from "react";
import { modelsByProvider, PROVIDER_META } from "@/lib/models/catalog";
import type { ProviderId, ModelTier } from "@/lib/models/types";
import {
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  type QualityRequirement,
  type TaskType,
  type WorkloadLine,
} from "@/lib/engine/types";
import { REQUIREMENT_LABELS, TASK_LABELS } from "@/lib/engine/labels";
import { analyzeWorkload } from "@/lib/engine/engine";
import { formatPercent, formatUSD } from "@/lib/format";
import { MAX_LINES, STORAGE_KEY, parseDraft } from "@/lib/schema/workload";

let idCounter = 0;
function nextLineId(): string {
  idCounter += 1;
  return `line-${Date.now().toString(36)}-${idCounter}`;
}

function defaultLine(index: number, id = `line-${index}`): WorkloadLine {
  return {
    id,
    label: index === 0 ? "Support assistant" : `Workload ${index + 1}`,
    providerId: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 40_000,
    inputTokensPerRequest: 1_500,
    outputTokensPerRequest: 350,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cachedPrefixShare: 0.4,
    batchableShare: 0.2,
  };
}

function defaultModelFor(provider: ProviderId): string {
  const models = modelsByProvider(provider);
  return (models.find((m) => m.tier === "flagship") ?? models[0]).id;
}

const TIER_ORDER: ModelTier[] = ["flagship", "mid", "small"];
const TIER_LABELS: Record<ModelTier, string> = {
  flagship: "Flagship",
  mid: "Mid-tier",
  small: "Smallest",
};

/* ── small field primitives ─────────────────────────────────────────────── */

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}

function FieldShell({ id, label, hint, children }: FieldShellProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-muted">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-snug text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

const controlClass =
  "w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted/50 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
}

function NumberField({ id, label, value, onChange, min = 0, max, step = 1, suffix, hint }: NumberFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <div className="flex items-center rounded-lg border border-line bg-paper focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={value === 0 ? "" : value}
          placeholder="0"
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === "") {
              onChange(0);
              return;
            }
            const parsed = Number(raw);
            if (!Number.isFinite(parsed)) return;
            let next = parsed;
            if (min !== undefined && next < min) next = min;
            if (max !== undefined && next > max) next = max;
            onChange(next);
          }}
          className="num w-full bg-transparent px-3 py-2 text-sm text-ink outline-none placeholder:text-muted/50"
        />
        {suffix && <span className="pr-3 text-xs text-muted">{suffix}</span>}
      </div>
    </FieldShell>
  );
}

interface PercentFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
}

function PercentField({ id, label, value, onChange, hint }: PercentFieldProps) {
  return (
    <NumberField
      id={id}
      label={label}
      value={Math.round(value * 100)}
      onChange={(whole) => onChange(Math.min(100, Math.max(0, whole)) / 100)}
      min={0}
      max={100}
      step={5}
      suffix="%"
      hint={hint}
    />
  );
}

interface SelectFieldProps<T extends string> {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  hint?: string;
  children: React.ReactNode;
}

function SelectField<T extends string>({ id, label, value, onChange, hint, children }: SelectFieldProps<T>) {
  return (
    <FieldShell id={id} label={label} hint={hint}>
      <select
        id={id}
        value={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value as T)}
        className={controlClass}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/* ── the form ───────────────────────────────────────────────────────────── */

export function WorkloadForm() {
  const [lines, setLines] = useState<WorkloadLine[]>(() => [defaultLine(0, "line-0")]);
  const [ready, setReady] = useState(false);

  // Load a saved draft after mount so server and client render the same first paint.
  // Deferred a tick on purpose: reading storage synchronously in the effect body
  // and setting state there causes a cascading render on every mount.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = parseDraft(window.localStorage.getItem(STORAGE_KEY));
      if (saved && saved.length > 0) setLines(saved);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist every change.
  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, lines }));
    } catch {
      // Storage can be full or blocked; the form still works without persistence.
    }
  }, [lines, ready]);

  const report = useMemo(() => analyzeWorkload(lines), [lines]);

  function updateLine(id: string, patch: Partial<WorkloadLine>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function addLine() {
    // Fresh id every time: index-based ids collide after a remove-and-add.
    setLines((prev) => (prev.length >= MAX_LINES ? prev : [...prev, defaultLine(prev.length, nextLineId())]));
  }

  function removeLine(id: string) {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((line) => line.id !== id)));
  }

  const hasSpend = report.currentMonthlySpend > 0;

  return (
    <div className="space-y-8">
      {/* Live estimate */}
      <section
        aria-labelledby="estimate-heading"
        className="rounded-2xl border border-line bg-ink p-6 text-paper sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="estimate-heading" className="text-sm font-medium text-paper/70">
            Live estimate
          </h2>
          <span className="text-[11px] text-paper/50">Updates as you type — nothing leaves your browser.</span>
        </div>

        <dl className="mt-5 grid gap-6 sm:grid-cols-3">
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-paper/55">Today</dt>
            <dd className="num mt-1 text-3xl font-semibold">{formatUSD(report.currentMonthlySpend)}</dd>
            <dd className="text-xs text-paper/55">per month</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-paper/55">Optimised</dt>
            <dd className="num mt-1 text-3xl font-semibold text-emerald-300">
              {formatUSD(report.optimisedMonthlySpend)}
            </dd>
            <dd className="text-xs text-paper/55">per month</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-paper/55">You save</dt>
            <dd className="num mt-1 text-3xl font-semibold text-emerald-300">
              {formatUSD(report.monthlySavings)}
            </dd>
            <dd className="text-xs text-paper/55">
              per month · {formatUSD(report.annualSavings)} a year
              {hasSpend ? ` · ${formatPercent(report.savingsPct)}` : ""}
            </dd>
          </div>
        </dl>

        <p className="sr-only" aria-live="polite">
          {hasSpend
            ? `Estimated saving: ${formatUSD(report.monthlySavings)} per month, ${formatUSD(report.annualSavings)} per year.`
            : "Enter requests and token counts to see an estimate."}
        </p>

        {hasSpend && report.insignificantSavings && (
          <p className="mt-4 rounded-lg bg-paper/10 px-4 py-3 text-xs leading-relaxed text-paper/80">
            Your setup is already close to optimal — we only found {formatUSD(report.monthlySavings)} a month in
            savings. We would rather tell you that than invent a bigger number.
          </p>
        )}
      </section>

      {/* Lines */}
      <div className="space-y-5">
        {lines.map((line, index) => {
          const result = report.lines.find((item) => item.lineId === line.id);
          const prefix = line.id;

          return (
            <fieldset key={line.id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <legend className="sr-only">
                Workload line {index + 1}: {line.label || "untitled"}
              </legend>

              <div className="flex items-end justify-between gap-4">
                <div className="flex-1">
                  <label htmlFor={`${prefix}-label`} className="block text-xs font-medium text-muted">
                    Line name
                  </label>
                  <input
                    id={`${prefix}-label`}
                    type="text"
                    maxLength={80}
                    value={line.label}
                    onChange={(event) => updateLine(line.id, { label: event.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                </div>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    aria-label={`Remove line: ${line.label || `line ${index + 1}`}`}
                    className="rounded-lg border border-line bg-paper px-3 py-2 text-xs font-medium text-muted transition-colors hover:border-danger/40 hover:text-danger"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <SelectField
                  id={`${prefix}-provider`}
                  label="Current provider"
                  value={line.providerId}
                  onChange={(providerId: ProviderId) =>
                    updateLine(line.id, { providerId, modelId: defaultModelFor(providerId) })
                  }
                >
                  {Object.values(PROVIDER_META).map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </SelectField>

                <SelectField
                  id={`${prefix}-model`}
                  label="Current model"
                  value={line.modelId}
                  onChange={(modelId: string) => updateLine(line.id, { modelId })}
                >
                  {TIER_ORDER.map((tier) => {
                    const models = modelsByProvider(line.providerId).filter((m) => m.tier === tier);
                    if (models.length === 0) return null;
                    return (
                      <optgroup key={tier} label={TIER_LABELS[tier]}>
                        {models.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </SelectField>

                <NumberField
                  id={`${prefix}-requests`}
                  label="Requests per month"
                  value={line.requestsPerMonth}
                  onChange={(requestsPerMonth) => updateLine(line.id, { requestsPerMonth: Math.round(requestsPerMonth) })}
                  step={1000}
                  hint="Total API calls across this workload."
                />

                <NumberField
                  id={`${prefix}-input`}
                  label="Average input tokens"
                  value={line.inputTokensPerRequest}
                  onChange={(inputTokensPerRequest) =>
                    updateLine(line.id, { inputTokensPerRequest: Math.round(inputTokensPerRequest) })
                  }
                  step={100}
                  suffix="tok"
                  hint="System prompt + user message + context."
                />

                <NumberField
                  id={`${prefix}-output`}
                  label="Average output tokens"
                  value={line.outputTokensPerRequest}
                  onChange={(outputTokensPerRequest) =>
                    updateLine(line.id, { outputTokensPerRequest: Math.round(outputTokensPerRequest) })
                  }
                  step={50}
                  suffix="tok"
                  hint="Everything the model writes back."
                />

                <SelectField
                  id={`${prefix}-task`}
                  label="Task type"
                  value={line.taskType}
                  onChange={(taskType: TaskType) => updateLine(line.id, { taskType })}
                >
                  {TASK_TYPES.map((task) => (
                    <option key={task} value={task}>
                      {TASK_LABELS[task]}
                    </option>
                  ))}
                </SelectField>

                <SelectField
                  id={`${prefix}-quality`}
                  label="Quality requirement"
                  value={line.qualityRequirement}
                  onChange={(qualityRequirement: QualityRequirement) => updateLine(line.id, { qualityRequirement })}
                  hint="How much model quality this task actually needs."
                >
                  {QUALITY_REQUIREMENTS.map((requirement) => (
                    <option key={requirement} value={requirement}>
                      {REQUIREMENT_LABELS[requirement]}
                    </option>
                  ))}
                </SelectField>

                <PercentField
                  id={`${prefix}-cache`}
                  label="Share of input that repeats"
                  value={line.cachedPrefixShare}
                  onChange={(cachedPrefixShare) => updateLine(line.id, { cachedPrefixShare })}
                  hint="System prompt or shared context that is identical on every call."
                />

                <PercentField
                  id={`${prefix}-batch`}
                  label="Share that can wait 24h"
                  value={line.batchableShare}
                  onChange={(batchableShare) => updateLine(line.id, { batchableShare })}
                  hint="Traffic that is fine at batch speed for a discount."
                />
              </div>

              {result && result.currentMonthlyCost > 0 && (
                <div className="mt-5 rounded-xl border border-line bg-paper px-4 py-3.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-sm">
                    <span className="num font-medium">{formatUSD(result.currentMonthlyCost)}</span>
                    <span className="text-muted">/mo today</span>
                    <span aria-hidden="true" className="text-muted">
                      →
                    </span>
                    <span className="num font-semibold text-accent-strong">
                      {formatUSD(result.optimisedMonthlyCost)}
                    </span>
                    <span className="text-muted">/mo optimised</span>
                    <span className="ml-auto rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-strong">
                      saves {formatUSD(result.monthlySavings)}/mo
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{result.reasoning}</p>
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={addLine}
          disabled={lines.length >= MAX_LINES}
          className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Add another workload line
        </button>
        <span className="text-xs text-muted">
          {lines.length} of {MAX_LINES} lines · saved automatically in this browser
        </span>
      </div>
    </div>
  );
}
