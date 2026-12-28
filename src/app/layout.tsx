import type { Metadata } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/shell";
import { StoreProvider } from "@/components/store";
import { BRAND } from "@/lib/branding";
import "./globals.css";

// Self-hosted variable fonts: nothing is fetched at build time or at run time.
const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const literata = localFont({
  src: [
    { path: "./fonts/literata-latin.woff2", weight: "200 900", style: "normal" },
    { path: "./fonts/literata-italic-latin.woff2", weight: "200 900", style: "italic" },
  ],
  variable: "--font-literata",
  // not on every page, so no preload (browsers warn about unused preloads)
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description: `${BRAND.name}: links consumer feedback with procurement, product and supplier records and shows what is worth investigating.`,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // the accent colour from branding.json; every tint in globals.css is mixed from it
    <html lang="en" className={`${inter.variable} ${literata.variable}`} style={{ "--color-brand": BRAND.accent } as React.CSSProperties}>
      <body className="font-sans antialiased">
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
