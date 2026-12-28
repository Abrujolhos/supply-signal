import { describe, expect, it } from "vitest";
import { autoMap } from "@/lib/ingest/schema";

const columns = (headers: string[], kind: "feedback" | "products") => Object.fromEntries(Object.entries(autoMap(headers, kind)).map(([k, v]) => [k, v.column]));

describe("Portuguese headings written with 'de' and 'do'", () => {
  it("links feedback to products", () => {
    expect(columns(["ID", "Data", "Código do artigo", "Artigo", "Classificação", "Comentário", "Canal"], "feedback")).toMatchObject({ productId: "Código do artigo", date: "Data", comment: "Comentário", channel: "Canal" });
  });
  it("reads the catalogue", () => {
    expect(columns(["Código do artigo", "Nome do artigo", "Código do fornecedor", "Preço", "Estado"], "products")).toMatchObject({ id: "Código do artigo", name: "Nome do artigo", supplierId: "Código do fornecedor", listPrice: "Preço", status: "Estado" });
  });
});
