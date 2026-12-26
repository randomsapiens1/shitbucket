import { supabase } from "./supabase";
import { CURRENCY, isYear, periodRange, previousPeriod } from "./finance";

// Shared money tables and functions: supabase/shared-money.sql.
// Row level security limits every query to the caller's current space.

function check({ data, error }) {
  if (!error) return data;
  const missing = ["PGRST202", "PGRST204", "PGRST205", "42P01", "42703"].includes(error.code);
  if (error.code === "23505" && error.message.includes("recurring_once")) throw new Error("This is already marked as paid for that month.");
  throw new Error(missing ? "The database needs the latest shared money setup. Run supabase/shared-money.sql in Supabase." : error.message);
}

// Supabase returns at most 1,000 rows per request; totals need all of them
async function fetchAll(query) {
  const rows = [];
  for (;;) {
    const page = check(await query().range(rows.length, rows.length + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

// period: "YYYY-MM" or "YYYY". Transactions include the period before, for comparison.
// Null when the user isn't in a space.
export async function fetchFinance(period) {
  const space = check(await supabase.from("finance_spaces").select("id, name").maybeSingle());
  if (!space) return null;

  const [members, transactions, budgets, goals, contributions, recurring, paid] = await Promise.all([
    supabase.from("finance_members").select("user_id, display_name, left_at").order("joined_at").then(check),
    fetchAll(() => supabase.from("finance_transactions").select("*")
      .gte("occurred_on", periodRange(previousPeriod(period))[0]).lt("occurred_on", periodRange(period)[1]).order("id")),
    supabase.from("finance_budgets").select("category, limit_minor").then(check),
    supabase.from("finance_goals").select("*").order("created_at").then(check),
    fetchAll(() => supabase.from("finance_contributions").select("*").order("id")),
    supabase.from("finance_recurring").select("*").then(check),
    // By the month they're for: December's rent may have been paid in January
    isYear(period) ? [] : supabase.from("finance_transactions").select("recurring_id").eq("recurring_month", period).then(check),
  ]);
  return { period, space, members, transactions, budgets, goals, contributions, recurring, paidIds: paid.map(p => p.recurring_id) };
}

// ── Space and invites ──

export async function createSpace({ name, displayName }) {
  check(await supabase.rpc("create_finance_space", { p_name: name, p_currency: CURRENCY, p_display_name: displayName }));
}

export async function createMoneyInvite() {
  return check(await supabase.rpc("create_finance_invite"));
}

export async function getMoneyInvite(token) {
  return check(await supabase.rpc("get_finance_invite", { p_token: token }))[0] || null;
}

export async function acceptMoneyInvite(token, displayName) {
  check(await supabase.rpc("accept_finance_invite", { p_token: token, p_display_name: displayName }));
}

export async function leaveSpace() {
  check(await supabase.rpc("leave_finance_space"));
}

// ── Records ──

// Adds a row, or changes it when it has an id
async function save(table, { id, ...fields }) {
  if (!id) {
    check(await supabase.from(table).insert(fields));
    return;
  }
  const rows = check(await supabase.from(table).update(fields).eq("id", id).select("id"));
  if (rows.length === 0) throw new Error("This was deleted in the meantime.");
}

async function remove(table, id) {
  check(await supabase.from(table).delete().eq("id", id));
}

export const saveTransaction = (row) => save("finance_transactions", row);
export const deleteTransaction = (id) => remove("finance_transactions", id);
export const saveGoal = (row) => save("finance_goals", row);
export const deleteGoal = (id) => remove("finance_goals", id);
export const saveRecurring = (row) => save("finance_recurring", row);
export const deleteRecurring = (id) => remove("finance_recurring", id);
export const addContribution = (row) => save("finance_contributions", row);
export const deleteContribution = (id) => remove("finance_contributions", id);

// limits: { category: minor units, or null for no limit }, changed categories only
export async function saveBudgets(spaceId, limits) {
  const entries = Object.entries(limits);
  const set = entries.filter(([, limit]) => limit);
  const cleared = entries.filter(([, limit]) => !limit).map(([category]) => category);
  if (set.length) {
    check(await supabase.from("finance_budgets").upsert(set.map(([category, limit_minor]) => ({ space_id: spaceId, category, limit_minor }))));
  }
  if (cleared.length) {
    check(await supabase.from("finance_budgets").delete().eq("space_id", spaceId).in("category", cleared));
  }
}
