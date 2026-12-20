// Display-side cycle math for the Period page. Storage format and the core phase
// estimate live in workoutLog.js (the cycle data is shared with the workout log).
import { normalizePeriods, dateKey, DEFAULT_CYCLE_LENGTH, DEFAULT_PERIOD_LENGTH } from "@/lib/workoutLog";

export const PHASE_STYLES = {
  period:     { label: "Period",     color: "#E0457B" },
  follicular: { label: "Follicular", color: "#2BA88A" },
  fertile:    { label: "Fertile",    color: "#EE9B2B" },
  luteal:     { label: "Luteal",     color: "#9A7FE0" },
};

// Phase names shown in the big heading
const PHASE_NAMES = { period: "Menstrual", follicular: "Follicular", fertile: "Ovulation", luteal: "Luteal" };

// `_text_` marks the words set in italic serif
const NOTES = {
  period:     "Go _gently_ on yourself. Warmth, iron-rich food and _extra rest_ help.",
  follicular: "Energy is _on the rise_. A good window to _start something new_.",
  fertile:    "You're likely at your _strongest_. Push the _big lifts_ if it feels right.",
  luteal:     "Energy _naturally dips_ these days. Plan lighter and _protect your sleep_.",
  pms:        "PMS window. _Be kind to yourself_ and keep _snacks close_.",
};

export function addDays(key, n) {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function diffDays(a, b) {
  return Math.round((new Date(`${a}T00:00:00`) - new Date(`${b}T00:00:00`)) / 86_400_000);
}

export function cycleSettings(cycle) {
  return {
    cycleLength: cycle?.cycleLength || DEFAULT_CYCLE_LENGTH,
    periodLength: cycle?.periodLength || DEFAULT_PERIOD_LENGTH,
  };
}

// Phase kind for a given day of the cycle (1-based)
export function phaseForCycleDay(day, cycleLength, periodLength) {
  const ovulationDay = Math.max(cycleLength - 14, periodLength + 2);
  if (day <= periodLength) return "period";
  if (day >= ovulationDay - 3 && day <= ovulationDay) return "fertile";
  if (day < ovulationDay - 3) return "follicular";
  return "luteal";
}

// Everything the Period page shows for `key`, or null if no period is logged on/before it.
export function getCycleInfo(cycle, key, today = dateKey()) {
  const periods = normalizePeriods(cycle);
  const past = periods.filter(p => p.start <= key);
  if (past.length === 0) return null;

  const { cycleLength } = cycleSettings(cycle);
  const last = past[past.length - 1];
  const daysSince = diffDays(key, last.start);
  // An open (not yet ended) period counts as ongoing up to today
  const ongoing = !last.end && key <= today;
  const loggedLength = last.end ? diffDays(last.end, last.start) + 1 : null;
  const periodLength = loggedLength || (ongoing ? Math.max(cycleSettings(cycle).periodLength, daysSince + 1) : cycleSettings(cycle).periodLength);

  // Late once we're past the predicted start day without a new period logged
  const lateDays = Math.max(0, daysSince - cycleLength);
  const late = lateDays > 0;
  // Past the expected length we stay on the last cycle and count up, instead of wrapping
  const cycleDay = daysSince + 1;
  const barDay = Math.min(cycleDay, cycleLength);

  const inLoggedPeriod = last.end ? key <= last.end : (ongoing || cycleDay <= periodLength);
  const kind = inLoggedPeriod ? "period" : phaseForCycleDay(barDay, cycleLength, periodLength);

  const nextPeriod = addDays(last.start, cycleLength);
  const daysUntilNext = diffDays(nextPeriod, key);

  const ovulationDay = Math.max(cycleLength - 14, periodLength + 2);
  let fertility = "Low fertility";
  if (kind === "fertile") fertility = barDay === ovulationDay ? "Peak fertility" : "High fertility";

  const pms = kind === "luteal" && daysUntilNext > 0 && daysUntilNext <= 5;

  return {
    kind,
    name: PHASE_NAMES[kind],
    cycleDay,
    barDay,
    cycleLength,
    periodLength,
    nextPeriod,
    daysUntilNext,
    late,
    lateDays,
    fertility,
    pms,
    ongoing,
    note: NOTES[pms ? "pms" : kind],
  };
}

// The logged period covering `key`: a closed start–end range, or an open one up to today
export function getPeriodOn(cycle, key, today = dateKey()) {
  return normalizePeriods(cycle).find(p => key >= p.start && key <= (p.end || today)) || null;
}

// Daily check-ins: cycle.days[YYYY-MM-DD] = {
//   flow: "spotting"|"light"|"medium"|"heavy" (period days only), symptoms: [key], mood, energy, note,
//   cramps: bool (kept in sync with symptoms for older readers)
// }
export const FLOW_OPTIONS = [
  { key: "spotting", label: "Spotting", drops: 0 },
  { key: "light", label: "Light", drops: 1 },
  { key: "medium", label: "Medium", drops: 2 },
  { key: "heavy", label: "Heavy", drops: 3 },
];
export const SYMPTOM_OPTIONS = [
  { key: "cramps", label: "Cramps" },
  { key: "bloating", label: "Bloating" },
  { key: "headache", label: "Headache" },
  { key: "backache", label: "Back pain" },
  { key: "tender", label: "Tender breasts" },
  { key: "fatigue", label: "Fatigue" },
  { key: "acne", label: "Acne" },
  { key: "nausea", label: "Nausea" },
  { key: "cravings", label: "Cravings" },
  { key: "insomnia", label: "Poor sleep" },
];
export const MOOD_OPTIONS = [
  { key: "calm", label: "Calm" },
  { key: "happy", label: "Happy" },
  { key: "sensitive", label: "Sensitive" },
  { key: "irritable", label: "Irritable" },
  { key: "anxious", label: "Anxious" },
  { key: "low", label: "Low" },
];
export const ENERGY_OPTIONS = [
  { key: "low", label: "Low" },
  { key: "okay", label: "Okay" },
  { key: "high", label: "High" },
];
const labelOf = (opts, key) => opts.find(o => o.key === key)?.label || key;

// Symptoms of a check-in, reading the older { cramps: true } shape too
export function daySymptoms(log) {
  const list = Array.isArray(log?.symptoms) ? log.symptoms : [];
  return log?.cramps && !list.includes("cramps") ? ["cramps", ...list] : list;
}

// Short readable parts of a check-in, e.g. ["Medium flow", "Cramps", "Mood: low", "Energy: low"]
export function describeDayLog(log) {
  if (!log) return [];
  const parts = [];
  if (log.flow) parts.push(`${labelOf(FLOW_OPTIONS, log.flow)} flow`);
  daySymptoms(log).forEach(k => parts.push(labelOf(SYMPTOM_OPTIONS, k)));
  if (log.mood) parts.push(`Mood: ${labelOf(MOOD_OPTIONS, log.mood).toLowerCase()}`);
  if (log.energy) parts.push(`Energy: ${labelOf(ENERGY_OPTIONS, log.energy).toLowerCase()}`);
  return parts;
}
export function getDayLog(cycle, key) {
  return cycle?.days?.[key] || null;
}

export function setDayLog(cycle, key, patch) {
  const base = { cycleLength: DEFAULT_CYCLE_LENGTH, periodLength: DEFAULT_PERIOD_LENGTH, periods: [], ...(cycle || {}) };
  return { ...base, days: { ...(base.days || {}), [key]: { ...(base.days?.[key] || {}), ...patch } } };
}

// How a day looks in the week strip: logged period day, predicted period / PMS (future only)
export function getDayMarker(cycle, key, today) {
  if (key <= today && getPeriodOn(cycle, key, today)) {
    return { type: "period", flow: getDayLog(cycle, key)?.flow || null };
  }
  const info = getCycleInfo(cycle, key, today);
  if (!info) return null;
  if (key <= today) return { type: "dot", color: PHASE_STYLES[info.kind].color };
  if (info.daysUntilNext <= 0 && info.daysUntilNext > -cycleSettings(cycle).periodLength) return { type: "predicted" };
  if (info.pms) return { type: "pms" };
  return null;
}

// Reminder due for `today`, if any: 2 days before the predicted start, and on the day.
// Used by the scheduled push job. Nothing while a period is ongoing or once it's late.
export function getReminderDue(cycle, today) {
  const info = getCycleInfo(cycle, today, today);
  if (!info || info.ongoing || info.kind === "period" || info.late) return null;
  if (info.daysUntilNext === 2) {
    return { kind: "2-days", target: info.nextPeriod, title: "Period in 2 days", body: "Your period is predicted to start in 2 days. Keep supplies handy." };
  }
  if (info.daysUntilNext === 0) {
    return { kind: "day-of", target: info.nextPeriod, title: "Period expected today", body: "Your period is predicted to start today. Log it in ShitBucket when it does." };
  }
  return null;
}
