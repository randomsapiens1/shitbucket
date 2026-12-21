"use client";
import { useEffect, useState } from "react";
import { togglePeriodStart, togglePeriodEnd, getOpenPeriod } from "@/lib/workoutLog";
import {
  PHASE_STYLES, diffDays, getPeriodOn, getDayLog, setDayLog, daySymptoms,
  FLOW_OPTIONS, SYMPTOM_OPTIONS, MOOD_OPTIONS, ENERGY_OPTIONS,
} from "@/lib/cycle";

const INK = "#111111";
const ROSE = PHASE_STYLES.period.color;
const LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45";

function longDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
}

function Drops({ count, color }) {
  if (count === 0) return <span className="w-2 h-2 rounded-full" style={{ background: color }} />;
  return (
    <span className="flex items-end gap-0.5">
      {Array.from({ length: count }).map((_, i) => (
        <svg key={i} width="11" height="14" viewBox="0 0 12 16" fill={color}>
          <path d="M6 0C6 0 0 7 0 10.5A6 6 0 0 0 12 10.5C12 7 6 0 6 0Z" />
        </svg>
      ))}
    </span>
  );
}

function Pills({ options, value, onChange, multi }) {
  const isOn = (k) => (multi ? value.includes(k) : value === k);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => {
        const on = isOn(o.key);
        return (
          <button
            key={o.key}
            onClick={() => onChange(multi ? (on ? value.filter(v => v !== o.key) : [...value, o.key]) : on ? null : o.key)}
            className="h-11 px-4 rounded-full text-[15px] font-medium transition-colors"
            style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Section({ title, hint, children }) {
  return (
    <div className="mb-7">
      <div className="flex items-baseline justify-between mb-3">
        <p className={LABEL}>{title}</p>
        {hint && <p className="text-[12px] text-black/40">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

// Full-screen daily check-in: period start/end, flow, symptoms, mood, energy and a note.
// Everything is drafted locally and written in one update on save.
export default function CheckInSheet({ open, dateKey, today, cycle, presetStart, onSave, onClose }) {
  const periodHere = dateKey ? getPeriodOn(cycle, dateKey, today) : null;
  const openPeriod = getOpenPeriod(cycle);
  const canStart = !periodHere && !openPeriod;
  const periodDay = periodHere ? diffDays(dateKey, periodHere.start) + 1 : 0;
  const endedHere = !!periodHere && periodHere.end === dateKey;
  const canEnd = !!periodHere && (!periodHere.end || endedHere);

  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [flow, setFlow] = useState(null);
  const [symptoms, setSymptoms] = useState([]);
  const [mood, setMood] = useState(null);
  const [energy, setEnergy] = useState(null);
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!open || !dateKey) return;
    const log = getDayLog(cycle, dateKey) || {};
    setStarted(!!presetStart);
    setEnded(endedHere);
    setFlow(log.flow || null);
    setSymptoms(daySymptoms(log));
    setMood(log.mood || null);
    setEnergy(log.energy || null);
    setNote(log.note || "");
    setConfirmRemove(false);
    // Only re-seed when the page opens, not on every cycle change while open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dateKey]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const inPeriod = !!periodHere || started;
  const isToday = dateKey === today;
  const dayWord = isToday ? "today" : "this day";

  function save() {
    onSave(c => {
      let next = c;
      if (canStart && started) next = togglePeriodStart(next, dateKey);
      if (canEnd && ended !== endedHere) next = togglePeriodEnd(next, dateKey);
      const log = {
        flow: inPeriod ? flow : null,
        symptoms,
        cramps: symptoms.includes("cramps"),
        mood,
        energy,
        note: note.trim() || null,
      };
      return setDayLog(next, dateKey, log);
    });
    onClose();
  }

  function removePeriod() {
    onSave(c => togglePeriodStart(c, periodHere.start));
    onClose();
  }

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      {/* Dims the page behind the panel on tablet and up; tap to close */}
      <div onClick={onClose} className={`sb-sheet-backdrop ${open ? "is-open" : ""}`} />
      <div
        className={`sb-sheet bg-white flex flex-col ${open ? "is-open" : ""}`}
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="w-full max-w-xl mx-auto flex-1 flex flex-col min-h-0">
          <div className="flex items-start justify-between px-5 pt-4 pb-5">
            <div>
              <h2 className="text-[26px] font-bold tracking-[-0.03em] text-[#111]">Check-in</h2>
              <p className="text-[14px] text-black/50 mt-0.5">{dateKey ? longDate(dateKey) : ""}</p>
            </div>
            <button onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 14 14" stroke={INK} strokeWidth="1.8" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-6 text-[#111]">
            {/* Period status */}
            {periodHere ? (
              <div className="rounded-[22px] p-4 mb-7" style={{ background: "#FCEAF0" }}>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: ROSE }}>On your period</p>
                <p className="text-[22px] font-bold tracking-[-0.03em] mt-1">Day {periodDay}</p>
                {canEnd && (
                  <button
                    onClick={() => setEnded(v => !v)}
                    className="mt-3 w-full h-12 rounded-[16px] flex items-center justify-between px-4 bg-white text-[15px] font-medium"
                  >
                    <span>My period ended {dayWord}</span>
                    <span className="w-6 h-6 rounded-full flex items-center justify-center" style={ended ? { background: ROSE } : { border: "1.5px solid rgba(0,0,0,0.2)" }}>
                      {ended && <svg width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 5l3.5 3.5L11 1.5" /></svg>}
                    </span>
                  </button>
                )}
              </div>
            ) : canStart ? (
              <Section title="Period">
                <div className="flex gap-2">
                  {[[true, `Started ${dayWord}`], [false, "Not on my period"]].map(([v, label]) => (
                    <button
                      key={String(v)}
                      onClick={() => setStarted(v)}
                      className="flex-1 h-12 rounded-[16px] text-[15px] font-medium"
                      style={started === v ? { background: v ? ROSE : INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </Section>
            ) : null}

            {inPeriod && (
              <Section title="Flow">
                <div className="grid grid-cols-4 gap-2">
                  {FLOW_OPTIONS.map(o => {
                    const on = flow === o.key;
                    return (
                      <button
                        key={o.key}
                        onClick={() => setFlow(on ? null : o.key)}
                        className="h-[76px] rounded-[18px] flex flex-col items-center justify-center gap-2 transition-colors"
                        style={on ? { background: ROSE, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                      >
                        <span className="h-4 flex items-center"><Drops count={o.drops} color={on ? "#fff" : ROSE} /></span>
                        <span className="text-[13px] font-medium">{o.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}

            <Section title="Symptoms" hint={symptoms.length ? `${symptoms.length} selected` : "Tap all that apply"}>
              <Pills options={SYMPTOM_OPTIONS} value={symptoms} onChange={setSymptoms} multi />
            </Section>

            <Section title="Mood">
              <Pills options={MOOD_OPTIONS} value={mood} onChange={setMood} />
            </Section>

            <Section title="Energy">
              <div className="grid grid-cols-3 gap-2">
                {ENERGY_OPTIONS.map((o, i) => {
                  const on = energy === o.key;
                  return (
                    <button
                      key={o.key}
                      onClick={() => setEnergy(on ? null : o.key)}
                      className="h-14 rounded-[16px] flex items-center justify-center gap-2 text-[15px] font-medium"
                      style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                    >
                      <span className="flex items-end gap-[2px]">
                        {[0, 1, 2].map(b => (
                          <span key={b} className="w-[3px] rounded-full" style={{ height: 5 + b * 3, background: b <= i ? (on ? "#fff" : INK) : on ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.15)" }} />
                        ))}
                      </span>
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </Section>

            <Section title="Note">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Anything else worth remembering"
                className="w-full rounded-[18px] bg-[#F5F5F5] px-4 py-3 text-[15px] outline-none resize-none placeholder:text-black/35"
              />
            </Section>

            {periodHere && periodHere.start === dateKey && (
              confirmRemove ? (
                <div className="flex gap-2">
                  <button onClick={() => setConfirmRemove(false)} className="flex-1 h-12 rounded-[16px] bg-[#F5F5F5] text-[15px] font-semibold">Keep it</button>
                  <button onClick={removePeriod} className="flex-1 h-12 rounded-[16px] text-white text-[15px] font-semibold" style={{ background: ROSE }}>Remove period</button>
                </div>
              ) : (
                <button onClick={() => setConfirmRemove(true)} className="w-full h-10 text-[13px] font-medium text-black/45">
                  Logged by mistake? Remove this period
                </button>
              )
            )}
          </div>

          <div className="px-5 pt-3 pb-4 border-t border-black/[0.06]">
            <button onClick={save} className="w-full h-14 rounded-[20px] bg-[#111] text-white text-[16px] font-semibold active:opacity-90">
              Save check-in
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
