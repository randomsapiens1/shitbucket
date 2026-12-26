import { describe, expect, it } from "vitest";
import { addMonths, amountToText, changeFromPrevious, countdownLabel, dueDate, dueLabel, formatMoney, goalMonths, goalProgress, goalsSummary, inviteToken, lacLabel, mainGoal, monthSummary, newestFirst, parseAmount, percentOf, periodRange, previousPeriod, recurringForMonth, shiftMonth } from "./finance";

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

describe("month summary", () => {
  const row = (kind, amount_minor, category, paid_by, occurred_on) => ({ kind, amount_minor, category, paid_by, occurred_on });
  const data = {
    transactions: [
      row("income", 5000, null, "a", "2026-12-01"),
      row("income", 3000, null, "b", "2026-12-02"),
      row("expense", 1500, "rent", "a", "2026-12-03"),
      row("expense", 700, "groceries", "b", "2026-12-31"),
      row("expense", 999, "groceries", "b", "2026-11-30"),
    ],
    contributions: [
      { goal_id: "g", amount_minor: 1000, paid_by: "a", occurred_on: "2026-12-05" },
      { goal_id: "g", amount_minor: -200, paid_by: "a", occurred_on: "2026-12-06" },
      { goal_id: "g", amount_minor: 400, paid_by: "b", occurred_on: "2026-10-06" },
    ],
    budgets: [{ category: "groceries", limit_minor: 500 }],
  };

  it("counts only that month", () => {
    const s = monthSummary(data, "2026-12");
    expect(s).toMatchObject({ income: 8000, spent: 2200, saved: 800, left: 5000, budgetLimit: 500, budgetSpent: 700 });
    expect(s.incomeByPerson).toEqual({ a: 5000, b: 3000 });
    expect(s.categories.map(c => [c.key, c.spent, c.limit])).toEqual([["groceries", 700, 500], ["rent", 1500, null]]);
  });

  it("counts every expense against an overall budget", () => {
    const s = monthSummary({ ...data, budgets: [...data.budgets, { category: "total", limit_minor: 7000 }] }, "2026-12");
    expect(s).toMatchObject({ budgetLimit: 7000, budgetSpent: 2200, hasOverallBudget: true });
    expect(s.categories.map(c => c.key)).toEqual(["groceries", "rent"]);
  });

  it("adds up a goal across months and people", () => {
    expect(goalProgress({ id: "g", target_minor: 2400 }, data.contributions))
      .toMatchObject({ saved: 1200, percent: 50, byPerson: { a: 800, b: 400 } });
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

describe("compared with the period before", () => {
  const spend = (amount_minor, occurred_on) => ({ kind: "expense", category: "rent", amount_minor, occurred_on });
  const data = {
    transactions: [spend(100, "2026-11-03"), spend(900, "2026-11-28"), spend(150, "2026-12-02"), spend(400, "2025-12-01"), spend(800, "2025-12-30")],
    contributions: [],
    budgets: [],
  };

  it("uses the same stretch while a month or year is running", () => {
    expect(changeFromPrevious(data, "2026-12", "2026-12-05")).toEqual({ income: null, spent: 50, saved: null });
    expect(changeFromPrevious(data, "2026", "2026-12-05").spent).toBe(188); // 1150 against 400
  });

  it("uses the whole period once it's over", () => {
    expect(changeFromPrevious(data, "2026-12", "2027-01-05").spent).toBe(-85);
  });

  it("knows where periods start and end", () => {
    expect(periodRange("2026-12")).toEqual(["2026-12-01", "2027-01-01"]);
    expect(periodRange("2026")).toEqual(["2026-01-01", "2027-01-01"]);
    expect(previousPeriod("2026-01")).toBe("2025-12");
    expect(previousPeriod("2026")).toBe("2025");
  });
});

describe("countdowns", () => {
  it("counts days in words", () => {
    expect(countdownLabel("2027-01-01", "2026-12-26")).toBe("6 days left");
    expect(countdownLabel("2026-12-27", "2026-12-26")).toBe("1 day left");
    expect(countdownLabel("2026-12-26", "2026-12-26")).toBe("Ends today");
    expect(countdownLabel("2026-12-24", "2026-12-26")).toBe("2 days past the date");
    expect(dueLabel("2026-12-25", "2026-12-26")).toBe("1 day overdue");
  });
});

describe("8 lac in 6 months", () => {
  const LAC = 10000000; // in poisha
  const goal = { id: "g", target_minor: 8 * LAC, target_date: "2027-06-26" };
  const put = (amount_minor, paid_by, occurred_on, goal_id = "g") => ({ goal_id, amount_minor, paid_by, occurred_on });
  const from = "2026-12-26";

  it("finds the date and names the amount", () => {
    expect(addMonths(from, 6)).toBe("2027-06-26");
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
    expect(lacLabel(8 * LAC)).toBe("8 lac");
    expect(lacLabel(12500000 * 100)).toBe("1.25 crore");
    expect(lacLabel(5000000)).toBeNull();
  });

  it("counts down what's left month by month", () => {
    const rows = [put(LAC, "a", "2026-12-27"), put(LAC, "b", "2027-01-05"), put(LAC, "a", "2027-01-09")];
    expect(goalMonths(goal, rows)).toEqual([
      { month: "2027-01", byPerson: { a: LAC, b: LAC }, left: 5 * LAC },
      { month: "2026-12", byPerson: { a: LAC }, left: 7 * LAC },
    ]);
  });

  it("follows the biggest unfinished goal, and adds all of them up", () => {
    const small = { id: "h", target_minor: LAC, target_date: null };
    const rows = [put(LAC, "a", "2026-12-27"), put(500, "b", "2026-11-27", "h")];
    expect(mainGoal([small, goal], rows)).toBe(goal);
    expect(mainGoal([small, goal], [put(8 * LAC, "a", "2026-12-27")])).toBe(small);
    expect(mainGoal([], [])).toBeNull();
    expect(goalsSummary([goal, small], rows, "2026-12")).toEqual({ saved: LAC + 500, target: 9 * LAC, putInByPerson: { a: LAC } });
  });
});

describe("recurring costs", () => {
  it("uses the last day in short months", () => {
    expect(dueDate(31, "2027-02")).toBe("2027-02-28");
    expect(dueDate(5, "2027-02")).toBe("2027-02-05");
  });

  it("lists unpaid first and skips months before a cost was added", () => {
    const list = [
      { id: "rent", amount_minor: 900, due_day: 1, from: "2026-11" },
      { id: "gas", amount_minor: 100, due_day: 20, from: "2026-11" },
      { id: "net", amount_minor: 50, due_day: 3, from: "2026-12" },
    ];
    const dec = recurringForMonth(list, ["rent"], "2026-12", r => r.from);
    expect(dec.items.map(i => i.id)).toEqual(["net", "gas", "rent"]);
    expect(dec).toMatchObject({ total: 1050, unpaid: 150 });
    expect(recurringForMonth(list, [], "2026-11", r => r.from).items.map(i => i.id)).toEqual(["rent", "gas"]);
  });
});

it("finds the token in whatever gets pasted", () => {
  const token = "3bce685353134e15".repeat(4);
  const link = `https://www.shitbucket.fyi/invite/money?token=${token}`;
  for (const text of [link, ` ${link}\n`, `Join me: ${link} ok?`, token]) expect(inviteToken(text)).toBe(token);
  for (const text of ["", "hello", link.slice(0, -1), `${token}0`, "https://www.shitbucket.fyi/invite?token=abc"]) expect(inviteToken(text)).toBeNull();
});
