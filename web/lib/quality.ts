import type { GraphNode } from "@dg/shared";

/**
 * PROTOTYPE: quality signals read from EVD tags in the browser. If we keep this, the mapping moves
 * to the importer (see notes/2026-12-06-evd-quality-signals.md).
 */

/** Follows the LIVES node page: "not addressed by authors" is grey (missing), "unresolved" is red. */
export type Level = "good" | "mixed" | "bad" | "missing" | "na";

export interface SignalDef {
  key: string;
  /** Full name (panel, tooltip). */
  label: string;
  /** Short name for the card grid. */
  short: string;
  tag: string;
}

export interface SignalGroup {
  group: string;
  signals: SignalDef[];
}

/** In the order the LIVES maintainer listed them. */
export const SIGNAL_GROUPS: SignalGroup[] = [
  {
    group: "Validity",
    signals: [
      { key: "construct", label: "Construct validity", short: "construct", tag: "appraisal/construct-validity" },
      { key: "internal", label: "Internal validity", short: "internal", tag: "appraisal/internal-validity" },
      { key: "external", label: "External validity", short: "external", tag: "appraisal/external-validity" },
      { key: "statcon", label: "Statistical conclusion validity", short: "stat. concl.", tag: "appraisal/statistical-rigor" },
    ],
  },
  {
    group: "Design",
    signals: [
      { key: "leakage", label: "Data leakage", short: "leakage", tag: "rigor/data-leakage" },
      { key: "baseline", label: "Baseline adequacy", short: "baseline", tag: "rigor/baseline-adequacy" },
      { key: "split", label: "Train/test/val split", short: "split", tag: "rigor/train-dev-test" },
      { key: "human", label: "Human-baseline comparison", short: "human base.", tag: "rigor/human-baseline" },
      { key: "prompt", label: "Prompt engineering", short: "prompting", tag: "rigor/prompt-engineering" },
      { key: "ablation", label: "Ablation experiments", short: "ablation", tag: "rigor/ablation-experiments" },
    ],
  },
  {
    group: "Analysis",
    signals: [
      { key: "intervals", label: "Uncertainty intervals", short: "intervals", tag: "rigor/confidence-intervals" },
      { key: "multcomp", label: "Multiple-comparisons correction", short: "mult. comp.", tag: "rigor/multiple-comparisons" },
      { key: "chance", label: "Chance-corrected metrics", short: "chance-corr.", tag: "rigor/chance-corrected-metrics" },
      { key: "power", label: "Statistical power", short: "power", tag: "rigor/statistical-power" },
    ],
  },
];

/** Guesses, pending the maintainer's answer (open questions 1 and 2). */
export const OPEN_DATA: SignalDef = { key: "opendata", label: "Open data (repository check?)", short: "Open data", tag: "top/repository-check" };
export const AI_CHECK: SignalDef = { key: "aicheck", label: "AI check (AI-writing check?)", short: "AI check", tag: "integrity/ai-writing-check" };

const LEVEL_OF: Record<string, Level> = {
  "low-risk": "good",
  addressed: "good",
  adequate: "good",
  disclosed: "good",
  high: "good",
  "some-concerns": "mixed",
  partial: "mixed",
  moderate: "mixed",
  "high-risk": "bad",
  "not-addressed": "missing",
  unresolved: "bad",
  inadequate: "bad",
  "not-disclosed": "bad",
  low: "bad",
};

export const LEVEL_COLOR: Record<Level, string> = { good: "#16a34a", mixed: "#eab308", bad: "#dc2626", missing: "#9ca3af", na: "#d4d4d4" };

/** Value words as the LIVES node page shows them. */
const WORD: Record<string, string> = {
  "low-risk": "low risk",
  "some-concerns": "some risk",
  "high-risk": "high risk",
  "not-addressed": "missing",
  "not-disclosed": "missing",
  "not-applicable": "n/a",
  "level-1-disclosed": "disclosed",
};

export interface SignalValue {
  def: SignalDef;
  /** Raw value from the tag, e.g. "some-concerns"; undefined when the tag is missing. */
  raw?: string;
  level: Level;
}

export function readSignal(node: GraphNode, def: SignalDef): SignalValue {
  const prefix = def.tag + "/";
  const tag = node.tags.find((t) => t.startsWith(prefix));
  const raw = tag?.slice(prefix.length);
  return { def, raw, level: (raw && LEVEL_OF[raw]) || "na" };
}

export const prettyRaw = (raw?: string) => (raw ? (WORD[raw] ?? raw.replace(/-/g, " ")) : "not rated");

export interface Quality {
  tripodPct?: number;
  tripod: SignalValue;
  openData: SignalValue;
  aiCheck: SignalValue;
  groups: { group: string; values: SignalValue[] }[];
}

/** Null when the node carries no quality tags at all (non-EVD nodes). */
export function readQuality(node: GraphNode | undefined): Quality | null {
  if (!node || !node.tags.some((t) => t.startsWith("appraisal/") || t.startsWith("rigor/"))) return null;
  const pct = parseInt(String(node.extras.tripodLlmPct ?? ""), 10);
  return {
    tripodPct: Number.isFinite(pct) ? pct : undefined,
    tripod: readSignal(node, { key: "tripod", label: "TRIPOD-LLM reporting", short: "TRIPOD", tag: "tripod-llm/compliance" }),
    openData: readSignal(node, OPEN_DATA),
    aiCheck: readSignal(node, AI_CHECK),
    groups: SIGNAL_GROUPS.map((g) => ({ group: g.group, values: g.signals.map((s) => readSignal(node, s)) })),
  };
}
