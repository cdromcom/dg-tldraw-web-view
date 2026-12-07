"use client";

import { forwardRef, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Editor } from "tldraw";
import type { GraphNode } from "@dg/shared";
import { searchNodes } from "@/lib/graph";
import { addNodeShape } from "@/lib/canvas";
import { useGraph } from "./GraphProvider";
import { useCanvasUi } from "./CanvasUiContext";
import { PlacedBadge, TypePill } from "./PanelBits";
import { QUALITY_FILTERS, qualityOf } from "@/lib/quality";

type Placement = "all" | "on" | "off";

/** Pixels the pointer must travel before a press on a row becomes a drag (a shorter press is a click). */
const DRAG_THRESHOLD = 8;

/** The Explore tab: search, filter by type, task, and placement, then drag or add nodes to the canvas. */
export const ExplorePane = forwardRef<HTMLInputElement, {
  editor: Editor | null;
  placed: Map<string, number>;
  jumpTo: (nodeId: string) => void;
}>(function ExplorePane({ editor, placed, jumpTo }, inputRef) {
  const { index, error } = useGraph();
  const { openNode } = useCanvasUi();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [tasks, setTasks] = useState<string[]>([]);
  const [placement, setPlacement] = useState<Placement>("all");
  const [qf, setQf] = useState<string[]>([]);
  const match = useMemo(() => {
    const active = QUALITY_FILTERS.filter((f) => qf.includes(f.id));
    if (!active.length) return null;
    return (n: GraphNode) => {
      const q = qualityOf(n);
      return Boolean(q && active.every((f) => f.test(q)));
    };
  }, [qf]);

  const placedIds = useMemo(() => new Set(placed.keys()), [placed]);
  const result = useMemo(
    () =>
      index
        ? searchNodes(index, {
            query,
            type,
            task: null,
            tasks,
            placed: placement === "all" ? null : { ids: placedIds, want: placement === "on" },
            match,
          })
        : { total: 0, nodes: [] },
    [index, query, type, tasks, placement, placedIds, match],
  );

  const drag = useRowDrag(editor, (n, at) => index && editor && addNodeShape(editor, index, n, { at }));

  if (!index) return <p className="text-sm text-[var(--dg-muted)]">{error ? `Graph failed to load: ${error}` : "Loading graph…"}</p>;

  const filtered = Boolean(query || type || tasks.length || placement !== "all" || qf.length);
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
          <Chip label="All types" selected={type === null} onClick={() => setType(null)} />
          {index.data.nodeTypes.map((t) => (
            <Chip key={t.id} label={t.label} selected={type === t.id} onClick={() => setType(type === t.id ? null : t.id)} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <FilterMenu
            label="Trust signals"
            options={QUALITY_FILTERS.map((f) => ({ key: f.id, label: f.label, title: f.title }))}
            selected={qf}
            onToggle={(k) => setQf(qf.includes(k) ? qf.filter((x) => x !== k) : [...qf, k])}
            onClear={() => setQf([])}
          />
          <FilterMenu
            label="Task"
            options={(index.data.tasks ?? []).map((t) => ({ key: t.id, label: `${t.label} (${t.count})` }))}
            selected={tasks}
            onToggle={(k) => setTasks(tasks.includes(k) ? tasks.filter((x) => x !== k) : [...tasks, k])}
            onClear={() => setTasks([])}
          />
          <button
            type="button"
            aria-pressed={placement === "off"}
            title="Show only nodes that are not on the canvas yet"
            onClick={() => setPlacement(placement === "off" ? "all" : "off")}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              placement === "off" ? "border-[var(--dg-ink)] bg-[var(--dg-ink)] text-white" : "border-[var(--dg-line)] bg-white text-[var(--dg-muted)] hover:bg-[var(--dg-bg)]"
            }`}
          >
            Not on canvas
          </button>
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
                setTasks([]);
                setPlacement("all");
                setQf([]);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-4 py-3">
        {result.nodes.length === 0 && <li className="text-sm text-[var(--dg-muted)]">No matching nodes.</li>}
        {result.nodes.map((n) => {
          const t = index.typesById.get(n.type);
          const count = placed.get(n.id) ?? 0;
          return (
            <li
              key={n.id}
              onPointerDown={(e) => drag.onPointerDown(e, n, t?.color ?? "#374151")}
              className="flex cursor-grab items-start gap-2 rounded-md border border-[var(--dg-line)] bg-white px-2 py-1.5 hover:border-[#cfcabd] active:cursor-grabbing"
              title="Drag onto the canvas, or click to read"
            >
              <TypePill label={t?.prefix ?? n.type} color={t?.color ?? "#374151"} small />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => !drag.justDragged() && openNode(n.id)}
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
      <DragGhost state={drag.ghost} />
    </div>
  );
});

/** A multi-select dropdown pill: the same control the LIVES graph page uses for Trust signals and Evaluative task. */
function FilterMenu({
  label,
  options,
  selected,
  onToggle,
  onClear,
}: {
  label: string;
  options: { key: string; label: string; title?: string }[];
  selected: string[];
  onToggle: (key: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
          selected.length ? "border-[var(--dg-ink)] bg-[var(--dg-ink)] text-white" : "border-[var(--dg-line)] bg-white text-[var(--dg-muted)] hover:bg-[var(--dg-bg)]"
        }`}
      >
        {label}
        {selected.length > 0 && <span>{selected.length}</span>}
        <span aria-hidden className="text-[0.6rem]">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 z-20 mt-1 max-h-80 w-64 max-w-[80vw] overflow-y-auto rounded-md border border-[var(--dg-line)] bg-white p-2 shadow-md">
          {selected.length > 0 && (
            <button type="button" onClick={onClear} className="mb-1.5 text-xs font-semibold text-[var(--dg-accent)] hover:underline">
              Clear ({selected.length})
            </button>
          )}
          <ul className="space-y-0.5">
            {options.map((o) => (
              <li key={o.key}>
                <label title={o.title} className="flex cursor-pointer items-start gap-2 rounded px-1 py-0.5 text-xs hover:bg-[var(--dg-bg)]">
                  <input type="checkbox" checked={selected.includes(o.key)} onChange={() => onToggle(o.key)} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{o.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Type chips are neutral on purpose: the type colors already mark every row and card, and colored chips crowded the panel. */
function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
        selected ? "border-[var(--dg-ink)] bg-[var(--dg-ink)] text-white" : "border-[var(--dg-line)] bg-white text-[var(--dg-muted)] hover:text-[var(--dg-ink)]"
      }`}
    >
      {label}
    </button>
  );
}

interface Ghost {
  node: GraphNode;
  color: string;
  x: number;
  y: number;
  overCanvas: boolean;
}

/**
 * Drag a list row onto the canvas. Adapted from the Roam Discourse Graph plugin's canvas
 * clipboard: idle → pointing (pressed, not yet moved) → dragging (moved past the threshold);
 * releasing over the canvas places the node centred on the drop point. Escape cancels.
 */
function useRowDrag(editor: Editor | null, drop: (node: GraphNode, at: { x: number; y: number }) => void) {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const dragged = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const overCanvas = (x: number, y: number) => {
    if (!editor) return false;
    const b = editor.getViewportScreenBounds();
    return x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
  };

  const onPointerDown = (e: ReactPointerEvent, node: GraphNode, color: string) => {
    if (e.button !== 0 || !editor) return;
    const start = { x: e.clientX, y: e.clientY };
    let dragging = false;
    dragged.current = false;

    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_THRESHOLD) return;
      dragging = true;
      ev.preventDefault();
      setGhost({ node, color, x: ev.clientX, y: ev.clientY, overCanvas: overCanvas(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      if (dragging) {
        dragged.current = true;
        setTimeout(() => (dragged.current = false), 0);
        if (overCanvas(ev.clientX, ev.clientY)) drop(node, editor.screenToPage({ x: ev.clientX, y: ev.clientY }));
      }
      end();
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") end();
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", key);
      document.body.style.removeProperty("user-select");
      setGhost(null);
      cleanup.current = null;
    };
    cleanup.current?.();
    cleanup.current = end;
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", key);
  };

  return { ghost, onPointerDown, justDragged: () => dragged.current };
}

function DragGhost({ state }: { state: Ghost | null }) {
  if (!state) return null;
  return (
    <div
      className="pointer-events-none fixed z-[1000] w-56 rounded-lg border-2 bg-white text-xs shadow-lg"
      style={{
        left: state.x - 112,
        top: state.y - 18,
        borderColor: state.color,
        opacity: state.overCanvas ? 0.95 : 0.6,
      }}
    >
      <div className="rounded-t-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white" style={{ background: state.color }}>
        {state.node.id}
      </div>
      <div className="line-clamp-3 px-2 py-1.5 leading-snug">{state.node.label}</div>
    </div>
  );
}
