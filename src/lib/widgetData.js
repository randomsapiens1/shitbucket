import { createClient } from "@supabase/supabase-js";
import { isDateKey, getWeekDates, dateKey, WEEKDAY_LABELS, summarizeLog } from "@/lib/workoutLog";
import { getCycleInfo, getPeriodOn, getDayLog, PHASE_STYLES } from "@/lib/cycle";

// Server helpers for the Android widgets (/api/widget). The widget sends its paired
// device token; the Supabase functions in supabase/android-widgets.sql check it.

export function bearerToken(req) {
  const match = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Postgres raises 28000 for a bad or revoked token
export function rpcStatus(error) {
  return error?.code === "28000" ? 401 : 500;
}

function workoutSummary(log, today) {
  const todayEntries = Array.isArray(log[today]) ? log[today] : [];
  const week = getWeekDates(new Date(`${today}T12:00:00`)).map(dateKey);
  const days = week.map((key, i) => ({
    label: WEEKDAY_LABELS[i],
    trained: Array.isArray(log[key]) && log[key].length > 0,
    today: key === today,
  }));
  const lastDay = Object.keys(log).filter(k => isDateKey(k) && k <= today && log[k]?.length).sort().pop() || null;
  const t = summarizeLog(log, [today]);
  return {
    today: {
      exercises: t.exercises,
      sets: t.sets,
      names: todayEntries.map(e => e.exercise).slice(0, 4),
    },
    week: days,
    weekCount: days.filter(d => d.trained).length,
    lastDay,
  };
}

function periodSummary(cycle, today) {
  const info = getCycleInfo(cycle, today, today);
  if (!info) return { tracking: false };
  const onPeriod = !!getPeriodOn(cycle, today, today);
  return {
    tracking: true,
    cycleDay: info.cycleDay,
    cycleLength: info.cycleLength,
    phase: info.name,
    kind: info.kind,
    color: PHASE_STYLES[info.kind].color,
    daysUntilNext: info.daysUntilNext,
    nextPeriod: info.nextPeriod,
    late: info.late,
    lateDays: info.lateDays,
    pms: info.pms,
    fertility: info.fertility,
    onPeriod,
    checkedIn: !!getDayLog(cycle, today),
  };
}

function todoSummary(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const open = list.filter(t => !t.done);
  return {
    open: open.length,
    done: list.length - open.length,
    tasks: open.slice(0, 8).map(t => ({ id: t.id, text: String(t.text || "").slice(0, 120) })),
  };
}

// Shape the raw snapshot into what each widget draws. `today` is the phone's local date.
export function buildWidgetPayload(snapshot, today = dateKey()) {
  const log = snapshot?.workout || {};
  return {
    today,
    updatedAt: new Date().toISOString(),
    workout: workoutSummary(log, today),
    period: periodSummary(log.__cycle, today),
    todo: todoSummary(snapshot?.tasks),
  };
}
