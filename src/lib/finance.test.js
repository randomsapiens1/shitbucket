import { describe, expect, it } from "vitest";
import { addMonths, amountToText, billsForMonth, countdownLabel, dueDate, dueLabel, formatMoney, fundHistory, fundStatus, inviteToken, lacLabel, mergeCategories, missingFunds, monthRange, monthSummary, newestFirst, parseAmount, percentOf, pickableCategories, potBalance, shiftMonth } from "./finance";

describe("amounts", () => {
  it.each([
    ["1200", 120000],
    ["1,00,000", 10000000],
    ["1,234.5", 123450],
    ["12,50", 1250],
    [".5", 50],
    ["0.29", 29],
  ])("reads %s", (text, minor) => expect(parseAmount(text)).toBe(minor));

  it.each(["", ".", "0", "-5", "1.234", "abc", "99999999999999"])(
    "rejects %j", (text) => expect(parseAmount(text)).toBeNull());

  it("survives a round trip through a text field", () => {
    for (const minor of [1, 29, 120000, 123450]) expect(parseAmount(amountToText(minor))).toBe(minor);
  });

  it("shows taka, with decimals only when needed", () => {
    expect(formatMoney(10000000)).toBe("৳1,00,000");
    expect(formatMoney(-1250)).toBe("-৳12.50");
  });
});

it("moves across year ends", () => {
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
});

it("knows where a month starts and ends", () => {
  expect(monthRange("2026-12")).toEqual(["2026-12-01", "2027-01-01"]);
});

describe("month summary", () => {
  const spend = (amount_minor, category, more) => ({ kind: "expense", amount_minor, category, paid_by: "a", ...more });
  const data = {
    transactions: [
      { kind: "income", amount_minor: 5000, paid_by: "a" },
      { kind: "income", amount_minor: 3000, paid_by: "b" },
      spend(1500, "rent", { recurring_id: "r" }),
      spend(700, "groceries"),
      spend(200, "shopping"),
      spend(9000, "misc", { goal_id: "health" }),
    ],
    budgets: [{ category: "total", limit_minor: 7000 }, { category: "groceries", limit_minor: 1 }],
    categories: mergeCategories([]),
  };

  it("counts bills and everyday spending, but not what a fund paid for", () => {
    expect(monthSummary(data)).toMatchObject({ putInByPerson: { a: 5000, b: 3000 }, spent: 2400, budget: 7000, left: 4600 });
  });

  it("lists everyday categories without paid bills, and old ones only when used", () => {
    expect(monthSummary(data).everyday.map(c => [c.label, c.spent]))
      .toEqual([["Groceries", 700], ["Protein", 0], ["Cats", 0], ["Shopping", 200], ["Others", 0]]);
  });

  it("works without a budget", () => {
    expect(monthSummary({ ...data, budgets: [] })).toMatchObject({ budget: null, left: null });
  });
});

describe("pot and funds", () => {
  const move = (goal_id, amount_minor, created_at) => ({ goal_id, amount_minor, occurred_on: "2026-12-05", created_at });
  const data = {
    contributions: [move("y", 1000, "1"), move("y", -200, "2"), move("h", 500, "1")],
    fundSpending: [{ goal_id: "h", amount_minor: 150, occurred_on: "2026-12-06", created_at: "1" }],
    budgets: [{ category: "total", limit_minor: 200 }],
  };

  it("takes what was spent and moved to funds out of the pot", () => {
    expect(potBalance({ put_in: 5000, spent: 1200 }, data.contributions)).toBe(2500);
  });

  it("makes a year of expenses follow the budget", () => {
    const year = { id: "y", months_of_budget: 12, target_minor: 1 };
    expect(fundStatus(year, data)).toEqual({ saved: 800, target: 2400, remaining: 1600, percent: 33 });
    expect(fundStatus(year, { ...data, budgets: [] }).target).toBe(1);
  });

  it("takes spending out of a fund, which may have no target", () => {
    expect(fundStatus({ id: "h", target_minor: null }, data)).toEqual({ saved: 350, target: null, remaining: null, percent: null });
    expect(fundHistory({ id: "h" }, data).map(h => [h.type, h.amount_minor])).toEqual([["spend", -150], ["move", 500]]);
  });

  it("suggests only the funds that don't exist yet", () => {
    expect(missingFunds([]).map(f => f.kind)).toEqual(["year", "health", "travel"]);
    expect(missingFunds([{ kind: "trip" }, { kind: "year" }]).map(f => f.kind)).toEqual(["health"]);
  });
});

it("never rounds up to 100%", () => {
  expect(percentOf(999, 1000)).toBe(99);
  expect(percentOf(1200, 1000)).toBe(100);
});

it("sorts newest first, latest added on top within a day", () => {
  const t = (id, occurred_on, created_at) => ({ id, occurred_on, created_at });
  expect(newestFirst([t(1, "2026-12-01", "1"), t(2, "2026-12-02", "1"), t(3, "2026-12-01", "2")]).map(r => r.id)).toEqual([2, 3, 1]);
});

describe("countdowns", () => {
  it("counts days in words", () => {
    expect(countdownLabel("2027-01-01", "2026-12-26")).toBe("6 days left");
    expect(countdownLabel("2026-12-27", "2026-12-26")).toBe("1 day left");
    expect(countdownLabel("2026-12-26", "2026-12-26")).toBe("Ends today");
    expect(countdownLabel("2026-12-24", "2026-12-26")).toBe("2 days past the date");
    expect(dueLabel("2026-12-25", "2026-12-26")).toBe("not paid yet");
  });
});

it("finds dates months ahead, and names big amounts", () => {
  const LAC = 10000000; // in poisha
  expect(addMonths("2026-12-26", 6)).toBe("2027-06-26");
  expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
  expect(lacLabel(8 * LAC)).toBe("8 lac");
  expect(lacLabel(125 * LAC)).toBe("1.25 crore");
  expect(lacLabel(LAC / 2)).toBeNull();
});

describe("fixed bills", () => {
  it("uses the last day in short months", () => {
    expect(dueDate(31, "2027-02")).toBe("2027-02-28");
    expect(dueDate(5, "2027-02")).toBe("2027-02-05");
  });

  it("lists unpaid first and skips months before a bill was added", () => {
    const list = [
      { id: "rent", amount_minor: 900, due_day: 1, from: "2026-11" },
      { id: "gas", amount_minor: 100, due_day: 20, from: "2026-11" },
      { id: "net", amount_minor: 50, due_day: 3, from: "2026-12" },
    ];
    const paid = { recurring_id: "rent", amount_minor: 950 };
    const dec = billsForMonth(list, [paid], "2026-12", r => r.from);
    expect(dec.items.map(i => i.id)).toEqual(["net", "gas", "rent"]);
    expect(dec.items[2].payment).toBe(paid);
    expect(dec.unpaid).toBe(150);
    expect(billsForMonth(list, [], "2026-11", r => r.from).items.map(i => i.id)).toEqual(["rent", "gas"]);
  });
});

it("finds the token in whatever gets pasted", () => {
  const token = "3bce685353134e15".repeat(4);
  const link = `https://www.shitbucket.fyi/invite/money?token=${token}`;
  for (const text of [link, ` ${link}\n`, `Join me: ${link} ok?`, token]) expect(inviteToken(text)).toBe(token);
  for (const text of ["", "hello", link.slice(0, -1), `${token}0`, "https://www.shitbucket.fyi/invite?token=abc"]) expect(inviteToken(text)).toBeNull();
});

describe("a space's own categories", () => {
  const row = (key, name, removed = false, created_at = "1") => ({ key, name, removed, created_at });
  const merged = mergeCategories([row("gas", "Cooking gas"), row("wifi", "WiFi", true), row("c-2", "Gym", false, "2"), row("c-1", "Medicine")]);

  it("renames, removes and adds, keeping Others last", () => {
    expect(merged.find(c => c.key === "gas").label).toBe("Cooking gas");
    expect(merged.slice(-3).map(c => c.label)).toEqual(["Medicine", "Gym", "Others"]);
    expect(pickableCategories(merged, null).some(c => c.key === "wifi")).toBe(false);
    expect(pickableCategories(merged, "wifi").some(c => c.key === "wifi")).toBe(true);
  });

  it("no longer offers retired ones unless they're brought back", () => {
    expect(merged.find(c => c.key === "transport").removed).toBe(true);
    expect(mergeCategories([row("transport", "Transport")]).find(c => c.key === "transport").removed).toBe(false);
  });
});
