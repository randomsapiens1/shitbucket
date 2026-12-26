"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY } from "@/components/games/ui";
import { AmountInput, DateInput, DeleteButton, ErrorText, FIELD, useSave } from "@/components/money/ui";
import { amountToText, parseAmount, pickableCategories } from "@/lib/finance";
import { deleteTransaction, saveTransaction } from "@/lib/financeDb";

// Put money in, or add an expense.
// entry: a saved transaction, or { kind, occurred_on, category? } for a new one
export default function EntrySheet({ open, entry, space, people, categories, funds, userId, onEditCategories, onSaved, onClose }) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(null);
  const [note, setNote] = useState("");
  const [person, setPerson] = useState(userId);
  const [date, setDate] = useState("");
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setAmount(entry.id ? amountToText(entry.amount_minor) : "");
    setCategory(entry.category || null);
    setNote(entry.note || "");
    setPerson(entry.id ? entry.paid_by : userId);
    setDate(entry.occurred_on);
    setError(null);
    // Only when a different entry opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry]);

  const isExpense = entry?.kind === "expense";
  const fund = entry?.goal_id ? funds.find(f => f.id === entry.goal_id) : null;
  const minor = parseAmount(amount);
  const valid = minor && date && (!isExpense || category);

  const save = () => run(async () => {
    await saveTransaction({
      id: entry.id,
      space_id: space.id,
      kind: entry.kind,
      amount_minor: minor,
      category: isExpense ? category : null,
      note: note.trim(),
      paid_by: person,
      occurred_on: date,
    });
    onSaved(date);
  });
  const remove = () => run(async () => {
    await deleteTransaction(entry.id);
    onSaved(entry.occurred_on);
  });

  return (
    <FullScreen
      open={open}
      title={isExpense ? (entry.id ? "Edit expense" : "Add expense") : entry?.id ? "Edit money put in" : "Put money in"}
      subtitle={fund ? `Paid from ${fund.name}` : null}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!valid || busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <Section title="Amount">
        <AmountInput value={amount} onChange={setAmount} />
      </Section>
      {isExpense && !fund && (
        <Section title="For">
          <Pills options={pickableCategories(categories, category)} value={category} onChange={(v) => v && setCategory(v)} />
          <button onClick={onEditCategories} className="h-10 mt-1 text-[14px] font-semibold text-black/60">Edit categories</button>
        </Section>
      )}
      {!isExpense && (
        <Section title="From">
          <Pills options={people.map(p => ({ key: p.id, label: p.name }))} value={person} onChange={(v) => v && setPerson(v)} />
        </Section>
      )}
      <Section title="Note" hint="Optional">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={isExpense ? "Chicken, Harpic, cat litter…" : "Project payment…"}
          aria-label="Note"
          className={FIELD}
        />
      </Section>
      <Section title="Date">
        <DateInput value={date} onChange={setDate} />
      </Section>
      {entry?.id && (
        <DeleteButton
          label="Delete"
          question={entry.recurring_id ? "Delete this payment for both of you? The bill goes back to unpaid." : "Delete this for both of you?"}
          onDelete={remove}
          busy={busy}
        />
      )}
    </FullScreen>
  );
}
