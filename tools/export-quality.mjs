#!/usr/bin/env node
/**
 * Export the LIVES quality-signal detail for the board: web/public/quality.json.
 *
 * Source: the LIVES repo's lib/quality-signal-detail.generated.json (built by its
 * scripts/build-graph.mjs from vault/pipeline/provenance/provenance-quality-signals.json).
 * It holds, per paper (citekey), every signal's final value, rater ratings with quotes and
 * page crops, verifier scores, scripted tool checks, and the TRIPOD-LLM counts.
 *
 * The board loads this file lazily (the Node tab's Quality section), so graph.json stays small.
 * Row values for cards and filters still come from the EVD tags in graph.json; this file adds
 * the detail behind each row and the dataset FAIR score, which no tag carries.
 *
 * Usage: node tools/export-quality.mjs [--lives ../living-evidence-synthesis] [--out web/public/quality.json]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const lives = resolve(arg("lives", resolve(root, "../living-evidence-synthesis")));
const out = resolve(root, arg("out", "web/public/quality.json"));
const src = resolve(lives, "lib/quality-signal-detail.generated.json");

const raw = JSON.parse(readFileSync(src, "utf8"));
const papers = {};
let signals = 0;
let ratings = 0;

for (const [citekey, p] of Object.entries(raw.papers)) {
  const out = {};
  for (const [id, s] of Object.entries(p.signals ?? {})) {
    signals++;
    ratings += s.ratings?.length ?? 0;
    out[id] = {
      label: s.label,
      final: s.final,
      agreement: s.agreement,
      summary: s.summary,
      ratings: (s.ratings ?? []).map((r) => ({
        rater: r.rater,
        rating: r.rating,
        quote: r.quote,
        locator: r.locator,
        screenshot: r.screenshot ?? null,
      })),
      checks: (s.checks ?? []).filter((c) => c.score !== null || c.note),
      toolChecks: s.tool_checks ?? [],
    };
  }
  // Dataset FAIR score (0-24) is only in the prose of the data-quality-fair row.
  const fairText = p.signals?.["data-quality-fair"]?.final ?? "";
  const totals = [...fairText.matchAll(/FAIR-Checker total (\d+) of 24/g)].map((m) => Number(m[1]));
  papers[citekey] = {
    checkedUtc: p.checked_utc ?? null,
    tripod: p.tripod ?? null,
    dataFair: totals.length ? Math.max(...totals) : null,
    provenance: p.provenance ?? [],
    signals: out,
  };
}

const result = {
  schema: 1,
  generated: new Date().toISOString(),
  source: "living-evidence-synthesis lib/quality-signal-detail.generated.json",
  imageBase: "https://living-evidence-synthesis.vercel.app/quality-signals/",
  papers,
};
writeFileSync(out, JSON.stringify(result));
const kb = Math.round(JSON.stringify(result).length / 1024);
console.log(`Wrote ${out}: ${Object.keys(papers).length} papers, ${signals} signals, ${ratings} ratings, ${kb} KB`);
