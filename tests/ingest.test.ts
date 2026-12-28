import { describe, expect, it } from "vitest";
import { parseDate, parseNumber } from "@/lib/ingest/values";
import { autoMap, detectKind } from "@/lib/ingest/schema";
import { parseCsv } from "@/lib/ingest/read";
import { ingestTable } from "@/lib/ingest/ingest";

describe("value parsing", () => {
  it("reads European and English number formats", () => {
    expect(parseNumber("1.234,56")).toBe(1234.56);
    expect(parseNumber("1,234.56")).toBe(1234.56);
    expect(parseNumber("€ 12,50")).toBe(12.5);
    expect(parseNumber("1,234")).toBe(1234);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });
  it("reads ISO, day-first and Excel serial dates, rejecting impossible ones", () => {
    expect(parseDate("2026-03-05")).toBe("2026-03-05");
    expect(parseDate("05/03/2026")).toBe("2026-03-05");
    expect(parseDate("03/25/2026")).toBe("2026-03-25");
    expect(parseDate("46086")).toBe("2026-03-05");
    expect(parseDate("2026-02-31")).toBeNull();
    expect(parseDate("soon")).toBeNull();
  });
});

describe("schema detection", () => {
  it("maps common column variations without exact names", () => {
    const headers = ["Vendor ID", "Item Code", "Item Description", "Purchase Price", "Volume", "Purchase Date", "Site"];
    expect(detectKind(headers)).toBe("transactions");
    const map = autoMap(headers, "transactions");
    expect(map.supplierId.column).toBe("Vendor ID");
    expect(map.productId.column).toBe("Item Code");
    expect(map.unitPrice.column).toBe("Purchase Price");
    expect(map.quantity.column).toBe("Volume");
    expect(map.date.column).toBe("Purchase Date");
    expect(map.location.column).toBe("Site");
  });
  it("recognises the other three datasets", () => {
    expect(detectKind(["comment", "rating", "date", "sku"])).toBe("feedback");
    expect(detectKind(["sku", "item_description", "category", "supplier_code"])).toBe("products");
    expect(detectKind(["vendor_id", "vendor_name", "country"])).toBe("suppliers");
  });
});

describe("ingestion", () => {
  const csv = [
    "vendor_id,sku,transaction_date,quantity,unit_price,site",
    "SUP-1,PRD-1,2026-01-02,10,2.5,A",
    "SUP-1,PRD-1,2026-01-02,10,2.5,A",
    "SUP-1,,2026-01-03,10,2.5,A",
    "SUP-1,PRD-2,not-a-date,10,2.5,A",
    ",PRD-2,2026-01-04,4,3,A",
  ].join("\n");
  const result = ingestTable(parseCsv(csv, "t.csv"), "transactions");

  it("imports valid rows and counts duplicates separately", () => {
    expect(result.records).toHaveLength(2);
    expect(result.duplicates).toEqual([2]);
  });
  it("keeps every rejected row with a reason", () => {
    expect(result.rejected.map((r) => r.row)).toEqual([3, 4]);
    expect(result.rejected[0].reason).toMatch(/product/i);
    expect(result.rejected[1].reason).toMatch(/date/i);
  });
  it("reports missing values in imported rows", () => {
    expect(result.missing.supplierId).toBe(1);
  });
  it("refuses to import when a required column is not mapped", () => {
    const bad = ingestTable(parseCsv("foo,bar\n1,2", "x.csv"), "transactions");
    expect(bad.records).toHaveLength(0);
    expect(bad.errors.join(" ")).toMatch(/required/i);
  });
});
