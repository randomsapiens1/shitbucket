"use client";
import { useState } from "react";
import { ACCENT } from "@/components/games/ui";
import { CURRENCY_SYMBOL } from "@/lib/finance";

export const RED = "#D13438";
export const PLANNED = "#F9BFA6"; // light orange: not spent yet, but spoken for
export const FIELD = "w-full h-14 rounded-[18px] bg-[#F5F5F5] px-4 text-[17px] outline-none placeholder:text-black/30";
export const SMALL_BUTTON = "h-10 px-4 rounded-full bg-[#F0F0F0] text-[14px] font-semibold sb-press disabled:opacity-40";

// Runs one save at a time; keeps the sheet open with a message if it fails
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e.message || "That didn't save. Check your connection and try again.");
    }
    setBusy(false);
  }
  return { busy, error, setError, run };
}

export function ErrorText({ children }) {
  if (!children) return null;
  return <p role="alert" className="text-[14px] mb-3" style={{ color: RED }}>{children}</p>;
}

export function AmountInput({ value, onChange, label = "Amount" }) {
  return (
    <label className="flex items-center gap-2 h-20 rounded-[22px] bg-[#F5F5F5] px-5">
      <span className="text-[26px] font-semibold text-black/40">{CURRENCY_SYMBOL}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        aria-label={label}
        className="flex-1 min-w-0 bg-transparent text-[34px] font-bold tracking-[-0.03em] tabular-nums outline-none placeholder:text-black/20"
      />
    </label>
  );
}

export function DateInput({ value, onChange, label = "Date" }) {
  return (
    <input
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className={`${FIELD} min-w-0 appearance-none`}
    />
  );
}

// Progress towards a limit or a target. planned: how far it will get once known costs
// are paid, drawn lighter behind. The numbers beside it carry the meaning.
export function Meter({ percent, planned, over, label }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative h-1.5 rounded-full bg-[#E4E4E4] overflow-hidden"
    >
      {planned != null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${planned}%`, background: PLANNED }} />}
      <div
        className="relative h-full rounded-full transition-[width] duration-500"
        style={{ width: `${percent}%`, background: over ? RED : ACCENT, transitionTimingFunction: "var(--ease-calm)" }}
      />
    </div>
  );
}

// Delete with a second tap to confirm
export function DeleteButton({ label, question, onDelete, busy }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button onClick={() => setAsking(true)} className="w-full h-11 text-[14px] font-medium" style={{ color: RED }}>{label}</button>
    );
  }
  return (
    <div className="mt-2">
      <p className="text-[14px] mb-3">{question}</p>
      <div className="flex gap-2">
        <button onClick={() => setAsking(false)} className="flex-1 h-12 rounded-[16px] bg-[#F5F5F5] text-[15px] font-semibold">Cancel</button>
        <button onClick={onDelete} disabled={busy} className="flex-1 h-12 rounded-[16px] text-white text-[15px] font-semibold disabled:opacity-40" style={{ background: RED }}>{label}</button>
      </div>
    </div>
  );
}
