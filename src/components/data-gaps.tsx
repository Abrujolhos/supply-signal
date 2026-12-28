import type { Gap } from "@/lib/analytics/gaps";
import { Panel } from "./ui";

/** Said up front, so that no figure is read as if the missing information had been used. */
export function DataGaps({ gaps }: { gaps: Gap[] }) {
  if (!gaps.length) return null;
  return (
    <Panel title="What is not in your data" hint="Nothing below is assumed or filled in. The analysis uses only what the files contain.">
      <ul className="space-y-2 text-sm">
        {gaps.map((g) => (
          <li key={g.id}>
            <span className="font-semibold">{g.missing}.</span> {g.effect} <span className="text-muted">{g.instead}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
