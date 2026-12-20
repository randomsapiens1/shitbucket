"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import Section from "@/components/ui/Section";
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
import { getCycleInfo, getDayLog, describeDayLog } from "@/lib/cycle";
import LastTimeLookup from "@/components/detail/templates/LastTimeLookup";
import WorkoutDashboard from "@/components/workout/WorkoutDashboard";
import ExerciseSheet from "@/components/workout/ExerciseSheet";

// How long to wait after the last edit before pushing a Telegram backup,
// so a burst of set-logging doesn't spam the chat with one message per set.
const TELEGRAM_BACKUP_DEBOUNCE_MS = 60_000;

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
        className="text-[10px] font-semibold uppercase tracking-wide text-black/30 hover:text-black transition"
      >
        {open ? "hide local backups" : "local backups"}
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 mt-2">
          {backups.map((b, i) => (
            <div key={b.savedAt} className="flex items-center justify-between bg-[#FFFFFF] border border-black/10 rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] font-bold text-black/50">{timeAgo(new Date(b.savedAt).getTime())}</span>
              {confirmIdx === i ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { onRestore(b.log); setConfirmIdx(null); setOpen(false); }}
                    className="text-[10px] font-semibold text-[#FF6A00]"
                  >
                    confirm restore
                  </button>
                  <button onClick={() => setConfirmIdx(null)} className="text-[10px] font-bold text-black/30">
                    cancel
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmIdx(i)} className="text-[10px] font-semibold text-black/40 hover:text-black transition">
                  restore
                </button>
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
    <>
    <WorkoutDashboard
      log={log}
      selected={selected}
      onSelect={selectDay}
      todayKey={todayKey}
      onSaveWeight={saveWeight}
      onOpenNav={onOpenNav}
      onNavigate={onNavigate}
    />

    <div className="h-8" />

    <Section
      label="workout log"
      onDownload={exportBackup}
      downloadTitle="Download full workout log backup"
      onTelegramBackup={manualTelegramBackup}
      telegramStatus={telegramStatus}
    >
      {/* Selected day panel */}
      <div>
        <p className="text-[20px] font-bold tracking-[-0.02em] text-[#111] mb-3">
          {selected === todayKey ? "Today" : selectedLabel}
        </p>

        {selectedEntries.length === 0 && (
          <p className="text-[15px] text-black/40 mb-4">
            {selected === todayKey ? "Nothing logged yet today." : "Nothing logged this day."}
          </p>
        )}

        {selectedEntries.length > 0 && (
          <div className="flex flex-col gap-2 mb-4">
            {selectedEntries.map(e => (
              <button
                key={e.id}
                onClick={() => setSheet(e.id)}
                className="w-full text-left bg-[#F5F5F5] rounded-[20px] px-4 py-3.5 active:bg-[#EEEEEE] transition-colors"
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

        <button
          onClick={() => setSheet("new")}
          className="w-full h-14 rounded-[20px] bg-[#111] text-white text-[16px] font-semibold flex items-center justify-center gap-2 active:opacity-90"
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
    </Section>

    <LastTimeLookup log={log} />

    {personalRecords.length > 0 && (
      <Section label="personal records">
        <div className="flex flex-col gap-1.5">
          {personalRecords.map(pr => (
            <div
              key={pr.exercise}
              className="flex items-center justify-between bg-[#FFFFFF] border border-black/10 rounded-xl px-3 py-2"
            >
              <p className="font-semibold text-black text-[calc((12/12)*var(--base-font-size))] capitalize truncate">
                {pr.exercise}
              </p>
              <p className="text-[calc((11/12)*var(--base-font-size))] font-bold text-black/60 shrink-0 ml-2">
                {pr.weight}kg × {pr.reps} <span className="text-black/30">· ~{Math.round(pr.est1RM)}kg 1RM</span>
              </p>
            </div>
          ))}
        </div>
      </Section>
    )}

    <Section label="summary">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[calc((10/12)*var(--base-font-size))] font-semibold uppercase tracking-[0.12em] text-black/40">
            {summaryLabel}
          </p>
          <div className="flex gap-1">
            <button
              onClick={() => setSummaryScope("day")}
              className={`px-2.5 py-1 rounded-lg text-[9px] font-semibold uppercase border border-black/10 transition-all ${
                summaryScope === "day" ? "bg-black text-white" : "bg-white text-black"
              }`}
            >
              day
            </button>
            <button
              onClick={() => setSummaryScope("week")}
              className={`px-2.5 py-1 rounded-lg text-[9px] font-semibold uppercase border border-black/10 transition-all ${
                summaryScope === "week" ? "bg-black text-white" : "bg-white text-black"
              }`}
            >
              week
            </button>
            <button
              onClick={() => setSummaryScope("month")}
              className={`px-2.5 py-1 rounded-lg text-[9px] font-semibold uppercase border border-black/10 transition-all ${
                summaryScope === "month" ? "bg-black text-white" : "bg-white text-black"
              }`}
            >
              month
            </button>
          </div>
        </div>

        {summary.days === 0 ? (
            <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30 py-2">
              nothing logged {summaryScope === "day" ? "today" : summaryScope === "week" ? "this week" : "this month"} yet.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-2 mb-3">
                <div className="bg-[#FFFFFF] border border-black/10 rounded-xl py-2 text-center">
                  <p className="font-semibold text-black text-[calc((16/12)*var(--base-font-size))] leading-none">{summary.days}</p>
                  <p className="text-[9px] font-semibold uppercase text-black/40 mt-1">days</p>
                </div>
                <div className="bg-[#FFFFFF] border border-black/10 rounded-xl py-2 text-center">
                  <p className="font-semibold text-black text-[calc((16/12)*var(--base-font-size))] leading-none">{summary.exercises}</p>
                  <p className="text-[9px] font-semibold uppercase text-black/40 mt-1">exercises</p>
                </div>
                <div className="bg-[#FFFFFF] border border-black/10 rounded-xl py-2 text-center">
                  <p className="font-semibold text-black text-[calc((16/12)*var(--base-font-size))] leading-none">{summary.sets}</p>
                  <p className="text-[9px] font-semibold uppercase text-black/40 mt-1">sets</p>
                </div>
                <div className="bg-[#FFFFFF] border border-black/10 rounded-xl py-2 text-center">
                  <p className="font-semibold text-black text-[calc((16/12)*var(--base-font-size))] leading-none">{summary.volume.toLocaleString()}</p>
                  <p className="text-[9px] font-semibold uppercase text-black/40 mt-1">kg vol</p>
                </div>
              </div>

              {summary.topExercises.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {summary.topExercises.map(([name, count]) => (
                    <span
                      key={name}
                      className="bg-black text-white text-[calc((10/12)*var(--base-font-size))] font-semibold px-2.5 py-1 rounded-full capitalize"
                    >
                      {name} × {count}
                    </span>
                  ))}
                </div>
              )}

              <button
                onClick={generateAiSummary}
                disabled={aiLoading}
                className="w-full flex items-center justify-center gap-1.5 border border-black/10 rounded-xl px-4 py-2.5 text-[calc((12/12)*var(--base-font-size))] font-semibold bg-white text-black shadow-hard-sm transition-all hover:bg-[#FF6A00] hover:text-white disabled:opacity-50"
              >
                {aiLoading ? "thinking..." : "ai summary"}
              </button>

              {aiError && (
                <p className="text-red-500 text-[calc((11/12)*var(--base-font-size))] font-bold text-center mt-2">{aiError}</p>
              )}

              {aiSummary && (
                <div className="mt-3 bg-white text-black border border-black/10 rounded-xl p-4">
                  <div className="flex justify-between items-start gap-2 mb-1">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-black/40">{summaryLabel}</p>
                    <button
                      onClick={copySummary}
                      title="Copy summary"
                      className={`flex items-center justify-center w-7 h-7 shrink-0 transition-all active:scale-90 ${
                        summaryCopied ? "text-[#CAFF00]" : "text-[#FF6A00] opacity-50 hover:opacity-100"
                      }`}
                    >
                      {summaryCopied ? (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                      ) : (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                      )}
                    </button>
                  </div>
                  <div className="text-[calc((12/12)*var(--base-font-size))] font-bold leading-relaxed">
                    <FormattedSummary text={aiSummary} />
                  </div>
                </div>
              )}
            </>
          )}
    </Section>
    </>
  );
}
