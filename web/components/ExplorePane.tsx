"use client";

import { forwardRef, useMemo, useState } from "react";
import type { Editor } from "tldraw";
import { searchNodes } from "@/lib/graph";
import { addNodeShape } from "@/lib/canvas";
import { useGraph } from "./GraphProvider";
import { useCanvasUi } from "./CanvasUiContext";
import { PlacedBadge, TypePill } from "./PanelBits";

type Placement = "all" | "on" | "off";

/** The Explore tab: search, filter by type, task, and placement, then add nodes to the canvas. */
export const ExplorePane = forwardRef<HTMLInputElement, {
  editor: Editor | null;
  placed: Map<string, number>;
  jumpTo: (nodeId: string) => void;
}>(function ExplorePane({ editor, placed, jumpTo }, inputRef) {
  const { index, error } = useGraph();
  const { openNode } = useCanvasUi();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [task, setTask] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement>("all");

  const placedIds = useMemo(() => new Set(placed.keys()), [placed]);
  const result = useMemo(
    () =>
      index
        ? searchNodes(index, {
            query,
            type,
            task,
            placed: placement === "all" ? null : { ids: placedIds, want: placement === "on" },
          })
        : { total: 0, nodes: [] },
    [index, query, type, task, placement, placedIds],
  );

  if (!index) return <p className="text-sm text-[var(--dg-muted)]">{error ? `Graph failed to load: ${error}` : "Loading graph…"}</p>;

  const filtered = Boolean(query || type || task || placement !== "all");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-[var(--dg-line)] px-4 pb-3 pt-3">
        <div className="flex items-center gap-1 rounded-lg border border-[var(--dg-line)] bg-white px-2 focus-within:border-[var(--dg-accent)]">
          <span className="text-[var(--dg-muted)]" aria-hidden>
            ⌕
          </span>
          <input
            ref={inputRef}
            value={query}
            placeholder={`Search ${index.data.nodes.length} nodes  ( / )`}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") (e.target as HTMLInputElement).blur();
            }}
            className="h-9 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[var(--dg-muted)]"
            aria-label="Search nodes"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="px-1 text-[var(--dg-muted)]" aria-label="Clear search">
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          <Chip label="All types" color="#6b7280" selected={type === null} onClick={() => setType(null)} />
          {index.data.nodeTypes.map((t) => (
            <Chip key={t.id} label={t.label} color={t.color} selected={type === t.id} onClick={() => setType(type === t.id ? null : t.id)} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="text-[var(--dg-muted)]">Task</span>
            <select
              value={task ?? ""}
              onChange={(e) => setTask(e.target.value || null)}
              className="min-w-0 flex-1 rounded-md border border-[var(--dg-line)] bg-white px-1.5 py-1 text-xs"
            >
              <option value="">All tasks</option>
              {(index.data.tasks ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.count})
                </option>
              ))}
            </select>
          </label>
          <div className="flex overflow-hidden rounded-md border border-[var(--dg-line)] bg-white" role="radiogroup" aria-label="Placement">
            {([
              ["all", "All"],
              ["on", "On canvas"],
              ["off", "Not on canvas"],
            ] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={placement === v}
                onClick={() => setPlacement(v)}
                className={`px-2 py-1 ${placement === v ? "bg-[var(--dg-ink)] text-white" : "text-[var(--dg-muted)] hover:bg-[var(--dg-bg)]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--dg-muted)]">
          <span>
            {result.total} {result.total === 1 ? "node" : "nodes"}
            {result.total > result.nodes.length && ` · showing ${result.nodes.length}`}
          </span>
          {filtered && (
            <button
              type="button"
              className="underline"
              onClick={() => {
                setQuery("");
                setType(null);
                setTask(null);
                setPlacement("all");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-3">
        {result.nodes.length === 0 && <li className="text-sm text-[var(--dg-muted)]">No matching nodes.</li>}
        {result.nodes.map((n) => {
          const t = index.typesById.get(n.type);
          const count = placed.get(n.id) ?? 0;
          return (
            <li
              key={n.id}
              className="flex items-start gap-2 rounded-md border border-[var(--dg-line)] bg-white px-2 py-1.5 hover:border-[#cfcabd]"
            >
              <TypePill label={t?.prefix ?? n.type} color={t?.color ?? "#374151"} small />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => openNode(n.id)}
                  className="block text-left text-xs leading-snug hover:underline"
                >
                  {n.label}
                </button>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[11px] text-[var(--dg-muted)]">
                  <span>{n.id}</span>
                  {n.type !== "SRC" && typeof n.extras.citekey === "string" && <span className="truncate">· @{n.extras.citekey}</span>}
                  <PlacedBadge count={count} onJump={() => jumpTo(n.id)} />
                </div>
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => editor && addNodeShape(editor, index, n)}
                className="shrink-0 rounded border border-[var(--dg-line)] px-1.5 text-xs text-[var(--dg-muted)] hover:bg-[var(--dg-bg)]"
                title={count ? "Add another copy to the canvas" : "Add to the canvas"}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
});

function Chip({ label, color, selected, onClick }: { label: string; color: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="rounded-full border px-2 py-px text-[11px] font-medium"
      style={selected ? { background: color, borderColor: color, color: "#fff" } : { borderColor: color, color }}
    >
      {label}
    </button>
  );
}
