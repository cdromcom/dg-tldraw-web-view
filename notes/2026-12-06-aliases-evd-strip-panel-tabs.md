# Spec: alias text, EVD source strip + figure, tabbed side panel

Branch: `features/aliases-evd-strip-panel-tabs` · Status: **signed off, building** · 2026-12-06

## Original spec (as given)

![Annotated screenshot of the canvas with the three feature requests](img/2026-12-06-spec-screenshot.png)

Transcribed from the annotations:

1. **Keep the panel consistent.**
   - 1a. Tab 1: node info (the current panel).
   - 1b. Tab 2: explore nodes.
   - On the Explore tab, put the current search box, and add a way to filter by task (the tag `#task/taskname` in the vault).
2. **Use the Aliases field for the text of all nodes.**
3. **For EVD nodes, add:**
   - 3a. A strip at the bottom that shows the citekey and links to the source of the EVD.
   - 3b. An optional panel that can show the grounding figure or table, if one exists.

The screenshot also shows the panel already rendering the grounding quote screenshot inline (arrow). That already works today, so 3b is about putting a figure on the **canvas card**.

## User story (added 2026-12-06)

> Participants on the board can **search for evidence that pertains to a specific task**, **drag
> them to the canvas to consider them together**, and **write a draft synthesis** either in relation
> to or elaborating on an **associated claim for the task**.
>
> Nice to have: an **indicator of which nodes are already on the canvas**, and if present, **jump to
> their location**. Some code for that is in the Roam plugin:
> https://github.com/DiscourseGraphs/discourse-graph/tree/main/apps/roam/src/components/canvas

How each feature serves the story:

| Step in the story | Feature |
|---|---|
| Search for evidence for a task | 1b Explore tab: search + task filter (EVD carry task tags directly) |
| …and find the task's claims | Task filter with inheritance (CLM have no task tags; they get the task through their EVD) |
| Drag them onto the canvas | **New 1c:** drag a result row onto the canvas |
| Consider them together | 2 alias text (full statement on the card), 3a source strip, 3b figure on the card |
| See what is already there, jump to it | **New 1d:** on-canvas indicator + jump |
| Write a draft synthesis about a claim | **New 4:** draft text attached to a claim (see below) |

---

## What the refreshed vault holds

Source: `living-evidence-synthesis/vault/sysrev/dgraph/` (archive ignored), built by that repo's
`scripts/build-graph.mjs` into `lib/graph-data.generated.json` (rebuilt 2026-12-06 20:32).

| Type | Nodes | Has `aliases` | Alias length (median / max chars) | Has a `task/…` tag |
|---|---|---|---|---|
| QUE | 50 | 50 (one has 3 aliases) | 84 / 125 | 50 |
| CLM | 184 | 184 | 95 / 135 | 0 |
| EVD | 410 | 410 | **216 / 258** | 410 |
| CVT | 233 | 233 | 102 / 158 | 0 |
| SRC | 36 | 0 | – | 0 |

Edges in the build: CVT→EVD *qualifies* (1243), EVD→CLM *supports* (614), EVD→SRC *derivedFrom* (410),
SRC→CVT/CLM/QUE *mentions* (492). 9 task tags. Every node has `extras.citekey`.

Grounding screenshots on EVD pages (`> [!grounding]` callouts): 408 quote crops, 220 tables, 29 figures.
225 of 410 EVDs have at least one table or figure. Images are served by the LIVES site at
`/vault-img/<file>.png` (checked: 200, `access-control-allow-origin: *`).

### Findings that change the plan

- **None of the 232 nodes in today's `graph.json` exist in the new export.** All of them moved to
  `archive/`. IDs are now pinned by `lib/node-ids.json` in the LIVES repo, so they stay stable from
  here, but every card already on an existing canvas (like the one in the screenshot) will show
  "not in store" after a re-import. See open question Q1.
- **Aliases are not in the build JSON.** `graph-data.generated.json` has `title` (the short title)
  but drops `aliases`. Our exporter must read aliases from the vault frontmatter (join on type +
  filename), or the LIVES build must add the field. Plan: read the vault directly in
  `tools/export-lives.mjs` with a new `--vault` flag. No change to the LIVES repo.
- **Aliases carry a type prefix** (`"EVD - Five claim verification models …"`). Strip `^[A-Z]+ - `.
- **EVD aliases are long** (median 216 chars, about 3x the current titles). The default 260 x 120
  card will clip them. See Q3.
- **Only QUE and EVD carry task tags.** CLM and CVT get no hits from a plain tag filter. They can
  inherit tasks through their links (CLM ← supports ← EVD; CVT → qualifies → EVD). With inheritance,
  179 of 184 CLMs and all 233 CVTs get a task. SRC can inherit through *derivedFrom*. See Q4.
- **The build has no CLM→QUE edges**, though claim frontmatter has `supports_QUE` / `refutes_QUE`.
  Out of scope here, but worth fixing in the LIVES build (or our exporter) later.

---

## Proposed design

### Feature 2: alias as node text

- Importer adds `label: string` to `GraphNode` = first alias with the type prefix stripped, else `title`.
  SRC has no alias, so its label is the current title. (Prototype shows `@citekey` for SRC instead; see Q5.)
- Card, search results, linked-node lists, and the panel heading use `label`.
  The panel keeps the short title as a subtitle when it differs.
- Search matches `label`, `title`, id, and citekey.
- Shape snapshot (`props.title`) stores the label, so the card still reads correctly if the node
  ever disappears from the store.

### Feature 3a: EVD source strip

- A thin strip at the bottom of EVD cards: `Source  @citekey  [+]`.
  - Click the citekey: open the SRC node in the panel (Node tab).
  - `+`: place the SRC card next to the EVD (same as "+ canvas" in the panel).
- Source found via the *derivedFrom* edge; citekey from `extras.citekey`.
- Hidden on cards shorter than the compact threshold.

### Feature 3b: grounding figure on the card

- Importer extracts grounding images from EVD content into `extras.grounding: {kind: "quote"|"table"|"figure", label, url}[]`.
- Strip gets a toggle `▸ Table` / `▸ Figure`. Opening it grows the card downward and shows the
  image under the text, with its caption (`Table 7, p. 18`) and "next" if there are several.
- Open/closed state is a **shape prop** (`showFigure: boolean`, plus `figureIndex`), so it syncs to
  collaborators and persists. Needs a shape migration in `shared/src/discourseNodeShape.ts`.
- Images are `<img>` from the LIVES site. Nothing is copied into the sync worker's R2 bucket.

### Feature 1: tabbed side panel

- The panel becomes a **persistent** right column with two tabs: **Node** and **Explore**.
  It can be collapsed to a thin rail, but it no longer appears and disappears with node selection.
- **Node tab**: today's panel unchanged, plus the alias heading. Empty state when nothing is open.
- **Explore tab**:
  - The search box moves here from tldraw's top panel. `/` opens Explore and focuses it.
  - Type chips (as today).
  - Task filter: a dropdown of the 9 tasks with counts, built from `task/*` tags.
    Option: "include CLM/CVT linked to that task's evidence" (inheritance, default on).
  - Results are a persistent, scrollable list (not a dropdown that closes on blur). Each row:
    type pill, label, id · @citekey, "on canvas" marker; click opens in Node tab, `+` places on canvas.
- Opening a node from the canvas switches to the Node tab. Explore keeps its query and filters
  when you come back.

### Feature 1c: drag from Explore onto the canvas

Port the drag state machine from the Roam plugin's `Clipboard.tsx` (`ClipboardPageSection`):
`idle → pointing_item → dragging` (starts after 10 px of movement, so a plain click still opens the
node). On pointer-up, `editor.screenToPage(point)` gives the drop point and the shape is centred
there. A fixed-position ghost card follows the cursor once it leaves the panel, scaled by
`editor.getZoomLevel()`. Escape cancels. A flag stops the click handler firing right after a drag.
Rows keep the `+` button for keyboard and touch users.

Simpler than the plugin: no Roam lookups or async size calc; we already have the node and its
default size. Dropping a node that is already on the canvas: Roam skips it unless a "show
duplicates" setting is on. Proposal: same, and jump to the existing card instead (see Q9).

### Feature 1d: on-canvas indicator and jump

- Every list (Explore results, Node-tab linked nodes) marks nodes that are on the canvas: a filled
  dot in the type colour plus "on canvas". Click the marker to jump: centre on the shape and
  select it (the plugin's `moveCameraToShape`: `editor.centerOnPoint` + `editor.select`, 200 ms).
  We already do this with `zoomToSelection` for search hits; reuse one helper.
- The indicator must update live as people add or delete shapes (including collaborators), so
  derive it with tldraw's `useValue` over the page's shapes, not a snapshot taken when the list
  opens (today's palette snapshots on open).
- Explore gets an **"On canvas" filter chip**: list only nodes already placed. This is the plugin's
  `CanvasDrawer` (grouped by node, jump on click) folded into our Explore tab instead of a
  separate drawer.
- Duplicates: `nodeShapesOnPage` keeps one shape per node id today. The plugin groups shapes by
  node and lets you step through copies. Proposal: show a count ("on canvas ×2") and cycle
  through copies on repeated clicks.

### Feature 4: draft synthesis next to a claim

Participants already can write with tldraw's text, note (sticky), and arrow tools. What the story
adds is the link between the draft and the claim. Options, lightest first:

- **4a. Just tldraw.** A "Draft" button on CLM cards creates a note shape to the right of the claim
  with an arrow bound to the claim card. Arrows bound to shapes follow them when moved. No new
  shape type, syncs as is. Exportable later by reading bindings.
- **4b. A draft shape.** A custom shape (`dg-draft`) that stores `claimId` and a stance
  (`elaborates` / `relates to` / `contests`) and renders a header naming the claim. Clearer
  semantics, more code, and needs a migration path.
- **4c. Typed relation arrows** (the plugin's `DiscourseRelationShape`, already on the README's
  "next" list). Most general, biggest job.

Proposal: **4a now**, keep 4c as the longer-term path. See Q8.

### Data pipeline changes

1. `tools/export-lives.mjs`: new `--vault <dgraph dir>` flag. For each node, read the frontmatter
   of `<dir>/<folder>/<filename>.md`, put `aliases` (array) and `taskType` into `extras`.
   Extract grounding images into `extras.grounding`.
2. `tools/import-jsonld.mjs`: compute `label`, `tasks` (from `task/` tags), and optionally
   `inheritedTasks` from relations, and write them into `graph.json`.
3. `shared/src/graph.ts`: add `label`, `tasks`, `inheritedTasks` to `GraphNode`.
4. Re-run export + import against the new vault, replace `data/lives.jsonld` and `web/public/graph.json`.
   README node counts change (232 → 913 nodes).

---

## Prototype

Throwaway, single HTML file, live data from the refreshed vault (913 nodes, real aliases,
real task tags, real grounding images from the LIVES site):

`/private/tmp/claude-501/s/284284708622/scratchpad/prototype.html`

It is a mock, not tldraw: cards are plain divs you drag by the header. It has knobs for
"show short title under alias" and "which image the figure toggle shows".

---

## Open questions

- **Q1. Old canvases.** All 232 nodes in current canvases are gone from the new export.
  Options: (a) accept "not in store" (cards keep their text snapshot); (b) keep the old store as
  an extra import so old cards still resolve, marked "archived"; (c) write a one-off remap from old
  to new ids where filenames match (none do, so this means fuzzy matching). Recommendation: (b),
  cheap and lossless.
  JC: ignore the old ones - the canvases they rely on can be wiped/discarded.
- **Q2. Citekey click.** Open the SRC in the panel (proposed), or open the LIVES source page in a
  new tab?
  JC: side panel
- **Q3. Long EVD aliases on cards.** Make the default EVD card bigger (about 300 x 170), or keep the
  size and clamp with an ellipsis (full text in the panel)? Proposal: bigger default for EVD only.
  JC: add "show more"/"hide" functionality
- **Q4. Task filter for CLM/CVT.** The user story needs "claims for the task", and claims carry no
  task tag, so inheritance through EVD links is needed. Keep it as a toggle (on by default), or
  always on? Should the LIVES vault tag claims directly instead?
  JC: ok to leave as is - users get CLMs via links to the EVDs or by search. primary task is adding EVDs and making sense of them first.
- **Q5. SRC label.** No aliases on SRC. Use the paper title (current) or `@citekey`?
  JC: custom: do @citekey: citation (author (YYYY) title. venue)
- **Q6. Figure toggle content.** Table/figure first, falling back to the quote crop (proposed), or
  table/figure only (toggle hidden on the 185 EVDs that have none)?
  JC: table/figure and quote - keep button but grey it out and show tooltip on hover (no snapshot available)
- **Q7. Top search bar.** Remove it once search lives in Explore (proposed), or keep a small
  `/` launcher there that jumps to the Explore tab?
  JC: remove. and we default to the Explore tab active on open. put a placeholder "i" as well where i can stick instructions to show in a popup/modal (just placeholder for now, i'll add this text in a later step.)

- **Q8. Draft synthesis.** Is 4a (a sticky note bound by an arrow to the claim) enough for now?
  Do drafts ever need to leave the board (export, back to the vault), or do they stay on the canvas?
  JC: keep it simple - they just use the vanilla tldraw features! no new functionality needed, and we handle export later by parsing the canvas. no worries for now.
- **Q9. Dropping a node already on the canvas.** Jump to the existing card (proposed), or allow a
  second copy (useful for laying the same EVD next to two claims)?
  JC: second copy, and update a counter for number on canvas. might be nice also to have a filter for "not yet on canvas" or similar (feel free to propose clearer version).

## Decisions (from the answers above; these override the design sections where they differ)

- **Old canvases:** ignored. Replace the store with the new export; no archive import.
- **Citekey click:** opens the SRC in the side panel.
- **Long text:** cards clamp the text and show **Show more / Hide**. Expanding grows the card to
  fit; hiding returns it to its default height. Synced shape prop, so everyone sees the same card.
- **Task filter:** tags only (QUE + EVD). No inheritance. Claims are reached through EVD links or
  search; the main job is gathering EVDs and making sense of them.
- **SRC label:** `@citekey: Author (YYYY) Title. Venue` (1 author: `A`, 2: `A & B`, 3+: `A et al.`).
- **Figure toggle:** cycles through all grounding images, tables/figures first, then the quote crop.
  On EVDs with none, the button stays but is greyed out, with the tooltip "No snapshot available".
- **Top search bar:** removed. The panel opens on the **Explore** tab. An **"i"** button in the panel
  opens a placeholder instructions modal (text to come later).
- **Draft synthesis:** no new feature. Participants use vanilla tldraw (notes, text, arrows).
  Export later by parsing the canvas. Feature 4 is dropped.
- **Duplicates:** placing a node that is already on the canvas adds **another copy**. Lists show a
  count ("on canvas ×2"); clicking it jumps to the copies in turn.
- **Placement filter:** Explore gets a three-way control **All · On canvas · Not on canvas**.

## Build order (after sign-off)

1. Pipeline: exporter `--vault`, importer fields (`label`, `tasks`, `grounding`), shared types,
   regenerate data. (Feature 2 lands here.)
2. Card: alias text with Show more/Hide, EVD source strip, figure toggle, shape migration. (2, 3a, 3b)
3. Panel: persistent, tabs (Explore default), Explore with search + type + task + placement
   filters, "i" placeholder, remove top-panel search. (1, 1b)
4. On-canvas counts, live, with jump that cycles through copies. (1d)
5. Drag from Explore to canvas. (1c)
6. README update; redeploy note for the sync worker (shape schema changed).
