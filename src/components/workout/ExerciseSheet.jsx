"use client";
import { useEffect, useMemo, useState } from "react";
import { MOVEMENT_PATTERNS, getLastEntryForExercise, guessMovementPattern } from "@/lib/workoutLog";

const INK = "#111111";
const ORANGE = "#F26B3A";
const WEIGHT_STEP = 2.5;

function shortDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function formatSets(sets) {
  return sets.map(s => (s.weight ? `${s.weight}×${s.reps}` : `${s.reps} reps`)).join(", ");
}

function toDraftSets(sets) {
  return sets.map(s => ({ weight: s.weight ?? "", reps: s.reps ?? "" }));
}

function Stepper({ value, onChange, step, placeholder, decimals }) {
  function bump(dir) {
    const current = parseFloat(value);
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.max(0, Math.round((base + dir * step) * 10) / 10);
    onChange(decimals ? String(next) : String(Math.round(next)));
  }
  return (
    <div className="flex items-center bg-[#F5F5F5] rounded-2xl h-12 overflow-hidden">
      <button onClick={() => bump(-1)} className="w-11 h-full flex items-center justify-center text-[20px] text-black/50 active:bg-black/5" aria-label="Decrease">−</button>
      <input
        type="number"
        inputMode={decimals ? "decimal" : "numeric"}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="no-spin flex-1 min-w-0 bg-transparent text-center text-[18px] font-semibold tabular-nums outline-none placeholder:text-black/25"
      />
      <button onClick={() => bump(1)} className="w-11 h-full flex items-center justify-center text-[20px] text-black/50 active:bg-black/5" aria-label="Increase">+</button>
    </div>
  );
}

// Bottom sheet for adding or editing one exercise entry.
// `entry` is null when adding. onSave({ exercise, category, sets }) receives cleaned sets.
export default function ExerciseSheet({ open, entry, log, selected, knownExercises, onSave, onDelete, onClose }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [sets, setSets] = useState([{ weight: "", reps: "" }]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Once the movement is picked by hand, the name no longer changes it
  const [categoryTouched, setCategoryTouched] = useState(false);

  // Reset the form every time the sheet opens
  useEffect(() => {
    if (!open) return;
    setName(entry?.exercise || "");
    setCategory(entry?.category || "");
    setSets(entry ? toDraftSets(entry.sets) : [{ weight: "", reps: "" }]);
    setConfirmDelete(false);
    setCategoryTouched(!!entry?.category);
  }, [open, entry]);

  // Lock page scroll behind the sheet
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const query = name.trim().toLowerCase();
  const suggestions = useMemo(() => {
    const list = query
      ? knownExercises.filter(n => n.toLowerCase().includes(query) && n.toLowerCase() !== query)
      : knownExercises;
    return list.slice(0, 8);
  }, [knownExercises, query]);

  const last = useMemo(() => getLastEntryForExercise(log, name, selected), [log, name, selected]);
  const setsEmpty = sets.every(s => s.weight === "" && s.reps === "");

  // Movement for a name: what it was tagged last time, otherwise a guess from the name
  function autoCategory(n) {
    if (categoryTouched) return;
    const prev = getLastEntryForExercise(log, n, selected);
    setCategory(prev?.entry.category || guessMovementPattern(n) || "");
  }

  function changeName(n) {
    setName(n);
    autoCategory(n);
  }

  function pickExercise(n) {
    changeName(n);
    const prev = getLastEntryForExercise(log, n, selected);
    if (prev && setsEmpty) setSets(toDraftSets(prev.entry.sets));
  }

  function updateSet(idx, field, value) {
    setSets(prev => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  }

  function addSet() {
    // Copy the previous set: most sets repeat the same weight and reps
    setSets(prev => [...prev, { ...(prev[prev.length - 1] || { weight: "", reps: "" }) }]);
  }

  function removeSet(idx) {
    setSets(prev => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  const cleaned = sets
    .map(s => ({
      weight: s.weight === "" ? null : Number(s.weight),
      reps: s.reps === "" ? null : Number(s.reps),
    }))
    .filter(s => s.reps !== null && !isNaN(s.reps) && s.reps > 0);
  const canSave = name.trim() && cleaned.length > 0;

  function save() {
    if (!canSave) return;
    onSave({ exercise: name.trim(), category: category || null, sets: cleaned });
  }

  return (
    <div className={`fixed inset-0 z-50 ${open ? "pointer-events-auto" : "pointer-events-none"}`} aria-hidden={!open}>
      {/* Full-screen page that slides up */}
      {/* Dims the page behind the panel on tablet and up; tap to close */}
      <div onClick={onClose} className={`sb-sheet-backdrop ${open ? "is-open" : ""}`} />
      <div
        className={`sb-sheet bg-white flex flex-col ${open ? "is-open" : ""}`}
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="w-full max-w-xl mx-auto flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-5 pt-4 pb-4">
          <h2 className="text-[26px] font-bold tracking-[-0.03em]">{entry ? "Edit exercise" : "Add exercise"}</h2>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 -mr-1.5 rounded-full bg-[#F2F2F2] flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4">
          {/* Exercise name */}
          <input
            value={name}
            onChange={(e) => changeName(e.target.value)}
            placeholder="Exercise name"
            autoCapitalize="words"
            className="w-full h-14 px-4 rounded-2xl bg-[#F5F5F5] text-[18px] font-semibold outline-none placeholder:text-black/30 placeholder:font-medium"
          />

          {suggestions.length > 0 && (
            <div className="flex gap-2 overflow-x-auto mt-3 -mx-5 px-5 pb-1 [scrollbar-width:none]">
              {suggestions.map(n => (
                <button
                  key={n}
                  onClick={() => pickExercise(n)}
                  className="shrink-0 h-9 px-3.5 rounded-full border border-black/10 text-[14px] font-medium capitalize active:bg-black/5"
                >
                  {n}
                </button>
              ))}
            </div>
          )}

          {/* Last time */}
          {last && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#FFF3EE] px-4 py-3">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-black/50">Last time · {shortDate(last.date)}</p>
                <p className="text-[15px] font-semibold tabular-nums truncate">{formatSets(last.entry.sets)}</p>
              </div>
              <button
                onClick={() => setSets(toDraftSets(last.entry.sets))}
                className="shrink-0 h-9 px-3.5 rounded-full text-[13px] font-semibold text-white"
                style={{ background: ORANGE }}
              >
                Repeat
              </button>
            </div>
          )}

          {/* Movement pattern */}
          <p className="text-[13px] font-medium text-black/50 mt-5 mb-2">Movement</p>
          <div className="flex flex-wrap gap-2">
            {MOVEMENT_PATTERNS.map(p => {
              const on = category === p;
              return (
                <button
                  key={p}
                  onClick={() => { setCategory(on ? "" : p); setCategoryTouched(true); }}
                  className="h-9 px-3.5 rounded-full text-[14px] font-medium capitalize transition-colors"
                  style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
                >
                  {p}
                </button>
              );
            })}
          </div>

          {/* Sets */}
          <div className="flex items-center mt-6 mb-2 text-[13px] font-medium text-black/50">
            <span className="w-8">Set</span>
            <span className="flex-1 text-center">kg</span>
            <span className="w-2" />
            <span className="flex-1 text-center">Reps</span>
            <span className="w-8" />
          </div>
          <div className="flex flex-col gap-2">
            {sets.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 text-[15px] font-semibold text-black/40 tabular-nums">{idx + 1}</span>
                <div className="flex-1 min-w-0"><Stepper value={s.weight} onChange={(v) => updateSet(idx, "weight", v)} step={WEIGHT_STEP} placeholder="—" decimals /></div>
                <div className="flex-1 min-w-0"><Stepper value={s.reps} onChange={(v) => updateSet(idx, "reps", v)} step={1} placeholder="0" /></div>
                <button
                  onClick={() => removeSet(idx)}
                  disabled={sets.length === 1}
                  aria-label={`Remove set ${idx + 1}`}
                  className="w-7 h-7 flex items-center justify-center text-black/30 disabled:opacity-0"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
            ))}
          </div>
          <button onClick={addSet} className="w-full h-12 mt-2 rounded-2xl border border-dashed border-black/15 text-[15px] font-semibold text-black/60 active:bg-black/5">
            + Add set
          </button>
          <p className="text-[12px] text-black/35 mt-2">Leave kg empty for bodyweight exercises.</p>
        </div>

        {/* Footer */}
        <div className="px-5 pt-3 pb-4 border-t border-black/[0.06] flex items-center gap-3">
          {entry && (
            confirmDelete ? (
              <button onClick={onDelete} className="h-12 px-4 rounded-2xl text-[15px] font-semibold text-white bg-[#D64545]">Confirm</button>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="h-12 px-4 rounded-2xl text-[15px] font-semibold text-[#D64545] bg-[#FBEDED]">Delete</button>
            )
          )}
          <button
            onClick={save}
            disabled={!canSave}
            className="flex-1 h-12 rounded-2xl text-[16px] font-semibold text-white bg-[#111] disabled:opacity-30 transition-opacity"
          >
            {entry ? "Save changes" : "Log exercise"}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
