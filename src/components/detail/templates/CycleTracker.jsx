"use client";
import { useState } from "react";
import Section from "@/components/ui/Section";
import {
  getPhaseForDate,
  togglePeriodStart,
  togglePeriodEnd,
  logPeriodRange,
  normalizePeriods,
  getOpenPeriod,
  DEFAULT_CYCLE_LENGTH,
  DEFAULT_PERIOD_LENGTH,
} from "@/lib/workoutLog";

export default function CycleTracker({ idea, onUpdate, selected, selectedLabel }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualStart, setManualStart] = useState(selected);
  const [manualEnd, setManualEnd] = useState("");
  const cycle = idea.template_data?.__cycle || null;
  const phase = getPhaseForDate(cycle, selected);
  const periods = normalizePeriods(cycle);
  const isStart = periods.some(p => p.start === selected);
  const isEnd = periods.some(p => p.end === selected);
  const openPeriod = getOpenPeriod(cycle);
  const canLogEnd = !!openPeriod && selected >= openPeriod.start;

  function updateCycle(patch) {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      data.__cycle = {
        cycleLength: DEFAULT_CYCLE_LENGTH,
        periodLength: DEFAULT_PERIOD_LENGTH,
        periods: [],
        ...(data.__cycle || {}),
        ...patch,
      };
      i.template_data = data;
    });
  }

  function logPeriodStart() {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      data.__cycle = togglePeriodStart(data.__cycle, selected);
      i.template_data = data;
    });
  }

  function logPeriodEnd() {
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      data.__cycle = togglePeriodEnd(data.__cycle, selected);
      i.template_data = data;
    });
  }

  function openManualEntry() {
    setManualStart(selected);
    setManualEnd("");
    setManualOpen(true);
  }

  function saveManualEntry() {
    if (!manualStart) return;
    if (manualEnd && manualEnd < manualStart) return;
    onUpdate(i => {
      const data = { ...(i.template_data || {}) };
      data.__cycle = logPeriodRange(data.__cycle, manualStart, manualEnd);
      i.template_data = data;
    });
    setManualOpen(false);
  }

  return (
    <Section label="cycle">
      {phase ? (
        <div className="bg-[#FFF8EE] border-2 border-black/10 rounded-xl px-3 py-2.5 mb-3">
          <span className="bg-black text-white text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md">
            {phase.label} · day {phase.cycleDay}
          </span>
          <p className="text-[calc((11/12)*var(--base-font-size))] font-bold text-black/60 mt-1.5">{phase.note}</p>
          {phase.overdue && (
            <p className="text-[10px] font-bold text-[#FF6A00] mt-1.5">
              period seems overdue vs your average — log it below once it starts
            </p>
          )}
        </div>
      ) : (
        <p className="text-[calc((12/12)*var(--base-font-size))] font-bold text-black/30 py-1 mb-3">
          log a period start date to see phase estimates.
        </p>
      )}

      {openPeriod && openPeriod.start !== selected && (
        <p className="text-[10px] font-bold text-black/40 mb-2">period ongoing since {openPeriod.start} — log its end once it stops.</p>
      )}

      <div className="flex flex-col gap-2">
        <button
          onClick={logPeriodStart}
          className={`w-full border-2 border-black rounded-xl px-4 py-2.5 text-[calc((12/12)*var(--base-font-size))] font-extrabold shadow-hard-sm transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px] ${
            isStart ? "bg-[#FF6A00] text-white" : "bg-white text-black hover:bg-[#FF6A00] hover:text-white"
          }`}
        >
          {isStart ? `period started ${selectedLabel}` : `log period start on ${selectedLabel}`}
        </button>

        {(canLogEnd || isEnd) && (
          <button
            onClick={logPeriodEnd}
            className={`w-full border-2 border-black rounded-xl px-4 py-2.5 text-[calc((12/12)*var(--base-font-size))] font-extrabold shadow-hard-sm transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px] ${
              isEnd ? "bg-black text-white" : "bg-white text-black hover:bg-black hover:text-white"
            }`}
          >
            {isEnd ? `period ended ${selectedLabel}` : `log period end on ${selectedLabel}`}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between mt-3">
        <button
          onClick={() => (manualOpen ? setManualOpen(false) : openManualEntry())}
          className="text-[10px] font-extrabold uppercase tracking-wide text-black/30 hover:text-black transition"
        >
          {manualOpen ? "hide manual entry" : "+ manual entry"}
        </button>
        <button
          onClick={() => setSettingsOpen(o => !o)}
          className="text-[10px] font-extrabold uppercase tracking-wide text-black/30 hover:text-black transition"
        >
          {settingsOpen ? "hide settings" : "cycle settings"}
        </button>
      </div>

      {manualOpen && (
        <div className="bg-[#FFF8EE] border-2 border-black/10 rounded-xl p-3 mt-2">
          <div className="flex items-center gap-3 mb-2">
            <label className="flex-1">
              <span className="block text-[9px] font-extrabold uppercase text-black/40 mb-1">start</span>
              <input
                type="date"
                className="w-full bg-white border-2 border-black/20 focus:border-black rounded-lg px-2 py-1.5 text-center text-black text-[calc((11/12)*var(--base-font-size))] font-bold outline-none transition"
                value={manualStart}
                onChange={(e) => setManualStart(e.target.value)}
              />
            </label>
            <label className="flex-1">
              <span className="block text-[9px] font-extrabold uppercase text-black/40 mb-1">end (optional)</span>
              <input
                type="date"
                className="w-full bg-white border-2 border-black/20 focus:border-black rounded-lg px-2 py-1.5 text-center text-black text-[calc((11/12)*var(--base-font-size))] font-bold outline-none transition"
                value={manualEnd}
                min={manualStart}
                onChange={(e) => setManualEnd(e.target.value)}
              />
            </label>
          </div>
          <button
            onClick={saveManualEntry}
            disabled={!manualStart}
            className="w-full bg-black text-white border-2 border-black rounded-xl px-4 py-2 text-[calc((12/12)*var(--base-font-size))] font-extrabold shadow-hard-sm transition-all active:shadow-none active:translate-x-[3px] active:translate-y-[3px] hover:bg-[#FF6A00] hover:text-white disabled:opacity-40"
          >
            log period
          </button>
        </div>
      )}

      {settingsOpen && (
        <div className="flex items-center gap-3 mt-2">
          <label className="flex-1">
            <span className="block text-[9px] font-extrabold uppercase text-black/40 mb-1">avg cycle length</span>
            <input
              type="number"
              inputMode="numeric"
              className="w-full bg-white border-2 border-black/20 focus:border-black rounded-lg px-3 py-1.5 text-center text-black text-[calc((12/12)*var(--base-font-size))] font-bold outline-none transition"
              value={cycle?.cycleLength ?? DEFAULT_CYCLE_LENGTH}
              onChange={(e) => updateCycle({ cycleLength: Number(e.target.value) || DEFAULT_CYCLE_LENGTH })}
            />
          </label>
          <label className="flex-1">
            <span className="block text-[9px] font-extrabold uppercase text-black/40 mb-1">period length (est.)</span>
            <input
              type="number"
              inputMode="numeric"
              className="w-full bg-white border-2 border-black/20 focus:border-black rounded-lg px-3 py-1.5 text-center text-black text-[calc((12/12)*var(--base-font-size))] font-bold outline-none transition"
              value={cycle?.periodLength ?? DEFAULT_PERIOD_LENGTH}
              onChange={(e) => updateCycle({ periodLength: Number(e.target.value) || DEFAULT_PERIOD_LENGTH })}
            />
          </label>
        </div>
      )}

      <p className="text-[9px] font-bold text-black/30 mt-3">
        estimated from your dates, not a medical prediction — go by how you actually feel.
      </p>
    </Section>
  );
}
