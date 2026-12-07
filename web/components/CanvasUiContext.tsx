"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type PanelTab = "explore" | "node";

interface CanvasUi {
  /** The node shown in the Node tab (kept when switching to Explore and back). */
  openNodeId: string | null;
  /** Show a node in the Node tab and switch to it. */
  openNode: (id: string) => void;
  tab: PanelTab;
  setTab: (tab: PanelTab) => void;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
}

const Ctx = createContext<CanvasUi>({
  openNodeId: null,
  openNode: () => {},
  tab: "explore",
  setTab: () => {},
  panelOpen: true,
  setPanelOpen: () => {},
});

/**
 * ShapeUtil instances are classes, not components, so they can't read React context.
 * The provider registers the current opener here and the util calls it on double-click.
 */
let registeredOpener: ((id: string) => void) | null = null;
export const openNodeFromShapeUtil = (id: string) => registeredOpener?.(id);

export function CanvasUiProvider({ children }: { children: React.ReactNode }) {
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);
  const [tab, setTab] = useState<PanelTab>("explore");
  const [panelOpen, setPanelOpen] = useState(true);
  const openNode = useCallback((id: string) => {
    setOpenNodeId(id);
    setTab("node");
    setPanelOpen(true);
  }, []);

  useEffect(() => {
    registeredOpener = openNode;
    return () => {
      if (registeredOpener === openNode) registeredOpener = null;
    };
  }, [openNode]);

  const value = useMemo(
    () => ({ openNodeId, openNode, tab, setTab, panelOpen, setPanelOpen }),
    [openNodeId, openNode, tab, panelOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCanvasUi = () => useContext(Ctx);
