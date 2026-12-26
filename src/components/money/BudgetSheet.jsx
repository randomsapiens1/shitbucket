"use client";
import { useEffect, useState } from "react";
import { FullScreen, PRIMARY, Section } from "@/components/games/ui";
import { AmountInput, ErrorText, RED, useSave } from "@/components/money/ui";
import { CATEGORIES, CURRENCY_SYMBOL, TOTAL_BUDGET, amountToText, formatMoney, parseAmount } from "@/lib/finance";
import { saveBudgets } from "@/lib/financeDb";

const KEYS = [TOTAL_BUDGET, ...CATEGORIES.map(c => c.key)];

// One budget for the month, optionally divided into category limits
export default function BudgetSheet({ open, budgets, space, onSaved, onClose }) {
  const [texts, setTexts] = useState({});
  const [initial, setInitial] = useState({});
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    const start = Object.fromEntries(budgets.map(b => [b.category, amountToText(b.limit_minor)]));
    setTexts(start);
    setInitial(start);
    setError(null);
    // Not on every refresh, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isBad = (key) => !!(texts[key] || "").trim() && !parseAmount(texts[key]);
  const anyBad = KEYS.some(isBad);
  const total = parseAmount(texts[TOTAL_BUDGET] || "");
  const divided = CATEGORIES.reduce((n, c) => n + (parseAmount(texts[c.key] || "") || 0), 0);

  const save = () => run(async () => {
    const changed = {};
    for (const key of KEYS) {
      if ((texts[key] || "") !== (initial[key] || "")) changed[key] = parseAmount(texts[key]);
    }
    await saveBudgets(space.id, changed);
    onSaved();
  });

  return (
    <FullScreen
      open={open}
      title="Monthly budget"
      subtitle="Applies to every month"
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={anyBad || busy} className={PRIMARY}>{busy ? "Saving…" : "Save budget"}</button>
        </>
      }
    >
      <Section title="Total for the month">
        <AmountInput value={texts[TOTAL_BUDGET] || ""} onChange={(v) => setTexts(t => ({ ...t, [TOTAL_BUDGET]: v }))} label="Total budget" />
        <p className="text-[13px] text-black/50 mt-2">Every expense counts, recurring costs included. Money put into goals doesn&apos;t.</p>
      </Section>
      <Section title="Category limits" hint="Optional">
      <div className="flex flex-col gap-2">
        {CATEGORIES.map(c => (
          <label key={c.key} className={`flex items-center gap-3 h-14 rounded-[18px] bg-[#F5F5F5] px-4 ${isBad(c.key) ? "ring-2 ring-[#D13438]" : ""}`}>
            <span className="flex-1 text-[15px] truncate">{c.label}</span>
            <span className="text-[16px] text-black/40">{CURRENCY_SYMBOL}</span>
            <input
              inputMode="decimal"
              value={texts[c.key] || ""}
              onChange={(e) => setTexts(t => ({ ...t, [c.key]: e.target.value }))}
              placeholder="No limit"
              aria-label={`${c.label} limit`}
              aria-invalid={isBad(c.key)}
              className="w-24 bg-transparent text-right text-[17px] font-semibold tabular-nums outline-none placeholder:text-black/30 placeholder:font-normal"
            />
          </label>
        ))}
      </div>
      {total && divided > 0 && (
        <p className="text-[13px] mt-3" style={{ color: divided > total ? RED : "rgba(0,0,0,0.5)" }}>
          {divided > total
            ? `These add up to ${formatMoney(divided)}, which is ${formatMoney(divided - total)} more than the total.`
            : `${formatMoney(divided)} divided up, ${formatMoney(total - divided)} not assigned.`}
        </p>
      )}
      </Section>
    </FullScreen>
  );
}
