import type { QualityRequirement, TaskType } from "./types";

export const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat assistant",
  classification: "Classification / extraction",
  summarisation: "Summarisation",
  code: "Code generation",
  rag: "RAG / Q&A",
  agentic: "Agentic / multi-step",
};

export const REQUIREMENT_LABELS: Record<QualityRequirement, string> = {
  frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

export const BAND_LABELS = {
  frontier: "Frontier",
  good: "Good",
  basic: "Basic",
} as const;
