import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { project } from "@/lib/analytics/forecast";
import { COST_MAX, DEFAULT_IMPACT, impactFindings, impactOf, readInput } from "@/lib/analytics/impact";
import { monthOf, sum } from "@/lib/analytics/stats";
import { loadDemo } from "./helpers";

const { data, analysis } = loadDemo();
const find = (id: string) => analysis.findings.find((f) => f.id === id)!;
const lasagne = find("quality_signal:PRD-001");
const wrap = find("price_value:PRD-011");
const oat = find("availability_substitution:PRD-026");
const set = { ...DEFAULT_IMPACT, loss: 0.3, costAct: 500, costInvestigate: 200, switching: 1000 };
const decision = (i: ReturnType<typeof impactOf>, key: string) => i.decisions.find((d) => d.key === key)!;
const sumOf = (xs: number[], ys: number[]) => sum(xs.map((x, t) => x - ys[t]));

describe("financial impact: facts", () => {
  it("lists open findings that are not about data quality", () => {
    const open = impactFindings(analysis, { [lasagne.id]: { status: "dismissed", note: "", updatedAt: "" } });
    expect(open.some((f) => f.type === "data_quality")).toBe(false);
    expect(open.some((f) => f.id === lasagne.id)).toBe(false);
    expect(open.length).toBe(analysis.findings.filter((f) => f.type !== "data_quality").length - 1);
  });

  it("takes monthly spend and quantity from the purchase records of the recent months", () => {
    const i = impactOf(lasagne, analysis, set);
    const recent = new Set(analysis.months.slice(-3));
    const tx = analysis.transactions.filter((t) => t.productMatch.targetId === "PRD-001" && recent.has(monthOf(t.date)));
    expect(i.facts.spendPerMonth).toBeCloseTo(sum(tx.map((t) => t.amount)) / 3, 6);
    expect(i.facts.quantityPerMonth).toBeCloseTo(sum(tx.map((t) => t.quantity)) / 3, 6);
    expect(i.spend.source).toBe("purchases");
  });

  it("uses the probability that matches the finding's confidence", () => {
    expect(impactOf(lasagne, analysis).probability).toBe(DEFAULT_IMPACT.probability[lasagne.confidence]);
  });
});

describe("financial impact: decisions", () => {
  it("shows no amount without a loss factor, and names what is missing", () => {
    const act = decision(impactOf(lasagne, analysis), "act");
    expect(act.net.value).toBeNull();
    expect(act.net.missing).toEqual(expect.arrayContaining(["loss factor", "cost of acting"]));
    expect(act.parts[0].figure.formula).toMatch(/^P 0\.\d\d × Σ monthly excess shares \(do nothing − act now\)/);
  });

  it("computes act now, investigate first, defer and dismiss from the scenario series", () => {
    const i = impactOf(lasagne, analysis, set);
    const P = set.probability[lasagne.confidence];
    const S = i.facts.spendPerMonth!;
    const base = { horizon: set.horizon, actionLag: set.actionLag, recovery: set.recovery };
    const defer = project(lasagne, analysis, { ...base, lateDelay: set.monthsDefer })!;
    const inv = project(lasagne, analysis, { ...base, lateDelay: set.monthsInvestigate })!;
    expect(decision(i, "act").net.value).toBeCloseTo(P * sumOf(defer.rate.nothing, defer.rate.early) * S * 0.3 - 500, 6);
    expect(decision(i, "investigate").net.value).toBeCloseTo(P * sumOf(inv.rate.nothing, inv.rate.late) * S * 0.3 - 200 - P * 500, 6);
    expect(decision(i, "defer").net.value).toBeCloseTo(P * sumOf(defer.rate.nothing, defer.rate.late) * S * 0.3 - 500, 6);
    const dismiss = decision(i, "dismiss");
    expect(dismiss.net.value).toBe(0);
    expect(dismiss.leftInPlace!.value).toBeCloseTo(P * sum(defer.rate.nothing.map((r) => r - defer.target)) * S * 0.3, 6);
    // acting earlier avoids more
    expect(decision(i, "act").parts[0].figure.value!).toBeGreaterThan(decision(i, "defer").parts[0].figure.value!);
  });

  it("adds the price paid above the category's change over the remaining months", () => {
    const i = impactOf(wrap, analysis, set);
    const monthly = (wrap.price!.abovePerUnit * wrap.price!.recentQuantity) / 3;
    expect(i.facts.priceAbovePerMonth).toBeCloseTo(monthly, 6);
    const act = decision(i, "act");
    const price = act.parts.find((p) => p.label === "Price excess avoided")!.figure;
    expect(price.value).toBeCloseTo(monthly * (set.horizon - set.actionLag), 6);
    const defer = decision(i, "defer").parts.find((p) => p.label === "Price excess avoided")!.figure;
    expect(defer.value).toBeCloseTo(monthly * Math.max(0, set.horizon - set.monthsDefer - set.actionLag), 6);
    expect(act.net.value).toBeCloseTo(act.parts[0].figure.value! + price.value! - 500, 6);
  });

  it("weighs the price excess avoided by investigating first with P", () => {
    const i = impactOf(wrap, analysis, set);
    const P = set.probability[wrap.confidence];
    const monthly = i.facts.priceAbovePerMonth!;
    const price = decision(i, "investigate").parts.find((p) => p.label === "Price excess avoided")!.figure;
    expect(price.value).toBeCloseTo(P * monthly * Math.max(0, set.horizon - set.monthsInvestigate - set.actionLag), 6);
    expect(price.formula).toMatch(/^P 0\.\d\d × /);
  });

  it("dismiss leaves the price excess in place over the horizon, as a separate part", () => {
    const i = impactOf(wrap, analysis, set);
    const d = decision(i, "dismiss");
    const loss = d.parts.find((p) => p.label === "Expected loss left in place")!.figure;
    const price = d.parts.find((p) => p.label === "Price excess left in place")!.figure;
    expect(price.value).toBeCloseTo(i.facts.priceAbovePerMonth! * set.horizon, 6);
    expect(d.leftInPlace!.value).toBeCloseTo(loss.value! + price.value!, 6);
    expect(d.net.value).toBe(0);
    // a finding that is not about price has no price part
    expect(decision(impactOf(lasagne, analysis, set), "dismiss").parts.map((p) => p.label)).toEqual(["Expected loss left in place"]);
  });

  it("shows other products' prices as facts only, never as a recommendation, when the finding vetted none", () => {
    expect(lasagne.alternatives ?? []).toEqual([]);
    const i = impactOf(lasagne, analysis, set);
    expect(i.facts.alternative).toBeNull();
    const sw = decision(i, "switch");
    expect(sw.net.value).toBeNull();
    expect(sw.parts[0].figure.value).toBeNull();
    expect(sw.payback!.value).toBeNull();
    expect(sw.parts[0].figure.formula).toBe("Price difference only; not like-for-like, fit and quality not assessed");
    // listed by name, not by price
    const names = i.facts.unvetted.map((a) => a.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("prices a switch only against an alternative the finding vetted, with purchases", () => {
    const i = impactOf(oat, analysis, set);
    const alt = i.facts.alternative!;
    expect(alt).not.toBeNull();
    expect(oat.alternatives!.map((a) => a.productId)).toContain(alt.productId);
    expect(analysis.transactions.some((t) => t.productMatch.targetId === alt.productId)).toBe(true);
    const sw = decision(i, "switch");
    const saving = (i.facts.unitPrice! - alt.unitPrice) * i.facts.quantityPerMonth! * set.horizon;
    expect(sw.parts[0].figure.value).toBeCloseTo(saving, 6);
    expect(sw.net.value).toBeCloseTo(saving - 1000, 6);
    if (saving > 0) expect(sw.payback!.value).toBeCloseTo(1000 / (saving / set.horizon), 6);
    expect(decision(impactOf(oat, analysis), "switch").net.missing).toContain("switching cost");
  });

  it("never adds findings on the same product together", () => {
    const open = impactFindings(analysis, {});
    const i = impactOf(lasagne, analysis, set, null, open);
    expect(i.overlaps).toContain("procurement_exposure:PRD-001");
    expect(Object.keys(i)).not.toContain("total");
  });
});

describe("assumption fields", () => {
  it("uses a value in range, in per cent where asked", () => {
    expect(readInput("50", { max: 100, percent: true })).toEqual({ value: 0.5 });
    expect(readInput(" 1200 ", { max: COST_MAX })).toEqual({ value: 1200 });
    expect(readInput("", { max: COST_MAX, nullable: true })).toEqual({ value: null });
  });

  it("names the range of a value it does not use", () => {
    expect(readInput("150", { max: 100, percent: true })).toEqual({ error: "Not used: must be between 0 and 100" });
    expect(readInput("-1", { max: COST_MAX })).toEqual({ error: "Not used: must be between 0 and 1,000,000,000" });
    expect(readInput("2000000000", { max: COST_MAX })).toEqual({ error: "Not used: must be between 0 and 1,000,000,000" });
    expect(readInput("", { min: 1, max: 24 })).toEqual({ error: "Not used: must be between 1 and 24" });
    expect(readInput("abc", { max: 24 })).toEqual({ error: "Not used: must be between 0 and 24" });
  });

  it("caps every amount at 1e9", () => {
    expect(COST_MAX).toBe(1e9);
  });
});

describe("financial impact without purchase records", () => {
  const bare = analyze({ ...data, transactions: [] });
  const quality = bare.findings.find((f) => f.id === "quality_signal:PRD-001")!;

  it("computes no amount from the files", () => {
    const i = impactOf(quality, bare, set);
    expect(i.facts.spendPerMonth).toBeNull();
    expect(i.spend.source).toBe("none");
    expect(decision(i, "act").net.value).toBeNull();
    expect(decision(i, "act").net.missing.join(" ")).toMatch(/monthly spend/);
    expect(decision(i, "switch").net.value).toBeNull();
  });

  it("labels every figure built on a typed monthly spend as the reader's assumption", () => {
    const i = impactOf(quality, bare, set, 2000);
    expect(i.spend).toEqual({ value: 2000, source: "assumption" });
    const loss = decision(i, "act").parts[0].figure;
    expect(loss.assumed).toBe(true);
    expect(loss.formula).toMatch(/your assumption/);
    expect(decision(i, "act").net.assumed).toBe(true);
    expect(decision(i, "act").net.value).not.toBeNull();
  });
});
