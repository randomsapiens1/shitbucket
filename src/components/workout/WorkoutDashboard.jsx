"use client";
import { useMemo, useRef, useState } from "react";
import { dateKey, getWeekDates, summarizeLog, isDateKey, WEEKDAY_LABELS, MOVEMENT_PATTERNS } from "@/lib/workoutLog";
import { getCycleInfo, PHASE_STYLES } from "@/lib/cycle";
import PageHeader from "@/components/ui/PageHeader";

const INK = "#111111";
const CARD = "bg-[#F5F5F5] rounded-[22px]";
const ORANGE = "#F26B3A";
const LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45";

function shiftKey(key, days) {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

function compact(n) {
  if (n >= 10000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k`;
  return Math.round(n).toLocaleString();
}

function dayVolume(log, key) {
  return summarizeLog(log, [key]).volume;
}

// ── Week of day circles (Sat–Fri) ─────────────────────────────────────────
function WeekCircles({ weekKeys, log, selected, todayKey, onSelect }) {
  const touchX = useRef(null);
  return (
    <div
      className="grid grid-cols-7 gap-1.5 mb-4 select-none"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) {
          const next = shiftKey(selected, dx < 0 ? 7 : -7);
          onSelect(next > todayKey ? todayKey : next);
        }
      }}
    >
      {weekKeys.map((key, i) => {
        const worked = (log[key] || []).length > 0;
        const isSelected = key === selected;
        const future = key > todayKey;
        const style = isSelected
          ? { background: ORANGE, color: "#fff" }
          : worked
          ? { background: INK, color: "#fff" }
          : { background: "#EDEDED", color: future ? "rgba(0,0,0,0.3)" : INK };
        return (
          <button key={key} onClick={() => !future && onSelect(key)} disabled={future} className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-medium text-black/45">{WEEKDAY_LABELS[i]}</span>
            <span
              className="w-full aspect-square max-w-[46px] rounded-full flex items-center justify-center text-[14px] font-semibold tabular-nums transition-colors"
              style={style}
            >
              {Number(key.slice(8))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── Bodyweight ────────────────────────────────────────────────────────────
// A weigh-in carries forward to every following day until the next one is logged.
// Every entry is kept in __bodyweight and listed in the history.
function weightOn(sortedKeys, weights, key) {
  let found = null;
  for (const k of sortedKeys) {
    if (k > key) break;
    found = k;
  }
  return found ? { value: weights[found], key: found } : null;
}

function shortDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: key.slice(0, 4) === String(new Date().getFullYear()) ? undefined : "numeric" });
}

function BodyweightCard({ log, weights, weekKeys, selected, todayKey, onSave, onOpenPeriod }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const sortedKeys = Object.keys(weights).filter(isDateKey).sort();
  const lastDay = weekKeys[6] < todayKey ? weekKeys[6] : todayKey;
  const current = weightOn(sortedKeys, weights, lastDay);
  const latest = current ? current.value : null;
  const beforeWeek = weightOn(sortedKeys, weights, shiftKey(weekKeys[0], -1));
  const delta = current && beforeWeek && current.key >= weekKeys[0] ? latest - beforeWeek.value : null;
  // The weigh-in before the current one, shown under the big number
  const previous = current ? weightOn(sortedKeys, weights, shiftKey(current.key, -1)) : null;
  const change = previous ? Math.round((latest - previous.value) * 10) / 10 : null;


  function startEdit() {
    setDraft(weights[selected] ?? latest ?? "");
    setEditing(true);
  }

  function save() {
    const v = parseFloat(String(draft).replace(",", "."));
    onSave(Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : null);
    setEditing(false);
  }

  // Cycle phase for the selected day (logged in the Period tab)
  const phase = getCycleInfo(log.__cycle || null, selected, todayKey);

  return (
    <div className={`${CARD} p-4 mb-3`}>
      <div className="flex gap-4">
        <div className="flex-1 min-w-0 flex flex-col">
          <p className={LABEL}>Bodyweight</p>
          {editing ? (
            <div className="mt-2 flex flex-col gap-2">
              <div className="flex items-baseline gap-1">
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && save()}
                  className="no-spin w-[110px] bg-white rounded-xl px-2 py-1 text-[34px] font-bold tracking-[-0.04em] outline-none"
                  placeholder="0.0"
                />
                <span className="text-[15px] font-medium text-black/60">kg</span>
              </div>
              <p className="text-[11px] text-black/45">for {selected === todayKey ? "today" : shortDate(selected)}</p>
              <div className="flex gap-2">
                <button onClick={save} className="h-9 px-4 rounded-full bg-[#111] text-white text-[13px] font-semibold">Save</button>
                <button onClick={() => setEditing(false)} className="h-9 px-3 text-[13px] font-medium text-black/50">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={startEdit} className="text-left mt-1 flex-1 flex flex-col">
              <span className="flex items-baseline gap-1">
                <span className="text-[44px] leading-none font-bold tracking-[-0.05em] tabular-nums">{latest ?? "—"}</span>
                <span className="text-[16px] font-medium text-black/70">kg</span>
              </span>
              {previous && (
                <span className="mt-1.5 text-[13px] text-black/40 tabular-nums">
                  {previous.value} kg
                  {change !== 0 && <> · {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}</>}
                </span>
              )}
              <span className="mt-auto pt-3 text-[13px] text-black/70">
                {delta !== null ? (
                  <>This week <span style={{ color: delta > 0 ? ORANGE : delta < 0 ? "#2E9E6B" : undefined }}>
                    {delta > 0 ? "+" : ""}{delta.toFixed(1)} kg {delta > 0 ? "↑" : delta < 0 ? "↓" : ""}
                  </span></>
                ) : current ? null : (
                  <span className="text-black/45">Tap to log weight</span>
                )}
              </span>
            </button>
          )}
        </div>

        <MovementBars log={log} weekKeys={weekKeys} />
      </div>

      {phase && (
        <button
          onClick={onOpenPeriod}
          className="w-full mt-3 pt-3 border-t border-black/[0.06] flex items-center gap-2 text-[13px] text-black/60 text-left"
        >
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: PHASE_STYLES[phase.kind].color }} />
          <span className="flex-1">
            <span className="font-semibold text-black/80">{PHASE_STYLES[phase.kind].label}</span> · day {phase.cycleDay}
          </span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}
    </div>
  );
}

// ── Movement balance: sets per movement pattern this week ────────────────
const PATTERN_ABBR = { squat: "Sq", hinge: "Hi", push: "Pu", pull: "Pl", lunge: "Lu", rotate: "Ro", carry: "Ca", isolation: "Is" };

function MovementBars({ log, weekKeys }) {
  const counts = Object.fromEntries(MOVEMENT_PATTERNS.map(p => [p, 0]));
  let untagged = 0;
  weekKeys.forEach(k => (log[k] || []).forEach(e => {
    const n = e.sets?.length || 0;
    if (e.category && counts[e.category] !== undefined) counts[e.category] += n;
    else untagged += n;
  }));
  const max = Math.max(1, ...Object.values(counts));

  return (
    <div className="w-[50%] shrink-0 flex flex-col">
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-black/45 text-right mb-1.5">
        Sets by movement
      </p>
      <div className="flex-1 grid grid-cols-8 gap-[4px] items-end min-h-[86px]">
        {MOVEMENT_PATTERNS.map(p => {
          const n = counts[p];
          return (
            <div key={p} className="h-full flex flex-col items-center justify-end gap-1" title={`${p}: ${n} sets`}>
              <span className={`text-[9px] font-semibold tabular-nums ${n ? "text-black/70" : "text-black/25"}`}>{n}</span>
              <div className="w-full flex-1 rounded-full bg-[#E4E4E4] relative overflow-hidden">
                {n > 0 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-full"
                    style={{ height: `${Math.max(0.12, n / max) * 100}%`, background: ORANGE }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-8 gap-[4px] mt-1.5">
        {MOVEMENT_PATTERNS.map(p => (
          <span key={p} className="text-center text-[9px] font-semibold text-black/60">{PATTERN_ABBR[p]}</span>
        ))}
      </div>
      {untagged > 0 && (
        <p className="text-[9px] text-black/40 text-right mt-1">+{untagged} untagged</p>
      )}
    </div>
  );
}

// ── Volume ring (this week vs last week) ──────────────────────────────────
function VolumeCard({ thisWeek, lastWeek }) {
  const ratio = lastWeek > 0 ? thisWeek / lastWeek : 0;
  const pct = Math.round(ratio * 100);
  // 270° gauge
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const filled = arc * Math.min(ratio, 1);

  return (
    <div className={`${CARD} p-4 flex flex-col`}>
      <p className={LABEL}>Volume</p>
      <div className="relative mx-auto my-3 w-[118px] h-[118px]">
        <svg viewBox="0 0 100 100" className="w-full h-full" style={{ transform: "rotate(135deg)" }}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#E4E4E4" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${arc} ${circumference}`} />
          {filled > 0 && (
            <circle cx="50" cy="50" r={r} fill="none" stroke={ratio >= 1 ? ORANGE : INK} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${filled} ${circumference}`} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[24px] font-bold tracking-[-0.04em] tabular-nums">{lastWeek > 0 ? `${pct}%` : compact(thisWeek)}</span>
          <span className="text-[10px] text-black/45 -mt-0.5">{lastWeek > 0 ? "of last week" : "kg"}</span>
        </div>
      </div>
      {lastWeek > 0 ? (
        <>
          <p className="text-center text-[15px] leading-tight mt-auto">
            <span style={{ color: ORANGE }}>{compact(thisWeek)}</span>
            <span className="text-black/70"> / {compact(lastWeek)}</span>
          </p>
          <p className="text-center text-[12px] text-black/50">kg this week</p>
        </>
      ) : (
        <p className="text-center text-[12px] leading-snug text-black/50 mt-auto">nothing logged<br />last week</p>
      )}
    </div>
  );
}

// ── Week stats vs last week (sessions, sets, exercises) ───────────────────
function StatsCard({ thisWeek, lastWeek }) {
  const rows = [
    { label: "Sessions",  value: thisWeek.days,      target: lastWeek.days },
    { label: "Sets",      value: thisWeek.sets,      target: lastWeek.sets },
    { label: "Exercises", value: thisWeek.exercises, target: lastWeek.exercises },
  ];
  // No sessions last week means there is nothing to compare against
  const noBaseline = lastWeek.days === 0;
  return (
    <div className={`${CARD} p-4 flex flex-col justify-between gap-4`}>
      {rows.map(r => {
        const ratio = r.target > 0 ? Math.min(r.value / r.target, 1) : 0;
        return (
          <div key={r.label}>
            <div className="flex items-baseline justify-between mb-2">
              <span className={LABEL}>{r.label}</span>
              <span className="text-[11px] font-mono text-black/60 tabular-nums">{noBaseline ? r.value : `${r.value} / ${r.target}`}</span>
            </div>
            <div className="h-[5px] rounded-full bg-[#E4E4E4] overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${ratio * 100}%`, background: r.value >= r.target && r.target > 0 ? ORANGE : INK }} />
            </div>
          </div>
        );
      })}
      <p className="text-[10px] text-black/40 -mt-1">{noBaseline ? "nothing logged last week" : "vs last week"}</p>
    </div>
  );
}

// ── GitHub-style activity grid (Sat–Fri columns) ──────────────────────────
const WEEKS_SHOWN = 20;
const LEVELS = ["#EBEBEB", "#FBD3C2", "#F7A585", "#F26B3A", "#C84A1F"];

function ActivityGrid({ log, todayKey, selected, onSelect }) {
  const { columns, months, count } = useMemo(() => {
    const thisWeek = getWeekDates(new Date(`${todayKey}T00:00:00`));
    const firstDay = new Date(thisWeek[0]);
    firstDay.setDate(firstDay.getDate() - (WEEKS_SHOWN - 1) * 7);

    const cols = [];
    const vols = [];
    for (let w = 0; w < WEEKS_SHOWN; w++) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(firstDay);
        date.setDate(firstDay.getDate() + w * 7 + d);
        const key = dateKey(date);
        const worked = (log[key] || []).length > 0;
        const vol = worked ? dayVolume(log, key) : 0;
        if (worked) vols.push(vol);
        col.push({ key, worked, vol, future: key > todayKey });
      }
      cols.push(col);
    }

    // Shade by volume quartile among worked days; a worked day is never the empty color
    const sorted = [...vols].sort((a, b) => a - b);
    const q = (p) => sorted[Math.floor(p * (sorted.length - 1))] ?? 0;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    cols.forEach(col => col.forEach(c => {
      c.level = !c.worked ? 0 : c.vol <= cuts[0] ? 1 : c.vol <= cuts[1] ? 2 : c.vol <= cuts[2] ? 3 : 4;
    }));

    const monthLabels = cols.map((col, i) => {
      const m = new Date(`${col[0].key}T00:00:00`).getMonth();
      const prev = i > 0 ? new Date(`${cols[i - 1][0].key}T00:00:00`).getMonth() : null;
      return i === 0 || m !== prev ? new Date(`${col[0].key}T00:00:00`).toLocaleDateString("en-GB", { month: "short" }) : "";
    });

    return { columns: cols, months: monthLabels, count: vols.length };
  }, [log, todayKey]);

  return (
    <div className={`${CARD} p-4 mt-3`}>
      <div className="flex items-baseline justify-between mb-3">
        <p className={LABEL}>Activity</p>
        <p className="text-[12px] text-black/50">{count} workouts · {WEEKS_SHOWN} weeks</p>
      </div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS_SHOWN}, minmax(0, 1fr))` }}>
        {months.map((m, i) => (
          <span key={`m${i}`} className="text-[9px] text-black/45 h-3 whitespace-nowrap overflow-visible">{m}</span>
        ))}
        {Array.from({ length: 7 }).map((_, row) =>
          columns.map((col, ci) => {
            const c = col[row];
            return (
              <button
                key={c.key}
                disabled={c.future}
                onClick={() => onSelect(c.key)}
                title={`${c.key}${c.worked ? ` · ${Math.round(c.vol).toLocaleString()} kg` : ""}`}
                className="aspect-square rounded-[3px]"
                style={{
                  gridColumn: ci + 1,
                  background: c.future ? "transparent" : LEVELS[c.level],
                  outline: c.key === selected ? `1.5px solid ${INK}` : "none",
                  outlineOffset: 1,
                }}
              />
            );
          })
        )}
      </div>
      <div className="flex items-center justify-end gap-1 mt-3 text-[10px] text-black/45">
        <span className="mr-1">Less</span>
        {LEVELS.map(c => <span key={c} className="w-[10px] h-[10px] rounded-[2px]" style={{ background: c }} />)}
        <span className="ml-1">More</span>
      </div>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────
export default function WorkoutDashboard({ log, selected, onSelect, todayKey, onSaveWeight, onOpenNav, onNavigate }) {
  const weekKeys = useMemo(() => getWeekDates(new Date(`${selected}T00:00:00`)).map(dateKey), [selected]);
  const lastWeekKeys = useMemo(() => weekKeys.map(k => shiftKey(k, -7)), [weekKeys]);
  const thisWeek = useMemo(() => summarizeLog(log, weekKeys), [log, weekKeys]);
  const lastWeek = useMemo(() => summarizeLog(log, lastWeekKeys), [log, lastWeekKeys]);
  const weights = log.__bodyweight || {};

  return (
    <div>
      <PageHeader title="Workout" date={{ value: selected, max: todayKey, onChange: onSelect }} onOpenNav={onOpenNav} />
      <WeekCircles weekKeys={weekKeys} log={log} selected={selected} todayKey={todayKey} onSelect={onSelect} />
      <BodyweightCard log={log} weights={weights} weekKeys={weekKeys} selected={selected} todayKey={todayKey} onSave={onSaveWeight} onOpenPeriod={() => onNavigate?.("period")} />
      <div className="grid grid-cols-2 gap-3">
        <VolumeCard thisWeek={thisWeek.volume} lastWeek={lastWeek.volume} />
        <StatsCard thisWeek={thisWeek} lastWeek={lastWeek} />
      </div>
      <ActivityGrid log={log} todayKey={todayKey} selected={selected} onSelect={onSelect} />
    </div>
  );
}
