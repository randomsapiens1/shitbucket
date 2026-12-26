"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY } from "@/components/games/ui";
import { AmountInput, DateInput, DeleteButton, ErrorText, FIELD, useSave } from "@/components/money/ui";
import { CATEGORIES, amountToText, categoryOf, parseAmount } from "@/lib/finance";
import { deleteTransaction, saveTransaction } from "@/lib/financeDb";

// Add or change an expense or income.
// entry: a saved transaction, or { kind, occurred_on } plus anything to prefill for a new one
export default function EntrySheet({ open, entry, space, people, userId, onSaved, onClose }) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(null);
  const [note, setNote] = useState("");
  const [paidBy, setPaidBy] = useState(userId);
  const [date, setDate] = useState("");
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setAmount(entry.amount_minor ? amountToText(entry.amount_minor) : "");
    setCategory(entry.category || null);
    setNote(entry.note || "");
    setPaidBy(entry.id ? entry.paid_by : entry.paid_by || userId);
    setDate(entry.occurred_on);
    setError(null);
    // Only when a different entry opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry]);

  const isExpense = entry?.kind === "expense";
  const minor = parseAmount(amount);
  const valid = minor && date && (!isExpense || category);
  const known = CATEGORIES.some(c => c.key === category) || !category;
  const categories = known ? CATEGORIES : [...CATEGORIES, categoryOf(category)];

  const save = () => run(async () => {
    await saveTransaction({
      id: entry.id,
      space_id: space.id,
      kind: entry.kind,
      amount_minor: minor,
      category: isExpense ? category : null,
      note: note.trim(),
      paid_by: paidBy,
      occurred_on: date,
      // Marking a recurring cost as paid
      ...(!entry.id && entry.recurring_id ? { recurring_id: entry.recurring_id, recurring_month: entry.recurring_month } : {}),
    });
    onSaved(date);
  });

  const remove = () => run(async () => {
    await deleteTransaction(entry.id);
    onSaved(entry.occurred_on);
  });

  const noun = isExpense ? "expense" : "income";
  return (
    <FullScreen
      open={open}
      title={entry?.id ? `Edit ${noun}` : entry?.recurring_id ? `Pay ${entry.note}` : `Add ${noun}`}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!valid || busy} className={PRIMARY}>{busy ? "Saving…" : entry?.recurring_id && !entry.id ? "Mark as paid" : "Save"}</button>
        </>
      }
    >
      <Section title="Amount">
        <AmountInput value={amount} onChange={setAmount} />
      </Section>
      {isExpense && (
        <Section title="Category">
          <Pills
            options={categories.map(c => ({ key: c.key, label: c.label }))}
            value={category}
            onChange={setCategory}
          />
        </Section>
      )}
      <Section title={isExpense ? "Paid by" : "Earned by"}>
        <Pills options={people.map(p => ({ key: p.id, label: p.name }))} value={paidBy} onChange={(v) => v && setPaidBy(v)} />
      </Section>
      <Section title="Date">
        <DateInput value={date} onChange={setDate} />
      </Section>
      <Section title="Note" hint="Optional">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={isExpense ? "Weekly shop, train tickets…" : "Salary, freelance…"}
          aria-label="Note"
          className={FIELD}
        />
      </Section>
      {entry?.id && (
        <DeleteButton label={`Delete ${noun}`} question={`Delete this ${noun} for both of you?`} onDelete={remove} busy={busy} />
      )}
    </FullScreen>
  );
}
