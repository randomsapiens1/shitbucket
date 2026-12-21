"use client";
import { useMemo, useRef, useState } from "react";
import {
  dateKey,
  getWeekDates,
  normalizePeriods,
  getOpenPeriod,
  logPeriodRange,
  WEEKDAY_LABELS,
  DEFAULT_CYCLE_LENGTH,
  DEFAULT_PERIOD_LENGTH,
} from "@/lib/workoutLog";
import { PHASE_STYLES, addDays, diffDays, cycleSettings, phaseForCycleDay, getCycleInfo, getDayMarker, getPeriodOn, getDayLog, describeDayLog } from "@/lib/cycle";
import PageHeader from "@/components/ui/PageHeader";
import RemindersRow from "@/components/period/RemindersRow";
import CheckInSheet from "@/components/period/CheckInSheet";
import { useQuickAction } from "@/lib/quickActions";
import { useSlideDirection } from "@/lib/motion";

const INK = "#111111";
const ROSE = PHASE_STYLES.period.color;
const CARD = "bg-[#F5F5F5] rounded-[22px]";
const LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45";
const PRIMARY = "w-full h-14 rounded-[20px] bg-[#111] text-white text-[16px] font-semibold sb-press active:opacity-90 disabled:opacity-30 disabled:active:scale-100";

function shortDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function weekdayDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

// ── Week of day circles (Sat–Fri), coloured by period state ──────────────
function WeekCircles({ selected, today, cycle, onSelect }) {
  const touchX = useRef(null);
  const keys = getWeekDates(new Date(`${selected}T00:00:00`)).map(dateKey);
  const slide = useSlideDirection(keys[0]);
  return (
    <div
      key={keys[0]}
      className={`grid grid-cols-7 gap-1.5 mb-4 select-none ${slide}`}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) onSelect(addDays(selected, dx < 0 ? 7 : -7));
      }}
    >
      {keys.map((key, i) => {
        const marker = getDayMarker(cycle, key, today);
        const isSelected = key === selected;
        const future = key > today;
        let style = { background: "#EDEDED", color: future ? "rgba(0,0,0,0.3)" : INK };
        if (marker?.type === "period") style = { background: ROSE, color: "#fff" };
        else if (marker?.type === "predicted") style = { background: "#FBE1EA", color: ROSE };
        else if (marker?.type === "pms") style = { background: "#EEE8FB", color: PHASE_STYLES.luteal.color };
        if (isSelected) style = { background: INK, color: "#fff" };
        return (
          <button key={key} onClick={() => onSelect(key)} className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-medium text-black/45">{WEEKDAY_LABELS[i]}</span>
            <span
              className="w-full aspect-square max-w-[46px] rounded-full flex items-center justify-center text-[14px] font-semibold tabular-nums transition-colors duration-500 relative"
              style={style}
            >
              {Number(key.slice(8))}
              {key === today && !isSelected && (
                <span className="absolute -bottom-1.5 w-1 h-1 rounded-full bg-[#111]" />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── Cycle bar: one segment per day, coloured by phase ─────────────────────
function CycleBar({ info }) {
  const { cycleLength, periodLength, barDay } = info;
  const days = Array.from({ length: cycleLength }, (_, i) => i + 1);
  const kinds = days.map(d => (d <= periodLength ? "period" : phaseForCycleDay(d, cycleLength, periodLength)));
  const groups = [];
  kinds.forEach((k, i) => {
    if (i === 0 || kinds[i - 1] !== k) groups.push({ kind: k, start: i + 1, span: 1 });
    else groups[groups.length - 1].span += 1;
  });
  const grid = { display: "grid", gridTemplateColumns: `repeat(${cycleLength}, minmax(0, 1fr))`, columnGap: cycleLength > 32 ? 2 : 3 };

  return (
    <div>
      <div style={{ ...grid, alignItems: "end" }}>
        {days.map((d, i) => {
          const color = PHASE_STYLES[kinds[i]].color;
          const current = d === barDay;
          return (
            <span
              key={d}
              className="rounded-full"
              style={{
                height: current ? 34 : 24,
                background: d <= barDay ? color : "#E4E4E4",
                opacity: d < barDay ? 0.55 : 1,
              }}
            />
          );
        })}
      </div>
      <div style={grid} className="mt-2">
        {groups.map(g => (
          <span key={g.start} className="text-[10px] font-semibold whitespace-nowrap" style={{ gridColumn: `${g.start} / span ${g.span}`, color: PHASE_STYLES[g.kind].color }}>
            {g.span >= 3 ? PHASE_STYLES[g.kind].label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Countdown ring: progress through the cycle ────────────────────────────
function NextPeriodCard({ info }) {
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const ratio = Math.min(info.barDay / info.cycleLength, 1);

  let big, small, foot;
  if (info.kind === "period") { big = `Day ${info.cycleDay}`; small = "of period"; foot = "Check in below"; }
  else if (info.late) { big = `${info.lateDays}`; small = info.lateDays === 1 ? "day late" : "days late"; foot = `Expected ${shortDate(info.nextPeriod)}`; }
  else if (info.daysUntilNext === 0) { big = "Today"; small = "expected"; foot = shortDate(info.nextPeriod); }
  else { big = `${info.daysUntilNext}`; small = info.daysUntilNext === 1 ? "day left" : "days left"; foot = weekdayDate(info.nextPeriod); }

  return (
    <div className={`${CARD} p-4 flex flex-col`}>
      <p className={LABEL}>Next period</p>
      <div className="relative mx-auto my-3 w-[118px] h-[118px]">
        <svg viewBox="0 0 100 100" className="w-full h-full" style={{ transform: "rotate(135deg)" }}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#E4E4E4" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${arc} ${circumference}`} />
          <circle cx="50" cy="50" r={r} fill="none" stroke={info.late || info.kind === "period" ? ROSE : INK} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${arc * ratio} ${circumference}`} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[26px] font-bold tracking-[-0.04em] tabular-nums leading-none">{big}</span>
          <span className="text-[10px] text-black/45 mt-1">{small}</span>
        </div>
      </div>
      <p className="text-center text-[13px] text-black/60 mt-auto">{foot}</p>
    </div>
  );
}

// ── Averages from logged history ──────────────────────────────────────────
function AveragesCard({ periods, cycleLength, periodLength }) {
  const starts = periods.map(p => p.start);
  const gaps = starts.slice(1).map((s, i) => diffDays(s, starts[i])).filter(g => g >= 15 && g <= 60);
  const lengths = periods.filter(p => p.end).map(p => diffDays(p.end, p.start) + 1);
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const rows = [
    { label: "Avg cycle", value: avg(gaps) ?? cycleLength, unit: "days" },
    { label: "Avg period", value: avg(lengths) ?? periodLength, unit: "days" },
    { label: "Logged", value: periods.length, unit: periods.length === 1 ? "period" : "periods" },
  ];
  return (
    <div className={`${CARD} p-4 flex flex-col justify-between gap-3`}>
      {rows.map((r, i) => (
        <div key={r.label} className={i > 0 ? "pt-3 border-t border-black/[0.06]" : ""}>
          <p className={LABEL}>{r.label}</p>
          <p className="mt-1 flex items-baseline gap-1">
            <span className="text-[24px] font-bold tracking-[-0.04em] tabular-nums leading-none">{r.value}</span>
            <span className="text-[12px] text-black/50">{r.unit}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

// ── History grid: 20 weeks, period days shaded by flow ────────────────────
const WEEKS_SHOWN = 20;
const FLOW_SHADE = { spotting: "#FAD3DF", light: "#F6B3C8", medium: "#EC7BA0", heavy: "#C9285E" };

function HistoryGrid({ cycle, today, selected, onSelect }) {
  const { columns, months } = useMemo(() => {
    const thisWeek = getWeekDates(new Date(`${today}T00:00:00`));
    const first = addDays(dateKey(thisWeek[0]), -(WEEKS_SHOWN - 1) * 7);
    const cols = Array.from({ length: WEEKS_SHOWN }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const key = addDays(first, w * 7 + d);
        const marker = getDayMarker(cycle, key, today);
        let color = "#EBEBEB";
        if (marker?.type === "period") color = FLOW_SHADE[getDayLog(cycle, key)?.flow] || ROSE;
        else if (marker?.type === "predicted") color = "#FBE1EA";
        return { key, color, future: key > today && marker?.type !== "predicted" };
      })
    );
    const labels = cols.map((col, i) => {
      const m = col[0].key.slice(5, 7);
      return i === 0 || m !== cols[i - 1][0].key.slice(5, 7)
        ? new Date(`${col[0].key}T00:00:00`).toLocaleDateString("en-GB", { month: "short" })
        : "";
    });
    return { columns: cols, months: labels };
  }, [cycle, today]);

  return (
    <div className={`${CARD} p-4 mt-3`}>
      <div className="flex items-baseline justify-between mb-3">
        <p className={LABEL}>History</p>
        <p className="text-[12px] text-black/50">{WEEKS_SHOWN} weeks</p>
      </div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS_SHOWN}, minmax(0, 1fr))` }}>
        {months.map((m, i) => <span key={`m${i}`} className="text-[9px] text-black/45 h-3 whitespace-nowrap">{m}</span>)}
        {Array.from({ length: 7 }).map((_, row) =>
          columns.map((col, ci) => {
            const c = col[row];
            return (
              <button
                key={c.key}
                onClick={() => onSelect(c.key)}
                className="aspect-square rounded-[3px]"
                style={{
                  gridColumn: ci + 1,
                  background: c.future ? "transparent" : c.color,
                  outline: c.key === selected ? `1.5px solid ${INK}` : "none",
                  outlineOffset: 1,
                }}
              />
            );
          })
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 mt-3 text-[10px] text-black/45">
        {[["Spotting", FLOW_SHADE.spotting], ["Light", FLOW_SHADE.light], ["Medium", FLOW_SHADE.medium], ["Heavy", FLOW_SHADE.heavy], ["Predicted", "#FBE1EA"]].map(([l, c]) => (
          <span key={l} className="flex items-center gap-1"><span className="w-[10px] h-[10px] rounded-[2px]" style={{ background: c }} />{l}</span>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, value, onChange, min, max }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-[15px]">{label}</span>
      <div className="flex items-center bg-white rounded-2xl h-11 overflow-hidden">
        <button onClick={() => onChange(Math.max(min, value - 1))} className="w-11 h-full text-[20px] text-black/50" aria-label={`Decrease ${label}`}>−</button>
        <span className="w-8 text-center text-[16px] font-semibold tabular-nums">{value}</span>
        <button onClick={() => onChange(Math.min(max, value + 1))} className="w-11 h-full text-[20px] text-black/50" aria-label={`Increase ${label}`}>+</button>
      </div>
    </div>
  );
}

// Standalone period tracking. Cycle data lives on the workout idea (template_data.__cycle)
// so workout entries keep their cycle-phase tags.
export default function PeriodView({ workoutIdea, onUpdate, onOpenMenu }) {
  const today = dateKey();
  const [selected, setSelected] = useState(today);
  const [showSettings, setShowSettings] = useState(false);
  const [manualStart, setManualStart] = useState("");
  const [manualEnd, setManualEnd] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const cycle = workoutIdea?.template_data?.__cycle || null;
  const info = getCycleInfo(cycle, selected, today);
  const periods = normalizePeriods(cycle);
  const openPeriod = getOpenPeriod(cycle);
  const { cycleLength, periodLength } = cycleSettings(cycle);
  const isToday = selected === today;
  const selectedLabel = isToday ? "today" : shortDate(selected);
  const canLog = selected <= today;
  const periodHere = canLog ? getPeriodOn(cycle, selected, today) : null;
  const periodDay = periodHere ? diffDays(selected, periodHere.start) + 1 : 0;
  const dayLog = getDayLog(cycle, selected) || {};
  const checkInParts = describeDayLog(dayLog);
  const [checkIn, setCheckIn] = useState(null); // { start: bool } while the check-in page is open

  // "Check-in" quick action from the bottom bar: today's check-in
  useQuickAction("checkin", () => { setSelected(today); setCheckIn({ start: false }); });

  function openCheckIn(start) {
    setCheckIn({ start });
  }

  function writeCycle(fn) {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      data.__cycle = fn(data.__cycle);
      i.template_data = data;
    });
  }

  function updateSettings(patch) {
    writeCycle(c => ({ cycleLength: DEFAULT_CYCLE_LENGTH, periodLength: DEFAULT_PERIOD_LENGTH, periods: [], ...(c || {}), ...patch }));
  }

  return (
    <div className="min-h-screen w-full bg-white text-[#111]">
      <div
        className="max-w-xl mx-auto px-4 md:max-w-2xl md:px-6 lg:max-w-[1180px] lg:px-10"
        style={{ paddingTop: "calc(16px + env(safe-area-inset-top))", paddingBottom: "calc(64px + env(safe-area-inset-bottom))" }}
      >
        <PageHeader title="Period" date={{ value: selected, onChange: setSelected }} onOpenNav={onOpenMenu} />

        {!workoutIdea ? (
          <p className="text-black/40">Loading…</p>
        ) : (
          <>
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-10 lg:items-start">
          <div>
            <WeekCircles selected={selected} today={today} cycle={cycle} onSelect={setSelected} />

            {info ? (
              <>
                {/* Cycle day + phase */}
                <div className={`${CARD} p-4 mb-3`}>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <p className={LABEL}>Cycle day</p>
                      <p className="mt-1 flex items-baseline gap-1">
                        <span className="text-[44px] leading-none font-bold tracking-[-0.05em] tabular-nums">{info.cycleDay}</span>
                        <span className="text-[16px] font-medium text-black/50">of {info.cycleLength}</span>
                      </p>
                    </div>
                    <div className="flex-1">
                      <p className={LABEL}>Phase</p>
                      <p className="mt-1.5 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: PHASE_STYLES[info.kind].color }} />
                        <span className="text-[22px] font-bold tracking-[-0.03em] leading-none">{PHASE_STYLES[info.kind].label}</span>
                      </p>
                      <p className="text-[13px] text-black/50 mt-2">{info.fertility}</p>
                    </div>
                  </div>
                  <div className="mt-5">
                    <CycleBar info={info} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <NextPeriodCard info={info} />
                  <AveragesCard periods={periods} cycleLength={cycleLength} periodLength={periodLength} />
                </div>
              </>
            ) : (
              <div className={`${CARD} p-5 mb-3`}>
                <p className={LABEL}>Get started</p>
                <p className="text-[22px] font-bold tracking-[-0.03em] mt-1.5">Log your last period</p>
                <p className="text-[14px] text-black/55 mt-1.5 leading-relaxed">
                  Pick the day it started in the week above (swipe or use the calendar), then tap the button below.
                </p>
              </div>
            )}

            {/* Check-in */}
            <div className="mt-8">
              <p className="text-[20px] font-bold tracking-[-0.02em] mb-3">{isToday ? "Today" : weekdayDate(selected)}</p>

              {!canLog ? (
                <p className="text-[15px] text-black/40">
                  {info?.daysUntilNext <= 0 && info?.daysUntilNext > -periodLength ? "Period predicted for this day." : "Future day — predictions only."}
                </p>
              ) : (
                <div className={`${CARD} p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className={LABEL}>{periodHere ? "On your period" : "Check-in"}</p>
                      <p className="text-[20px] font-bold tracking-[-0.02em] mt-1">
                        {periodHere ? `Day ${periodDay} of your period` : checkInParts.length ? `Logged ${selectedLabel}` : `How are you ${isToday ? "feeling" : "were you"}?`}
                      </p>
                    </div>
                    {periodHere && <span className="w-2.5 h-2.5 rounded-full mt-2" style={{ background: ROSE }} />}
                  </div>

                  {checkInParts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {checkInParts.map(p => (
                        <span key={p} className="h-8 px-3 rounded-full bg-white text-[13px] font-medium flex items-center">{p}</span>
                      ))}
                    </div>
                  )}
                  {dayLog.note && <p className="text-[14px] text-black/60 mt-3 leading-snug">{dayLog.note}</p>}

                  {periodHere && !periodHere.end && periodDay > periodLength + 2 && (
                    <p className="text-[13px] text-black/50 leading-snug mt-3">
                      Longer than usual. If it already stopped, pick the last day above and end it there.
                    </p>
                  )}

                  <div className="mt-4 flex flex-col gap-2">
                    <button onClick={() => openCheckIn(false)} className={PRIMARY}>
                      {checkInParts.length || dayLog.note ? "Edit check-in" : "Check in"}
                    </button>
                    {!periodHere && !openPeriod && (
                      <button onClick={() => openCheckIn(true)} className="w-full h-12 rounded-[18px] bg-white text-[15px] font-semibold" style={{ color: ROSE }}>
                        My period started {selectedLabel}
                      </button>
                    )}
                    {openPeriod && !periodHere && (
                      <p className="text-[13px] text-black/45 leading-snug">
                        Period in progress since {shortDate(openPeriod.start)}.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {info && (
              <div className={`${CARD} p-4 mt-3`}>
                <p className={LABEL}>{isToday ? "Today's note" : "Note"}</p>
                <p className="text-[17px] font-medium leading-snug mt-1.5">{info.note.replace(/_/g, "")}</p>
              </div>
            )}

          </div>

          {/* Right-hand column on laptop: history and settings */}
          <div className="lg:[&>*:first-child]:mt-0">
            <HistoryGrid cycle={cycle} today={today} selected={selected} onSelect={setSelected} />

            <div className={`${CARD} px-4 py-1 mt-3`}>
              <RemindersRow />
            </div>

            {/* Settings */}
            <div className={`${CARD} mt-3`}>
              <button onClick={() => setShowSettings(v => !v)} className="w-full flex items-center justify-between px-4 h-14 text-[15px] font-semibold">
                <span>Cycle settings</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  style={{ transform: showSettings ? "rotate(180deg)" : "none", transition: "transform .2s" }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {showSettings && (
                <div className="px-4 pb-4">
                  <Stepper label="Average cycle length" value={cycleLength} min={20} max={45} onChange={v => updateSettings({ cycleLength: v })} />
                  <Stepper label="Usual period length" value={periodLength} min={2} max={10} onChange={v => updateSettings({ periodLength: v })} />

                  <p className="text-[13px] font-medium text-black/50 mt-4 mb-2">Add a past period</p>
                  <div className="flex gap-2">
                    <label className="flex-1 min-w-0">
                      <span className="block text-[12px] text-black/45 mb-1">Start</span>
                      <input type="date" value={manualStart} max={today} onChange={e => setManualStart(e.target.value)}
                        className="w-full min-w-0 h-11 px-3 rounded-2xl bg-white text-[14px] outline-none appearance-none" />
                    </label>
                    <label className="flex-1 min-w-0">
                      <span className="block text-[12px] text-black/45 mb-1">End (optional)</span>
                      <input type="date" value={manualEnd} min={manualStart || undefined} max={today} onChange={e => setManualEnd(e.target.value)}
                        className="w-full min-w-0 h-11 px-3 rounded-2xl bg-white text-[14px] outline-none appearance-none" />
                    </label>
                  </div>
                  <button
                    onClick={() => {
                      if (!manualStart || (manualEnd && manualEnd < manualStart)) return;
                      writeCycle(c => logPeriodRange(c, manualStart, manualEnd));
                      setManualStart(""); setManualEnd("");
                    }}
                    disabled={!manualStart}
                    className="w-full h-12 mt-3 rounded-[18px] bg-[#111] text-white text-[15px] font-semibold disabled:opacity-30"
                  >
                    Add period
                  </button>

                  {periods.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-black/[0.06]">
                      {confirmClear ? (
                        <>
                          <p className="text-[14px] leading-snug mb-3">
                            Delete all {periods.length} logged {periods.length === 1 ? "period" : "periods"} and every flow and cramps check-in? Your cycle settings stay.
                          </p>
                          <div className="flex gap-2">
                            <button onClick={() => setConfirmClear(false)} className="flex-1 h-12 rounded-[18px] bg-white text-[15px] font-semibold">
                              Cancel
                            </button>
                            <button
                              onClick={() => {
                                writeCycle(c => { const { periodStarts: _legacy, ...rest } = c || {}; return { ...rest, periods: [], days: {} }; });
                                setConfirmClear(false);
                              }}
                              className="flex-1 h-12 rounded-[18px] text-white text-[15px] font-semibold"
                              style={{ background: ROSE }}
                            >
                              Delete all
                            </button>
                          </div>
                        </>
                      ) : (
                        <button onClick={() => setConfirmClear(true)} className="w-full h-12 rounded-[18px] bg-white text-[15px] font-semibold" style={{ color: ROSE }}>
                          Clear period history
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <p className="text-[12px] text-black/35 mt-4">Estimates from your logged dates, not medical advice.</p>
          </div>
          </div>

            <CheckInSheet
              open={!!checkIn}
              dateKey={selected}
              today={today}
              cycle={cycle}
              presetStart={checkIn?.start}
              onSave={writeCycle}
              onClose={() => setCheckIn(null)}
            />
          </>
        )}
      </div>
    </div>
  );
}
