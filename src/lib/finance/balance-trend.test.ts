import { describe, expect, it } from "vitest";
import { buildBalanceTrend } from "./balance-trend";
import { balance } from "./totals";
import type { Transaction } from "@/types/transaction";

function txn(
  occurredOn: string,
  amount: number,
  type: Transaction["type"],
  id = `${occurredOn}-${amount}-${type}`,
): Transaction {
  return {
    id,
    amount,
    type,
    categoryId: "cat-1",
    occurredOn,
  };
}

const TRANSACTIONS: Transaction[] = [
  txn("2026-05-10", 100000, "income"),
  txn("2026-07-15", 20000, "expense"),
  txn("2026-08-20", 50000, "income"),
  txn("2026-09-05", 30000, "expense"),
];

describe("buildBalanceTrend", () => {
  it("carries the balance before the window into the first month", () => {
    const trend = buildBalanceTrend(TRANSACTIONS, {
      end: "2026-09-30",
      months: 3,
    });

    expect(trend.map((point) => point.key)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
    ]);
    expect(trend.map((point) => point.balance)).toEqual([80000, 130000, 100000]);
  });

  it("labels each month with its short name", () => {
    const trend = buildBalanceTrend(TRANSACTIONS, {
      end: "2026-09-30",
      months: 3,
    });

    expect(trend.map((point) => point.label)).toEqual(["Jul", "Aug", "Sep"]);
  });

  it("ends on the all-time balance when everything is inside the window", () => {
    const trend = buildBalanceTrend(TRANSACTIONS, {
      end: "2026-09-30",
      months: 6,
    });

    expect(trend.at(-1)?.balance).toBe(balance(TRANSACTIONS));
  });

  it("returns a flat zero line when there are no transactions", () => {
    const trend = buildBalanceTrend([], { end: "2026-09-15", months: 3 });

    expect(trend).toHaveLength(3);
    expect(trend.every((point) => point.balance === 0)).toBe(true);
  });

  it("ignores transactions after the end date", () => {
    const withFuture = [
      ...TRANSACTIONS,
      txn("2026-10-01", 999900, "expense"),
    ];

    const trend = buildBalanceTrend(withFuture, {
      end: "2026-09-30",
      months: 3,
    });

    expect(trend.at(-1)?.balance).toBe(100000);
  });

  it("falls back to the default window for an invalid end date", () => {
    expect(buildBalanceTrend(TRANSACTIONS, { end: "not-a-date" })).toEqual([]);
  });
});
