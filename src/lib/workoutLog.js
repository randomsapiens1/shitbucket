export const WEEKDAY_LABELS = ["S", "S", "M", "T", "W", "T", "F"];
export const MOVEMENT_PATTERNS = ["squat", "hinge", "push", "pull", "lunge", "rotate", "carry", "isolation"];

// Reserved, non-date key inside a log object for cycle-tracking settings —
// every other key is a "YYYY-MM-DD" day, so log helpers that walk all keys must skip this one.
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isDateKey(key) {
  return DATE_KEY_RE.test(key);
}

// Local date key (not UTC) so "today" matches the user's calendar day
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Sat-Fri week containing `date`, shifted by `weekOffset` weeks
export function getWeekDates(date = new Date(), weekOffset = 0) {
  const start = new Date(date);
  start.setDate(start.getDate() - ((start.getDay() + 1) % 7) + weekOffset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

export function formatWeekRange(weekDates) {
  const start = weekDates[0];
  const end = weekDates[6];
  const sameMonth = start.getMonth() === end.getMonth();
  const startLabel = start.toLocaleDateString("en-GB", { day: "numeric", month: sameMonth ? undefined : "short" });
  const endLabel = end.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${startLabel} – ${endLabel}`;
}

// All date keys in the calendar month containing `date`
export function getMonthDateKeys(date) {
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => dateKey(new Date(date.getFullYear(), date.getMonth(), i + 1)));
}

export function formatMonthLabel(date) {
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

// Aggregate logged entries across a set of date keys into totals + a per-exercise breakdown
export function summarizeLog(log, dateKeys) {
  let days = 0, exercises = 0, sets = 0, reps = 0, volume = 0;
  const exerciseSets = {};

  dateKeys.forEach(key => {
    const entries = log[key];
    if (!entries || entries.length === 0) return;
    days += 1;

    entries.forEach(e => {
      exercises += 1;
      exerciseSets[e.exercise] = (exerciseSets[e.exercise] || 0) + e.sets.length;

      e.sets.forEach(s => {
        sets += 1;
        reps += Number(s.reps) || 0;
        if (s.weight) volume += s.weight * s.reps;
      });
    });
  });

  const topExercises = Object.entries(exerciseSets)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  return { days, exercises, sets, reps, volume, topExercises };
}

// Epley formula - estimated 1-rep max from any weight/reps set
export function estimateOneRepMax(weight, reps) {
  if (!weight || !reps) return 0;
  return weight * (1 + reps / 30);
}

// Current all-time best set per exercise (by est. 1RM), across the whole log
export function getPersonalRecords(log) {
  const bests = {};
  Object.entries(log).forEach(([date, entries]) => {
    if (!isDateKey(date)) return;
    entries.forEach(e => {
      e.sets.forEach(s => {
        if (!s.weight) return; // bodyweight sets have no meaningful 1RM
        const est1RM = estimateOneRepMax(s.weight, s.reps);
        const current = bests[e.exercise];
        if (!current || est1RM > current.est1RM) {
          bests[e.exercise] = { exercise: e.exercise, weight: s.weight, reps: s.reps, est1RM, date };
        }
      });
    });
  });
  return Object.values(bests).sort((a, b) => b.date.localeCompare(a.date));
}

// Exercise names the user has logged before, most recently used first (deduped, case-insensitive)
export function getKnownExercises(log) {
  const seen = new Map();
  Object.keys(log)
    .filter(isDateKey)
    .sort((a, b) => b.localeCompare(a))
    .forEach(date => {
      log[date].forEach(e => {
        const key = e.exercise.toLowerCase();
        if (!seen.has(key)) seen.set(key, e.exercise);
      });
    });
  return Array.from(seen.values());
}

// --- Cycle phase tracking ---
// Stored at log.__cycle = { periods: [{ start: "YYYY-MM-DD", end: "YYYY-MM-DD" | null }, ...], cycleLength, periodLength }.
// Estimated from logged period dates + averages, not a medical prediction —
// actual energy/capacity varies by person and cycle, so this is a hint, not a rule.

export const DEFAULT_CYCLE_LENGTH = 28;
export const DEFAULT_PERIOD_LENGTH = 5;

export const CYCLE_PHASES = {
  menstrual: { label: "Menstrual", note: "Energy often dips here — lighter loads or mobility work is common." },
  follicular: { label: "Follicular", note: "Energy and strength often build here — a good window to push volume or intensity." },
  ovulation: { label: "Ovulation", note: "Often the strongest window of the cycle — many find PRs land around here." },
  luteal: { label: "Luteal", note: "Recovery can be slower here — moderate intensity and watch fatigue." },
};

function daysBetween(aKey, bKey) {
  return Math.round((new Date(`${aKey}T00:00:00`) - new Date(`${bKey}T00:00:00`)) / 86_400_000);
}

// `periods` used to be a flat array of start-date strings (periodStarts) — read those
// as open (no end logged) periods so older data keeps working.
export function normalizePeriods(cycle) {
  const raw = cycle?.periods || cycle?.periodStarts || [];
  return raw
    .map(p => (typeof p === "string" ? { start: p, end: null } : p))
    .sort((a, b) => a.start.localeCompare(b.start));
}

// The most recently started period that has no end logged yet, if any
export function getOpenPeriod(cycle) {
  const periods = normalizePeriods(cycle);
  return periods.findLast(p => !p.end) || null;
}

// Phase estimate for a given day from the most recent period on/before it
export function getPhaseForDate(cycle, targetKey) {
  const periods = normalizePeriods(cycle).filter(p => p.start <= targetKey);
  if (periods.length === 0) return null;

  const lastPeriod = periods[periods.length - 1];

  // Within a logged start–end range, phase is known for certain — no estimate needed
  if (lastPeriod.end && targetKey <= lastPeriod.end) {
    return { phase: "menstrual", cycleDay: daysBetween(targetKey, lastPeriod.start) + 1, ...CYCLE_PHASES.menstrual, overdue: false };
  }

  const cycleLength = cycle.cycleLength || DEFAULT_CYCLE_LENGTH;
  const periodLength = lastPeriod.end
    ? daysBetween(lastPeriod.end, lastPeriod.start) + 1
    : cycle?.periodLength || DEFAULT_PERIOD_LENGTH;

  const cycleDay = daysBetween(targetKey, lastPeriod.start) + 1;
  const dayInCycle = ((cycleDay - 1) % cycleLength) + 1;

  const ovulationDay = Math.max(cycleLength - 14, periodLength + 1);

  let phase;
  if (dayInCycle <= periodLength) phase = "menstrual";
  else if (dayInCycle < ovulationDay - 1) phase = "follicular";
  else if (dayInCycle <= ovulationDay + 1) phase = "ovulation";
  else phase = "luteal";

  return { phase, cycleDay: dayInCycle, ...CYCLE_PHASES[phase], overdue: cycleDay > cycleLength + 5 };
}

// Add/remove a period starting on targetKey (removes the whole period if one already starts there)
export function togglePeriodStart(cycle, targetKey) {
  const periods = normalizePeriods(cycle);
  const idx = periods.findIndex(p => p.start === targetKey);
  const next = idx >= 0
    ? periods.filter((_, i) => i !== idx)
    : [...periods, { start: targetKey, end: null }].sort((a, b) => a.start.localeCompare(b.start));
  return { cycleLength: DEFAULT_CYCLE_LENGTH, periodLength: DEFAULT_PERIOD_LENGTH, ...cycle, periods: next, periodStarts: undefined };
}

// Log a full period range in one shot (manual entry) — replaces any period that starts on the same date
export function logPeriodRange(cycle, start, end) {
  const periods = normalizePeriods(cycle).filter(p => p.start !== start);
  const next = [...periods, { start, end: end || null }].sort((a, b) => a.start.localeCompare(b.start));
  return { cycleLength: DEFAULT_CYCLE_LENGTH, periodLength: DEFAULT_PERIOD_LENGTH, ...cycle, periods: next, periodStarts: undefined };
}

// Set/clear the end date on targetKey: closes the most recent open period starting on/before it,
// or reopens it if targetKey is already logged as that period's end (correcting a mistake)
export function togglePeriodEnd(cycle, targetKey) {
  const periods = normalizePeriods(cycle);
  const endIdx = periods.findIndex(p => p.end === targetKey);
  let next = periods;
  if (endIdx >= 0) {
    next = periods.map((p, i) => (i === endIdx ? { ...p, end: null } : p));
  } else {
    const openIdx = periods.map((p, i) => ({ p, i })).reverse().find(({ p }) => !p.end && p.start <= targetKey)?.i;
    if (openIdx !== undefined) next = periods.map((p, i) => (i === openIdx ? { ...p, end: targetKey } : p));
  }
  return { cycleLength: DEFAULT_CYCLE_LENGTH, periodLength: DEFAULT_PERIOD_LENGTH, ...cycle, periods: next, periodStarts: undefined };
}

// --- "Last time" lookup ---

// Most recent day (excluding excludeKey) with at least one entry tagged with `pattern`
export function getLastSessionForPattern(log, pattern, excludeKey) {
  const dates = Object.keys(log)
    .filter(isDateKey)
    .filter(k => k !== excludeKey)
    .sort((a, b) => b.localeCompare(a));

  for (const date of dates) {
    const entries = log[date].filter(e => e.category === pattern);
    if (entries.length > 0) return { date, entries };
  }
  return null;
}

// Most recent day (excluding excludeKey) with a logged entry for this exact exercise name (case-insensitive)
export function getLastEntryForExercise(log, exerciseName, excludeKey) {
  const name = exerciseName.trim().toLowerCase();
  if (!name) return null;

  const dates = Object.keys(log)
    .filter(isDateKey)
    .filter(k => k !== excludeKey)
    .sort((a, b) => b.localeCompare(a));

  for (const date of dates) {
    const entry = log[date].find(e => e.exercise.toLowerCase() === name);
    if (entry) return { date, entry };
  }
  return null;
}

function bestSet(entry) {
  return entry.sets.reduce(
    (best, s) => {
      const strength = s.weight ? estimateOneRepMax(s.weight, s.reps) : s.reps;
      return strength > best.strength ? { strength, weight: s.weight, reps: s.reps } : best;
    },
    { strength: 0, weight: null, reps: 0 }
  );
}

// For each exercise in a past session, find today's matching entry (if any) and compare best sets
export function compareToLastSession(lastEntries, todayEntries) {
  return lastEntries.map(entry => {
    const match = todayEntries.find(e => e.exercise.toLowerCase() === entry.exercise.toLowerCase());
    const last = bestSet(entry);
    const today = match ? bestSet(match) : null;
    const direction = !today ? null : today.strength > last.strength ? "up" : today.strength < last.strength ? "down" : "same";
    return { exercise: entry.exercise, last, today, direction, loggedToday: !!match };
  });
}

const LOCAL_BACKUP_PREFIX = "shitbucket:workout-backup:";
const MAX_LOCAL_BACKUPS = 5;

// Rotating local safety-net snapshots for an idea, most recent first
export function loadLocalBackups(ideaId) {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_BACKUP_PREFIX + ideaId);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Best-effort — silently no-ops if localStorage is full or unavailable
export function saveLocalBackup(ideaId, log) {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalBackups(ideaId);
    if (existing[0] && JSON.stringify(existing[0].log) === JSON.stringify(log)) return;
    const next = [{ savedAt: new Date().toISOString(), log }, ...existing].slice(0, MAX_LOCAL_BACKUPS);
    localStorage.setItem(LOCAL_BACKUP_PREFIX + ideaId, JSON.stringify(next));
  } catch {
    // localStorage full/unavailable - this is only a best-effort safety net
  }
}

// --- Movement pattern guess from an exercise name ---
// First matching rule wins, so more specific names come before general ones
// (e.g. "split squat" is a lunge, "leg press" is a squat, "leg curl" is isolation).
const PATTERN_RULES = [
  ["isolation", /\b(curls?|extensions?|raises?|fl(y|ies|yes)|kickbacks?|shrugs?|pec ?deck|crossovers?|pullovers?|adduct|abduct|calf|wrist)\b/],
  ["lunge",     /\b(lunges?|split squats?|bulgarian|step ?ups?|reverse lunge|walking lunge|cossack)\b/],
  ["hinge",     /\b(deadlifts?|rdl|romanian|hip thrusts?|glute bridges?|good mornings?|swings?|hyperextensions?|back extensions?|rack pulls?|clean|snatch)\b/],
  ["squat",     /\b(squats?|leg press|hack|goblet|front squat|box squat|wall sit|pistol)\b/],
  ["pull",      /\b(pull ?ups?|chin ?ups?|pull ?downs?|lat|rows?|face pulls?|inverted)\b/],
  ["push",      /\b(bench|press|push ?ups?|dips?|ohp|overhead|military|incline|decline|jm press)\b/],
  ["carry",     /\b(carry|carries|farmers?|suitcase|yoke|waiter)\b/],
  ["rotate",    /\b(twists?|woodchops?|wood chops?|pallof|rotations?|russian|landmine rotation|cable chop)\b/],
];

export function guessMovementPattern(name) {
  const n = (name || "").toLowerCase();
  if (!n.trim()) return null;
  for (const [pattern, re] of PATTERN_RULES) {
    if (re.test(n)) return pattern;
  }
  return null;
}

// --- Similar day lookup ---
// A day's type is the share of its sets going to legs / push / pull / core, so a leg day
// is compared with the last leg day rather than whatever was trained the day before.

// Names are checked before the movement tag: "isolation" alone doesn't say which day it
// belongs to, and a leg press may be tagged "push". First matching rule wins.
const DAY_GROUP_RULES = [
  ["core", /\b(hanging|abs?|crunch(es)?|sit ?ups?|planks?|toes to bar)\b/],
  ["legs", /\b(legs?|calf|calves|quads?|hamstrings?|glutes?|adduct\w*|abduct\w*|hip|nordic)\b/],
  ["pull", /\b(rear delts?|reverse fl(y|ies|yes)|face pulls?|shrugs?|pullovers?|lats?)\b/],
  ["push", /\b(triceps?|chest|shoulders?|lateral raises?|front raises?|side raises?|fl(y|ies|yes)|pec ?deck|crossovers?|skull ?crushers?|push ?downs?)\b/],
  ["pull", /\b(curls?|biceps?)\b/],
];
const PATTERN_DAY_GROUP = {
  squat: "legs", hinge: "legs", lunge: "legs", push: "push", pull: "pull", rotate: "core", carry: "core",
};
const SIMILAR_DAY_THRESHOLD = 0.8;
const DAY_TYPE_SHARE = 0.6;

function dayGroup(entry) {
  const name = (entry.exercise || "").toLowerCase();
  const rule = DAY_GROUP_RULES.find(([, re]) => re.test(name));
  if (rule) return rule[0];
  return PATTERN_DAY_GROUP[entry.category] || PATTERN_DAY_GROUP[guessMovementPattern(name)] || "other";
}

function setsPerGroup(entries) {
  const counts = {};
  entries.forEach(e => {
    const group = dayGroup(e);
    counts[group] = (counts[group] || 0) + e.sets.length;
  });
  return counts;
}

// Cosine similarity: 1 = same split of sets, 0 = nothing in common
function daySimilarity(a, b) {
  const size = v => Math.sqrt(Object.values(v).reduce((sum, n) => sum + n * n, 0));
  const dot = Object.keys(a).reduce((sum, g) => sum + a[g] * (b[g] || 0), 0);
  return dot ? dot / (size(a) * size(b)) : 0;
}

// "leg", "push", "pull" or "core" when one group makes up most of the day, otherwise "similar"
export function getDayType(entries) {
  const counts = setsPerGroup(entries);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const [group, sets] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
  if (!total || group === "other" || sets / total < DAY_TYPE_SHARE) return "similar";
  return group === "legs" ? "leg" : group;
}

// Date key of the most recent day before `key` that trained a similar mix, or null
export function getLastSimilarDay(log, key) {
  const entries = log[key] || [];
  if (entries.length === 0) return null;
  const target = setsPerGroup(entries);
  return Object.keys(log)
    .filter(k => isDateKey(k) && k < key && log[k]?.length > 0)
    .sort((a, b) => b.localeCompare(a))
    .find(k => daySimilarity(target, setsPerGroup(log[k])) >= SIMILAR_DAY_THRESHOLD) || null;
}
