"use client";

import { useEffect, useState } from "react";
import { Empty, Panel, Table } from "../ui";
import { api } from "./client";

interface Entry {
  at: string;
  task: string;
  model: string;
  source: string;
  ms: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  attempts: { outcome: string }[];
}

/** AI quality and cost, from the local server's log. */
export function AiUsage() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => {
    api<{ entries: Entry[] }>("/api/ai/usage").then((r) => setEntries(r.entries), () => setEntries([]));
  }, []);
  if (!entries) return null;
  const sum = (f: (e: Entry) => number) => entries.reduce((a, e) => a + f(e), 0);
  const failures = (e: Entry) => e.attempts.filter((a) => a.outcome !== "ok" && a.outcome !== "skipped").length;
  const models = [...new Set(entries.map((e) => e.model))];

  return (
    <Panel title="AI calls" hint={`Last ${entries.length} requests on this computer. Cost uses published list prices and is an estimate.`}>
      {entries.length === 0 ? (
        <Empty title="No AI request yet" />
      ) : (
        <>
          <p className="tabular mb-3 text-sm">
            {entries.length} requests · {sum((e) => (e.source === "model" ? 1 : 0))} answered by a model · {sum(failures)} failed attempts · {sum((e) => e.tokensIn + e.tokensOut).toLocaleString("en-GB")} tokens ·
            estimated ${sum((e) => e.costUsd).toFixed(4)}
          </p>
          <Table caption="AI calls by model" head={["Answered by", "Requests", "Average time", "Failed attempts before", "Estimated cost"]}>
            {models.map((model) => {
              const list = entries.filter((e) => e.model === model);
              return (
                <tr key={model}>
                  <td>{model}</td>
                  <td className="tabular">{list.length}</td>
                  <td className="tabular">{(list.reduce((a, e) => a + e.ms, 0) / list.length / 1000).toFixed(1)} s</td>
                  <td className="tabular">{list.reduce((a, e) => a + failures(e), 0)}</td>
                  <td className="tabular">${list.reduce((a, e) => a + e.costUsd, 0).toFixed(4)}</td>
                </tr>
              );
            })}
          </Table>
        </>
      )}
    </Panel>
  );
}
