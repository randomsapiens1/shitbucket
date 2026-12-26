// Shared money: pure helpers. Two people put money in one pot, the home's costs come out of
// it, and the rest moves into funds. Amounts are integers in poisha, so sums never pick up
// rounding errors. Taka only.

export const CURRENCY = "BDT";
export const CURRENCY_SYMBOL = "৳";
const DIGITS = 2;

// The monthly budget is saved in the budgets table under this name
export const TOTAL_BUDGET = "total";

// Built-in categories. A space can rename or remove them and add its own (mergeCategories).
// fixed: a monthly bill. retired: no longer offered, but old expenses still use it.
export const CATEGORIES = [
  { key: "groceries", label: "Groceries" },
  { key: "protein", label: "Protein" },
  { key: "cats", label: "Cats" },
  { key: "rent", label: "Rent", fixed: true },
  { key: "gas", label: "Gas", fixed: true },
  { key: "electricity", label: "Electricity", fixed: true },
  { key: "wifi", label: "WiFi", fixed: true },
  { key: "househelp", label: "Help", fixed: true },
  { key: "utilities", label: "Bills & utilities", retired: true },
  { key: "transport", label: "Transport", retired: true },
  { key: "eating-out", label: "Eating out", retired: true },
  { key: "shopping", label: "Shopping", retired: true },
  { key: "misc", label: "Others" },
];

// Funds the page suggests until they exist
export const STARTER_FUNDS = [
  { kind: "year", name: "One year of expenses", monthsOfBudget: 12, dueInMonths: 6 },
  { kind: "health", name: "Health" },
  { kind: "travel", name: "Travel" },
];

const MAX_MINOR = 1_000_000_000_000; // same limit as the database

// The token in a pasted invite: the link, a message containing it, or the bare token
export function inviteToken(text) {
  return /(?:^|token=)([0-9a-f]{64})(?![0-9a-f])/.exec(text.trim())?.[1] || null;
}

export function categoryOf(key, categories = CATEGORIES) {
  return categories.find(c => c.key === key) || { key, label: key };
}

// The space's categories: built-in ones with its changes, then its own, "Others" last.
// Removed ones stay in the list, marked, because old expenses still use them.
export function mergeCategories(rows) {
  const byKey = Object.fromEntries(rows.map(r => [r.key, r]));
  const builtIn = CATEGORIES.map(c => ({
    key: c.key,
    label: byKey[c.key]?.name || c.label,
    fixed: !!c.fixed,
    removed: byKey[c.key] ? byKey[c.key].removed : !!c.retired,
  }));
  const own = rows
    .filter(r => !CATEGORIES.some(c => c.key === r.key))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(r => ({ key: r.key, label: r.name, fixed: false, removed: r.removed }));
  return [...builtIn.slice(0, -1), ...own, builtIn[builtIn.length - 1]];
}

// What a form offers: current categories, plus the one already chosen even if since removed
export function pickableCategories(categories, chosen) {
  const list = categories.filter(c => !c.removed || c.key === chosen);
  return !chosen || list.some(c => c.key === chosen) ? list : [...list, categoryOf(chosen, categories)];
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

// First day of the month, and first day of the next
export function monthRange(month) {
  return [`${month}-01`, `${shiftMonth(month, 1)}-01`];
}

// ── Totals ──

const sum = (rows) => rows.reduce((n, r) => n + r.amount_minor, 0);

function sumBy(rows, field) {
  const out = {};
  for (const r of rows) out[r[field]] = (out[r[field]] || 0) + r.amount_minor;
  return out;
}

// What's in the shared pot right now. totals: everything ever put in and spent from it
export function potBalance(totals, contributions) {
  return totals.put_in - totals.spent - sum(contributions);
}

export function monthlyBudget(budgets) {
  return budgets.find(b => b.category === TOTAL_BUDGET)?.limit_minor || null;
}

// One month's money. Spending from a fund isn't part of the month's budget.
export function monthSummary({ transactions, budgets, categories }) {
  const putIn = transactions.filter(t => t.kind === "income");
  const expenses = transactions.filter(t => t.kind === "expense" && !t.goal_id);
  const budget = monthlyBudget(budgets);
  const spent = sum(expenses);
  // Paid bills have their own list
  const byCategory = sumBy(expenses.filter(t => !t.recurring_id), "category");
  const known = categories.map(c => c.key);
  const everyday = [...categories, ...Object.keys(byCategory).filter(k => !known.includes(k)).map(k => categoryOf(k))]
    .filter(c => byCategory[c.key] || (!c.fixed && !c.removed))
    .map(c => ({ ...c, spent: byCategory[c.key] || 0 }));
  return { putInByPerson: sumBy(putIn, "paid_by"), spent, budget, left: budget === null ? null : budget - spent, everyday };
}

// ── Funds ──

// What a fund holds and how far it has to go. target and remaining are null without a target.
export function fundStatus(fund, { contributions, fundSpending, budgets }) {
  const saved = sum(contributions.filter(c => c.goal_id === fund.id)) - sum(fundSpending.filter(t => t.goal_id === fund.id));
  const budget = monthlyBudget(budgets);
  const target = fund.months_of_budget && budget ? fund.months_of_budget * budget : fund.target_minor;
  return {
    saved,
    target,
    remaining: target ? Math.max(0, target - saved) : null,
    percent: target ? percentOf(saved, target) : null,
  };
}

// Money in and out of a fund, newest first. amount_minor is negative when it left the fund.
export function fundHistory(fund, { contributions, fundSpending }) {
  return newestFirst([
    ...contributions.filter(c => c.goal_id === fund.id).map(c => ({ ...c, type: "move" })),
    ...fundSpending.filter(t => t.goal_id === fund.id).map(t => ({ ...t, amount_minor: -t.amount_minor, type: "spend" })),
  ]);
}

// Starter funds not made yet. A "trip" is what travel funds were called at first.
export function missingFunds(funds) {
  const kinds = funds.map(f => (f.kind === "trip" ? "travel" : f.kind));
  return STARTER_FUNDS.filter(s => !kinds.includes(s.kind));
}

// "YYYY-MM-DD" n months on; the 31st becomes the last day of a shorter month
export function addMonths(date, n) {
  return dueDate(Number(date.slice(8)), shiftMonth(date.slice(0, 7), n));
}

export function daysUntil(date, today) {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
}

export function countdownLabel(date, today) {
  const days = daysUntil(date, today);
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} past the date`;
  if (days === 0) return "Ends today";
  return `${days} ${days === 1 ? "day" : "days"} left`;
}

// ── Fixed bills ──

export function dueDate(dueDay, month) {
  const [y, m] = month.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
}

// Bills for one month, unpaid first, then by due date. payments: expenses marked as that
// month's payment. createdMonth(bill) → "YYYY-MM": a bill isn't owed for months before it.
export function billsForMonth(recurring, payments, month, createdMonth) {
  const paidWith = new Map(payments.map(p => [p.recurring_id, p]));
  const items = recurring
    .filter(r => paidWith.has(r.id) || createdMonth(r) <= month)
    .map(r => ({ ...r, due: dueDate(r.due_day, month), payment: paidWith.get(r.id) || null }))
    .sort((a, b) => !!a.payment - !!b.payment || a.due.localeCompare(b.due));
  return { items, unpaid: sum(items.filter(i => !i.payment)) };
}

export function dueLabel(due, today) {
  const days = daysUntil(due, today);
  if (days < 0) return "not paid yet";
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  return `due in ${days} days`;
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
