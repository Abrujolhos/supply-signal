# Branding (white-label)

Everything that names or colours the product is read from one file, `branding.json`, at the project root. Change it, rebuild, and the app, the reports and the release zip carry the new brand. No component needs editing.

```json
{
  "name": "Supply Signal",
  "tagline": "From consumer signals to procurement decisions",
  "accent": "#2d5f8b",
  "logo": "",
  "footer": "Open-source software. Demo and example data are fictional."
}
```

| Field | Used for | Rules |
|---|---|---|
| `name` | Side bar, browser title, welcome text, Executive Brief title, PDF and Excel reports, local API title, desktop shortcut, release zip (`Start <name>.cmd`, `START HERE.txt`), launcher messages | Up to 40 characters |
| `tagline` | Welcome heading, browser title, page footer, shortcut description | Up to 90 characters |
| `accent` | Buttons, the current page in the side bar, links, focus ring, the first chart series, the AI panel tint, the decision dot, the PDF table headers | `#rrggbb`. Keep at least 4.5:1 contrast with white: white text sits on it |
| `logo` | Replaces the built-in mark in the side bar | Optional. A file under `public/`, written as `/brand/logo.svg` (svg, png or webp). Empty: the built-in mark |
| `footer` | One line in the page footer, at the foot of the Executive Brief and the PDF, and as a note in the Excel export | Optional. Empty: no line |

A missing or invalid value falls back to the default above (`src/lib/branding.ts`, tested in `tests/branding.test.ts`), so a typing mistake never breaks the app.

## Steps

1. Edit `branding.json`.
2. Optional: put your logo in `public/brand/` and set `"logo": "/brand/logo.svg"`.
3. Optional: replace `src/app/icon.svg` (browser tab icon) and run `npm run icon`: it redraws `src/app/favicon.ico`, `launcher/supply-signal.ico` (desktop shortcut and release zip) and `launcher/supply-signal.png` from it.
4. `npm run build` (and `npm run package` for a new release zip).

## How the accent works

`src/app/layout.tsx` sets `--color-brand` on `<html>` from `branding.json`. Every other accent shade in `src/app/globals.css` (`brand-strong`, `brand-soft`, `brand-line`, `brand-on-dark`, the AI panel tint) is mixed from it with `color-mix`, so one value recolours the app. Charts and SVG drawings use `var(--color-brand)` for the same reason.

Red, green, amber and violet are not part of the brand: they carry meaning (negative data, positive data, warnings, a data series) and stay the same under any brand.

## Check after a change

- Load the demo dataset and look at the Overview, a finding, Financial Impact and the Executive Brief.
- `npm run e2e` includes an automated accessibility check (axe) on every page, which reports contrast problems.

## What is not configurable

The page names (Data Room, Intelligence Findings...), the wording of the analysis, the fonts and the layout. They are part of the product, not of the brand. Change them in the code if you need to.
