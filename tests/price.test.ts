import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { benchmark, median, priceWindows, type PricedRecord } from "@/lib/analytics/price";
import { loadDemo } from "./helpers";

const first = new Set(["2026-01", "2026-02", "2026-03"]);
const recent = new Set(["2026-04", "2026-05", "2026-06"]);
const bought = (productId: string, before: number, after: number): PricedRecord[] => [
  { productId, date: "2026-01-10", quantity: 10, amount: 10 * before },
  { productId, date: "2026-05-10", quantity: 20, amount: 20 * after },
];

describe("price benchmark", () => {
  it("takes the median of an odd and an even list", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it("compares with the category when it has five products with a price in both windows", () => {
    const records = [
      ...bought("A", 2, 2.6), // +30%
      ...["B", "C", "D", "E"].flatMap((id) => bought(id, 1, 1.1)), // +10%
      ...bought("Z", 1, 1), // other category, flat
    ];
    const windows = priceWindows(records, first, recent);
    const b = benchmark("A", windows, (id) => (id === "Z" ? "Drinks" : "Bakery"))!;
    expect(b.scope).toBe("category");
    expect(b.group).toBe("Bakery");
    expect(b.peers).toBe(5);
    expect(b.median).toBeCloseTo(0.1, 6);
    expect(b.change).toBeCloseTo(0.3, 6);
    expect(b.excess).toBeCloseTo(2.6 / 2.2 - 1, 6);
    expect(b.abovePerUnit).toBeCloseTo(0.4, 6);
    expect(b.recentQuantity).toBe(20);
  });

  it("falls back to all products when the category has fewer than five", () => {
    const records = [...bought("A", 2, 2.6), ...bought("B", 1, 1.3), ...bought("Z", 1, 1)];
    const b = benchmark("A", priceWindows(records, first, recent), (id) => (id === "Z" ? "Drinks" : "Bakery"))!;
    expect(b.scope).toBe("all");
    expect(b.peers).toBe(3);
    expect(b.median).toBeCloseTo(0.3, 6);
    expect(b.excess).toBeCloseTo(0, 6);
  });

  it("gives no benchmark for a product with nothing to compare it with", () => {
    expect(benchmark("A", priceWindows(bought("A", 1, 2), first, recent), () => "Bakery")).toBeNull();
  });
});

describe("price signal", () => {
  const { data, analysis } = loadDemo();
  const recentMonths = new Set(analysis.months.slice(-3));

  it("still finds the planted price rise and says what it is compared with", () => {
    const f = analysis.findings.find((x) => x.id === "price_value:PRD-011")!;
    expect(f).toBeDefined();
    expect(f.price!.excess).toBeGreaterThanOrEqual(0.08);
    expect(f.facts.join(" ")).toMatch(/median price change/i);
  });

  it("raises no signal when the product rose no more than the others", () => {
    // every other product's price goes up by more than the planted rise over the same months
    const rise = analysis.findings.find((x) => x.id === "price_value:PRD-011")!.price!.change + 0.05;
    const inflated = data.transactions.map((t) =>
      t.productId !== "PRD-011" && recentMonths.has(t.date.slice(0, 7)) ? { ...t, unitPrice: t.unitPrice * (1 + rise), amount: t.amount * (1 + rise) } : t,
    );
    const again = analyze({ ...data, transactions: inflated });
    expect(again.findings.filter((x) => x.type === "price_value").map((x) => x.id)).toEqual([]);
  });

  it("raises no signal when the price fell, even by less than the others", () => {
    const planted = analysis.findings.find((x) => x.id === "price_value:PRD-011")!.price!;
    const down = data.transactions.map((t) => {
      if (!recentMonths.has(t.date.slice(0, 7))) return t;
      // the others halve; PRD-011 ends 5% below where it started
      const k = t.productId === "PRD-011" ? 0.95 / (1 + planted.change) : 0.5;
      return { ...t, unitPrice: t.unitPrice * k, amount: t.amount * k };
    });
    const again = analyze({ ...data, transactions: down });
    expect(again.findings.filter((x) => x.type === "price_value").map((x) => x.id)).toEqual([]);
  });

  it("is unchanged by a rise every product shares", () => {
    const all = data.transactions.map((t) => (recentMonths.has(t.date.slice(0, 7)) ? { ...t, unitPrice: t.unitPrice * 1.3, amount: t.amount * 1.3 } : t));
    const again = analyze({ ...data, transactions: all });
    expect(again.findings.filter((x) => x.type === "price_value").map((x) => x.id)).toEqual(["price_value:PRD-011"]);
  });
});
