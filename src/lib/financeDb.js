import { supabase } from "./supabase";
import { CURRENCY, TOTAL_BUDGET, mergeCategories, monthRange } from "./finance";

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

// Null when the user isn't in a space
export async function fetchFinance(month) {
  const space = check(await supabase.from("finance_spaces").select("id, name, currency").maybeSingle());
  if (!space) return null;

  const [start, end] = monthRange(month);
  const [members, transactions, budgets, funds, contributions, fundSpending, recurring, payments, categories, totals] = await Promise.all([
    supabase.from("finance_members").select("user_id, display_name, left_at").order("joined_at").then(check),
    fetchAll(() => supabase.from("finance_transactions").select("*").gte("occurred_on", start).lt("occurred_on", end).order("id")),
    supabase.from("finance_budgets").select("category, limit_minor").then(check),
    supabase.from("finance_goals").select("*").order("created_at").then(check),
    fetchAll(() => supabase.from("finance_contributions").select("*").order("id")),
    fetchAll(() => supabase.from("finance_transactions").select("*").not("goal_id", "is", null).order("id")),
    supabase.from("finance_recurring").select("*").then(check),
    // By the month they're for: December's rent may have been paid in January
    supabase.from("finance_transactions").select("*").eq("recurring_month", month).then(check),
    supabase.from("finance_categories").select("*").then(check),
    supabase.rpc("finance_totals").then(check),
  ]);
  return {
    month, space, members, transactions, budgets, funds, contributions, fundSpending, recurring, payments,
    categories: mergeCategories(categories),
    totals: totals[0],
  };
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
export const saveFund = (row) => save("finance_goals", row);
export const deleteFund = (id) => remove("finance_goals", id);
export const saveRecurring = (row) => save("finance_recurring", row);
export const deleteRecurring = (id) => remove("finance_recurring", id);
export const addContribution = (row) => save("finance_contributions", row);
export const deleteContribution = (id) => remove("finance_contributions", id);

export async function saveCategory(spaceId, { key, label, removed }) {
  check(await supabase.from("finance_categories").upsert({ space_id: spaceId, key, name: label, removed }));
}

export async function saveBudget(spaceId, amount) {
  check(await supabase.from("finance_budgets").upsert({ space_id: spaceId, category: TOTAL_BUDGET, limit_minor: amount }));
}
