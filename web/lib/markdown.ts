import { marked } from "marked";
import DOMPurify from "dompurify";
import type { GraphIndex } from "./graph";

marked.setOptions({ gfm: true, breaks: false });

/** Obsidian callouts (`> [!info] Title`) become a bold first line inside the blockquote. */
const convertCallouts = (md: string) =>
  md.replace(/^> \[!(\w+)\]([+-]?)\s*(.*)$/gm, (_m, kind: string, _fold, title: string) => `> **${title || kind}**`);

/** Sections that start collapsed in the side panel: long appraisal tables a reader opens on demand. */
export const COLLAPSED_SECTIONS = /^(quality signals|quality appraisal|tripod-llm reporting)\b/i;

/**
 * Wrap each `<h2>` whose text matches `pattern`, together with everything up to the next h1/h2, in a
 * closed `<details>`, using the heading text as the summary.
 */
function collapseSections(root: Element, pattern: RegExp) {
  for (const h of Array.from(root.querySelectorAll(":scope > h2"))) {
    if (!pattern.test(h.textContent?.trim() ?? "")) continue;
    const details = root.ownerDocument.createElement("details");
    details.className = "dg-fold";
    const summary = root.ownerDocument.createElement("summary");
    summary.textContent = h.textContent;
    details.append(summary);
    let next = h.nextElementSibling;
    while (next && !/^H[12]$/.test(next.tagName)) {
      const after = next.nextElementSibling;
      details.append(next);
      next = after;
    }
    h.replaceWith(details);
  }
}

const origins = new WeakMap<GraphIndex, string | null>();
/** The site the node pages come from (e.g. https://living-evidence-synthesis.vercel.app), from node URLs. */
function siteOrigin(index: GraphIndex): string | null {
  if (!origins.has(index)) {
    const url = index.data.nodes.find((n) => n.url && /^https?:\/\//.test(n.url))?.url;
    let origin: string | null = null;
    try {
      origin = url ? new URL(url).origin : null;
    } catch {
      origin = null;
    }
    origins.set(index, origin);
  }
  return origins.get(index)!;
}

export function renderMarkdown(md: string, index: GraphIndex | null, opts: { collapse?: RegExp } = {}): string {
  const html = marked.parse(convertCallouts(md), { async: false }) as string;
  const clean = DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, ADD_ATTR: ["target", "rel"] });
  if (!index && !opts.collapse) return clean;
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, "text/html");
  const root = doc.body.firstElementChild!;
  if (opts.collapse) collapseSections(root, opts.collapse);
  if (!index) return root.innerHTML;
  // Node content comes from the LIVES site, where links like "/nodes/EVD-364" are site-relative.
  // Resolve those against the site, not this app (they would 404 here).
  const site = siteOrigin(index);
  const absolute = (href: string) => (site && href.startsWith("/") && !href.startsWith("//") ? site + href : href);
  for (const img of Array.from(doc.querySelectorAll("img[src]"))) img.setAttribute("src", absolute(img.getAttribute("src") ?? ""));

  // Tag links that point at nodes in the store so the side panel can open them in place.
  for (const a of Array.from(doc.querySelectorAll("a[href]"))) {
    const raw = a.getAttribute("href") ?? "";
    const byPath = /^\/nodes\/([^/?#]+)/.exec(raw);
    const node =
      (byPath ? index.nodesById.get(decodeURIComponent(byPath[1])) : undefined) ??
      index.nodesByUrl.get(absolute(raw).replace(/\/+$/, ""));
    if (node) {
      a.setAttribute("data-node-id", node.id);
      a.setAttribute("title", `${node.type}: ${node.title}`);
      continue;
    }
    const href = absolute(raw);
    if (href !== raw) a.setAttribute("href", href);
    if (/^https?:\/\//.test(href)) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    }
  }
  return root.innerHTML;
}
