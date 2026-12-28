"use client";

import { BRAND } from "@/lib/branding";
import { CloudConsent } from "@/components/ai/consent";
import { NewAnalysisButton } from "@/components/clear-button";
import { Bot, Coins, MessageCircleQuestion, ClipboardList, Gauge, Database, FileText, LayoutDashboard, Menu, MessageSquareText, Network, Play, Scale, X, Building2, Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TopBar } from "./topbar";
import { GuidedDemo, useStartDemo } from "./guided-demo";
import { LogoMark } from "./logo";
import { useStore } from "./store";

// Grouped by the product's own sequence: sources become signals, signals become decisions.
const NAV = [
  { group: "", items: [{ href: "/", label: "Overview", icon: LayoutDashboard }] },
  {
    group: "Sources",
    items: [
      { href: "/data", label: "Data Room", icon: Database },
      { href: "/intelligence", label: "Cross-Source Links", icon: Network },
    ],
  },
  {
    group: "Signals",
    items: [
      { href: "/consumer", label: "Consumer Intelligence", icon: MessageSquareText },
      { href: "/findings", label: "Intelligence Findings", icon: ClipboardList },
      { href: "/ask", label: "Ask the Data", icon: MessageCircleQuestion },
      { href: "/suppliers", label: "Suppliers", icon: Building2 },
    ],
  },
  {
    group: "Decisions",
    items: [
      { href: "/decisions", label: "Decision Workspace", icon: Scale },
      { href: "/impact", label: "Financial Impact", icon: Coins },
      { href: "/brief", label: "Executive Brief", icon: FileText },
    ],
  },
  {
    group: "System",
    items: [
      { href: "/settings", label: "AI & Integrations", icon: Bot },
      { href: "/hq", label: "HQ Control", icon: Gauge },
    ],
  },
];

const TABS = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/findings", label: "Findings", icon: ClipboardList },
  { href: "/suppliers", label: "Suppliers", icon: Building2 },
  { href: "/ask", label: "Ask", icon: MessageCircleQuestion },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/\/$/, "") || "/";
  const [open, setOpen] = useState(false);
  const { synthetic, analysis, demoStep } = useStore();
  const startDemo = useStartDemo();

  return (
    <div className="shell min-h-screen lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <div className="rail no-print">
        <aside className="text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <div className="flex items-center justify-between px-5 py-4">
            <Link href="/" className="flex items-center gap-2.5 rounded-md" onClick={() => setOpen(false)}>
              <LogoMark />
              <span className="text-[0.95rem] font-bold uppercase tracking-[0.06em]">{BRAND.name}</span>
            </Link>
            <button type="button" className="rounded-md p-1 hover:bg-white/10 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Toggle navigation">
              {open ? <X className="size-6" /> : <Menu className="size-6" />}
            </button>
          </div>
          <nav aria-label="Main" className={`${open ? "block" : "hidden"} pb-3 pl-3 pr-3 lg:block lg:flex-1 lg:overflow-y-auto`}>
            {NAV.map(({ group, items }) => (
              <div key={group || "top"} className="mb-3">
                {group && <p className="px-3 pb-1 pt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.09em] text-white/65">{group}</p>}
                {items.map(({ href, label, icon: Icon }) => {
                  const active = href === "/" ? path === "/" : path.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className="tab flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {label}
                    </Link>
                  );
                })}
              </div>
            ))}
            <div className="space-y-2 pt-1">
              {analysis && <NewAnalysisButton className="flex w-full items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-brand transition-opacity hover:opacity-90" />}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  startDemo();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-white/40 px-3 py-2 text-sm font-semibold transition-colors hover:border-white hover:bg-white/10"
              >
                <Play className="size-4" aria-hidden /> Guided demo
              </button>
            </div>
          </nav>
          <p className="hidden px-5 py-4 text-xs leading-relaxed text-white/72 lg:block">
            Files are read in this browser. AI analysis sends computed evidence to the model you choose.
          </p>
        </aside>
      </div>

      <div className={`page-col flex min-w-0 flex-col ${demoStep !== null ? "pb-44" : "pb-16 lg:pb-0"}`}>
        <TopBar />
        <CloudConsent />
        {analysis && synthetic && (
          <p className="no-print border-b border-[#ecd9ae] bg-warn-soft px-4 py-1.5 text-center text-sm text-warn sm:px-8">
            <strong>Synthetic demonstration data.</strong> All products, suppliers, sites and comments are fictional.
          </p>
        )}
        <main className="mx-auto w-full max-w-[84rem] flex-1 px-4 py-7 sm:px-8">{children}</main>
        <footer className="border-t border-line px-4 py-4 text-xs text-muted sm:px-8">
          {BRAND.name} · {BRAND.tagline}.{BRAND.footer ? ` ${BRAND.footer}` : ""}
        </footer>
      </div>
      {demoStep === null && (
        <nav aria-label="Shortcuts" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white lg:hidden">
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[0.6875rem] font-semibold ${active ? "text-brand" : "text-muted"}`}>
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            );
          })}
          <button type="button" onClick={() => { setOpen(true); window.scrollTo(0, 0); }} className="flex flex-col items-center gap-0.5 py-2 text-[0.6875rem] font-semibold text-muted">
            <Ellipsis className="size-5" aria-hidden /> More
          </button>
        </nav>
      )}
      <GuidedDemo />
    </div>
  );
}
