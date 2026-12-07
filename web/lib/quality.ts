"use client";

import { useEffect, useState } from "react";
import type { GraphNode } from "@dg/shared";

/**
 * Quality signals, ported from the LIVES node page ("Show Quality Signals" panel,
 * components/TopBadges.tsx and lib/data.ts in living-evidence-synthesis).
 *
 * Row values come from the node's tags (in graph.json), as on LIVES. The detail behind each row
 * (rater quotes, page crops, verifier scores, tool checks) comes from web/public/quality.json,
 * written by tools/export-quality.mjs and loaded on first use.
 */

export type Tone = "green" | "gold" | "red" | "gray";

export const TONE_COLOR: Record<Tone, string> = { green: "#16a34a", gold: "#eab308", red: "#dc2626", gray: "#9ca3af" };

export interface QualityRow {
  key: string;
  label: string;
  /** Short status word, e.g. "some risk", "live", "1 of 5". */
  status: string;
  tone: Tone;
  /** Ids in quality.json whose detail this row shows. "tripod" means the TRIPOD-LLM checklist. */
  signalIds: string[];
}

export interface QualitySection {
  subgroup?: string;
  rows: QualityRow[];
}

export interface QualityGroup {
  name: string;
  sections: QualitySection[];
}

export interface Quality {
  groups: QualityGroup[];
  /** Headline rows for the card strip. */
  tripod?: QualityRow;
  tripodPct?: number;
  openData: QualityRow;
  aiCheck: QualityRow;
  /** Validity / Design / Analyses rows for the card grid. */
  rigor: QualitySection[];
}

// --- tag readers --------------------------------------------------------------------------------

const tagValue = (node: Pick<GraphNode, "tags">, prefix: string) => {
  const tag = node.tags.find((t) => t.startsWith(prefix + "/"));
  return tag?.slice(prefix.length + 1);
};

/** The "did the paper address X" family: addressed / partial / unresolved / not-addressed. */
const CHECK: Record<string, { status: string; tone: Tone }> = {
  addressed: { status: "addressed", tone: "green" },
  partial: { status: "partial", tone: "gold" },
  unresolved: { status: "unresolved", tone: "red" },
  // The paper doesn't discuss it: unclear, not a confirmed problem, so grey (as on LIVES).
  "not-addressed": { status: "missing", tone: "gray" },
};
const RISK: Record<string, { status: string; tone: Tone }> = {
  "low-risk": { status: "low risk", tone: "green" },
  "some-concerns": { status: "some risk", tone: "gold" },
  "high-risk": { status: "high risk", tone: "red" },
};
const DISCLOSURE: Record<string, { status: string; tone: Tone }> = {
  disclosed: { status: "disclosed", tone: "green" },
  partial: { status: "partial", tone: "gold" },
  "not-disclosed": { status: "missing", tone: "red" },
  "not-applicable": { status: "NA", tone: "gray" },
};
const TOP: Record<string, { status: string; tone: Tone }> = {
  "level-2-shared": { status: "shared", tone: "green" },
  "level-1-disclosed": { status: "disclosed", tone: "gold" },
  "not-disclosed": { status: "missing", tone: "red" },
  "not-applicable": { status: "NA", tone: "gray" },
};
const REPO: Record<string, { status: string; tone: Tone }> = {
  addressed: { status: "live", tone: "green" },
  partial: { status: "partially reachable", tone: "gold" },
  unresolved: { status: "dead link", tone: "red" },
  "not-addressed": { status: "none claimed", tone: "gray" },
};
const AI_WRITING: Record<string, { status: string; tone: Tone }> = {
  addressed: { status: "human-written", tone: "green" },
  partial: { status: "AI-assisted", tone: "gold" },
  unresolved: { status: "AI-generated", tone: "red" },
  "not-addressed": { status: "not checked", tone: "gray" },
};
const POWER: Record<string, { status: string; tone: Tone }> = {
  adequate: { status: "reported", tone: "green" },
  inadequate: { status: "underpowered", tone: "red" },
};
const COMPLIANCE_TONE: Record<string, Tone> = { high: "green", moderate: "gold", low: "red" };

function row(
  node: GraphNode,
  key: string,
  label: string,
  tag: string,
  scale: Record<string, { status: string; tone: Tone }>,
  signalIds: string[] = [key],
  missing?: { status: string; tone: Tone },
): QualityRow | null {
  const v = tagValue(node, tag);
  const hit = v ? scale[v] : undefined;
  const val = hit ?? missing;
  return val ? { key, label, ...val, signalIds } : null;
}

const band5 = (n: number): Tone => (n >= 4 ? "green" : n >= 2 ? "gold" : "red");
const band24 = (n: number): Tone => (n >= 16 ? "green" : n >= 8 ? "gold" : "red");

/**
 * Build the rows for a node (EVD or SRC), or null if it carries no quality tags.
 * `dataFair` is the dataset FAIR score from quality.json, which no tag carries.
 */
export function readQuality(node: GraphNode | undefined, dataFair?: number | null): Quality | null {
  if (!node || !node.tags.some((t) => t.startsWith("appraisal/") || t.startsWith("rigor/"))) return null;
  const keep = (rows: (QualityRow | null)[]) => rows.filter((r): r is QualityRow => r !== null);

  const pct = parseInt(String(node.extras.tripodLlmPct ?? ""), 10);
  const level = tagValue(node, "tripod-llm/compliance");
  const tripod: QualityRow | undefined = level
    ? {
        key: "tripod",
        label: "TRIPOD-LLM reporting",
        status: `${Number.isFinite(pct) ? `${pct}%, ` : ""}${level}`,
        tone: COMPLIANCE_TONE[level] ?? "gray",
        signalIds: ["tripod"],
      }
    : undefined;

  const dataset = row(node, "repository-check", "Dataset", "top/repository-check", REPO, ["repository-check", "data-repo-check", "tripod-14e"], REPO["not-addressed"])!;
  const noData = dataset.status === "none claimed";
  const datasetFair: QualityRow = {
    key: "data-quality-fair",
    label: "Dataset FAIRness",
    signalIds: ["data-quality-fair"],
    ...(dataFair != null
      ? { status: `${dataFair} of 24`, tone: band24(dataFair) }
      : { status: noData ? "NA" : "unscored", tone: "gray" as Tone }),
  };
  const code = row(node, "code-check", "Code", "top/code-check", REPO, ["code-check", "tripod-14f"], REPO["not-addressed"])!;
  const codeScore = Number(tagValue(node, "top/code-quality-fair"));
  const codeFair: QualityRow = {
    key: "code-quality-fair",
    label: "Code FAIRness",
    signalIds: ["code-quality-fair"],
    ...(Number.isInteger(codeScore) && tagValue(node, "top/code-quality-fair")
      ? { status: `${codeScore} of 5`, tone: band5(codeScore) }
      : { status: code.status === "none claimed" ? "NA" : "unscored", tone: "gray" as Tone }),
  };
  const aiCheck = row(node, "ai-writing-check", "AI writing check", "integrity/ai-writing-check", AI_WRITING, ["ai-writing-check"], AI_WRITING["not-addressed"])!;

  const rigor: QualitySection[] = [
    {
      subgroup: "Validity",
      rows: keep([
        row(node, "construct-validity", "Construct validity", "appraisal/construct-validity", RISK),
        row(node, "internal-validity", "Internal validity", "appraisal/internal-validity", RISK),
        row(node, "external-validity", "External validity", "appraisal/external-validity", RISK),
        row(node, "statistical-rigor", "Statistical conclusion validity", "appraisal/statistical-rigor", RISK),
      ]),
    },
    {
      subgroup: "Design",
      rows: keep([
        row(node, "data-leakage", "Data leakage", "rigor/data-leakage", CHECK),
        row(node, "baseline-adequacy", "Baseline adequacy", "rigor/baseline-adequacy", CHECK),
        row(node, "train-dev-test", "Train/dev/test hygiene", "rigor/train-dev-test", CHECK),
        row(node, "human-baseline", "Human-baseline comparability", "rigor/human-baseline", CHECK),
        row(node, "prompt-engineering", "Prompt engineering", "rigor/prompt-engineering", CHECK),
        row(node, "ablation-experiments", "Ablation experiment(s)", "rigor/ablation-experiments", CHECK),
      ]),
    },
    {
      subgroup: "Analyses",
      rows: keep([
        row(node, "confidence-intervals", "Uncertainty intervals", "rigor/confidence-intervals", CHECK),
        row(node, "multiple-comparisons", "Multiple-comparisons correction", "rigor/multiple-comparisons", CHECK),
        row(node, "chance-corrected-metrics", "Chance-corrected metrics", "rigor/chance-corrected-metrics", CHECK),
        row(node, "statistical-power", "Statistical power", "rigor/statistical-power", POWER),
      ]),
    },
  ];

  const groups: QualityGroup[] = [
    { name: "Transparency", sections: [{ rows: keep([tripod ?? null]) }] },
    {
      name: "Openness",
      sections: [
        {
          rows: keep([
            row(node, "registration", "Registration", "top/study-registration", TOP, ["registration", "tripod-14d"]),
            row(node, "protocol", "Protocol", "top/study-protocol", TOP, ["protocol", "tripod-14c"]),
            dataset,
            datasetFair,
            code,
            codeFair,
          ]),
        },
      ],
    },
    { name: "Rigor", sections: rigor },
    {
      name: "Integrity",
      sections: [
        {
          rows: keep([
            row(node, "ethical-approval", "Ethical approval", "integrity/ethical-approval", DISCLOSURE, ["ethical-approval", "tripod-13"]),
            row(node, "funding-disclosure", "Funding disclosure", "integrity/funding-disclosure", DISCLOSURE, ["funding-disclosure", "tripod-14a"]),
            row(node, "coi-disclosure", "Conflicts of interest", "integrity/coi-disclosure", DISCLOSURE, ["coi-disclosure", "tripod-14b"]),
            aiCheck,
          ]),
        },
      ],
    },
  ];

  return {
    groups,
    tripod,
    tripodPct: Number.isFinite(pct) ? pct : undefined,
    openData: { ...dataset, label: "Open data" },
    aiCheck: { ...aiCheck, label: "AI check" },
    rigor,
  };
}

// --- Explore filters ---------------------------------------------------------------------------

const findRow = (q: Quality, key: string) => q.groups.flatMap((g) => g.sections.flatMap((s) => s.rows)).find((r) => r.key === key);

export interface QualityFilter {
  id: string;
  label: string;
  title: string;
  test: (q: Quality) => boolean;
}

/**
 * Quality chips in Explore. They AND together and keep only EVDs and sources: other node types
 * carry their paper's tags too, but a claim or question can draw on several papers.
 */
export const QUALITY_FILTERS: QualityFilter[] = [
  { id: "tripod", label: "TRIPOD ≥ moderate", title: "TRIPOD-LLM reporting is moderate or high", test: (q) => q.tripod?.tone === "green" || q.tripod?.tone === "gold" },
  { id: "data", label: "Open data", title: "The paper's dataset link is live", test: (q) => q.openData.status === "live" },
  { id: "code", label: "Open code", title: "The paper's code link is live", test: (q) => findRow(q, "code-check")?.status === "live" },
  { id: "validity", label: "No high-risk validity", title: "None of the four validity ratings is high risk", test: (q) => !q.rigor[0].rows.some((r) => r.tone === "red") },
  { id: "human", label: "Human-written", title: "The AI-writing check rates the paper human-written", test: (q) => q.aiCheck.status === "human-written" },
];

const memo = new WeakMap<GraphNode, Quality | null>();
/** readQuality from tags only, memoized per node (for filtering the whole graph). */
export function qualityOf(node: GraphNode): Quality | null {
  if (node.type !== "EVD" && node.type !== "SRC") return null;
  if (!memo.has(node)) memo.set(node, readQuality(node));
  return memo.get(node)!;
}

// --- quality.json (detail) ----------------------------------------------------------------------

export interface Rating {
  rater: string;
  rating: string;
  quote: string;
  locator: string;
  screenshot: string | null;
}
export interface ToolCheck {
  id: string;
  label: string;
  tool: string;
  status: string;
  result: string;
  detail: string;
  url: string;
  checked_utc: string;
}
export interface SignalDetail {
  label: string;
  final: string;
  agreement: string;
  summary: string;
  ratings: Rating[];
  checks: { verifier: string; score: number | null; note: string }[];
  toolChecks: string[];
}
export interface PaperQuality {
  checkedUtc: string | null;
  tripod: { fully: number; partial: number; "not-reported": number; "not-applicable": number; applicable: number; pct: number; level: string } | null;
  dataFair: number | null;
  provenance: ToolCheck[];
  signals: Record<string, SignalDetail>;
}
export interface QualityFile {
  imageBase: string;
  papers: Record<string, PaperQuality>;
}

let cache: Promise<QualityFile | null> | null = null;
const loadQuality = () =>
  (cache ??= fetch("/quality.json")
    .then((r) => (r.ok ? (r.json() as Promise<QualityFile>) : null))
    .catch(() => {
      cache = null;
      return null;
    }));

/** quality.json, fetched once on first use. Undefined while loading, null if unavailable. */
export function useQualityFile(enabled = true): QualityFile | null | undefined {
  const [file, setFile] = useState<QualityFile | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadQuality().then((f) => live && setFile(f));
    return () => {
      live = false;
    };
  }, [enabled]);
  return file;
}

/** Checklist order: "tripod-5c" after "tripod-5b", "tripod-14a" after "tripod-9b". */
export const tripodOrder = (id: string) => {
  const m = /^tripod-(\d+)([a-z]*)$/.exec(id);
  return m ? `${m[1].padStart(3, "0")}${m[2]}` : id;
};

/** Detail sections for a row: the first of its signal ids that has data (falls back to TRIPOD items). */
export function rowDetail(paper: PaperQuality | undefined, r: QualityRow): { id: string; detail: SignalDetail }[] {
  if (!paper) return [];
  const hits = r.signalIds.filter((id) => !id.startsWith("tripod-") && paper.signals[id]);
  const ids = hits.length ? hits : r.signalIds.filter((id) => paper.signals[id]).slice(0, 1);
  return ids.map((id) => ({ id, detail: paper.signals[id] }));
}

/** Words for rating values in the detail view. */
export const RATING_WORD: Record<string, string> = {
  "low-risk": "low risk",
  "some-concerns": "some concerns",
  "high-risk": "high risk",
  "not-addressed": "not addressed",
  "not-reported": "not reported",
  "not-applicable": "not applicable",
  fully: "fully reported",
  partial: "partial",
};
export const ratingTone = (v: string): Tone =>
  /^(low-risk|addressed|fully|adequate|justified|disclosed)$/.test(v)
    ? "green"
    : /^(some-concerns|partial)$/.test(v)
      ? "gold"
      : /^(high-risk|unresolved|not-reported|inadequate|not-justified|not-disclosed)$/.test(v)
        ? "red"
        : "gray";
