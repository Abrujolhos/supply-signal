import { accentRgb, BRAND as BRANDING } from "../branding";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Brief } from "./brief";

const NAVY: [number, number, number] = [17, 24, 39];
const BRAND: [number, number, number] = accentRgb();
const MUTED: [number, number, number] = [75, 85, 99];
export const DISCLAIMER = BRANDING.footer ? `${BRANDING.name} · ${BRANDING.footer}` : BRANDING.name;

/** The built-in PDF fonts only cover Latin-1; map the few characters outside it. */
const safe = (s: string) =>
  s.replace(/—|–/g, "-").replace(/€/g, "EUR ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/→/g, "->").replace(/[^\x20-\xff\n]/g, "");

export function briefToPdf(brief: Brief): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 16;
  let y = margin;

  const ensure = (need: number) => {
    if (y + need > height - 18) {
      doc.addPage();
      y = margin;
    }
  };
  const write = (text: string, size: number, color = NAVY, style: "normal" | "bold" = "normal", indent = 0) => {
    doc.setFont("helvetica", style).setFontSize(size).setTextColor(...color);
    const lines: string[] = doc.splitTextToSize(safe(text), width - margin * 2 - indent);
    for (const line of lines) {
      ensure(size * 0.5);
      doc.text(line, margin + indent, y);
      y += size * 0.46;
    }
    y += 1.5;
  };

  write(brief.title, 17, NAVY, "bold");
  write(`Generated ${brief.generated}`, 9, MUTED);
  if (brief.synthetic) write("SYNTHETIC DEMONSTRATION DATA: all products, suppliers, sites and comments are fictional.", 9.5, [145, 32, 24], "bold");

  for (const section of brief.sections) {
    y += 3;
    ensure(24);
    write(section.title, 12.5, BRAND, "bold");
    for (const p of section.paragraphs ?? []) write(p, 10);
    for (const b of section.bullets ?? []) {
      ensure(6);
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...NAVY);
      doc.text("•", margin + 1, y);
      write(b, 10, NAVY, "normal", 5);
    }
    if (section.table) {
      ensure(20);
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        head: [section.table.head.map(safe)],
        body: section.table.rows.map((r) => r.map(safe)),
        styles: { fontSize: 8.5, cellPadding: 1.8, textColor: NAVY, lineColor: [226, 228, 236] },
        headStyles: { fillColor: BRAND, textColor: [255, 255, 255] },
        alternateRowStyles: { fillColor: [246, 247, 249] },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
    doc.text(safe(DISCLAIMER), margin, height - 8);
    doc.text(`${i} / ${pages}`, width - margin, height - 8, { align: "right" });
  }
  return doc;
}
