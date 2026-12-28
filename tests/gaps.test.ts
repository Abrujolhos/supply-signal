import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analytics/engine";
import { ingestTable } from "@/lib/ingest/ingest";
import { parseCsv } from "@/lib/ingest/read";
import { findingPacket, overviewPacket } from "@/lib/ai/evidence";
import { buildBrief } from "@/lib/report/brief";
import { checkGrounding } from "@/server/ai/grounding";
import type { Datasets } from "@/lib/types";
import { loadDemo } from "./helpers";

const { data } = loadDemo();
const bare = () => analyze({ feedback: data.feedback.map((f) => ({ ...f, location: "", region: "" })), transactions: [], products: [], suppliers: [] });
const everything = (x: unknown) => JSON.stringify(x);

describe("what is not in the data is said, never assumed", () => {
  it("lists each gap with what it prevents and what is done instead", () => {
    const ids = bare().gaps.map((g) => g.id);
    expect(ids).toEqual(expect.arrayContaining(["purchases", "locations", "suppliers", "catalogue"]));
    for (const g of bare().gaps) expect([g.missing, g.effect, g.instead].every(Boolean)).toBe(true);
  });
  it("reports no such gaps on the complete demonstration data", () => {
    expect(analyze(data).gaps.map((g) => g.id)).toEqual([]);
  });
  it("gives the model the gaps and no invented spend, sites or suppliers", () => {
    const analysis = bare();
    const overview = everything({ ...overviewPacket(analysis), data_not_provided: [] });
    expect(overviewPacket(analysis).data_not_provided.length).toBeGreaterThan(0);
    expect(overview).not.toMatch(/spend|€|"purchase lines"|suppliers_by/i);
    const finding = analysis.findings.find((f) => f.type !== "data_quality")!;
    const packet = findingPacket(finding, analysis);
    expect(packet.data_not_provided.length).toBeGreaterThan(0);
    expect(everything({ ...packet, data_not_provided: [], sample_comments: [] })).not.toMatch(/€|spend|site teams|procurement commitments|linked supplier/i);
  });
  it("says so in the brief and prints no money", () => {
    const report = everything(buildBrief(bare(), {}, false));
    expect(report).toContain("not in the data");
    expect(report).not.toContain("€");
  });
});

describe("currency", () => {
  const load = (head: string, row: string) => ingestTable(parseCsv(`${head}\n${row}`, "p.csv"), "transactions").records as Datasets["transactions"];
  const fact = (tx: Datasets["transactions"]) => everything(analyze({ ...data, transactions: tx, products: data.products.map((p) => ({ ...p, currency: "" })) }).findings);
  it("comes from the file, and no symbol is shown when the file does not say", () => {
    const plain = load("date,product_id,quantity,total_amount", "2026-01-05,P1,2,10");
    expect(plain[0].currency).toBe("");
    expect(load("date,product_id,quantity,total_amount,currency", "2026-01-05,P1,2,10,GBP")[0].currency).toBe("£");
    expect(load("date,product_id,quantity,total_usd", "2026-01-05,P1,2,10")[0].currency).toBe("$");
    expect(load("date,product_id,quantity,total_amount", "2026-01-05,P1,2,$10")[0].currency).toBe("$");
    expect(fact(data.transactions.map((t) => ({ ...t, currency: "" })))).not.toContain("€");
  });
});

describe("the model may still think", () => {
  it("is not held to the computed figures in assumptions and outlook, but is in the summary", () => {
    const answer = { summary: "Negative share is 65%.", hypotheses: ["A change of packer about 4000 units ago may explain it."], assumptions: ["Assume 30% of buyers reorder."], outlook: "It could reach 80% by summer." };
    expect(checkGrounding(answer, { a: "65%" })).toEqual([]);
    expect(checkGrounding({ ...answer, summary: "Negative share is 93%." }, { a: "65%" })).toHaveLength(1);
  });
});
