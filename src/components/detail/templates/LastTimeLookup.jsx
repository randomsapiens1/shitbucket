"use client";
import { useState, useMemo } from "react";
import { dateKey, getLastSessionForPattern, compareToLastSession, MOVEMENT_PATTERNS } from "@/lib/workoutLog";

const ORANGE = "#F26B3A";

function setText(s) {
  return s.weight ? `${s.weight} × ${s.reps}` : `${s.reps} reps`;
}

const DIRECTION = {
  up: { label: "Up", style: { background: ORANGE, color: "#fff" } },
  down: { label: "Down", style: { background: "#E4E4E4", color: "rgba(0,0,0,0.55)" } },
  same: { label: "Same", style: { background: "#111", color: "#fff" } },
};

// Pick a movement pattern to see the last session that trained it, next to today's sets
export default function LastTimeLookup({ log }) {
  const [pattern, setPattern] = useState(null);
  const todayKey = useMemo(() => dateKey(new Date()), []);

  const result = useMemo(() => (pattern ? getLastSessionForPattern(log, pattern, todayKey) : null), [log, pattern, todayKey]);
  const comparison = useMemo(() => (result ? compareToLastSession(result.entries, log[todayKey] || []) : []), [result, log, todayKey]);

  const label = result
    ? new Date(`${result.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })
    : null;

  return (
    <div className="mt-8">
      <p className="text-[20px] font-bold tracking-[-0.02em] text-[#111] mb-1">Last time</p>
      <p className="text-[13px] text-black/45 mb-3">When you last trained a movement, and how today compares.</p>

      <div className="flex flex-wrap gap-2 mb-3">
        {MOVEMENT_PATTERNS.map(g => {
          const on = pattern === g;
          return (
            <button
              key={g}
              onClick={() => setPattern(p => (p === g ? null : g))}
              className="h-10 px-4 rounded-full text-[14px] font-medium capitalize transition-colors"
              style={on ? { background: "#111", color: "#fff" } : { background: "#F5F5F5", color: "#111" }}
            >
              {g}
            </button>
          );
        })}
      </div>

      {pattern && !result && (
        <div className="bg-[#F5F5F5] rounded-[22px] p-5">
          <p className="text-[15px] text-black/45">Nothing logged as <span className="capitalize">{pattern}</span> yet.</p>
        </div>
      )}

      {result && (
        <div className="bg-[#F5F5F5] rounded-[22px] px-4 pt-4 pb-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45 mb-1">{label}</p>
          {comparison.map((c, i) => {
            const dir = c.direction ? DIRECTION[c.direction] : null;
            return (
              <div key={i} className={`py-3 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[16px] font-semibold capitalize truncate">{c.exercise}</p>
                  {dir && <span className="h-6 px-2.5 rounded-full text-[12px] font-semibold flex items-center shrink-0" style={dir.style}>{dir.label}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[14px] tabular-nums">
                  <span className="text-black/50">{setText(c.last)}</span>
                  {c.today ? (
                    <>
                      <span className="text-black/25">→</span>
                      <span className="font-semibold">{setText(c.today)}</span>
                    </>
                  ) : (
                    !c.loggedToday && <span className="text-black/35">· not logged today</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
