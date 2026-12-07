# dg-tldraw-web-view

A standalone web app that puts a **discourse graph on a real-time collaborative tldraw
canvas**. It is the web analog of the canvas in the Roam
[Discourse Graph plugin](https://github.com/DiscourseGraphs/discourse-graph/tree/main/apps/roam/src/components/canvas),
without Roam: nodes are **imported** as JSON-LD, anyone with the canvas link can place them,
annotate around them with tldraw's normal tools, and open any node in a side panel to read it.
Canvas state persists on the sync server. Nothing writes back to the source graph.

```
JSON-LD export  ──import──▶  web/public/graph.json (node store, read-only in the app)
                                     │
                                     ▼
   Next.js app (web/)  ◀──websocket──▶  Cloudflare Worker (sync-worker/): one Durable
   tldraw canvas + custom              Object per canvas, room state in SQLite,
   discourse-node shape + side panel  images in R2
```

## Layout

| Path | What |
|---|---|
| `web/` | Next.js 16 app. `/` picks a canvas, `/c/<room>` is a canvas. tldraw 5.x. |
| `web/components/DiscourseNodeShapeUtil.tsx` | The custom shape: a card showing the node's label (first alias), with Show more/Hide. EVD cards add a source strip (citekey opens the source) and a toggle for the grounding table, figure, or quote snapshot. |
| `web/components/SidePanel.tsx` | The always-present right panel with two tabs, Explore and Node, and an "i" button (instructions placeholder). |
| `web/components/ExplorePane.tsx` | Explore tab: search (press `/`), filter by type, task (`task/*` tags), on/not on canvas, and quality (EVDs and sources); drag rows onto the canvas or press `+`. |
| `web/components/NodePane.tsx` | Node tab: the node's markdown, metadata, and linked nodes, with "on canvas" counts that jump to the cards. Long appraisal tables and Metadata start collapsed. |
| `web/components/QualityPanel.tsx`, `web/lib/quality.ts` | Quality signals after the LIVES node page: rows from the node's tags, detail (rater quotes, page crops, verifier scores, tool checks) from `web/public/quality.json`. |
| `shared/` | Shape props and migrations shared by client and server, plus the node store types. |
| `sync-worker/` | tldraw sync backend for Cloudflare. See its README for setup. |
| `schema/` | The JSON-LD import format and context. |
| `tools/export-lives.mjs` | Exports the Living Evidence Synthesis vault build to JSON-LD. |
| `tools/import-jsonld.mjs` | Builds the node store from one or more JSON-LD files. |
| `tools/export-quality.mjs` | Copies the LIVES quality-signal detail into `web/public/quality.json` (loaded on demand). |
| `data/lives.jsonld` | Sample export: the LIVES graph (913 nodes, 2759 relations, 9 tasks). |

## Run it locally

```bash
npm install
npm run dev            # http://localhost:3000, browser-local persistence, no collaboration
```

To collaborate for real, deploy the worker (one-time, ~10 minutes, see
[`sync-worker/README.md`](./sync-worker/README.md)), then:

```bash
cp web/.env.example web/.env.local   # set NEXT_PUBLIC_SYNC_URL to the worker URL
npm run dev
```

Open the same `/c/<room>` link in two browsers.

## Deploy it

1. **Sync worker (Cloudflare).** Follow `sync-worker/README.md`: `wrangler login`, enable R2 in the
   dashboard, create the two buckets, `npm run worker:deploy`. Note the printed worker URL.
   The Workers free plan is enough for a few people; a group session needs Workers Paid
   ($5 a month). See [Capacity and cost](./sync-worker/README.md#capacity-and-cost).
2. **Web app (Vercel).** Import the repo, set **Root Directory** to `web`, and add two environment
   variables: `NEXT_PUBLIC_SYNC_URL` (the worker URL) and `TLDRAW_LICENSE_KEY`
   (see below). Both are build-time, so changing them needs a redeploy.
3. **Allowlist the web origin.** Add the Vercel origin to `ALLOWED_ORIGINS` in
   `sync-worker/wrangler.toml` and deploy the worker again.

**tldraw license key.** The tldraw SDK runs without a key on localhost only. On any other host it
hides the editor after a few seconds unless a key is set (`data-testid="tl-license-expired"` in the
DOM is the tell). Research and side projects qualify for the free hobby license, which keeps the
"made with tldraw" watermark: apply at https://tldraw.dev/get-a-license/hobby with the deployed
domain, then put the key in `TLDRAW_LICENSE_KEY` (or `NEXT_PUBLIC_TLDRAW_LICENSE_KEY`; the
plain name avoids a Vercel dashboard warning about public prefixes).

## Bring your own graph

1. Produce JSON-LD in the format described in [`schema/README.md`](./schema/README.md).
   The Roam plugin's "JSON-LD (Experimental)" export works as-is. For an Obsidian vault
   built with the LIVES pipeline:
   `npm run export:lives -- path/to/lib/graph-data.generated.json --vault path/to/vault/sysrev/dgraph`.
   `--vault` reads each note's `aliases` and `taskType`, which the build JSON drops; without it,
   cards show short titles.
2. `npm run import -- data/your-graph.jsonld` writes `web/public/graph.json`.
3. Optional, LIVES only: `npm run export:quality -- --lives path/to/living-evidence-synthesis`
   writes `web/public/quality.json` from the LIVES repo's `lib/quality-signal-detail.generated.json`
   (run the LIVES build first so that file is current). Page crops load from the LIVES site.
4. Redeploy the web app. Existing canvases keep working: shapes reference nodes by id and
   refresh title and color from the new store.

## Status

Milestone 1 (this repo): canvas route with live sync, discourse-node shape fed by an
import of the LIVES vault, sidebar, search palette, local fallback.

Milestone 2 (`notes/2026-12-06-aliases-evd-strip-panel-tabs.md`): alias text on cards, EVD
source strip and grounding snapshots, tabbed side panel with task filter, drag to canvas, and
"on canvas" counts with jump. The shape gained props (with a migration), so **deploy the sync
worker again** along with the web app. Not yet done:

Milestone 3 (`notes/2026-12-06-evd-quality-signals.md`, issue #14): quality signals on EVD
cards (headline strip and a shared Quality toggle), a Quality section in the Node tab with the
evidence behind each rating, and quality filters in Explore. The shape gained `showQuality`
(migration 2), so **deploy the sync worker before the web app** again.

- **Relation arrows** as a typed binding (the plugin's `DiscourseRelationShape`). Plain
  tldraw arrows work today; typed relations with labels from the schema are next.
- **Auth** for the sync worker. Any client that knows a room id can edit.
- Import from the hosted app (upload a JSON-LD file) rather than at build time.
- Presence names from a login instead of tldraw's random defaults.

## License

MIT. The sync worker is adapted from tldraw's MIT-licensed template; the node shape is a
port of the Apache-2.0 Discourse Graph plugin canvas. The tldraw SDK itself needs a license
key on deployed hosts; the free hobby tier shows a "made with tldraw" watermark (see Deploy it).
