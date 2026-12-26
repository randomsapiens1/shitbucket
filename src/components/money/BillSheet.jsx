"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY } from "@/components/games/ui";
import { AmountInput, DeleteButton, ErrorText, FIELD, useSave } from "@/components/money/ui";
import { amountToText, categoryOf, parseAmount, pickableCategories } from "@/lib/finance";
import { deleteRecurring, saveRecurring } from "@/lib/financeDb";

// A bill that's the same every month.
// bill: a saved one, { category } to set up a suggested one, or null for any other
export default function BillSheet({ open, bill, space, categories, userId, onSaved, onClose }) {
  const [category, setCategory] = useState(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setCategory(bill?.category || null);
    setName(bill?.name || "");
    setAmount(bill?.id ? amountToText(bill.amount_minor) : "");
    setDay(String(bill?.due_day || 1));
    setError(null);
    // Only when the form opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bill]);

  const label = category ? categoryOf(category, categories).label : "";
  const minor = parseAmount(amount);
  const dueDay = Number(day);
  const dayOk = Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31;
  const suggested = !!bill && !bill.id;

  const save = () => run(async () => {
    await saveRecurring({
      id: bill?.id,
      space_id: space.id,
      name: name.trim() || label,
      category,
      amount_minor: minor,
      due_day: dueDay,
      paid_by: bill?.id ? bill.paid_by : userId,
    });
    onSaved();
  });
  const remove = () => run(async () => {
    await deleteRecurring(bill.id);
    onSaved();
  });

  return (
    <FullScreen
      open={open}
      title={bill?.id ? bill.name : suggested ? label : "Add a bill"}
      subtitle="Same every month"
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!category || !minor || !dayOk || busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <Section title="Amount per month">
        <AmountInput value={amount} onChange={setAmount} />
      </Section>
      {!suggested && (
        <>
          <Section title="Name" hint={label ? "Optional" : null}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={label || "Netflix, service charge…"} aria-label="Name" className={FIELD} />
          </Section>
          <Section title="Category">
            <Pills options={pickableCategories(categories, category)} value={category} onChange={(v) => v && setCategory(v)} />
          </Section>
        </>
      )}
      <Section title="Due day of the month">
        <input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label="Due day" aria-invalid={!dayOk} className={FIELD} />
        {day && !dayOk && <p className="text-[13px] mt-2 text-black/55">Pick a day from 1 to 31.</p>}
      </Section>
      {bill?.id && (
        <DeleteButton label="Delete bill" question={`Stop tracking ${bill.name}? Payments you've already made stay.`} onDelete={remove} busy={busy} />
      )}
    </FullScreen>
  );
}
