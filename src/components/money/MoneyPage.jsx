"use client";
import { useState } from "react";
import { CARD, LABEL, PRIMARY } from "@/components/games/ui";
import { ErrorText, Meter, RED, SMALL_BUTTON, useSave } from "@/components/money/ui";
import SetupScreen from "@/components/money/SetupScreen";
import SpaceSheet, { InviteCard } from "@/components/money/SpaceSheet";
import EntrySheet from "@/components/money/EntrySheet";
import BudgetSheet from "@/components/money/BudgetSheet";
import BillSheet from "@/components/money/BillSheet";
import CategorySheet from "@/components/money/CategorySheet";
import { FundFormSheet, FundSheet } from "@/components/money/FundSheets";
import { billsForMonth, categoryOf, countdownLabel, dueLabel, formatMoney, fundStatus, missingFunds, monthLabel, monthSummary, newestFirst, percentOf, potBalance } from "@/lib/finance";
import { saveTransaction } from "@/lib/financeDb";
import { useFinance } from "@/lib/useFinance";
import { useQuickAction } from "@/lib/quickActions";
import { dateKey } from "@/lib/workoutLog";

const GREEN = "#2E9E6B";
const ROW = "border-t border-black/[0.06]";
const PILL = "shrink-0 h-10 px-4 rounded-full bg-white text-[13px] font-semibold sb-press disabled:opacity-40";
const RECENT = 5;

function dayLabel(date) {
  if (date === dateKey()) return "Today";
  return new Date(`${date}T00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function CardHeader({ title, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={LABEL}>{title}</h2>
      {action && <button onClick={onAction} className="-m-3 p-3 text-[13px] font-semibold text-black/60">{action}</button>}
    </div>
  );
}

// Money tab: one pot two people put money in, the home's costs, and the funds they save in.
// "ph-no-capture" keeps names and amounts out of the click analytics.
export default function MoneyPage({ userId }) {
  const [month, setMonth] = useState(() => dateKey().slice(0, 7));
  const { status, data, error, reload } = useFinance(month);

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
          <Dashboard data={data} month={month} setMonth={setMonth} userId={userId} error={error} reload={reload} />
        )}
      </div>
    </div>
  );
}

function Dashboard({ data, month, setMonth, userId, error, reload }) {
  const { space, members, transactions, funds, contributions, recurring, payments, categories, totals } = data;
  const [sheet, setSheet] = useState(null); // "entry" | "budget" | "bill" | "fund" | "fund-form" | "space"
  // Kept after closing so a sheet doesn't blank while it slides away
  const [entry, setEntry] = useState(null);
  const [bill, setBill] = useState(null);
  const [fundId, setFundId] = useState(null);
  const [fundDraft, setFundDraft] = useState(null); // what the fund form opens with
  const [editingCategories, setEditingCategories] = useState(false); // opens over the other sheets
  const [showAll, setShowAll] = useState(false);
  const paying = useSave();

  const today = dateKey();
  const thisMonth = today.slice(0, 7);
  const isNow = data.month === thisMonth;
  const people = members.filter(m => !m.left_at).map(m => ({ id: m.user_id, name: m.display_name }));
  const nameOf = (id) => members.find(m => m.user_id === id)?.display_name || "Former member";
  const who = (id) => (id === userId ? "You" : nameOf(id));
  const money = formatMoney;
  const close = () => setSheet(null);
  const closeAndReload = () => { close(); reload(); };

  const pot = potBalance(totals, contributions);
  const summary = monthSummary(data);
  const bills = billsForMonth(recurring, payments, data.month, r => dateKey(new Date(r.created_at)).slice(0, 7));
  const billsToSetUp = isNow ? categories.filter(c => c.fixed && !c.removed && !recurring.some(r => r.category === c.key)) : [];
  const history = newestFirst(transactions);
  const givers = [...new Set([...people.map(p => p.id), ...Object.keys(summary.putInByPerson)])];
  const entryPeople = entry?.id && !people.some(p => p.id === entry.paid_by)
    ? [...people, { id: entry.paid_by, name: nameOf(entry.paid_by) }]
    : people;
  const fund = funds.find(f => f.id === fundId) || null;

  function openEntry(fields) {
    setEntry({ occurred_on: month === thisMonth ? today : `${month}-01`, ...fields });
    setSheet("entry");
  }
  useQuickAction("expense", () => openEntry({ kind: "expense" }));

  // One tap pays the usual amount; tapping "Paid" afterwards opens it to change or undo
  const pay = (b) => paying.run(async () => {
    await saveTransaction({
      space_id: space.id,
      kind: "expense",
      amount_minor: b.amount_minor,
      category: b.category,
      note: b.name,
      paid_by: userId,
      occurred_on: today,
      recurring_id: b.id,
      recurring_month: data.month,
    });
    await reload();
  });

  const putIn = (
    <dl className="grid grid-cols-2 gap-2">
      {givers.map(id => (
        <div key={id} className="min-w-0">
          <dt className="text-[13px] text-black/50 truncate">{who(id)} put in</dt>
          <dd className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums break-words">{money(summary.putInByPerson[id] || 0)}</dd>
        </div>
      ))}
    </dl>
  );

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
              value={month === thisMonth ? today : `${month}-01`}
              onChange={(e) => e.target.value && setMonth(e.target.value.slice(0, 7))}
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

      {month !== thisMonth && (
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="text-[20px] font-bold tracking-[-0.02em]">{monthLabel(month)}</p>
          <button onClick={() => setMonth(thisMonth)} className={SMALL_BUTTON}>Back to this month</button>
        </div>
      )}

      {/* Faded while another month loads, so old numbers aren't read as the new month's */}
      <div
        className={`grid gap-3 lg:grid-cols-2 lg:gap-x-10 lg:items-start transition-opacity ${data.month === month ? "" : "opacity-30 pointer-events-none"}`}
        aria-busy={data.month !== month}
      >
        <div className="flex flex-col gap-3 min-w-0">
          <section className={`${CARD} p-4`}>
            {isNow ? (
              <>
                <h2 className={LABEL}>{pot < 0 ? "Pot is short by" : "In the pot"}</h2>
                <p className="text-[44px] leading-none font-bold tracking-[-0.05em] tabular-nums mt-2 mb-4 break-words" style={pot < 0 ? { color: RED } : undefined}>{money(Math.abs(pot))}</p>
                <div className={`${ROW} pt-3`}>
                  <p className="text-[13px] font-semibold mb-1.5">This month</p>
                  {putIn}
                </div>
              </>
            ) : putIn}
          </section>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => openEntry({ kind: "expense" })} className={PRIMARY}>+ Add expense</button>
            <button onClick={() => openEntry({ kind: "income" })} className="w-full h-14 rounded-[20px] bg-[#F0F0F0] text-[16px] font-semibold sb-press">Put money in</button>
          </div>

          {isNow && people.length < 2 && <InviteCard />}

          <section className={`${CARD} p-4`}>
            <CardHeader title={`Spent in ${monthLabel(data.month).split(" ")[0]}`} action={summary.budget ? "Edit budget" : "Set budget"} onAction={() => setSheet("budget")} />
            <p className="text-[34px] leading-none font-bold tracking-[-0.04em] tabular-nums mt-2 break-words">{money(summary.spent)}</p>
            {summary.budget && (
              <>
                <p className="text-[13px] mt-1.5 mb-3">
                  <span className="text-black/50">of {money(summary.budget)} · </span>
                  <span className="font-semibold" style={summary.left < 0 ? { color: RED } : undefined}>{money(Math.abs(summary.left))} {summary.left < 0 ? "over" : "left"}</span>
                </p>
                <Meter
                  percent={percentOf(summary.spent, summary.budget)}
                  planned={bills.unpaid ? percentOf(summary.spent + bills.unpaid, summary.budget) : null}
                  over={summary.left < 0}
                  label="Monthly budget used"
                />
              </>
            )}
            {bills.unpaid > 0 && <p className="text-[13px] text-black/50 mt-2">{money(bills.unpaid)} in bills still to pay</p>}
          </section>

          <section className={`${CARD} px-4 pt-4 pb-1`}>
            <CardHeader title="Everyday" action="Edit" onAction={() => setEditingCategories(true)} />
            <div className="mt-1.5">
              {summary.everyday.map((c, i) => (
                <button
                  key={c.key}
                  onClick={() => openEntry({ kind: "expense", category: c.key })}
                  aria-label={`Add to ${c.label}`}
                  className={`${i > 0 ? ROW : ""} w-full h-[48px] flex items-center gap-3 text-left`}
                >
                  <span className="flex-1 text-[15px] font-semibold truncate">{c.label}</span>
                  <span className={`text-[15px] tabular-nums ${c.spent ? "font-semibold" : "text-black/40"}`}>{money(c.spent)}</span>
                  <span aria-hidden className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[16px] leading-none">+</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          {(isNow || bills.items.length > 0) && (
            <section className={`${CARD} px-4 pt-4 pb-1`}>
              <CardHeader title="Fixed bills" action={isNow ? "Add" : null} onAction={() => { setBill(null); setSheet("bill"); }} />
              <ErrorText>{paying.error}</ErrorText>
              <div className="mt-1.5">
                {bills.items.map((b, i) => (
                  <div key={b.id} className={`${i > 0 ? ROW : ""} flex items-center gap-3 min-h-[56px]`}>
                    <button onClick={() => { setBill(b); setSheet("bill"); }} aria-label={`Edit ${b.name}`} className="flex-1 min-w-0 py-2 text-left">
                      <span className="block text-[15px] font-semibold truncate">{b.name}</span>
                      <span className="block text-[13px] text-black/50">
                        {b.payment ? money(b.payment.amount_minor) : `${money(b.amount_minor)} · ${dueLabel(b.due, today)}`}
                      </span>
                    </button>
                    {b.payment
                      ? <button onClick={() => openEntry(b.payment)} aria-label={`${b.name} is paid, open payment`} className="shrink-0 h-10 px-4 text-[13px] font-semibold" style={{ color: GREEN }}>Paid</button>
                      : <button onClick={() => pay(b)} disabled={paying.busy} aria-label={`Mark ${b.name} as paid`} className={PILL}>Mark paid</button>}
                  </div>
                ))}
                {billsToSetUp.map((c, i) => (
                  <div key={c.key} className={`${i > 0 || bills.items.length ? ROW : ""} flex items-center justify-between gap-3 min-h-[52px]`}>
                    <span className="text-[15px] text-black/50">{c.label}</span>
                    <button onClick={() => { setBill({ category: c.key }); setSheet("bill"); }} aria-label={`Set ${c.label} amount`} className={PILL}>Set amount</button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {isNow && (
            <section className={`${CARD} px-4 pt-4 pb-1`}>
              <CardHeader title="Funds" action="Add" onAction={() => { setFundId(null); setFundDraft(null); setSheet("fund-form"); }} />
              <div className="mt-1.5">
                {funds.map((f, i) => {
                  const { saved, target, remaining, percent } = fundStatus(f, data);
                  return (
                    <button key={f.id} onClick={() => { setFundId(f.id); setSheet("fund"); }} className={`${i > 0 ? ROW : ""} w-full text-left py-3.5`}>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] font-semibold truncate">{f.name}</span>
                        <span className="shrink-0 text-[15px] font-semibold tabular-nums">{money(saved)}</span>
                      </span>
                      {target && (
                        <>
                          <span className="flex justify-between gap-3 text-[13px] text-black/50 mt-0.5 mb-2">
                            <span>{remaining ? `${money(remaining)} to go` : "Fully saved"}{remaining && f.target_date ? ` · ${countdownLabel(f.target_date, today)}` : ""}</span>
                            <span className="shrink-0">of {money(target)}</span>
                          </span>
                          <Meter percent={percent} label={`${f.name} progress`} />
                        </>
                      )}
                    </button>
                  );
                })}
                {missingFunds(funds).map((s, i) => (
                  <div key={s.kind} className={`${i > 0 || funds.length ? ROW : ""} flex items-center justify-between gap-3 min-h-[52px]`}>
                    <span className="text-[15px] text-black/50">{s.name}</span>
                    <button onClick={() => { setFundId(null); setFundDraft(s); setSheet("fund-form"); }} aria-label={`Start ${s.name}`} className={PILL}>Start</button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className={`${CARD} px-4 pt-4 pb-1`}>
            <CardHeader
              title="History"
              action={history.length > RECENT ? (showAll ? "Show less" : `See all ${history.length}`) : null}
              onAction={() => setShowAll(!showAll)}
            />
            {history.length === 0 && <p className="text-[14px] text-black/50 mt-2 pb-3">Nothing in {monthLabel(data.month)} yet.</p>}
            <div className="mt-1.5">
              {(showAll ? history : history.slice(0, RECENT)).map((t, i) => {
                const label = t.kind === "income" ? "Put in"
                  : t.goal_id ? funds.find(f => f.id === t.goal_id)?.name || "Fund"
                  : categoryOf(t.category, categories).label;
                return (
                  <button key={t.id} onClick={() => openEntry(t)} className={`${i > 0 ? ROW : ""} w-full min-h-[56px] py-2 flex items-center gap-3 text-left`}>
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
      </div>

      <EntrySheet
        open={sheet === "entry"}
        entry={entry}
        space={space}
        people={entryPeople}
        categories={categories}
        funds={funds}
        userId={userId}
        onEditCategories={() => setEditingCategories(true)}
        onSaved={(date) => {
          close();
          // Follow the entry if it was dated in another month
          if (date.startsWith(month)) reload();
          else setMonth(date.slice(0, 7));
        }}
        onClose={close}
      />
      <BudgetSheet open={sheet === "budget"} budget={summary.budget} space={space} onSaved={closeAndReload} onClose={close} />
      <BillSheet open={sheet === "bill"} bill={bill} space={space} categories={categories} userId={userId} onSaved={closeAndReload} onClose={close} />
      <FundSheet
        open={sheet === "fund" && !!fund}
        fund={fund}
        data={data}
        pot={pot}
        who={who}
        userId={userId}
        onChanged={reload}
        onEdit={() => { setFundDraft(fund); setSheet("fund-form"); }}
        onClose={close}
      />
      <FundFormSheet
        open={sheet === "fund-form"}
        fund={fundDraft}
        space={space}
        budgets={data.budgets}
        onSaved={() => { setSheet(fund ? "fund" : null); reload(); }}
        onDeleted={closeAndReload}
        onClose={() => setSheet(fund ? "fund" : null)}
      />
      <CategorySheet open={editingCategories} categories={categories} space={space} onChanged={reload} onClose={() => setEditingCategories(false)} />
      <SpaceSheet open={sheet === "space"} space={space} people={people} userId={userId} onLeft={reload} onClose={close} />
    </>
  );
}
