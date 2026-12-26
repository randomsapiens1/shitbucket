// Shared money: pure helpers. Amounts are integers in the currency's smallest unit
// (poisha), so sums never pick up rounding errors. Taka only.

// The overall monthly budget is saved next to the category limits, under this name
export const TOTAL_BUDGET = "total";

export const GOAL_KINDS = [
  { key: "earning", label: "Earning target" },
  { key: "emergency", label: "Emergency fund" },
  { key: "trip", label: "Trip" },
  { key: "home", label: "Home" },
  { key: "purchase", label: "Big purchase" },
  { key: "wedding", label: "Wedding" },
  { key: "education", label: "Education" },
  { key: "investment", label: "Investment" },
  { key: "debt", label: "Pay off debt" },
  { key: "other", label: "Other" },
];

export const CURRENCY = "BDT";
export const CURRENCY_SYMBOL = "৳";
const DIGITS = 2;

export const CATEGORIES = [
  { key: "groceries", label: "Groceries" },
  { key: "rent", label: "Rent" },
  { key: "gas", label: "Gas" },
  { key: "utilities", label: "Bills & utilities" },
  { key: "transport", label: "Transport" },
  { key: "eating-out", label: "Eating out" },
  { key: "shopping", label: "Shopping" },
  { key: "misc", label: "Others" },
];

const MAX_MINOR = 1_000_000_000_000; // same limit as the database

export function goalKindOf(key) {
  return GOAL_KINDS.find(k => k.key === key) || GOAL_KINDS[GOAL_KINDS.length - 1];
}

// The token in a pasted invite: the link, a message containing it, or the bare token
export function inviteToken(text) {
  return /(?:^|token=)([0-9a-f]{64})(?![0-9a-f])/.exec(text.trim())?.[1] || null;
}

export function categoryOf(key) {
  return CATEGORIES.find(c => c.key === key) || { key, label: key };
}

// "1,234.50" → 123450. Null when it isn't a usable amount above zero.
export function parseAmount(text) {
  let t = String(text).replace(/\s/g, "");
  // "12,50" is a decimal comma; thousands commas always have three digits after them
  if (!t.includes(".")) t = t.replace(/,(\d{1,2})$/, ".$1");
  t = t.replace(/,/g, "");
  const m = /^(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m || !(m[1] || m[2]) || (m[2] || "").length > DIGITS) return null;
  const minor = Number((m[1] || "0") + (m[2] || "").padEnd(DIGITS, "0"));
  return minor > 0 && minor <= MAX_MINOR ? minor : null;
}

// For putting a saved amount back in a text field
export function amountToText(minor) {
  const value = minor / 10 ** DIGITS;
  return Number.isInteger(value) ? String(value) : value.toFixed(DIGITS);
}

// Whole amounts drop the decimals: ৳1,200 but ৳1,200.50. Commas follow lakh and crore.
export function formatMoney(minor) {
  const digits = minor % 10 ** DIGITS === 0 ? 0 : DIGITS;
  const number = new Intl.NumberFormat("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(Math.abs(minor) / 10 ** DIGITS);
  return `${minor < 0 ? "-" : ""}${CURRENCY_SYMBOL}${number}`;
}

// "8 lac", "1.25 crore": a check that no zero went missing. Null below one lac.
export function lacLabel(minor) {
  const taka = minor / 10 ** DIGITS;
  const [n, unit] = taka >= 1e7 ? [taka / 1e7, "crore"] : [taka / 1e5, "lac"];
  return n >= 1 ? `${Number(n.toFixed(2))} ${unit}` : null;
}

// ── Months, as "YYYY-MM" ──

export function shiftMonth(month, by) {
  const [y, m] = month.split("-").map(Number);
  const n = y * 12 + (m - 1) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

// ── Periods: a month "YYYY-MM" or a year "YYYY". Dates in one start with its text. ──

export const isYear = (period) => period.length === 4;

export function previousPeriod(period) {
  return isYear(period) ? String(Number(period) - 1) : shiftMonth(period, -1);
}

// First day of the period, and first day after it
export function periodRange(period) {
  if (isYear(period)) return [`${period}-01-01`, `${Number(period) + 1}-01-01`];
  return [`${period}-01`, `${shiftMonth(period, 1)}-01`];
}

// Whole-percent change from the period before. A period still running is compared with the
// same stretch of the last one, so the 5th isn't measured against a full month.
// Null when there's nothing to compare with.
export function changeFromPrevious(data, period, today) {
  const previous = previousPeriod(period);
  const running = today.startsWith(period);
  const until = running ? previous + today.slice(period.length) : null;
  const inStretch = (r) => r.occurred_on.startsWith(previous) && (!until || r.occurred_on <= until);
  const before = monthSummary({
    transactions: data.transactions.filter(inStretch),
    contributions: data.contributions.filter(inStretch),
    budgets: [],
  }, previous);
  const now = monthSummary(data, period);
  const change = (key) => (before[key] > 0 ? Math.round(((now[key] - before[key]) / before[key]) * 100) : null);
  return { income: change("income"), spent: change("spent"), saved: change("saved") };
}

// ── Totals ──

const sum = (rows) => rows.reduce((n, r) => n + r.amount_minor, 0);

function sumBy(rows, field) {
  const out = {};
  for (const r of rows) out[r[field]] = (out[r[field]] || 0) + r.amount_minor;
  return out;
}

// month: any period
export function monthSummary({ transactions, contributions, budgets }, month) {
  const inMonth = (r) => r.occurred_on.startsWith(month);
  const income = transactions.filter(t => t.kind === "income" && inMonth(t));
  const expenses = transactions.filter(t => t.kind === "expense" && inMonth(t));
  const saved = sum(contributions.filter(inMonth));
  const spentBy = sumBy(expenses, "category");
  const { [TOTAL_BUDGET]: overall, ...limits } = Object.fromEntries(budgets.map(b => [b.category, b.limit_minor]));

  // Everything with a limit or any spending, in the usual order
  const keys = [...new Set([...CATEGORIES.map(c => c.key), ...Object.keys(limits), ...Object.keys(spentBy)])];
  const categories = keys
    .filter(k => limits[k] || spentBy[k])
    .map(k => ({ ...categoryOf(k), spent: spentBy[k] || 0, limit: limits[k] || null }));
  const budgeted = categories.filter(c => c.limit);

  const incomeTotal = sum(income);
  const spentTotal = sum(expenses);
  return {
    income: incomeTotal,
    spent: spentTotal,
    saved,
    left: incomeTotal - spentTotal - saved,
    incomeByPerson: sumBy(income, "paid_by"),
    spentByPerson: sumBy(expenses, "paid_by"),
    categories,
    // With an overall budget every expense counts; without one, only categories with a limit
    budgetLimit: overall || budgeted.reduce((n, c) => n + c.limit, 0),
    budgetSpent: overall ? spentTotal : budgeted.reduce((n, c) => n + c.spent, 0),
    hasOverallBudget: !!overall,
  };
}

export function goalProgress(goal, contributions) {
  const mine = contributions.filter(c => c.goal_id === goal.id);
  const saved = sum(mine);
  return { saved, byPerson: sumBy(mine, "paid_by"), history: mine, percent: percentOf(saved, goal.target_minor) };
}

// ── Countdowns ──

export function daysUntil(date, today) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
}

export function countdownLabel(date, today) {
  const days = daysUntil(date, today);
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} past the date`;
  if (days === 0) return "Ends today";
  return `${days} ${days === 1 ? "day" : "days"} left`;
}

// "YYYY-MM-DD" n months on; the 31st becomes the last day of a shorter month
export function addMonths(date, n) {
  return dueDate(Number(date.slice(8)), shiftMonth(date.slice(0, 7), n));
}

// Month by month, newest first: who put in what, and what was left to go afterwards
export function goalMonths(goal, contributions) {
  const mine = contributions.filter(c => c.goal_id === goal.id);
  const months = [...new Set(mine.map(c => c.occurred_on.slice(0, 7)))].sort();
  let left = goal.target_minor;
  return months.map(month => {
    const rows = mine.filter(c => c.occurred_on.startsWith(month));
    left -= sum(rows);
    return { month, byPerson: sumBy(rows, "paid_by"), left: Math.max(0, left) };
  }).reverse();
}

// The goal to follow at the top of the page: the biggest one not reached yet
export function mainGoal(goals, contributions) {
  return goals
    .filter(g => goalProgress(g, contributions).saved < g.target_minor)
    .sort((a, b) => b.target_minor - a.target_minor)[0] || null;
}

// All goals together, plus who put in what during `period`
export function goalsSummary(goals, contributions, period) {
  return {
    saved: sum(contributions),
    target: goals.reduce((n, g) => n + g.target_minor, 0),
    putInByPerson: sumBy(contributions.filter(c => c.occurred_on.startsWith(period)), "paid_by"),
  };
}

// ── Recurring costs ──

export function dueDate(dueDay, month) {
  const [y, m] = month.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
}

// Recurring costs for one month, unpaid first, then by due date.
// createdMonth(item) → "YYYY-MM": a cost isn't owed for months before it was added.
export function recurringForMonth(recurring, paidIds, month, createdMonth) {
  const paid = new Set(paidIds);
  const items = recurring
    .filter(r => paid.has(r.id) || createdMonth(r) <= month)
    .map(r => ({ ...r, due: dueDate(r.due_day, month), paid: paid.has(r.id) }))
    .sort((a, b) => a.paid - b.paid || a.due.localeCompare(b.due));
  return { items, total: sum(items), unpaid: sum(items.filter(i => !i.paid)) };
}

export function dueLabel(due, today) {
  const days = daysUntil(due, today);
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

// Rounded down, so 100% only shows once it's really reached
export function percentOf(part, whole) {
  if (!whole) return 0;
  return Math.max(0, Math.min(100, Math.floor((part / whole) * 100)));
}

export function newestFirst(transactions) {
  return [...transactions].sort((a, b) =>
    b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));
}
