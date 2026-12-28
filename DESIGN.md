# Design

Mode: **Operate**, with one committed moment (the welcome cover).

## The idea

A procurement dashboard that reads at a glance: a dark slate side bar, white sheets, a few tinted figures at the top, then the detail. The palette is neutral on purpose: a slate and grey ramp plus one accent colour that comes from `branding.json`, so the app can carry any organisation's name and colour without looking like anyone in particular. Every figure on screen comes from the loaded files, and where the files do not hold one, the screen says **Not in your data**.

A second rule runs underneath: what the engine measured and what a model wrote never look alike.

## Tokens (`src/app/globals.css`, `@theme`)

All colours live in this one block. Components use the token classes (`bg-brand`, `text-muted`, `border-line`...) or `var(--color-...)` inside SVG and chart props, never a brand hex of their own.

| Role | Value |
|---|---|
| Accent | `brand`, default `#2d5f8b`, set from `branding.json` on `<html>` |
| Accent tints | `brand-strong`, `brand-soft`, `brand-line`, `brand-on-dark`: mixed from `brand` with `color-mix`, so they follow it |
| Ground | `canvas #f5f6f8` |
| Sheet | white, 1px `line #e3e6eb`, `shadow-panel` (soft, downward) |
| Ink / secondary | `ink #111827`, `navy #1e293b` for headings, `muted #4b5563` |
| Side bar and cover | `rail #1c2330` (side bar drawn as a gradient from `#1f2734` to `#181e29`) |
| Red | `accent #b42318`, `accent-strong #912018`, `accent-soft #fdecea`: negative data and high priority only |
| Violet, green, amber | `violet #5f35bd`, `good #0d7250`, `warn #875100`, each with a soft tint |
| AI slip | `slip` and `slip-line`: a faint accent tint with a 1.5px dashed border |
| Corners | 5, 7, 9 and 14px (`--radius-sm` to `--radius-xl`) |

Contrast: the default accent is about 6.7:1 on white and the text colours are above 4.5:1 on every ground. A custom accent should keep at least 4.5:1 on white ([docs/BRANDING.md](docs/BRANDING.md)).

The product mark (`src/components/logo.tsx`, `src/app/icon.svg`) is the project's own: a signal line ending in a decision point in the accent colour. A logo set in `branding.json` replaces it in the side bar.

## Type

Self-hosted variable fonts in `src/app/fonts` (loaded with `next/font/local`; nothing is fetched at build or run time).

- **Inter** (`font-sans`): everything computed, every label and control. Page titles bold in the heading colour; tabular figures in tables, `dd` and headline figures.
- **Literata** (`font-serif`): only text written by a model (`.ai-voice`).

## Provenance: the three origins

`Panel` takes `origin` and shows it at the right of the sheet head (`OriginMark` in `src/components/ui.tsx`).

| Origin | Look | Used for |
|---|---|---|
| `computed` | solid sheet, "Computed" | facts, statistics, source rows |
| `rules` | solid sheet, "Rule-based text" | template interpretation and next steps; the deterministic fallback of an AI task |
| `ai` | `.ai-panel`: tinted, dashed border, outlined stamp "AI-written · not validated", prose in Literata, footer naming the model | finding analysis, Ask, the brief narrative |

Dashed means not validated, everywhere. Inside AI panels, what comes from the data is kept apart from the model's own thinking (hypotheses, assumptions, outlook).

## Layout and components

- **Side bar** (`shell.tsx`): dark slate gradient with the product name from `branding.json`, grouped as Sources, Signals, Decisions (Decision Workspace, Financial Impact, Executive Brief), System. The current item is a filled row in the accent colour.
- **Financial Impact** (`app/impact`): one sheet per open finding (facts from purchases, then the five decisions, each with its net figure, its parts and their formulas), and the reader's assumptions in a sheet beside them (above them on phones). A figure without its inputs reads "Not shown" and names what it needs; one built on a typed spend carries a "your assumption" badge.
- **Top bar** (`topbar.tsx`): search over suppliers, products and findings, and a bell with the number of open findings. Both work on the loaded files.
- **Phones**: the rail collapses behind a menu button and a bottom bar gives Home, Findings, Suppliers, Ask and More.
- **Headline figures** (`kpi.tsx`): four tinted cards on the Overview. A card with no source shows "Not in your data" and why. A change is shown only when there are two periods to compare.
- **Overview order**: warnings, figures, sentiment donut and top insights, trend and quick actions, AI summary, what is not in the data, breakdowns, signal trace.
- **Suppliers**: a list ordered by share of negative comments, then a profile with its figures, sentiment over time, complaint themes, open findings and latest negative comments.
- **Ask**: laid out as a conversation with an assistant; each answer keeps its origin mark.
- **Badges**: small labels with text; colour is never the only signal.
- **Buttons**: `primary`, `secondary`, `ghost`; `inverse`, `inverse-outline`, `inverse-ghost` on dark surfaces. All have hover, active, focus and disabled states.

## Signature: the signal trace (`src/components/signal-flow.tsx`)

Four source strands run in from the left, meet at a node, and leave as one pulse line (the shape of the product mark) that ends in the decision dot, drawn in the accent colour. On the welcome cover it is drawn in white and animated. On the Overview it carries the real figures and stays still. The SVG is decorative (`aria-hidden`); every label and figure is real text.

## Motion

The cover trace, then only 150 to 250ms state transitions and a short page entrance. After a load, the live fill (`live-fill.tsx`): the four real steps tick in, then the Overview's sections rise one after another and the headline figures count up to their exact value, about 3 seconds in all; assistive technology is given the final figure only. `prefers-reduced-motion` removes all animation and shows the result at once.

## Charts (`src/components/charts.tsx`)

Sentiment uses green, grey and red, always with a legend. Series colours in fixed order: the accent, then `#b86b00 #3f6db3 #7a3fc4 #c2386b` (`SERIES` in `charts.tsx`). One axis per chart. Chart animation is off so that screenshots, print and a live demo always show complete data. Text in charts uses ink and muted, never the series colour.

## Rules

Visible keyboard focus (white ring on dark surfaces); themed selection and scrollbar; designed empty and loading states; no gradient text, no glass, no emoji as icons, no invented figure to fill a space. Print: rail and controls are hidden, sheets flatten, the AI panel keeps its dashed border.
