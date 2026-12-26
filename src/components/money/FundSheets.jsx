"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section, Pills, PRIMARY, CARD } from "@/components/games/ui";
import { AmountInput, DateInput, DeleteButton, ErrorText, FIELD, Meter, RED, SMALL_BUTTON, useSave } from "@/components/money/ui";
import { addMonths, amountToText, countdownLabel, formatMoney, fundHistory, fundStatus, lacLabel, monthlyBudget, parseAmount } from "@/lib/finance";
import { addContribution, deleteContribution, deleteFund, saveFund, saveTransaction } from "@/lib/financeDb";
import { dateKey } from "@/lib/workoutLog";

function shortDate(date) {
  return new Date(`${date}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Create or edit a fund. fund: a saved one, a starter to fill in from, or null
export function FundFormSheet({ open, fund, space, budgets, onSaved, onDeleted, onClose }) {
  const [name, setName] = useState("");
  const [follow, setFollow] = useState(false); // target = a year of the monthly budget
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const { busy, error, setError, run } = useSave();
  const today = dateKey();
  const budget = monthlyBudget(budgets);

  useEffect(() => {
    if (!open) return;
    setName(fund?.name || "");
    setFollow(!!(fund?.months_of_budget || fund?.monthsOfBudget));
    setTarget(fund?.target_minor ? amountToText(fund.target_minor) : "");
    setDate(fund?.target_date || (fund?.dueInMonths ? addMonths(today, fund.dueInMonths) : ""));
    setError(null);
    // Only when the form opens, so the other person's changes don't wipe what's being typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fund]);

  const minor = parseAmount(target);
  const badTarget = !follow && target.trim() && !minor;

  const save = () => run(async () => {
    await saveFund({
      id: fund?.id,
      space_id: space.id,
      name: name.trim(),
      kind: fund?.kind || "other",
      months_of_budget: follow ? 12 : null,
      target_minor: follow ? (budget ? budget * 12 : null) : minor,
      target_date: date || null,
    });
    onSaved();
  });
  const remove = () => run(async () => {
    await deleteFund(fund.id);
    onDeleted();
  });

  return (
    <FullScreen
      open={open}
      title={fund?.id ? "Edit fund" : "New fund"}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <button onClick={save} disabled={!name.trim() || badTarget || busy} className={PRIMARY}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <Section title="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Fund name" placeholder="New fridge, sofa…" className={FIELD} />
      </Section>
      <Section title="Target" hint="Optional">
        <div className="mb-3">
          <Pills
            options={[{ key: "amount", label: "An amount" }, { key: "year", label: "A year of expenses" }]}
            value={follow ? "year" : "amount"}
            onChange={(v) => v && setFollow(v === "year")}
          />
        </div>
        {follow ? (
          <p className="text-[15px] text-black/60">
            {budget
              ? <><span className="font-semibold text-[#111]">{formatMoney(budget * 12)}</span>, 12 times your monthly budget. It follows the budget if that changes.</>
              : "12 times your monthly budget. Set the budget first to see the amount."}
          </p>
        ) : (
          <>
            <AmountInput value={target} onChange={setTarget} label="Target amount" />
            {minor && lacLabel(minor) && <p className="text-[13px] text-black/50 mt-2">{formatMoney(minor)}, {lacLabel(minor)}</p>}
          </>
        )}
      </Section>
      <Section title="By when" hint="Optional">
        <div className="mb-3">
          <Pills
            options={[3, 6, 12].map(n => ({ key: addMonths(today, n), label: n === 12 ? "1 year" : `${n} months` }))}
            value={date}
            onChange={(v) => setDate(v || "")}
          />
        </div>
        <DateInput value={date} onChange={setDate} label="Target date" />
      </Section>
      {fund?.id && (
        <DeleteButton label="Delete fund" question={`Delete ${fund.name} for both of you? What's left in it goes back in the pot.`} onDelete={remove} busy={busy} />
      )}
    </FullScreen>
  );
}

const ACTIONS = [{ key: "in", label: "Add from pot" }, { key: "spend", label: "Spend" }, { key: "back", label: "Return to pot" }];
const SAVE_LABEL = { in: "Add to fund", spend: "Spend from fund", back: "Return to pot" };

// One fund: what it holds, and moving money in, spending it or putting it back
export function FundSheet({ open, fund, data, pot, who, userId, onChanged, onEdit, onClose }) {
  const [action, setAction] = useState("in");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [openRow, setOpenRow] = useState(null);
  const { busy, error, setError, run } = useSave();
  const fundId = fund?.id;

  useEffect(() => {
    if (!open) return;
    setAction("in");
    setAmount("");
    setNote("");
    setOpenRow(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fundId]);

  if (!fund) return <FullScreen open={false} title="" onClose={onClose} />;

  const { saved, target, remaining, percent } = fundStatus(fund, data);
  const history = fundHistory(fund, data);
  const minor = parseAmount(amount);
  const tooMuch = action !== "in" && minor > saved;
  const overPot = action === "in" && minor > pot;

  const save = () => run(async () => {
    const base = { space_id: data.space.id, goal_id: fund.id, paid_by: userId, occurred_on: dateKey() };
    if (action === "spend") {
      await saveTransaction({ ...base, kind: "expense", category: "misc", amount_minor: minor, note: note.trim() });
    } else {
      await addContribution({ ...base, amount_minor: action === "in" ? minor : -minor });
    }
    setAmount("");
    setNote("");
    await onChanged();
  });
  const removeMove = (id) => run(async () => {
    await deleteContribution(id);
    setOpenRow(null);
    await onChanged();
  });

  return (
    <FullScreen
      open={open}
      title={fund.name}
      subtitle={fund.target_date ? `By ${shortDate(fund.target_date)}` : null}
      onClose={onClose}
      footer={
        <>
          <ErrorText>{tooMuch ? `There's only ${formatMoney(saved)} in this fund.` : error}</ErrorText>
          <button onClick={save} disabled={!minor || tooMuch || busy} className={PRIMARY}>{busy ? "Saving…" : SAVE_LABEL[action]}</button>
        </>
      }
    >
      <div className={`${CARD} p-4 mb-7`}>
        <p className="text-[34px] leading-none font-bold tracking-[-0.04em] tabular-nums">{formatMoney(saved)}</p>
        {target ? (
          <>
            <p className="text-[13px] text-black/50 mt-1.5 mb-3">of {formatMoney(target)}</p>
            <Meter percent={percent} label={`${fund.name} progress`} />
            <p className="text-[14px] font-medium mt-3">
              {remaining === 0 ? "Fully saved" : `${formatMoney(remaining)} to go${fund.target_date ? ` · ${countdownLabel(fund.target_date, dateKey())}` : ""}`}
            </p>
          </>
        ) : <p className="text-[13px] text-black/50 mt-1.5">saved so far</p>}
        <button onClick={onEdit} className="mt-4 h-10 px-4 rounded-full bg-white text-[14px] font-semibold sb-press">Edit fund</button>
      </div>

      <Section title="Move money" hint={`${formatMoney(pot)} in the pot`}>
        <div className="mb-3">
          <Pills options={ACTIONS} value={action} onChange={(v) => v && setAction(v)} />
        </div>
        <AmountInput value={amount} onChange={setAmount} />
        {overPot && <p className="text-[13px] mt-2" style={{ color: RED }}>That&apos;s more than the pot has. If it came from somewhere else, put it in the pot first.</p>}
        {action === "spend" && (
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="What was it for?" aria-label="What it was for" className={`${FIELD} mt-3`} />
        )}
      </Section>

      {history.length > 0 && (
        <Section title="History">
          {history.map((h, i) => (
            <div key={h.id} className={i > 0 ? "border-t border-black/[0.06]" : ""}>
              <button
                onClick={() => setOpenRow(openRow === h.id ? null : h.id)}
                disabled={h.type === "spend"}
                className="w-full min-h-[52px] flex items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold truncate">{h.type === "spend" ? h.note || "Spent" : h.amount_minor > 0 ? "Added" : "Returned to pot"}</span>
                  <span className="block text-[13px] text-black/50">{who(h.paid_by)} · {shortDate(h.occurred_on)}</span>
                </span>
                <span className="text-[15px] font-semibold tabular-nums">{h.amount_minor > 0 ? "+" : ""}{formatMoney(h.amount_minor)}</span>
              </button>
              {openRow === h.id && <button onClick={() => removeMove(h.id)} disabled={busy} className={`${SMALL_BUTTON} mb-3`}>Delete this move</button>}
            </div>
          ))}
        </Section>
      )}
    </FullScreen>
  );
}
