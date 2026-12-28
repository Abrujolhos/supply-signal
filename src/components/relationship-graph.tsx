"use client";

import { moneyShort } from "@/lib/analytics/stats";
import { useState } from "react";
import { Empty } from "./ui";

export interface GraphProduct {
  id: string;
  name: string;
  feedback: number;
  negativeShare: number;
  spend: number;
}

export interface GraphSupplier {
  id: string;
  name: string;
}

const W = 860;
const ROW = 40;

/**
 * Supplier → product → consumer feedback. Ribbon width is spend; the red part of
 * each feedback bar is the negative share. Selecting a product updates the page.
 */
export function RelationshipGraph({
  supplier,
  products,
  selected,
  onSelect,
}: {
  supplier: GraphSupplier;
  products: GraphProduct[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [hover, setHover] = useState("");
  if (!products.length) return <Empty title="No catalogue products are linked to this supplier" />;
  const height = Math.max(products.length * ROW + 30, 120);
  const maxSpend = Math.max(...products.map((p) => p.spend), 1);
  // without purchase records there is no spend to draw or to name
  const bought = products.some((p) => p.spend > 0);
  const maxFeedback = Math.max(...products.map((p) => p.feedback), 1);
  const midY = height / 2 + 10;
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${height}`} className="min-w-[42rem]" role="group" aria-label={`Relationships for ${supplier.name}`}>
        <g fontSize="12" fill="#4b5563" fontWeight="600">
          <text x="0" y="12">Supplier</text>
          <text x="300" y="12">{bought ? "Product · purchase spend" : "Product"}</text>
          <text x="640" y="12">Consumer feedback · negative share</text>
        </g>
        <rect x="0" y={midY - 24} width="170" height="48" rx="4" fill="var(--color-rail)" />
        <text x="85" y={midY + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="#fff">
          {supplier.name}
        </text>
        {/* ribbons sit underneath and never intercept the pointer */}
        <g pointerEvents="none" fill="none" stroke="var(--color-brand)">
          {products.map((p, i) => {
            const y = 30 + i * ROW + ROW / 2;
            return (
              <path
                key={p.id}
                d={`M170 ${midY} C 235 ${midY}, 225 ${y}, 290 ${y}`}
                strokeOpacity={hover === p.id || selected === p.id ? 0.7 : 0.25}
                strokeWidth={bought ? 2 + (p.spend / maxSpend) * 14 : 3}
              />
            );
          })}
        </g>
        {products.map((p, i) => {
          const y = 30 + i * ROW + ROW / 2;
          const active = hover === p.id || selected === p.id;
          const dim = (hover || selected) && !active;
          const bar = (p.feedback / maxFeedback) * 140;
          return (
            <g
              key={p.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected === p.id}
              onMouseDown={(e) => e.preventDefault()} // keeps the focus ring for keyboard users only
              aria-label={`${p.name}: ${bought ? `${moneyShort(p.spend)} spend, ` : ""}${p.feedback} feedback records, ${Math.round(p.negativeShare * 100)}% negative`}
              className="cursor-pointer outline-offset-2"
              opacity={dim ? 0.4 : 1}
              onMouseEnter={() => setHover(p.id)}
              onMouseLeave={() => setHover("")}
              onClick={() => onSelect(selected === p.id ? "" : p.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(selected === p.id ? "" : p.id))}
            >
              <title>{`${p.name}\n${bought ? `Spend ${moneyShort(p.spend)}\n` : ""}${p.feedback} feedback records, ${Math.round(p.negativeShare * 100)}% negative`}</title>
              <rect x="290" y={y - ROW / 2} width={W - 290} height={ROW} fill="transparent" />
              <rect x="290" y={y - 15} width="270" height="30" rx="3" fill={active ? "var(--color-brand-soft)" : "#fff"} stroke={active ? "var(--color-brand)" : "#dde0e5"} />
              {/* HTML so that a long name ends in an ellipsis inside its box; the full name is in <title> */}
              <foreignObject x="300" y={y - 9} width={bought ? 190 : 250} height="18">
                <div data-testid="graph-product" className="truncate text-[12px] leading-[18px] text-[#1f2937]">{p.name}</div>
              </foreignObject>
              {bought && <text x="550" y={y + 4} fontSize="12" fill="#4b5563" textAnchor="end">{moneyShort(p.spend)}</text>}
              <path d={`M560 ${y} L 640 ${y}`} stroke="#b8bec8" strokeDasharray={p.feedback ? undefined : "3 4"} strokeWidth="1.5" />
              <rect x="640" y={y - 7} width={bar} height="14" rx="2" fill="#b8bec8" />
              <rect x="640" y={y - 7} width={bar * p.negativeShare} height="14" rx="2" fill="#b42318" />
              <text x={648 + bar} y={y + 4} fontSize="12" fill="#1f2937">
                {p.feedback ? `${Math.round(p.negativeShare * 100)}% of ${p.feedback}` : "none"}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
