"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import { genId, copyToClipboard, downloadFile, timeAgo } from "@/lib/utils";
import {
  dateKey,
  getWeekDates,
  formatWeekRange,
  getMonthDateKeys,
  formatMonthLabel,
  summarizeLog,
  formatLogForPrompt,
  estimateOneRepMax,
  getPersonalRecords,
  getKnownExercises,
  isDateKey,
  loadLocalBackups,
  saveLocalBackup,
} from "@/lib/workoutLog";
import { getCycleInfo, getDayLog, describeDayLog, addDays } from "@/lib/cycle";
import LastTimeLookup from "@/components/detail/templates/LastTimeLookup";
import WorkoutDashboard from "@/components/workout/WorkoutDashboard";
import ExerciseSheet from "@/components/workout/ExerciseSheet";
import RingCard from "@/components/workout/RingCard";
import { useQuickAction } from "@/lib/quickActions";
import { useFadeOnChange } from "@/lib/motion";

// How long to wait after the last edit before pushing a Telegram backup,
// so a burst of set-logging doesn't spam the chat with one message per set.
const TELEGRAM_BACKUP_DEBOUNCE_MS = 60_000;

const PR_PREVIEW = 6;

function DayArrow({ dir, disabled, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir < 0 ? "Previous day" : "Next day"}
      className="w-8 h-8 shrink-0 rounded-full bg-[#F0F0F0] flex items-center justify-center active:bg-[#E4E4E4] disabled:opacity-30"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir < 0 ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
      </svg>
    </button>
  );
}

function IconButton({ onClick, label, status, children }) {
  const color = status === "sent" ? "#2BA88A" : status === "error" ? "#E5484D" : "#111";
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      disabled={status === "sending"}
      className="w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center disabled:opacity-50"
    >
      {status === "sent" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
      )}
    </button>
  );
}

function LocalBackupsPanel({ ideaId, onRestore, refreshKey }) {
  const [open, setOpen] = useState(false);
  const [confirmIdx, setConfirmIdx] = useState(null);

  // Re-read whenever the log changes (refreshKey) so newly-saved snapshots show up
  const backups = useMemo(() => loadLocalBackups(ideaId), [ideaId, refreshKey]);

  if (backups.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        onClick={() => { setOpen(o => !o); setConfirmIdx(null); }}
        className="w-full h-10 flex items-center justify-center gap-1.5 text-[13px] font-medium text-black/40"
      >
        Backups on this phone ({backups.length})
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div className="bg-[#F5F5F5] rounded-[22px] px-4 py-1">
          {backups.map((b, i) => (
            <div key={b.savedAt} className={`flex items-center justify-between h-12 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
              <span className="text-[14px] text-black/60">{timeAgo(new Date(b.savedAt).getTime())}</span>
              {confirmIdx === i ? (
                <div className="flex items-center gap-1">
                  <button onClick={() => setConfirmIdx(null)} className="h-8 px-3 text-[13px] font-medium text-black/45">Cancel</button>
                  <button
                    onClick={() => { onRestore(b.log); setConfirmIdx(null); setOpen(false); }}
                    className="h-8 px-3 rounded-full bg-[#F26B3A] text-white text-[13px] font-semibold"
                  >
                    Replace log
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmIdx(i)} className="h-8 px-3 rounded-full bg-white text-[13px] font-semibold">Restore</button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Renders the AI summary's lightweight markdown (**bold**) as real bold text
// and drops stray #/* characters instead of showing them literally.
function FormattedSummary({ text }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => {
        const clean = line.replace(/^#+\s*/, "");
        const parts = clean.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        return (
          <p key={i} className={clean.trim() ? "mb-1.5" : "mb-1.5 h-1"}>
            {parts.map((part, j) => {
              const bold = part.match(/^\*\*(.+)\*\*$/);
              return bold ? <strong key={j}>{bold[1]}</strong> : part.replace(/[*#]/g, "");
            })}
          </p>
        );
      })}
    </>
  );
}

export default function WorkoutLogSection({ idea, onUpdate, onOpenNav, onNavigate }) {
  const log = idea.template_data || {};
  const today = useMemo(() => new Date(), []);
  const todayKey = dateKey(today);

  const [selected, setSelected] = useState(todayKey);
  // Exercise sheet: closed (null), adding ("new"), or editing an entry (its id)
  const [sheet, setSheet] = useState(null);
  const [showAllPRs, setShowAllPRs] = useState(false);
  const dayFade = useFadeOnChange(selected);
  // "Exercise" quick action from the bottom bar: log on today
  useQuickAction("exercise", () => { setSelected(dateKey(new Date())); setSheet("new"); });

  const [summaryScope, setSummaryScope] = useState("day");
  const [aiSummary, setAiSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [summaryCopied, setSummaryCopied] = useState(false);

  const [telegramStatus, setTelegramStatus] = useState("idle");
  const telegramTimerRef = useRef(null);
  const isFirstLogRender = useRef(true);

  // The week shown everywhere is the Sat–Fri week containing the selected day
  const weekDates = useMemo(() => getWeekDates(new Date(`${selected}T00:00:00`)), [selected]);
  const knownExercises = useMemo(() => getKnownExercises(log), [log]);
  // Cycle data is logged in the Period tab (stored on this idea as template_data.__cycle)
  const cycle = idea.template_data?.__cycle || null;
  const phaseTagFor = (key) => {
    const info = getCycleInfo(cycle, key);
    if (!info) return null;
    const day = getDayLog(cycle, key);
    const parts = [info.name.toLowerCase(), `day ${info.cycleDay}`];
    parts.push(...describeDayLog(day).map(p => p.toLowerCase()));
    return parts.join(", ");
  };
  const selectedEntries = log[selected] || [];
  const selectedWeekday = new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long" });
  const selectedShort = new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", {
    ...(selected === todayKey ? { weekday: "long" } : {}), day: "numeric", month: "short",
  });
  const selectedLabel = new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "short",
  });

  const selectedDateObj = useMemo(() => new Date(`${selected}T00:00:00`), [selected]);
  const summaryDateKeys = useMemo(() => {
    if (summaryScope === "day") return [selected];
    if (summaryScope === "week") return weekDates.map(dateKey);
    return getMonthDateKeys(selectedDateObj);
  }, [summaryScope, weekDates, selectedDateObj, selected]);
  const summary = useMemo(() => summarizeLog(log, summaryDateKeys), [log, summaryDateKeys]);
  // The period to compare against: the last session before this day, last week or last month
  const previousDateKeys = useMemo(() => {
    if (summaryScope === "day") {
      const earlier = Object.keys(log).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && k < selected && (log[k] || []).length).sort();
      return earlier.length ? [earlier[earlier.length - 1]] : [];
    }
    if (summaryScope === "week") return weekDates.map(d => { const x = new Date(d); x.setDate(x.getDate() - 7); return dateKey(x); });
    return getMonthDateKeys(new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth() - 1, 1));
  }, [summaryScope, log, selected, weekDates, selectedDateObj]);
  const previousSummary = useMemo(() => summarizeLog(log, previousDateKeys), [log, previousDateKeys]);
  const ringLabels = {
    day: { thisLabel: selected === todayKey ? "today" : "this day", previousLabel: "last session" },
    week: { thisLabel: "this week", previousLabel: "last week" },
    month: { thisLabel: "this month", previousLabel: "last month" },
  }[summaryScope];
  const summaryLabel =
    summaryScope === "day" ? selectedLabel :
    summaryScope === "week" ? formatWeekRange(weekDates) :
    formatMonthLabel(selectedDateObj);

  // Best est. 1RM per exercise from every OTHER day, used to flag PR sets on the selected day
  const priorBests = useMemo(() => {
    const map = {};
    Object.entries(log).forEach(([date, entries]) => {
      if (date === selected || !isDateKey(date)) return;
      entries.forEach(e => {
        e.sets.forEach(s => {
          if (!s.weight) return;
          const est = estimateOneRepMax(s.weight, s.reps);
          if (!map[e.exercise] || est > map[e.exercise]) map[e.exercise] = est;
        });
      });
    });
    return map;
  }, [log, selected]);

  const personalRecords = useMemo(() => {
    const todaysExercises = new Set(selectedEntries.map(e => e.exercise));
    return getPersonalRecords(log).filter(pr => todaysExercises.has(pr.exercise));
  }, [log, selectedEntries]);

  useEffect(() => {
    setAiSummary(null);
    setAiError("");
    setSummaryCopied(false);
  }, [summaryScope, summaryDateKeys]);

  async function generateAiSummary() {
    setAiLoading(true);
    setAiError("");
    try {
      const res = await fetch("/api/workout-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: summaryScope,
          label: summaryLabel,
          log: formatLogForPrompt(log, summaryDateKeys, phaseTagFor),
          hasCycleData: !!cycle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate summary");
      setAiSummary(data.summary);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAiLoading(false);
    }
  }

  function saveExercise({ exercise, category, sets }) {
    const editingId = sheet !== "new" ? sheet : null;
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      const entries = data[selected] || [];
      data[selected] = editingId
        ? entries.map(e => (e.id === editingId ? { ...e, exercise, category, sets } : e))
        : [...entries, { id: genId(), exercise, category, sets }];
      i.template_data = data;
    });
    setSheet(null);
  }

  function exportBackup() {
    const payload = {
      exported_at: new Date().toISOString(),
      idea: idea.title || "Workout",
      log,
    };
    downloadFile(`workout-log-backup-${todayKey}.json`, JSON.stringify(payload, null, 2));
  }

  // Silent, automatic safety net - snapshots to this browser's localStorage on every change
  useEffect(() => {
    saveLocalBackup(idea.id, log);
  }, [idea.id, log]);

  function restoreLog(restoredLog) {
    onUpdate(i => { i.template_data = restoredLog; });
  }

  async function sendTelegramBackup() {
    setTelegramStatus("sending");
    try {
      const res = await fetch("/api/workout-backup/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: idea.title || "Workout", log }),
      });
      if (!res.ok) throw new Error();
      setTelegramStatus("sent");
      setTimeout(() => setTelegramStatus("idle"), 3000);
    } catch {
      setTelegramStatus("error");
    }
  }

  function manualTelegramBackup() {
    if (telegramTimerRef.current) clearTimeout(telegramTimerRef.current);
    sendTelegramBackup();
  }

  // Automatic off-device backup - fires a debounced push to Telegram after edits settle,
  // so a burst of logged sets doesn't spam the chat with one message each.
  useEffect(() => {
    if (isFirstLogRender.current) {
      isFirstLogRender.current = false;
      return;
    }
    if (Object.keys(log).length === 0) return;

    if (telegramTimerRef.current) clearTimeout(telegramTimerRef.current);
    telegramTimerRef.current = setTimeout(() => {
      sendTelegramBackup();
    }, TELEGRAM_BACKUP_DEBOUNCE_MS);

    return () => clearTimeout(telegramTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log]);

  function removeEntry(id) {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      const remaining = (data[selected] || []).filter(e => e.id !== id);
      if (remaining.length === 0) delete data[selected];
      else data[selected] = remaining;
      i.template_data = data;
    });
  }

  function selectDay(key) {
    setSelected(key);
    setSheet(null);
  }

  function saveWeight(kg) {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      const weights = { ...(data.__bodyweight || {}) };
      if (kg === null) delete weights[selected];
      else weights[selected] = kg;
      data.__bodyweight = weights;
      i.template_data = data;
    });
  }

  function copySummary() {
    if (!aiSummary) return;
    copyToClipboard(aiSummary);
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 2000);
  }

  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-x-10 lg:items-start">
    <WorkoutDashboard
      log={log}
      selected={selected}
      onSelect={selectDay}
      todayKey={todayKey}
      onSaveWeight={saveWeight}
      onOpenNav={onOpenNav}
      onNavigate={onNavigate}
    >
      {/* Selected day */}
      <div className="mt-6 mb-8">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-1 min-w-0">
            <DayArrow dir={-1} onClick={() => selectDay(addDays(selected, -1))} />
            <p key={selected} className={`flex items-baseline gap-2 min-w-0 px-1 ${dayFade}`}>
              <span className="text-[20px] font-bold tracking-[-0.02em] text-[#111] shrink-0">{selected === todayKey ? "Today" : selectedWeekday}</span>
              <span className="text-[14px] text-black/45 truncate">{selectedShort}</span>
            </p>
            <DayArrow dir={1} disabled={selected >= todayKey} onClick={() => selectDay(addDays(selected, 1))} />
          </div>
          <div className="flex items-center gap-2">
            <IconButton onClick={manualTelegramBackup} label="Send backup to Telegram now" status={telegramStatus}>
              <path d="M21.5 4.5L2.5 11.8l6.2 2.1 2.3 6.6 3.4-4.3 5 3.7 2.1-15.4z" /><path d="M8.7 13.9l9.4-6.6" />
            </IconButton>
            <IconButton onClick={exportBackup} label="Download full workout log backup">
              <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
            </IconButton>
          </div>
        </div>

        <div key={selected} className={dayFade}>
          {selectedEntries.length === 0 && (
            <p className="text-[15px] text-black/40 mb-4">
              {selected === todayKey ? "Nothing logged yet today." : "Nothing logged this day."}
            </p>
          )}

          {selectedEntries.length > 0 && (
            <div className="flex flex-col gap-2 mb-4">
              {selectedEntries.map((e, i) => (
                <button
                  key={e.id}
                  onClick={() => setSheet(e.id)}
                  style={{ animationDelay: `${i * 45}ms` }}
                  className="sb-press w-full text-left bg-[#F5F5F5] rounded-[20px] px-4 py-3.5 active:bg-[#EEEEEE]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[16px] font-semibold capitalize truncate">{e.exercise}</p>
                    {e.category && (
                      <span className="shrink-0 text-[12px] font-medium capitalize text-black/45">{e.category}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {e.sets.map((st, i) => {
                      const isPR = st.weight && estimateOneRepMax(st.weight, st.reps) > (priorBests[e.exercise] || 0);
                      return (
                        <span
                          key={i}
                          className="text-[13px] font-semibold tabular-nums px-2.5 py-1 rounded-full"
                          style={isPR ? { background: "#F26B3A", color: "#fff" } : { background: "#fff", color: "#111" }}
                        >
                          {isPR && "PR · "}
                          {st.weight ? `${st.weight} × ${st.reps}` : `${st.reps} reps`}
                        </span>
                      );
                    })}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => setSheet("new")}
          className="sb-press w-full h-14 rounded-[20px] bg-[#111] text-white text-[16px] font-semibold flex items-center justify-center gap-2 active:opacity-90"
        >
          <span className="text-[20px] leading-none -mt-0.5">+</span> Add exercise
        </button>

        <ExerciseSheet
          open={sheet !== null}
          entry={sheet && sheet !== "new" ? selectedEntries.find(e => e.id === sheet) || null : null}
          log={log}
          selected={selected}
          knownExercises={knownExercises}
          onSave={saveExercise}
          onDelete={() => { removeEntry(sheet); setSheet(null); }}
          onClose={() => setSheet(null)}
        />

        <LocalBackupsPanel ideaId={idea.id} refreshKey={log} onRestore={restoreLog} />
      </div>
    </WorkoutDashboard>

    {/* Right-hand column on laptop: summary first, then last time and records */}
    <div className="lg:flex lg:flex-col lg:pt-[58px]">
    <div className="lg:order-2 lg:mt-8"><LastTimeLookup log={log} /></div>

    {personalRecords.length > 0 && (
      <div className="mt-8 lg:order-3">
        <div className="flex items-baseline justify-between mb-3">
          <p className="text-[20px] font-bold tracking-[-0.02em] text-[#111]">Personal records</p>
          <p className="text-[12px] text-black/45">best set · est. 1RM</p>
        </div>
        <div className="bg-[#F5F5F5] rounded-[22px] px-4 py-1">
          {(showAllPRs ? personalRecords : personalRecords.slice(0, PR_PREVIEW)).map((pr, i) => (
            <div key={pr.exercise} className={`flex items-center gap-3 h-14 ${i > 0 ? "border-t border-black/[0.06]" : ""}`}>
              <p className="flex-1 text-[15px] font-semibold capitalize truncate">{pr.exercise}</p>
              <p className="text-[14px] font-semibold tabular-nums shrink-0">{pr.weight} × {pr.reps}</p>
              <p className="w-[64px] text-right text-[13px] text-black/45 tabular-nums shrink-0">~{Math.round(pr.est1RM)} kg</p>
            </div>
          ))}
        </div>
        {personalRecords.length > PR_PREVIEW && (
          <button onClick={() => setShowAllPRs(v => !v)} className="w-full h-10 mt-1 text-[14px] font-medium text-black/50">
            {showAllPRs ? "Show less" : `Show all ${personalRecords.length}`}
          </button>
        )}
      </div>
    )}

    {/* Summary */}
    <div className="mt-8 mb-6 lg:order-1 lg:mt-0">
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-[20px] font-bold tracking-[-0.02em] text-[#111]">Summary</p>
        <div className="flex bg-[#F0F0F0] rounded-full p-1">
          {["day", "week", "month"].map(scope => (
            <button
              key={scope}
              onClick={() => setSummaryScope(scope)}
              className="h-8 px-3.5 rounded-full text-[13px] font-semibold capitalize transition-colors"
              style={summaryScope === scope ? { background: "#fff", color: "#111", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" } : { color: "rgba(0,0,0,0.5)" }}
            >
              {scope}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-black/45 -mt-1 mb-3">
        {summaryLabel}
        {summaryScope !== "day" && summary.days > 0 && ` · ${summary.days} ${summary.days === 1 ? "session" : "sessions"}`}
      </p>

      {summary.days === 0 ? (
        <div className="bg-[#F5F5F5] rounded-[22px] p-5">
          <p className="text-[15px] text-black/45">
            Nothing logged {summaryScope === "day" ? "today" : summaryScope === "week" ? "this week" : "this month"} yet.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 mb-3">
            {[
              ["Volume", summary.volume, previousSummary.volume, "kg"],
              ["Sets", summary.sets, previousSummary.sets, "sets"],
              ["Reps", summary.reps, previousSummary.reps, "reps"],
              ["Exercises", summary.exercises, previousSummary.exercises, "exercises"],
            ].map(([label, value, previous, unit]) => (
              <RingCard key={label} label={label} value={value} previous={previous} unit={unit} {...ringLabels} />
            ))}
          </div>

          {summary.topExercises.length > 0 && (
            <div className="bg-[#F5F5F5] rounded-[22px] p-4 mb-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45 mb-2.5">Most trained</p>
              <div className="flex flex-wrap gap-1.5">
                {summary.topExercises.map(([name, count]) => (
                  <span key={name} className="h-8 px-3 rounded-full bg-white text-[13px] font-medium capitalize flex items-center gap-1.5">
                    {name}<span className="text-black/40 tabular-nums">× {count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {!aiSummary && (
            <button
              onClick={generateAiSummary}
              disabled={aiLoading}
              className="w-full h-14 rounded-[20px] border border-black/15 bg-white text-[16px] font-semibold flex items-center justify-center gap-2 active:bg-black/[0.03] disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F26B3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
              </svg>
              {aiLoading ? "Thinking…" : "AI summary"}
            </button>
          )}

          {aiError && <p className="text-[#E5484D] text-[14px] text-center mt-2">{aiError}</p>}

          {aiSummary && (
            <div className="bg-[#F5F5F5] rounded-[22px] p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F26B3A]">AI summary</p>
                <div className="flex items-center gap-1">
                  <button
                    onClick={generateAiSummary}
                    disabled={aiLoading}
                    className="h-8 px-3 rounded-full text-[13px] font-medium text-black/55 disabled:opacity-50"
                  >
                    {aiLoading ? "Thinking…" : "Redo"}
                  </button>
                  <button
                    onClick={copySummary}
                    title="Copy summary"
                    className="h-8 px-3 rounded-full bg-white text-[13px] font-semibold"
                  >
                    {summaryCopied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <div className="text-[15px] leading-relaxed text-[#111]">
                <FormattedSummary text={aiSummary} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </div>
    </div>
  );
}
