"use client";

const INK = "#111111";
const ORANGE = "#F26B3A";

export function compact(n) {
  if (n >= 10000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k`;
  return Math.round(n).toLocaleString();
}

// 270° gauge comparing a value with the previous period. Fills to 100% of the
// previous value (orange once you match or beat it). With nothing to compare
// against, the ring stays empty and the centre shows the raw value, with
// `emptyLabel` (or "nothing logged …") underneath.
export default function RingCard({ label, value, previous, unit, thisLabel, previousLabel, emptyLabel }) {
  const ratio = previous > 0 ? value / previous : 0;
  const pct = Math.round(ratio * 100);
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const filled = arc * Math.min(ratio, 1);

  return (
    <div className="bg-[#F5F5F5] rounded-[22px] p-4 flex flex-col">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45">{label}</p>
      <div className="relative mx-auto my-3 w-[118px] h-[118px]">
        <svg viewBox="0 0 100 100" className="w-full h-full" style={{ transform: "rotate(135deg)" }}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#E4E4E4" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${arc} ${circumference}`} />
          {filled > 0 && (
            <circle cx="50" cy="50" r={r} fill="none" stroke={ratio >= 1 ? ORANGE : INK} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${filled} ${circumference}`} style={{ transition: "stroke-dasharray 0.9s var(--ease-calm), stroke 0.6s var(--ease-calm)" }} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[24px] font-bold tracking-[-0.04em] tabular-nums">{previous > 0 ? `${pct}%` : compact(value)}</span>
          <span className="text-[10px] text-black/45 -mt-0.5">{previous > 0 ? `of ${previousLabel}` : unit}</span>
        </div>
      </div>
      {previous > 0 ? (
        <>
          <p className="text-center text-[15px] leading-tight mt-auto">
            <span style={{ color: ORANGE }}>{compact(value)}</span>
            <span className="text-black/70"> / {compact(previous)}</span>
          </p>
          <p className="text-center text-[12px] text-black/50">{unit} {thisLabel}</p>
        </>
      ) : (
        <p className="text-center text-[12px] leading-snug text-black/50 mt-auto">{emptyLabel || <>nothing logged<br />{previousLabel}</>}</p>
      )}
    </div>
  );
}
