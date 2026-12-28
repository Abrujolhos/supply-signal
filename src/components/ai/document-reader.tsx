"use client";

import { useState } from "react";
import type { AiResult, Extraction } from "@/lib/ai/contracts";
import type { NoTableError, RawTable } from "@/lib/ingest/read";
import { Button } from "../ui";
import { api, STATUS_CHANGED, useAiStatus } from "./client";

const CHUNK = 7000;
const MAX_CHUNKS = 8;

/** Cuts at line breaks, so a comment is not split in two. */
function chunks(text: string) {
  const out: string[] = [""];
  for (const line of text.split("\n")) {
    if (out[out.length - 1].length + line.length > CHUNK && out[out.length - 1]) out.push("");
    out[out.length - 1] += `${line.slice(0, CHUNK)}\n`;
  }
  return out;
}

/** A document written as text: a model copies the comments out of it, after the reader says so. */
export function DocumentReader({ document: doc, onRead }: { document: NoTableError; onRead: (table: RawTable) => void }) {
  const { status } = useAiStatus();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const available = status && status.chain.some((s) => s.enabled && status.providers[s.provider] !== "missing");

  async function read() {
    setBusy(true);
    try {
      await api("/api/ai/settings", { allowRealData: true });
      window.dispatchEvent(new Event(STATUS_CHANGED));
      const parts = chunks(doc.text);
      const records: Extraction["records"] = [];
      let unread = 0;
      let dropped = 0;
      let why = "";
      for (const [i, text] of parts.slice(0, MAX_CHUNKS).entries()) {
        setMessage(parts.length > 1 ? `Reading part ${i + 1} of ${Math.min(parts.length, MAX_CHUNKS)}` : "Reading");
        const result = await api<AiResult<Extraction>>("/api/ai/run", { task: "extract", packet: { text }, synthetic: false });
        records.push(...result.data.records);
        dropped += result.data.dropped ?? 0;
        if (result.source === "rules") {
          unread++;
          why = result.attempts.map((a) => `${a.model}: ${a.detail}`).join("; ").slice(0, 300);
        }
      }
      if (!records.length)
        return setMessage(unread ? `No model could read the document. ${why}` : "No dated comment about a product could be read. The analysis needs a date, a product and what was said.");
      onRead({
        fileName: doc.fileName,
        headers: ["date", "product", "comment", "rating", "location"],
        rows: records.map((r) => ({ ...r, rating: r.rating === null ? "" : String(r.rating) })),
        warnings: [
          "Read from running text by a model. Comments, products and dates were checked to be in the document, and a site or rating it does not give was left empty; some comments may still be missing.",
          ...(unread ? [`${unread} of ${Math.min(parts.length, MAX_CHUNKS)} parts of the document could not be read.`] : []),
          ...(dropped ? [`${dropped} records were left out because their words or date are not in the document.`] : []),
          ...(parts.length > MAX_CHUNKS ? ["The document is long: only its first part was read."] : []),
        ],
      });
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-warn-soft px-4 py-3 text-sm">
      <span className="min-w-0 flex-1">
        <strong>{doc.fileName}</strong> has no table. {available ? "A model can copy the comments out of its text. The whole text is sent to the configured model, and AI analysis stays on for these files; free providers may keep what they receive." : "Reading running text needs a model: add one in AI & Integrations, or upload a table."}
        <span role="status" className="block">
          {message}
        </span>
      </span>
      {available && (
        <Button disabled={busy} onClick={() => void read()}>
          Read it with AI
        </Button>
      )}
    </div>
  );
}
