import { describe, expect, it } from "vitest";
import { analyze, currencyOf } from "@/lib/analytics/engine";
import { money } from "@/lib/analytics/stats";
import { loadDemo } from "./helpers";

const { data } = loadDemo();
const bare = {
  ...data,
  transactions: data.transactions.map((t) => ({ ...t, currency: "" })),
  products: data.products.map((p) => ({ ...p, currency: "" })),
};
const priced = (symbol: string) => ({
  ...data,
  transactions: data.transactions.map((t) => ({ ...t, currency: symbol })),
  products: data.products.map((p) => ({ ...p, currency: symbol })),
});

describe("currency label", () => {
  it("decides the mode from the files alone", () => {
    expect(currencyOf([], "€").mode).toBe("absent");
    expect(currencyOf([""], "€")).toEqual({ mode: "none", stated: [], symbol: "€", chosen: true });
    expect(currencyOf(["$"], "€")).toEqual({ mode: "single", stated: ["$"], symbol: "$", chosen: false });
    expect(currencyOf(["$", "€"], "€")).toMatchObject({ mode: "mixed", symbol: "" });
    expect(currencyOf(["", "€"], "$")).toMatchObject({ mode: "mixed", symbol: "" });
  });

  it("ignores a symbol that is not on the list", () => {
    expect(currencyOf([""], "¥").symbol).toBe("");
  });

  it("labels amounts with the chosen symbol when the files name no currency, and says nothing is converted", () => {
    const a = analyze(bare, { currencyLabel: "CHF " });
    expect(a.currency).toMatchObject({ mode: "none", symbol: "CHF ", chosen: true });
    expect(money(1234)).toBe("CHF 1,234");
    const gap = a.gaps.find((g) => g.id === "currency")!;
    expect(gap.instead).toMatch(/label only; nothing is converted/);
    // the AI checks must not treat the chosen label as an invented currency
    expect(gap.missing).not.toMatch(/^(Currency|A single currency)/i);
  });

  it("shows no symbol when none is chosen", () => {
    const a = analyze(bare);
    expect(a.currency).toMatchObject({ mode: "none", symbol: "", chosen: false });
    expect(money(1234)).toBe("1,234");
    expect(a.gaps.find((g) => g.id === "currency")!.missing).toBe("Currency of the amounts");
  });

  it("never overrides the currency the files name", () => {
    const a = analyze(priced("£"), { currencyLabel: "€" });
    expect(a.currency).toMatchObject({ mode: "single", symbol: "£", chosen: false });
    expect(money(10)).toBe("£10");
    expect(a.gaps.find((g) => g.id === "currency")).toBeUndefined();
  });

  it("keeps mixed currencies unlabelled", () => {
    const mixed = { ...priced("£"), transactions: data.transactions.map((t, i) => ({ ...t, currency: i % 2 ? "£" : "$" })) };
    const a = analyze(mixed, { currencyLabel: "€" });
    expect(a.currency.symbol).toBe("");
    expect(a.gaps.find((g) => g.id === "currency_mixed")).toBeDefined();
  });

  it("writes the chosen symbol into the findings' facts", () => {
    const a = analyze(bare, { currencyLabel: "R$" });
    expect(a.findings.flatMap((f) => f.facts).join(" ")).toMatch(/R\$\d/);
  });
});
