"use client";
import { useState } from "react";
import { CARD, LABEL } from "@/components/games/ui";
import { formatMoney } from "@/lib/finance";

// Fixed colour per category, so one never changes colour as others come and go. The order
// keeps neighbours apart for colour-blind readers, last to first included.
const COLORS = {
  groceries: "#F26B3A",
  rent: "#2a78d6",
  gas: "#e34948",
  utilities: "#1baf7a",
  transport: "#e87ba4",
  "eating-out": "#008300",
  shopping: "#eda100",
  misc: "#4a3aa7",
};
const colorOf = (key) => COLORS[key] || COLORS.misc;

const SIZE = 148;
const WIDTH = 24;
const R = (SIZE - WIDTH) / 2;
const AROUND = 2 * Math.PI * R;
const GAP = 2;

function share(part, whole) {
  const p = (part / whole) * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
}

// Where the money went. Point at or tap a slice or row to see it in the middle.
export default function SpendingBreakdown({ categories, total }) {
  const [active, setActive] = useState(null);
  const spent = categories.filter(c => c.spent > 0);
  const shown = spent.find(c => c.key === active);

  let start = 0;
  const slices = spent.map(c => {
    const length = (c.spent / total) * AROUND;
    const slice = { ...c, start, length };
    start += length;
    return slice;
  });

  return (
    <section className={`${CARD} p-4`}>
      <h2 className={LABEL}>Spending breakdown</h2>
      {spent.length === 0 ? (
        <p className="text-[14px] text-black/50 mt-2">Add an expense to see where the money goes.</p>
      ) : (
        <div className="flex flex-col min-[360px]:flex-row items-center gap-4 mt-4" onMouseLeave={() => setActive(null)}>
          <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
            {/* The rows beside it say the same in text */}
            <svg aria-hidden width={SIZE} height={SIZE} className="-rotate-90">
              {slices.map(c => (
                <circle
                  key={c.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={colorOf(c.key)}
                  strokeWidth={WIDTH}
                  strokeDasharray={slices.length === 1 ? undefined : `${Math.max(1, c.length - GAP)} ${AROUND}`}
                  strokeDashoffset={-c.start}
                  opacity={shown && shown.key !== c.key ? 0.3 : 1}
                  className="transition-opacity"
                  onMouseEnter={() => setActive(c.key)}
                  onClick={() => setActive(active === c.key ? null : c.key)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-7">
              <span className="text-[14px] font-bold tracking-[-0.03em] tabular-nums">{formatMoney(shown ? shown.spent : total)}</span>
              <span className="text-[11px] leading-tight text-black/50">{shown ? shown.label : "Total"}</span>
            </div>
          </div>
          <ul className="flex-1 min-w-0 w-full">
            {spent.map(c => (
              <li key={c.key} onMouseEnter={() => setActive(c.key)} className="flex items-center gap-2 py-1.5">
                <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorOf(c.key) }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] leading-tight truncate">{c.label}</span>
                  <span className="block text-[13px] leading-tight font-semibold tabular-nums">{formatMoney(c.spent)}</span>
                </span>
                <span className="text-[13px] text-black/50 tabular-nums">{share(c.spent, total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
