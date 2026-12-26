"use client";
import { useMemo, useState } from "react";
import { CARD, LABEL, PRIMARY } from "@/components/games/ui";
import { ErrorText, Meter, PLANNED, RED, SMALL_BUTTON } from "@/components/money/ui";
import SetupScreen from "@/components/money/SetupScreen";
import SpaceSheet, { InviteCard } from "@/components/money/SpaceSheet";
import EntrySheet from "@/components/money/EntrySheet";
import BudgetSheet from "@/components/money/BudgetSheet";
import RecurringSheet from "@/components/money/RecurringSheet";
import SpendingBreakdown from "@/components/money/SpendingBreakdown";
import { GoalFormSheet, GoalSheet } from "@/components/money/GoalSheets";
import { categoryOf, changeFromPrevious, countdownLabel, daysUntil, dueLabel, formatMoney, goalProgress, goalsSummary, isYear, mainGoal, monthLabel, monthSummary, newestFirst, percentOf, periodRange, previousPeriod, recurringForMonth, shiftMonth } from "@/lib/finance";
import { useFinance } from "@/lib/useFinance";
import { useQuickAction } from "@/lib/quickActions";
import { dateKey } from "@/lib/workoutLog";

function dayLabel(date) {
  if (date === dateKey()) return "Today";
  return new Date(`${date}T00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

// "Compared with 1–26 Nov" while a period is running, otherwise the whole one before
function compareLabel(period, today) {
  const previous = previousPeriod(period);
  if (!today.startsWith(period)) return `Compared with ${monthLabel(previous)}`;
  const [y, m, d] = today.split("-").map(Number);
  if (isYear(period)) return `Compared with ${previous} up to the same day`;
  const before = new Date(y, m - 2, 1).toLocaleDateString("en-GB", { month: "short" });
  return `Compared with 1–${Math.min(d, new Date(y, m - 1, 0).getDate())} ${before}`;
}

function CardHeader({ title, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={LABEL}>{title}</h2>
      {action && <button onClick={onAction} className="-m-3 p-3 text-[13px] font-semibold text-black/60">{action}</button>}
    </div>
  );
}

function BigNumber({ children, over }) {
  return (
    <p className="text-[34px] leading-none font-bold tracking-[-0.04em] tabular-nums mt-2 break-words" style={over ? { color: RED } : undefined}>{children}</p>
  );
}

const ROW = "border-t border-black/[0.06]";
const RECENT = 5;
const EMPTY = "text-[14px] text-black/50 mt-2 leading-relaxed";

const GREEN = "#2E9E6B";

function Tile({ icon, label, amount, negative, change, upIsBad }) {
  const good = change === 0 ? null : (change > 0) !== !!upIsBad;
  return (
    <div className={`${CARD} p-4 min-w-0`}>
      <div className="flex items-center justify-between gap-2 text-black/45">
        <h2 className={`${LABEL} truncate`}>{label}</h2>
        <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">{icon}</svg>
      </div>
      <p className="text-[22px] leading-tight font-bold tracking-[-0.03em] tabular-nums mt-2 break-words" style={negative ? { color: RED } : undefined}>{amount}</p>
      {/* Keeps the four tiles the same height when there's nothing to compare */}
      <p className="text-[13px] font-medium mt-1 min-h-[20px]" style={{ color: good === null ? "rgba(0,0,0,0.5)" : good ? GREEN : RED }}>
        {change != null && (change === 0 ? "No change" : `${change > 0 ? "↑" : "↓"} ${Math.abs(change)}%`)}
      </p>
    </div>
  );
}

const ICONS = {
  income: <path d="M12 4v12M6.5 10.5L12 16l5.5-5.5M5 20h14" />,
  spent: <path d="M12 16V4M6.5 9.5L12 4l5.5 5.5M5 20h14" />,
  saved: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /></>,
  balance: <><rect x="3.5" y="6" width="17" height="13" rx="3" /><path d="M3.5 10.5h17" /></>,
};

// Money tab: what two people earn, spend and save together.
// "ph-no-capture" keeps names and amounts out of the click analytics.
export default function MoneyPage({ userId }) {
  const [period, setPeriod] = useState(() => dateKey().slice(0, 7));
  const { status, data, error, reload } = useFinance(period);

  return (
    <div className="ph-no-capture min-h-screen w-full bg-white text-[#111]">
      <div
        className="max-w-xl mx-auto px-4 md:max-w-2xl md:px-6 lg:max-w-[1180px] lg:px-10 pb-8"
        style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}
      >
        {status === "loading" && <p className="text-[15px] text-black/45 py-20 text-center">Loading…</p>}
        {status === "error" && (
          <div className="py-20 text-center">
            <ErrorText>{error}</ErrorText>
            <button onClick={reload} className={SMALL_BUTTON}>Try again</button>
          </div>
        )}
        {status === "none" && <SetupScreen onCreated={reload} />}
        {status === "ready" && (
          <Dashboard data={data} period={period} setPeriod={setPeriod} userId={userId} error={error} reload={reload} />
        )}
      </div>
    </div>
  );
}

function Dashboard({ data, period, setPeriod, userId, error, reload }) {
  const { space, members, transactions, budgets, goals, contributions, recurring, paidIds } = data;
  const [entry, setEntry] = useState(null); // kept after closing so the sheet doesn't blank while it slides away
  const [sheet, setSheet] = useState(null); // "entry" | "budget" | "space" | "goal" | "goal-form" | "recurring"
  const [goalId, setGoalId] = useState(null); // null with "goal-form" = new goal

  const [recurringItem, setRecurringItem] = useState(null); // null with "recurring" = new one

  const summary = useMemo(() => monthSummary(data, data.period), [data]);
  const recent = useMemo(() => newestFirst(transactions.filter(t => t.occurred_on.startsWith(data.period))), [transactions, data.period]);
  const [showAll, setShowAll] = useState(false);
  const people = members.filter(m => !m.left_at).map(m => ({ id: m.user_id, name: m.display_name }));
  const nameOf = (id) => members.find(m => m.user_id === id)?.display_name || "Former member";
  const money = (n) => formatMoney(n);
  const goal = goals.find(g => g.id === goalId) || null;
  const today = dateKey();
  const change = changeFromPrevious(data, data.period, today);
  const thisMonth = today.slice(0, 7);
  const PERIODS = [
    { key: thisMonth, label: "This month" },
    { key: shiftMonth(thisMonth, -1), label: "Last month" },
    { key: today.slice(0, 4), label: "This year" },
  ];
  const yearly = isYear(data.period);
  const who = (id) => (id === userId ? "You" : nameOf(id));
  const close = () => setSheet(null);

  function addEntry(kind) {
    setEntry({ kind, occurred_on: today.startsWith(period) || isYear(period) ? today : `${period}-01` });
    setSheet("entry");
  }
  useQuickAction("expense", () => addEntry("expense"));

  // Everyone here now, plus anyone else this entry already belongs to
  const entryPeople = entry?.id && !people.some(p => p.id === entry.paid_by)
    ? [...people, { id: entry.paid_by, name: nameOf(entry.paid_by) }]
    : people;

  const saving = goalsSummary(goals, contributions, data.period);
  const main = mainGoal(goals, contributions);
  const mainProgress = main && goalProgress(main, contributions);
  const bills = recurringForMonth(recurring, paidIds, data.period, r => dateKey(new Date(r.created_at)).slice(0, 7));

  function payBill(bill) {
    setEntry({
      kind: "expense",
      occurred_on: today,
      amount_minor: bill.amount_minor,
      category: bill.category,
      note: bill.name,
      paid_by: people.some(p => p.id === bill.paid_by) ? bill.paid_by : userId,
      recurring_id: bill.id,
      recurring_month: data.period,
    });
    setSheet("entry");
  }
  const limited = summary.categories.filter(c => c.limit); // the breakdown shows the rest
  const budgetLeft = summary.budgetLimit - summary.budgetSpent;
  const toPay = summary.hasOverallBudget ? bills.unpaid : 0;
  const free = budgetLeft - toPay;
  const daysLeft = daysUntil(periodRange(thisMonth)[1], today); // today included

  // Everyone here now, plus anyone else with money in this month
  const active = [...new Set([...people.map(p => p.id), ...[summary.incomeByPerson, summary.spentByPerson, saving.putInByPerson].flatMap(by => Object.keys(by))])];

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-[30px] font-bold tracking-[-0.03em]">Money</h1>
        <div className="flex items-center gap-2.5">
        <label className="relative w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center cursor-pointer overflow-hidden">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          <input
            type="date"
            aria-label="Pick a month"
            value={isYear(period) ? today : period === thisMonth ? today : `${period}-01`}
            onChange={(e) => e.target.value && setPeriod(e.target.value.slice(0, 7))}
            className="absolute inset-0 w-full h-full min-w-0 opacity-0 cursor-pointer appearance-none text-[16px]"
          />
        </label>
        <button onClick={() => setSheet("space")} aria-label="People and space settings" className="w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="9" cy="8" r="3.5" /><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.3" />
          </svg>
        </button>
        </div>
      </div>

      {error && <ErrorText>{`Couldn't refresh, so this may be out of date. ${error}`}</ErrorText>}

      <div role="group" aria-label="Period" className="grid grid-cols-3 h-11 p-1 rounded-full bg-[#F0F0F0] mb-3 lg:max-w-[420px]">
        {PERIODS.map(p => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            aria-pressed={period === p.key}
            className={`rounded-full text-[14px] font-semibold transition-colors ${period === p.key ? "bg-[#111] text-white" : "text-black/60"}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {!PERIODS.some(p => p.key === period) && <p className="text-[20px] font-bold tracking-[-0.02em] mb-3">{monthLabel(period)}</p>}

      {/* Faded while another period loads, so old numbers aren't read as the new period's */}
      <div
        className={`grid gap-3 lg:grid-cols-2 lg:gap-x-10 lg:items-start transition-opacity ${data.period === period ? "" : "opacity-30 pointer-events-none"}`}
        aria-busy={data.period !== period}
      >
        <div className="flex flex-col gap-3 min-w-0">
          <div className="grid grid-cols-2 gap-3">
            <Tile icon={ICONS.income} label="Income" amount={money(summary.income)} change={change.income} />
            <Tile icon={ICONS.spent} label="Expenses" amount={money(summary.spent)} change={change.spent} upIsBad />
            <Tile icon={ICONS.saved} label="Saved" amount={money(summary.saved)} change={change.saved} />
            <Tile icon={ICONS.balance} label="Available" amount={money(summary.left)} negative={summary.left < 0} />
          </div>
          {Object.values(change).some(c => c !== null) && (
            <p className="text-[12px] text-black/45 -mt-1 px-1">{compareLabel(data.period, today)}</p>
          )}

          {main && (
            <button onClick={() => { setGoalId(main.id); setSheet("goal"); }} className={`${CARD} p-4 flex items-center gap-4 text-left sb-press`}>
              <span className="flex-1 min-w-0">
                <span className={`${LABEL} block truncate`}>{main.name}</span>
                <span className="block text-[15px] tabular-nums mt-1.5 mb-2.5">
                  <span className="text-[20px] font-bold tracking-[-0.03em]">{money(mainProgress.saved)}</span>
                  <span className="text-black/50"> of {money(main.target_minor)}</span>
                </span>
                <Meter percent={mainProgress.percent} label={`${main.name} progress`} />
                <span className="block text-[13px] text-black/50 mt-2">
                  {money(main.target_minor - mainProgress.saved)} to go{main.target_date ? ` · ${countdownLabel(main.target_date, today)}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-[28px] font-bold tracking-[-0.04em] tabular-nums">{mainProgress.percent}%</span>
            </button>
          )}

          <div>
            <button onClick={() => addEntry("expense")} className={PRIMARY}>+ Add expense</button>
            <button onClick={() => addEntry("income")} className="w-full h-11 mt-1 text-[15px] font-semibold text-black/60">Add income</button>
          </div>

          {people.length < 2 && <InviteCard />}

          {!yearly && (
            <section className={`${CARD} p-4`}>
              <CardHeader title="Monthly budget" action={budgets.length ? "Edit" : "Set"} onAction={() => setSheet("budget")} />
              {budgets.length === 0 ? (
                <p className={EMPTY}>Set one amount for the month. Every expense and recurring cost counts against it.</p>
              ) : (
                <>
                  <BigNumber over={budgetLeft < 0}>{money(Math.abs(budgetLeft))}</BigNumber>
                  <p className="text-[13px] text-black/50 mt-1.5 mb-3">{budgetLeft < 0 ? "over" : "left of"} {money(summary.budgetLimit)}{budgetLeft < 0 ? " budget" : ""}</p>
                  <Meter
                    percent={percentOf(summary.budgetSpent, summary.budgetLimit)}
                    planned={toPay ? percentOf(summary.budgetSpent + toPay, summary.budgetLimit) : null}
                    over={budgetLeft < 0}
                    label="Monthly budget used"
                  />
                </>
              )}
              {summary.hasOverallBudget && (
                <>
                  <dl className="grid grid-cols-3 gap-2 mt-3">
                    {[["Spent", summary.budgetSpent, "#F26B3A"], ["Still to pay", toPay, PLANNED], [free < 0 ? "Short by" : "Free to spend", Math.abs(free), "#E4E4E4"]].map(([label, n, color]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-[12px] text-black/50 flex items-center gap-1.5">
                          <span aria-hidden className="w-2 h-2 shrink-0 rounded-full" style={{ background: color }} />
                          <span className="truncate">{label}</span>
                        </dt>
                        <dd className="text-[15px] font-semibold tracking-[-0.02em] tabular-nums break-words" style={free < 0 && label === "Short by" ? { color: RED } : undefined}>{money(n)}</dd>
                      </div>
                    ))}
                  </dl>
                  {data.period === thisMonth && free > 0 && (
                    <p className={`${ROW} text-[13px] text-black/60 mt-3 pt-3`}>
                      {daysLeft === 1 ? `${money(free)} for the last day of the month` : `About ${money(Math.floor(free / daysLeft / 100) * 100)} a day for the ${daysLeft} days left`}
                    </p>
                  )}
                </>
              )}
              {limited.length > 0 && (
                <div className="flex flex-col gap-3.5 mt-5">
                  {limited.map(c => {
                    const over = c.spent > c.limit;
                    return (
                      <div key={c.key}>
                        <div className="flex items-baseline justify-between gap-3 text-[14px] mb-1.5">
                          <span className="font-medium truncate">{c.label}</span>
                          <span className="shrink-0 tabular-nums text-black/50">
                            <span className="font-semibold" style={{ color: over ? RED : "#111" }}>{money(c.spent)}</span>
                            {` of ${money(c.limit)}`}{over && " · over"}
                          </span>
                        </div>
                        <Meter percent={percentOf(c.spent, c.limit)} over={over} label={`${c.label} budget used`} />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <SpendingBreakdown categories={summary.categories} total={summary.spent} />

          <section className={`${CARD} px-4 pt-4 pb-2`}>
            <CardHeader
              title="Recent transactions"
              action={recent.length > RECENT ? (showAll ? "Show less" : `See all ${recent.length}`) : null}
              onAction={() => setShowAll(!showAll)}
            />
            {recent.length === 0 && <p className={`${EMPTY} pb-2`}>Nothing added {yearly ? "this year" : `for ${monthLabel(data.period)}`} yet.</p>}
            <div className="mt-2">
              {(showAll ? recent : recent.slice(0, RECENT)).map((t, i) => {
                const label = t.kind === "expense" ? categoryOf(t.category).label : "Income";
                return (
                  <button key={t.id} onClick={() => { setEntry(t); setSheet("entry"); }} className={`${i > 0 ? ROW : ""} w-full min-h-[56px] py-2 flex items-center gap-3 text-left`}>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold truncate">{t.note || label}</span>
                      <span className="block text-[13px] text-black/50 truncate">{who(t.paid_by)}{t.note && t.note !== label ? ` · ${label}` : ""}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-semibold tabular-nums" style={t.kind === "income" ? { color: GREEN } : undefined}>{t.kind === "income" ? "+" : "-"}{money(t.amount_minor)}</span>
                      <span className="block text-[13px] text-black/50">{dayLabel(t.occurred_on)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          <section className={`${CARD} p-4`}>
            <CardHeader title="Savings goals" action="Add" onAction={() => { setGoalId(null); setSheet("goal-form"); }} />
            {goals.length === 0 ? (
              <p className={EMPTY}>An emergency fund, a trip, a home. Both of you can put money in.</p>
            ) : (
              <>
                <BigNumber>{money(saving.saved)}</BigNumber>
                <p className="text-[13px] text-black/50 mt-1.5">saved of {money(saving.target)}</p>
                <div className="mt-4">
                  {goals.map(g => {
                    const { saved, percent } = goalProgress(g, contributions);
                    const reached = saved >= g.target_minor;
                    return (
                      <button key={g.id} onClick={() => { setGoalId(g.id); setSheet("goal"); }} className={`${ROW} w-full text-left py-3.5 last:pb-0`}>
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[15px] font-semibold truncate">{g.name}</span>
                          <span className="shrink-0 text-[13px] font-semibold tabular-nums">{reached ? "Reached" : g.target_date ? countdownLabel(g.target_date, today) : ""}</span>
                        </span>
                        <span className="block text-[13px] text-black/50 mt-0.5 mb-2">
                          {money(saved)} of {money(g.target_minor)} · {percent}%
                        </span>
                        <Meter percent={percent} label={`${g.name} progress`} />
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {(summary.income > 0 || summary.spent > 0 || summary.saved !== 0) && (
            <section className={`${CARD} px-4 pt-4 pb-1`}>
              <table className="w-full text-[14px]">
                <thead>
                  <tr className={LABEL}>
                    <th scope="col" className="text-left font-semibold pb-2.5">Each of you</th>
                    <th scope="col" className="text-right font-semibold pb-2.5">Earned</th>
                    <th scope="col" className="text-right font-semibold pb-2.5">Paid</th>
                    <th scope="col" className="text-right font-semibold pb-2.5">Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map(id => (
                    <tr key={id} className={ROW}>
                      <th scope="row" className="text-left font-semibold py-3 pr-2 break-words">{nameOf(id)}</th>
                      {[summary.incomeByPerson, summary.spentByPerson, saving.putInByPerson].map((by, i) => (
                        <td key={i} className="text-right tabular-nums py-3 pl-2">{money(by[id] || 0)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {!yearly && (
          <section className={`${CARD} p-4`}>
            <CardHeader title="Recurring" action="Add" onAction={() => { setRecurringItem(null); setSheet("recurring"); }} />
            {bills.items.length === 0 ? (
              <p className={EMPTY}>Rent, gas, groceries. Add what comes back every month, then mark it paid.</p>
            ) : (
              <>
                <BigNumber>{money(bills.unpaid)}</BigNumber>
                <p className="text-[13px] text-black/50 mt-1.5 mb-3">to pay of {money(bills.total)} a month</p>
              </>
            )}
            {bills.items.map(b => {
              const overdue = !b.paid && daysUntil(b.due, today) < 0;
              return (
                <div key={b.id} className={`${ROW} flex items-center gap-3 min-h-[56px]`}>
                  <button onClick={() => { setRecurringItem(b); setSheet("recurring"); }} aria-label={`Edit ${b.name}`} className="flex-1 min-w-0 py-2 text-left">
                    <span className="block text-[15px] font-semibold truncate">{b.name}</span>
                    <span className="block text-[13px] text-black/50" style={overdue ? { color: RED } : undefined}>
                      {money(b.amount_minor)}{b.paid ? "" : ` · ${dueLabel(b.due, today).toLowerCase()}`}
                    </span>
                  </button>
                  {b.paid
                    ? <span className="shrink-0 text-[13px] text-black/50">Paid</span>
                    : <button onClick={() => payBill(b)} aria-label={`Mark ${b.name} as paid`} className="shrink-0 h-10 px-4 rounded-full bg-white text-[13px] font-semibold sb-press">Mark paid</button>}
                </div>
              );
            })}
          </section>
          )}
        </div>
      </div>

      <EntrySheet
        open={sheet === "entry"}
        entry={entry}
        space={space}
        people={entryPeople}
        userId={userId}
        onSaved={(date) => {
          close();
          // Follow the entry if it was dated outside what's showing
          if (!date.startsWith(period)) setPeriod(date.slice(0, 7));
          else reload();
        }}
        onClose={close}
      />
      <RecurringSheet
        open={sheet === "recurring"}
        item={recurringItem}
        space={space}
        people={people}
        userId={userId}
        onSaved={() => { close(); reload(); }}
        onClose={close}
      />
      <BudgetSheet open={sheet === "budget"} budgets={budgets} space={space} onSaved={() => { close(); reload(); }} onClose={close} />
      <GoalSheet
        open={sheet === "goal" && !!goal}
        goal={goal}
        contributions={contributions}
        space={space}
        people={people}
        nameOf={nameOf}
        userId={userId}
        onChanged={reload}
        onEdit={() => setSheet("goal-form")}
        onClose={close}
      />
      <GoalFormSheet
        open={sheet === "goal-form"}
        goal={goal}
        space={space}
        onSaved={() => { setSheet(goal ? "goal" : null); reload(); }}
        onDeleted={() => { close(); reload(); }}
        onClose={() => setSheet(goal ? "goal" : null)}
      />
      <SpaceSheet open={sheet === "space"} space={space} people={people} userId={userId} onLeft={reload} onClose={close} />
    </>
  );
}
