"use client";

import { useCallback, useMemo, useRef } from "react";
import { useValue, type Editor } from "tldraw";
import { DISCOURSE_NODE_SHAPE, type DiscourseNodeShape } from "@dg/shared";
import { jumpToShape, nodeShapesOnPage } from "./canvas";

/**
 * How many cards each node has on the current page, updated live as anyone adds or deletes
 * shapes. The derived key only changes when placement changes, so moving cards around doesn't
 * re-render the lists that read it.
 */
export function usePlacementCounts(editor: Editor | null): Map<string, number> {
  const key = useValue(
    "dg-placement",
    () => {
      if (!editor) return "";
      const counts = new Map<string, number>();
      for (const s of editor.getCurrentPageShapes()) {
        if (s.type !== DISCOURSE_NODE_SHAPE) continue;
        const id = (s as DiscourseNodeShape).props.nodeId;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return [...counts.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, n]) => `${id}\t${n}`).join("\n");
    },
    [editor],
  );
  return useMemo(
    () =>
      new Map(
        key
          ? key.split("\n").map((line) => {
              const [id, n] = line.split("\t");
              return [id, Number(n)] as const;
            })
          : [],
      ),
    [key],
  );
}

/** Jump to a node's card; repeated calls for the same node step through its copies. */
export function useJumpToNode(editor: Editor | null) {
  const next = useRef(new Map<string, number>());
  return useCallback(
    (nodeId: string) => {
      if (!editor) return;
      const shapes = (nodeShapesOnPage(editor).get(nodeId) ?? []).sort((a, b) => a.y - b.y || a.x - b.x);
      if (!shapes.length) return;
      const i = (next.current.get(nodeId) ?? 0) % shapes.length;
      next.current.set(nodeId, i + 1);
      jumpToShape(editor, shapes[i].id);
    },
    [editor],
  );
}
