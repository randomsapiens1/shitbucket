"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY } from "@/components/games/ui";
import { AmountInput, DeleteButton, ErrorText, FIELD, useSave } from "@/components/money/ui";
import { CATEGORIES, amountToText, categoryOf, parseAmount } from "@/lib/finance";
import { deleteRecurring, saveRecurring } from "@/lib/financeDb";

// Add or change a cost that comes back every month. item: null for a new one
export default function RecurringSheet({ open, item, space, people, userId, onSaved, onClose }) {
  const [category, setCategory] = useState(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const [paidBy, setPaidBy] = useState(userId);
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setCategory(item?.category || null);
    setName(item?.name || "");
    setAmount(item ? amountToText(item.amount_minor) : "");
    setDay(String(item?.due_day || 1));
    setPaidBy(item?.paid_by || userId);
    setError(null);
    // Only when the form opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item]);

  const minor = parseAmount(amount);
  const dueDay = Number(day);
  const dayOk = Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31;

  const save = () => run(async () => {
    await saveRecurring({
      id: item?.id,
      space_id: space.id,
      name: name.trim() || categoryOf(category).label,
      category,
      amount_minor: minor,
      due_day: dueDay,
      paid_by: paidBy,
    });
    onSaved();
  });
  const remove = () => run(async () => {
    await deleteRecurring(item.id);
    onSaved();
  });

  return (
    <FullScreen
      open={open}
      title={item ? "Edit recurring cost" : "Add recurring cost"}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!category || !minor || !dayOk || busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <Section title="Category">
        <Pills options={CATEGORIES.map(c => ({ key: c.key, label: c.label }))} value={category} onChange={(v) => v && setCategory(v)} />
      </Section>
      <Section title="Name" hint="Optional">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder={category ? categoryOf(category).label : "Internet, Netflix…"}
          aria-label="Name"
          className={FIELD}
        />
      </Section>
      <Section title="Amount per month" hint="You can change it when you pay">
        <AmountInput value={amount} onChange={setAmount} />
      </Section>
      <Section title="Due day of the month">
        <input
          inputMode="numeric"
          value={day}
          onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
          aria-label="Due day"
          aria-invalid={!dayOk}
          className={FIELD}
        />
        {day && !dayOk && <p className="text-[13px] mt-2 text-black/55">Pick a day from 1 to 31.</p>}
      </Section>
      <Section title="Usually paid by">
        <Pills options={people.map(p => ({ key: p.id, label: p.name }))} value={paidBy} onChange={(v) => v && setPaidBy(v)} />
      </Section>
      {item && (
        <DeleteButton
          label="Delete recurring cost"
          question={`Stop tracking ${item.name}? Payments you've already recorded stay.`}
          onDelete={remove}
          busy={busy}
        />
      )}
    </FullScreen>
  );
}
