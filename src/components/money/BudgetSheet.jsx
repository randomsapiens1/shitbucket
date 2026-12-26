"use client";
import { useEffect, useState } from "react";
import { FullScreen, PRIMARY } from "@/components/games/ui";
import { AmountInput, ErrorText, useSave } from "@/components/money/ui";
import { amountToText, parseAmount } from "@/lib/finance";
import { saveBudget } from "@/lib/financeDb";

export default function BudgetSheet({ open, budget, space, onSaved, onClose }) {
  const [amount, setAmount] = useState("");
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setAmount(budget ? amountToText(budget) : "");
    setError(null);
    // Not on every refresh, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const minor = parseAmount(amount);
  const save = () => run(async () => {
    await saveBudget(space.id, minor);
    onSaved();
  });

  return (
    <FullScreen
      open={open}
      title="Monthly budget"
      subtitle="What the home costs in a month, bills included"
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!minor || busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <AmountInput value={amount} onChange={setAmount} label="Monthly budget" />
      <p className="text-[13px] text-black/50 mt-3">Used every month. Your year of expenses is 12 times this.</p>
    </FullScreen>
  );
}
