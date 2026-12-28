/**
 * Branding read from branding.json at the project root (see docs/BRANDING.md).
 * Change the name, tagline, accent colour, logo or footer there; no component needs editing.
 * The file is read at build time; rebuild after a change.
 */
import raw from "../../branding.json";

export interface Branding {
  /** Product name shown in the side bar, page titles, reports and the release zip. */
  name: string;
  /** One short line shown on the welcome screen and in page titles. */
  tagline: string;
  /** Accent colour as #rrggbb. Buttons, the current page, links and the first chart series use it. */
  accent: string;
  /** Optional image under public/ (for example "/brand/logo.svg"). Empty: the built-in mark is used. */
  logo: string;
  /** Optional line in the page footer and at the foot of exported reports. */
  footer: string;
}

export const DEFAULT_BRANDING: Branding = {
  name: "Supply Signal",
  tagline: "From consumer signals to procurement decisions",
  accent: "#2d5f8b",
  logo: "",
  footer: "Open-source software. Demo and example data are fictional.",
};

const HEX = /^#[0-9a-f]{6}$/i;
const text = (value: unknown, fallback: string, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback);

/** Fills anything missing or invalid with the default, so a broken file never breaks the app. */
export function readBranding(input: unknown): Branding {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const logo = typeof v.logo === "string" && /^\/[\w./-]+\.(svg|png|webp)$/i.test(v.logo.trim()) ? v.logo.trim() : "";
  return {
    name: text(v.name, DEFAULT_BRANDING.name, 40),
    tagline: text(v.tagline, DEFAULT_BRANDING.tagline, 90),
    accent: typeof v.accent === "string" && HEX.test(v.accent.trim()) ? v.accent.trim().toLowerCase() : DEFAULT_BRANDING.accent,
    logo,
    footer: typeof v.footer === "string" ? v.footer.trim().slice(0, 160) : DEFAULT_BRANDING.footer,
  };
}

export const BRAND: Branding = readBranding(raw);

/** The accent as an RGB triple, for the PDF report. */
export function accentRgb(hex: string = BRAND.accent): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
