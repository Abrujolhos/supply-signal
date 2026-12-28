import { describe, expect, it } from "vitest";
import raw from "../branding.json";
import { accentRgb, BRAND, DEFAULT_BRANDING, readBranding } from "@/lib/branding";

describe("branding.json", () => {
  it("is read as shipped", () => {
    expect(BRAND).toEqual(readBranding(raw));
    expect(BRAND.name).toBe("Supply Signal");
    expect(BRAND.accent).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("falls back to the default for anything missing or invalid", () => {
    expect(readBranding(null)).toEqual(DEFAULT_BRANDING);
    const b = readBranding({ name: "  ", accent: "teal", logo: "https://example.com/x.svg", tagline: 3 });
    expect(b.name).toBe(DEFAULT_BRANDING.name);
    expect(b.accent).toBe(DEFAULT_BRANDING.accent);
    expect(b.logo).toBe("");
    expect(b.tagline).toBe(DEFAULT_BRANDING.tagline);
  });

  it("keeps valid custom values, a local logo and an empty footer", () => {
    const b = readBranding({ name: "Acme Insight", tagline: "Hello", accent: "#1D4ED8", logo: "/brand/logo.svg", footer: "" });
    expect(b).toEqual({ name: "Acme Insight", tagline: "Hello", accent: "#1d4ed8", logo: "/brand/logo.svg", footer: "" });
  });

  it("turns the accent into RGB for the PDF report", () => {
    expect(accentRgb("#0f766e")).toEqual([15, 118, 110]);
  });
});
