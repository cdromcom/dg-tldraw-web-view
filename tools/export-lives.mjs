#!/usr/bin/env node
// Export a Living Evidence Synthesis build (lib/graph-data.generated.json) to
// Discourse Graph JSON-LD. See schema/README.md for the format.
//
//   node tools/export-lives.mjs <path/to/graph-data.generated.json> \
//     [--vault <vault>/sysrev/dgraph] [--site https://living-evidence-synthesis.vercel.app] \
//     [--out data/lives.jsonld]
//
// --vault points at the folder of node notes. The build JSON drops each note's `aliases`
// frontmatter; with --vault the exporter reads it back and uses the first alias as the
// node's display label.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--"));
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
if (!input) {
  console.error("usage: export-lives.mjs <graph-data.generated.json> [--vault DIR] [--site URL] [--out FILE]");
  process.exit(1);
}
const site = opt("site", "https://living-evidence-synthesis.vercel.app").replace(/\/+$/, "");
const out = opt("out", path.join(here, "..", "data", "lives.jsonld"));
const vault = opt("vault", null);
const LIVES_NS = "https://github.com/cdromcom/living-evidence-synthesis#";

const graph = JSON.parse(fs.readFileSync(input, "utf8"));
const baseContext = JSON.parse(fs.readFileSync(path.join(here, "..", "schema", "context.jsonld"), "utf8"))["@context"];

// --- node types -----------------------------------------------------------
const TYPE_META = {
  // The LIVES site's Okabe-Ito type colours (the darker -fg steps, readable on white and on the
  // dark canvas), so a type has one colour on the site and the board (LIVES design review, 2026-12-20).
  QUE: { label: "Question", base: "dg:Question", color: "#8b6000" },
  CLM: { label: "Claim", base: "dg:Claim", color: "#007757" },
  EVD: { label: "Evidence", base: "dg:Evidence", color: "#ab4c01" },
  CVT: { label: "Caveat", base: null, color: "#915676" },
  SRC: { label: "Source", base: "dg:Source", color: "#006dab" },
  EP: { label: "Evidence Pattern", base: null, color: "#7f1d1d" },
};
const TYPE_DESCRIPTION = {
  QUE: "A research question the synthesis is trying to answer.",
  CLM: "An atomic, generalized assertion that answers a question; grounded in evidence.",
  EVD: "A specific empirical observation from one source, with its appraisal.",
  CVT: "A limitation or qualification that bounds how far an evidence node or claim can be trusted.",
  SRC: "A paper or other research material from which evidence is derived, with trust signals.",
  EP: "A cross-paper regularity: a pattern several evidence nodes instantiate.",
};

// --- relation types -------------------------------------------------------
const REL_META = {
  addresses: { label: "Addresses", inverse: "Addressed by", core: "dg:addresses" },
  supports: { label: "Supports", inverse: "Supported by", core: "dg:supportsCE" },
  qualifies: { label: "Qualifies", inverse: "Qualified by" },
  derivedFrom: { label: "Derived from", inverse: "Yields" },
  instantiates: { label: "Instantiates", inverse: "Instantiated by" },
  relatesTo: { label: "Relates to", inverse: "Related to" },
  mentions: { label: "Mentions", inverse: "Mentioned in" },
};

const typesSeen = new Set(graph.nodes.map((n) => n.type));
const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

const nodeSchemas = [...typesSeen].map((t) => {
  const m = TYPE_META[t] ?? { label: graph.nodes.find((n) => n.type === t)?.typeLabel ?? t, base: null, color: null };
  const rec = {
    "@id": `lives:${t}`,
    "@type": "nodeSchema",
    label: m.label,
    prefix: t,
    content: TYPE_DESCRIPTION[t] ?? "",
  };
  if (m.base) rec.subClassOf = m.base;
  if (m.color) rec.color = m.color;
  return rec;
});

// domain/range observed from the edges
const relDomRan = new Map();
for (const e of graph.edges) {
  const from = nodeById.get(e.from), to = nodeById.get(e.to);
  if (!from || !to) continue;
  const d = relDomRan.get(e.type) ?? { domain: new Set(), range: new Set() };
  d.domain.add(from.type); d.range.add(to.type);
  relDomRan.set(e.type, d);
}
const relationDefs = [];
for (const [type, dr] of relDomRan) {
  const m = REL_META[type] ?? { label: type, inverse: `${type} (inverse)` };
  const def = {
    "@id": `lives:rel/${type}`,
    "@type": "relationDef",
    label: m.label,
    domain: [...dr.domain].map((t) => `lives:${t}`),
    range: [...dr.range].map((t) => `lives:${t}`),
  };
  if (m.core) def.subPropertyOf = m.core;
  relationDefs.push(def, {
    "@id": `lives:rel/${type}-inverse`,
    "@type": "relationDef",
    label: m.inverse,
    domain: def.range,
    range: def.domain,
    inverseOf: def["@id"],
  });
}

// --- display labels ---------------------------------------------------------
const VAULT_DIRS = { QUE: "questions", CLM: "claims", EVD: "evidence", CVT: "caveats", SRC: "source", EP: "patterns" };

const unquote = (v) => v.trim().replace(/^(["'])(.*)\1$/, "$2").replace(/\\"/g, '"');

/**
 * The bits of a note's YAML frontmatter the build JSON drops: `aliases` (block list form, as the
 * vault writes it) and `taskType` (the human name of the note's task/* tag).
 */
function readFrontmatter(type, filename) {
  const none = { aliases: [], taskType: null };
  if (!vault || !VAULT_DIRS[type]) return none;
  const file = path.join(vault, VAULT_DIRS[type], `${filename}.md`);
  if (!fs.existsSync(file)) return none;
  const fm = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, "utf8"))?.[1] ?? "";
  const block = /^aliases:[ \t]*\n((?:[ \t]+-[^\n]*\n?)+)/m.exec(fm)?.[1] ?? "";
  const aliases = [...block.matchAll(/^[ \t]+-[ \t]*(.*)$/gm)].map((m) => unquote(m[1])).filter(Boolean);
  const taskType = /^taskType:[ \t]*(.+)$/m.exec(fm)?.[1];
  return { aliases, taskType: taskType ? unquote(taskType) : null };
}

/** "Abdalla et al. (2023) A Benchmark Dataset…. Information" from the SRC page's APA fields. */
function citation(extras) {
  const authors = (extras.apaAuthors ?? []).map((a) => a.family ?? a.literal).filter(Boolean);
  const who = authors.length === 0 ? null : authors.length === 1 ? authors[0] : authors.length === 2 ? `${authors[0]} & ${authors[1]}` : `${authors[0]} et al.`;
  const year = extras.apaYear ?? "n.d.";
  const title = extras.apaTitle ? `${extras.apaTitle}${/[.?!]$/.test(extras.apaTitle) ? "" : "."}` : null;
  return [who ? `${who} (${year})` : `(${year})`, title, extras.apaContainer].filter(Boolean).join(" ");
}

function labelFor(n, aliases) {
  if (n.type === "SRC" && n.extras?.citekey) return `@${n.extras.citekey}: ${citation(n.extras)}`;
  const alias = aliases[0]?.replace(/^[A-Z]{2,4} - /, "");
  return alias || n.title;
}

/** Grounding screenshots on a page: Obsidian `[!grounding]` callouts holding one image each. */
function groundingImages(md) {
  const out = [];
  const re = /^> \[!grounding\][+-]?\s*(?:Grounding screenshot:\s*)?([^\n]*)\n((?:>[^\n]*\n?)*)/gm;
  for (const m of md.matchAll(re)) {
    const img = /!\[[^\]]*\]\(([^)\s]+)\)/.exec(m[2]);
    if (!img) continue;
    const url = img[1];
    const kind = /-quote\.\w+$/.test(url) ? "quote" : /-table\d*/i.test(url) ? "table" : /-fig(ure)?\d*/i.test(url) ? "figure" : "other";
    const caption = /\*\*Caption:\*\*\s*([^\n]*)/.exec(m[2])?.[1]?.trim() ?? null;
    out.push({ kind, label: m[1].trim() || kind, caption, url });
  }
  return out;
}

// --- instances -------------------------------------------------------------
const rewriteLinks = (md) =>
  md
    .replace(/\]\(\/nodes\/([^)\s]+)\)/g, `](${site}/nodes/$1)`)
    .replace(/\]\(\/vault-img\//g, `](${site}/vault-img/`)
    .replace(/src="\/vault-img\//g, `src="${site}/vault-img/`);

const nodes = graph.nodes.map((n) => {
  const content = rewriteLinks(n.bodyMarkdown ?? "");
  const { aliases, taskType } = readFrontmatter(n.type, n.filename);
  const rec = {
    "@id": `pages:${n.id}`,
    "@type": `lives:${n.type}`,
    title: n.title,
    label: labelFor(n, aliases),
    content,
  };
  if (aliases.length) rec.aliases = aliases;
  const grounding = groundingImages(content);
  if (grounding.length) rec.grounding = grounding;
  if (n.created) rec.created = n.created;
  if (n.updated) rec.modified = n.updated;
  if (n.curationStatus) rec.status = n.curationStatus;
  if (n.tags?.length) rec.tags = n.tags;
  const extras = { ...(n.extras ?? {}) };
  if (taskType) extras.taskType = taskType;
  if (n.filename) extras.filename = n.filename;
  if (Object.keys(extras).length) rec.extras = extras;
  return rec;
});

const relations = graph.edges
  .filter((e) => nodeById.has(e.from) && nodeById.has(e.to))
  .map((e) => ({
    "@id": `lives:rel/${e.type}/${e.from}/${e.to}`,
    "@type": "relationInstance",
    predicate: `lives:rel/${e.type}`,
    source: `pages:${e.from}`,
    destination: `pages:${e.to}`,
  }));

const doc = {
  "@context": { ...baseContext, lives: LIVES_NS, pages: `${site}/nodes/` },
  "@id": site,
  "dct:title": "Living Evidence Synthesis (LIVES)",
  "prov:generatedAtTime": new Date().toISOString(),
  "@graph": [...nodeSchemas, ...relationDefs, ...nodes, ...relations],
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(doc, null, 2));
console.log(`wrote ${out}: ${nodeSchemas.length} node types, ${relationDefs.length} relation defs, ${nodes.length} nodes, ${relations.length} relations`);
if (vault) console.log(`  aliases read for ${nodes.filter((n) => n.aliases).length} of ${nodes.length} nodes from ${vault}`);
else console.log("  no --vault given: labels fall back to titles (SRC: citation)");
