"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY, CARD } from "@/components/games/ui";
import { AmountInput, DateInput, DeleteButton, ErrorText, FIELD, Meter, SMALL_BUTTON, useSave } from "@/components/money/ui";
import { GOAL_KINDS, addMonths, amountToText, countdownLabel, formatMoney, goalKindOf, goalMonths, goalProgress, lacLabel, parseAmount } from "@/lib/finance";
import { addContribution, deleteContribution, deleteGoal, saveGoal } from "@/lib/financeDb";
import { dateKey } from "@/lib/workoutLog";

export function goalDate(date) {
  return new Date(`${date}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function shortMonth(month) {
  return new Date(`${month}-01T00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

const DURATIONS = [3, 6, 12];

// Create or edit a goal. goal: null for a new one
export function GoalFormSheet({ open, goal, space, onSaved, onDeleted, onClose }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState(null);
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    if (!open) return;
    setName(goal?.name || "");
    setKind(goal?.kind || null);
    setTarget(goal ? amountToText(goal.target_minor) : "");
    setDate(goal?.target_date || "");
    setError(null);
    // Only when the form opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const minor = parseAmount(target);
  const today = dateKey();

  // The type doubles as the name unless they give it one
  const finalName = name.trim() || (kind && kind !== "other" ? goalKindOf(kind).label : "");

  const save = () => run(async () => {
    await saveGoal({ id: goal?.id, space_id: space.id, name: finalName, kind, target_minor: minor, target_date: date || null });
    onSaved();
  });
  const remove = () => run(async () => {
    await deleteGoal(goal.id);
    onDeleted();
  });

  return (
    <FullScreen
      open={open}
      title={goal ? "Edit goal" : "New goal"}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!kind || !finalName || !minor || busy} className={PRIMARY}>{busy ? "Saving…" : "Save goal"}</button>
        </>
      }
    >
      <Section title="Saving for">
        <Pills options={GOAL_KINDS.map(k => ({ key: k.key, label: k.label }))} value={kind} onChange={(v) => v && setKind(v)} />
      </Section>
      <Section title="Name" hint={kind === "other" ? null : "Optional"}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Goal name" placeholder={kind && kind !== "other" ? goalKindOf(kind).label : "Japan trip, new laptop…"} className={FIELD} />
      </Section>
      <Section title="Target">
        <AmountInput value={target} onChange={setTarget} label="Target amount" />
        {minor && lacLabel(minor) && <p className="text-[13px] text-black/50 mt-2">{formatMoney(minor)}, {lacLabel(minor)}</p>}
      </Section>
      <Section title="By when" hint="Optional, starts a countdown">
        <div className="mb-3">
          <Pills
            options={DURATIONS.map(n => ({ key: addMonths(today, n), label: n === 12 ? "In 1 year" : `In ${n} months` }))}
            value={date}
            onChange={(v) => setDate(v || "")}
          />
        </div>
        <DateInput value={date} onChange={setDate} label="Target date" />
      </Section>
      {goal && (
        <DeleteButton
          label="Delete goal"
          question={`Delete ${goal.name} and its savings history for both of you?`}
          onDelete={remove}
          busy={busy}
        />
      )}
    </FullScreen>
  );
}

// One goal: progress, who put in what, and moving money in or out
export function GoalSheet({ open, goal, contributions, space, people, nameOf, userId, onChanged, onEdit, onClose }) {
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState("in");
  const [paidBy, setPaidBy] = useState(userId);
  const [openRow, setOpenRow] = useState(null);
  const { busy, error, setError, run } = useSave();
  const goalId = goal?.id;

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setDirection("in");
    setPaidBy(userId);
    setOpenRow(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goalId]);

  if (!goal) return <FullScreen open={false} title="" onClose={onClose} />;

  const money = (n) => formatMoney(n);
  const { saved, byPerson, history, percent } = goalProgress(goal, contributions);
  const minor = parseAmount(amount);
  const remaining = Math.max(0, goal.target_minor - saved);
  const today = dateKey();
  const months = goalMonths(goal, contributions);
  const givers = Object.keys(byPerson);
  const tooMuch = direction === "out" && minor > saved;

  const move = () => run(async () => {
    await addContribution({
      space_id: space.id,
      goal_id: goal.id,
      amount_minor: direction === "in" ? minor : -minor,
      paid_by: paidBy,
      occurred_on: dateKey(),
    });
    setAmount("");
    await onChanged();
  });
  const removeRow = (id) => run(async () => {
    await deleteContribution(id);
    setOpenRow(null);
    await onChanged();
  });

  const rows = [...history].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));

  return (
    <FullScreen
      open={open}
      title={goal.name}
      subtitle={`${goalKindOf(goal.kind).label}${goal.target_date ? ` · ${goalDate(goal.target_date)}` : ""}`}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{tooMuch ? `There's only ${money(saved)} in this goal.` : error}</ErrorText>
          <button onClick={move} disabled={!minor || tooMuch || busy} className={PRIMARY}>
            {busy ? "Saving…" : direction === "in" ? "Add to goal" : "Take out"}
          </button>
        </>
      }
    >
      <div className={`${CARD} p-4 mb-7`}>
        {goal.target_date && remaining > 0 && <p className="text-[13px] text-black/50 mb-1">{countdownLabel(goal.target_date, today)}</p>}
        <p className="text-[34px] leading-none font-bold tracking-[-0.04em] tabular-nums">{remaining === 0 ? "Goal reached" : money(remaining)}</p>
        <p className="text-[13px] text-black/50 mt-1.5 mb-3">
          {remaining === 0 ? `${money(saved)} put in` : `to go. ${money(saved)} of ${money(goal.target_minor)} put in, ${percent}%`}
        </p>
        <Meter percent={percent} label={`${goal.name} progress`} />
        <button onClick={onEdit} className="mt-4 h-10 px-4 rounded-full bg-white text-[14px] font-semibold sb-press">Edit goal</button>
      </div>

      <Section title="Move money">
        <div className="mb-3">
          <Pills
            options={[{ key: "in", label: "Add" }, { key: "out", label: "Take out" }]}
            value={direction}
            onChange={(v) => v && setDirection(v)}
          />
        </div>
        <AmountInput value={amount} onChange={setAmount} />
        <div className="mt-3">
          <Pills options={people.map(p => ({ key: p.id, label: p.name }))} value={paidBy} onChange={(v) => v && setPaidBy(v)} />
        </div>
      </Section>

      {months.length > 0 && (
        <Section title="Month by month">
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-[13px] text-black/50">
                  <th scope="col" className="text-left font-normal pb-2">Month</th>
                  {givers.map(id => <th key={id} scope="col" className="text-right font-normal pb-2 pl-2">{nameOf(id)}</th>)}
                  <th scope="col" className="text-right font-normal pb-2 pl-2">Left to go</th>
                </tr>
              </thead>
              <tbody>
                {months.map(m => (
                  <tr key={m.month} className="border-t border-black/[0.06]">
                    <th scope="row" className="text-left font-semibold py-3 whitespace-nowrap">{shortMonth(m.month)}</th>
                    {givers.map(id => <td key={id} className="text-right tabular-nums py-3 pl-2">{money(m.byPerson[id] || 0)}</td>)}
                    <td className="text-right font-semibold tabular-nums py-3 pl-2">{money(m.left)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {rows.length > 0 && (
        <Section title="History">
          {rows.map((c, i) => (
            <div key={c.id} className={i > 0 ? "border-t border-black/[0.06]" : ""}>
              <button
                onClick={() => setOpenRow(openRow === c.id ? null : c.id)}
                aria-expanded={openRow === c.id}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 text-left text-[15px]"
              >
                <span>{nameOf(c.paid_by)} <span className="text-black/45 text-[13px] ml-1">{goalDate(c.occurred_on)}</span></span>
                <span className="font-semibold tabular-nums">{c.amount_minor > 0 ? "+" : ""}{money(c.amount_minor)}</span>
              </button>
              {openRow === c.id && (
                <button onClick={() => removeRow(c.id)} disabled={busy} className={`${SMALL_BUTTON} mb-3`}>Delete this entry</button>
              )}
            </div>
          ))}
        </Section>
      )}
    </FullScreen>
  );
}
