"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "tldraw";
import { usePlacementCounts, useJumpToNode } from "@/lib/placement";
import { useCanvasUi, type PanelTab } from "./CanvasUiContext";
import { ExplorePane } from "./ExplorePane";
import { NodePane } from "./NodePane";

const TABS: { id: PanelTab; label: string }[] = [
  { id: "explore", label: "Explore" },
  { id: "node", label: "Node" },
];

/**
 * The right-hand panel, always present: Explore (search and place nodes) and Node (read one node).
 * Sits beside the canvas as a flex sibling; the editor instance arrives from Tldraw's onMount.
 */
export function SidePanel({ editor }: { editor: Editor | null }) {
  const { tab, setTab, panelOpen, setPanelOpen, openNodeId } = useCanvasUi();
  const nodeScrollRef = useRef<HTMLDivElement>(null);
  // A newly opened node (e.g. from a link far down another node's page) starts at the top.
  useEffect(() => {
    nodeScrollRef.current?.scrollTo({ top: 0 });
  }, [openNodeId]);
  const placed = usePlacementCounts(editor);
  const jumpTo = useJumpToNode(editor);
  const searchRef = useRef<HTMLInputElement>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  // "/" opens Explore and focuses the search box, unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable) return;
      if (editor?.getEditingShapeId()) return;
      e.preventDefault();
      setPanelOpen(true);
      setTab("explore");
      requestAnimationFrame(() => searchRef.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor, setPanelOpen, setTab]);

  if (!panelOpen) {
    return (
      <aside className="flex w-10 shrink-0 flex-col items-center gap-2 border-l border-[var(--dg-line)] bg-[var(--dg-bg)] py-2">
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="rounded px-2 py-1 text-sm text-[var(--dg-muted)] hover:bg-[var(--dg-card)]"
          aria-label="Open the side panel"
          title="Open the side panel"
        >
          ‹
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-[min(420px,100vw)] shrink-0 flex-col border-l border-[var(--dg-line)] bg-[var(--dg-bg)]">
      <div className="flex items-end border-b border-[var(--dg-line)] px-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 pb-2 pt-2.5 text-xs font-semibold uppercase tracking-wide ${
              tab === t.id ? "border-[var(--dg-ink)] text-[var(--dg-ink)]" : "border-transparent text-[var(--dg-muted)] hover:text-[var(--dg-ink)]"
            }`}
          >
            {t.label}
          </button>
        ))}
        <span className="flex-1" />
        <div className="flex items-center gap-1 pb-1.5">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--dg-line)] bg-[var(--dg-card)] font-serif text-xs italic text-[var(--dg-muted)] hover:text-[var(--dg-ink)]"
            aria-label="How to use this board"
            title="How to use this board"
          >
            i
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            className="rounded px-2 py-0.5 text-sm text-[var(--dg-muted)] hover:bg-[var(--dg-card)]"
            aria-label="Collapse the side panel"
            title="Collapse the side panel"
          >
            ›
          </button>
        </div>
      </div>

      {/* Explore stays mounted so its query and filters survive a trip to the Node tab. */}
      <div className={tab === "explore" ? "flex min-h-0 flex-1 flex-col" : "hidden"} role="tabpanel">
        <ExplorePane ref={searchRef} editor={editor} placed={placed} jumpTo={jumpTo} />
      </div>
      {tab === "node" && (
        <div ref={nodeScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3" role="tabpanel">
          <NodePane editor={editor} placed={placed} jumpTo={jumpTo} />
        </div>
      )}

      {infoOpen && <InfoModal onClose={() => setInfoOpen(false)} />}
    </aside>
  );
}

/** Placeholder: instructions for participants go here later. */
function InfoModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dg-info-title"
        className="w-full max-w-md rounded-xl border border-[var(--dg-line)] bg-[var(--dg-card)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="dg-info-title" className="text-base font-semibold">
            How to use this board
          </h2>
          <button type="button" onClick={onClose} className="rounded px-2 text-[var(--dg-muted)] hover:bg-[var(--dg-bg)]" aria-label="Close">
            ✕
          </button>
        </div>
        <p className="mt-3 text-sm text-[var(--dg-muted)]">Instructions coming soon.</p>
      </div>
    </div>
  );
}
