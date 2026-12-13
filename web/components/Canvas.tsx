"use client";

import { useEffect, useMemo, useState } from "react";
import { Tldraw, react, defaultBindingUtils, defaultShapeUtils, type Editor as TldrawEditor, type TLStoreWithStatus } from "tldraw";
import { useSync } from "@tldraw/sync";
import "tldraw/tldraw.css";
import { DiscourseNodeShapeUtil } from "./DiscourseNodeShapeUtil";
import { SidePanel } from "./SidePanel";
import { GraphProvider } from "./GraphProvider";
import { CanvasUiProvider } from "./CanvasUiContext";
import { makeAssetStore } from "@/lib/assets";
import { rememberRoom } from "@/lib/rooms";

const customShapeUtils = [DiscourseNodeShapeUtil];

const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL?.replace(/\/+$/, "") || null;
/**
 * tldraw requires a license key on any host other than localhost; without one it hides the editor
 * after a few seconds. The free "with watermark" key from tldraw.dev is enough. Undefined keeps
 * local development working.
 */
const TLDRAW_LICENSE_KEY = process.env.NEXT_PUBLIC_TLDRAW_LICENSE_KEY || undefined;

export default function Canvas({ roomId }: { roomId: string }) {
  useEffect(() => rememberRoom(roomId), [roomId]);
  const [editor, setEditor] = useState<TldrawEditor | null>(null);
  useEffect(() => (editor ? startCamera(editor, roomId) : undefined), [editor, roomId]);
  return (
    <GraphProvider>
      <CanvasUiProvider>
        <div className="fixed inset-0 flex">
          <div className="relative min-w-0 flex-1">
            {SYNC_URL ? (
              <SyncedCanvas roomId={roomId} syncUrl={SYNC_URL} onMount={setEditor} />
            ) : (
              <LocalCanvas roomId={roomId} onMount={setEditor} />
            )}
          </div>
          <SidePanel editor={editor} />
        </div>
      </CanvasUiProvider>
    </GraphProvider>
  );
}

const CAMERA_TTL_MS = 60 * 60 * 1000;

/**
 * Opening view: the camera the viewer last left in this room, if they left it under an hour ago;
 * otherwise zoom to fit every shape. Saves the camera (with the time) whenever the viewer pans or
 * zooms, so the hour counts from their last change. Returns the cleanup.
 */
function startCamera(editor: TldrawEditor, roomId: string): () => void {
  const key = `dg-camera-${roomId}`;
  let saved: { x: number; y: number; z: number; t: number } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    saved = null;
  }
  // One frame later, so the viewport has its size before the camera is placed.
  const frame = requestAnimationFrame(() => {
    if (saved && Date.now() - saved.t < CAMERA_TTL_MS) {
      editor.setCamera({ x: saved.x, y: saved.y, z: saved.z }, { immediate: true });
    } else {
      editor.zoomToFit({ immediate: true });
    }
    const c = editor.getCamera();
    last = `${c.x},${c.y},${c.z}`;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Empty until the opening view is placed; nothing is saved before then.
  let last = "";
  const stop = react("save camera", () => {
    const { x, y, z } = editor.getCamera();
    const now = `${x},${y},${z}`;
    if (last === "" || now === last) return;
    last = now;
    clearTimeout(timer);
    timer = setTimeout(() => localStorage.setItem(key, JSON.stringify({ x, y, z, t: Date.now() })), 400);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    stop();
  };
}

type MountProps = { onMount: (editor: TldrawEditor) => void };

/** Real-time room on the Cloudflare sync worker. */
function SyncedCanvas({ roomId, syncUrl, onMount }: { roomId: string; syncUrl: string } & MountProps) {
  const assets = useMemo(() => makeAssetStore(syncUrl), [syncUrl]);
  const shapeUtils = useMemo(() => [...defaultShapeUtils, ...customShapeUtils], []);
  const bindingUtils = useMemo(() => [...defaultBindingUtils], []);
  const store = useSync({
    uri: `${syncUrl}/api/connect/${roomId}`,
    assets,
    shapeUtils,
    bindingUtils,
  });
  return <Editor store={store} onMount={onMount} />;
}

/** Fallback when no sync worker is configured: IndexedDB persistence, this browser only. */
function LocalCanvas({ roomId, onMount }: { roomId: string } & MountProps) {
  return <Editor persistenceKey={`dg-canvas-${roomId}`} onMount={onMount} />;
}

function Editor({ onMount, ...props }: { store?: TLStoreWithStatus; persistenceKey?: string } & MountProps) {
  return (
    <Tldraw
      {...props}
      licenseKey={TLDRAW_LICENSE_KEY}
      shapeUtils={customShapeUtils}
      options={{ maxPages: 1 }}
      onMount={(editor) => {
        editor.user.updateUserPreferences({ colorScheme: "light" });
        onMount(editor);
      }}
    />
  );
}
