# EVD quality signals and collapsed appraisal tables

Status: **building** (branch `features/evd-quality-signals`, issue #14). Request 2 is built; request 1 is built on the real LIVES data.

## The request

Two asks from the LIVES maintainer, 2026-12-06:

![Request from the LIVES maintainer](img/2026-12-06-quality-signals-request.png)

1. **Quality signals**: "Open data, AI check, TRIPOD-LLM reporting, and as many of the following as possible". The pasted table groups them:
   - **Validity**: construct, internal, external, statistical conclusion.
   - **Design**: data leakage, baseline adequacy, train/test/val split, human-baseline comparison, prompt engineering, ablation experiments.
   - **Analysis**: uncertainty intervals, multiple-comparisons correction, chance-corrected metrics, statistical power.
2. **Collapse long sections in the EVD sidebar**: Metadata, TRIPOD and Quality tables closed by default.

How this fits the user story (see the earlier note): participants pick evidence for a task and weigh it together. Quality signals help them decide *which* EVDs to trust, so they belong where the choice happens: in Explore, on the card, and in the Node tab.

## Request 2: built

- The Node tab wraps the `## Quality signals`, `## Quality appraisal` and `## TRIPOD-LLM reporting` sections in a closed `<details>`, with the heading as the summary. These sections are on **source** pages, which the EVD strip opens in the side panel.
- The Metadata block (30-odd tags on every EVD) is also closed by default.
- Code: `COLLAPSED_SECTIONS` and `collapseSections` in `web/lib/markdown.ts`; `.dg-fold` styles in `globals.css`.

## Request 1: what the data has

The signals are already in the vault. Every one of the 410 EVDs carries them as frontmatter **tags**, and our import already keeps tags on `GraphNode.tags`. They are paper-level ratings copied onto each EVD from that paper.

| Asked for | Tag on the EVD | Values across 410 EVDs |
|---|---|---|
| Construct validity | `appraisal/construct-validity` | some-concerns 397, high-risk 9, low-risk 4 |
| Internal validity | `appraisal/internal-validity` | some-concerns 359, high-risk 51 |
| External validity | `appraisal/external-validity` | some-concerns 336, high-risk 74 |
| Statistical conclusion validity | `appraisal/statistical-rigor` | some-concerns 272, high-risk 115, low-risk 23 |
| Data leakage | `rigor/data-leakage` | partial 172, unresolved 114, not-addressed 112, addressed 12 |
| Baseline adequacy | `rigor/baseline-adequacy` | partial 223, addressed 187 |
| Train/test/val split | `rigor/train-dev-test` | partial 210, not-addressed 119, addressed 81 |
| Human-baseline comparison | `rigor/human-baseline` | partial 260, addressed 76, not-addressed 74 |
| Prompt engineering | `rigor/prompt-engineering` | partial 290, addressed 93, not-addressed 27 |
| Ablation experiments | `rigor/ablation-experiments` | addressed 284, partial 89, not-addressed 37 |
| Uncertainty intervals | `rigor/confidence-intervals` | addressed 178, not-addressed 154, partial 78 |
| Multiple-comparisons correction | `rigor/multiple-comparisons` | not-addressed 375, addressed 35 |
| Chance-corrected metrics | `rigor/chance-corrected-metrics` | not-addressed 185, addressed 159, partial 66 |
| Statistical power | `rigor/statistical-power` | adequate 233, inadequate 177 |
| TRIPOD-LLM reporting | `tripod-llm/compliance` + `tripod_llm_pct` | high 163, moderate 213, low 34; a percentage on every EVD |
| AI check | `integrity/ai-writing-check`? | addressed 133, partial 60, unresolved 18; **missing on 199** |
| Open data | `top/repository-check`? | addressed 358, partial 42, not-addressed 10 |

The EVDs also carry tags nobody asked for yet: reproducibility, effect size, exact p-values, spin, ethics, funding, COI, registration, protocol, code check, code quality, study type, and `appraisal_overall` (for example `L3-M6-H2`).

Things to notice:

- **Some signals barely vary.** Construct validity is "some concerns" on 397 of 410. Multiple comparisons is "not addressed" on 375. These add little to *choosing* between EVDs, though they still matter for the synthesis.
- **"Open data" and "AI check" don't map cleanly.**
  - For "Open data", the source page has a better signal than the EVD tag: **Dataset check** (TRIPOD 14e), **Dataset link live**, and **Data quality** (FAIR score). The EVD only has `top/repository-check`, and I can't tell if that means code or data.
  - For "AI check", the source page's **AI Writing Check** (Pangram, for example "Mostly human (0% AI)") uses different words from the EVD tag (`addressed`/`partial`/`unresolved`), and the check didn't run for about half the papers. "AI check" could also mean the pipeline's own check of the node (`check_review_status`, `checked_by`).

## Request 1: proposed design

One three-step scale everywhere, the colours the vault already uses:

- 🟢 low risk, addressed, adequate
- 🟡 some concerns, partial
- 🔴 high risk, not addressed, inadequate
- ➖ not applicable, unresolved, or not rated

### a. On the EVD card: a headline strip and a Quality toggle

```
┌ EVD ─────────────────────────────────────────┐
│ Five claim verification models scored         │
│ similarly when …                  Show more   │
├───────────────────────────────────────────────┤
│ Source @waddenSciFact…            [Snapshot]  │
│ TRIPOD 66% · Open data ● · AI check ●  [Quality] │
└───────────────────────────────────────────────┘
```

**Quality** opens a compact grid on the card, the same way Snapshot opens the figure:

```
 Validity   ● construct  ● internal  ● external  ● stat. concl.
 Design     ● leakage  ● baseline  ● split  ● human  ● prompt  ● ablation
 Analysis   ● intervals  ● mult. comp.  ● chance-corr.  ● power
```

The open/closed state is shared, like Snapshot. Hovering a dot shows its full name and value.

### b. In the Node tab: a Quality section near the top

- For an EVD: the same three groups with full names and values, plus the headline items. A link opens the source page's full tables (now collapsed).
- For a source: the same, read from its EVDs' tags. All EVDs from a paper carry the same ratings.

### c. In Explore: optional filters (later)

For example "Open data only" or "TRIPOD ≥ moderate". Filters let a group narrow a task's EVDs to the stronger ones. I suggest waiting until the card and panel views have been used.

### Data work

- The importer turns the tags into `quality: Record<signalKey, "good" | "mixed" | "bad" | "na">` plus the raw value on each node, so the UI doesn't parse tags.
- A mapping from signal to tag, label and group goes in `shared/`, in the order the maintainer listed.
- "Open data" and "AI check" may need the exporter to read the source page's Quality signals table (or ask LIVES to add tags).

## Decision: use the real LIVES data (JC, 2026-12-06)

Show the data behind the LIVES interactions (rater quotes, page crops, verifier scores, tool checks), not just the tag values. This needs a re-export. Source, plan and remaining questions are in issue #14:

- **Source:** \`lib/quality-signal-detail.generated.json\` in the LIVES repo, keyed by citekey.
- **Screenshots:** loaded from LIVES \`/quality-signals/\` (CORS \`*\`).
- **Rows:** ported from LIVES \`components/TopBadges.tsx\`.
- **Output:** a separate, lazily loaded \`web/public/quality.json\`.

## Decisions (JC, 2026-12-06)

- Keep the card strip; the Quality toggle is **shared** (shape prop `showQuality`, migration 2).
- Keep the low-variance signals: they still work as overall signals.
- Add Explore filters: TRIPOD ≥ moderate, Open data, Open code, No high-risk validity, Human-written. They apply to EVDs and sources only. Every node type carries its paper's tags, but a claim or question can draw on several papers.
- Labels, values and colours follow the LIVES node page (\`components/TopBadges.tsx\`), so the board matches what the LIVES maintainer sees.

## Open questions

1. **Open data**: which signal? (a) `top/repository-check` on the EVD; (b) the source's Dataset check (TRIPOD 14e); (c) Dataset link live; (d) the FAIR data-quality score; or a mix.
2. **AI check**: is it the Pangram AI-writing check of the paper, or the pipeline's check of the node (`check_review_status`)? About half the papers have no Pangram result.
3. **Card**: is a headline strip plus a Quality toggle right, or should the card show nothing, leaving quality to the Node tab?
4. **Low-variance signals** (construct validity, multiple comparisons): show them anyway because they were asked for, or hide them on the card and keep them in the Node tab?
5. **Explore filters**: now, later, or never?
6. **Labels**: use the maintainer's names (for example "Train/test/val split") or the vault's ("Train/Dev/Test Hygiene")?
