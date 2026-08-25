"use client";
import { useState, useMemo } from "react";
import Section from "@/components/ui/Section";
import { dateKey, getLastSessionForPattern, compareToLastSession, MOVEMENT_PATTERNS } from "@/lib/workoutLog";

export default function LastTimeLookup({ log }) {
  const [pattern, setPattern] = useState(null);
  const todayKey = useMemo(() => dateKey(new Date()), []);

  const result = useMemo(() => (pattern ? getLastSessionForPattern(log, pattern, todayKey) : null), [log, pattern, todayKey]);
  const comparison = useMemo(() => (result ? compareToLastSession(result.entries, log[todayKey] || []) : []), [result, log, todayKey]);

  const label = result
    ? new Date(`${result.date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })
    : null;

  return (
    <Section label="last time">
      <div className="flex flex-wrap gap-1.5 mb-3">
        {MOVEMENT_PATTERNS.map(g => (
          <button
            key={g}
            onClick={() => setPattern(p => (p === g ? null : g))}
            className={`px-2.5 py-1 rounded-lg text-[9px] font-extrabold uppercase border-2 border-black transition-all ${
              pattern === g ? "bg-[#FF6A00] text-white" : "bg-white text-black"
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {!pattern ? (
        <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30 py-1">
          pick a movement pattern to see when you last trained it.
        </p>
      ) : !result ? (
        <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30 py-1">
          nothing logged as {pattern} yet.
        </p>
      ) : (
        <>
          <p className="text-[calc((10/12)*var(--base-font-size))] font-extrabold uppercase tracking-[0.12em] text-black/40 mb-2">
            {label}
          </p>
          <div className="flex flex-col gap-2">
            {comparison.map((c, i) => (
              <div key={i} className="bg-[#FFF8EE] border border-black/20 rounded-xl px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-black text-[calc((13/12)*var(--base-font-size))] capitalize truncate">
                    {c.exercise}
                  </p>
                  {c.direction && (
                    <span
                      className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md shrink-0 ${
                        c.direction === "up"
                          ? "bg-[#FF6A00] text-white"
                          : c.direction === "down"
                          ? "bg-black/10 text-black/50"
                          : "bg-black text-white"
                      }`}
                    >
                      {c.direction}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[calc((10/12)*var(--base-font-size))] font-bold text-black/50">
                  <span>{c.last.weight ? `${c.last.weight}kg × ${c.last.reps}` : `${c.last.reps} reps`}</span>
                  {c.today && (
                    <>
                      <span className="text-black/20">→</span>
                      <span className="text-black">
                        {c.today.weight ? `${c.today.weight}kg × ${c.today.reps}` : `${c.today.reps} reps`}
                      </span>
                    </>
                  )}
                  {!c.loggedToday && <span className="text-black/30">· not logged today yet</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Section>
  );
}
