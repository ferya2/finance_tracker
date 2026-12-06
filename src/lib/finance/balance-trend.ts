import type { Transaction } from "@/types/transaction";
import { buildIncomeExpenseSeries } from "./income-expense";
import { balance } from "./totals";

/** The fields a transaction needs to be placed on a balance trend. */
type BalanceTransaction = Pick<Transaction, "amount" | "type" | "occurredOn">;

/** One month of the balance trend, in integer cents. */
export interface BalanceTrendPoint {
  /** The month as a `YYYY-MM` key. */
  key: string;
  /** Short axis label, e.g. "Sep". */
  label: string;
  /** Running income-minus-expense balance at the end of the month, in cents. */
  balance: number;
}

/**
 * The running balance at the end of each month in a window, oldest first. The
 * starting balance is every transaction recorded before the window, so the last
 * point matches the account's all-time balance whenever every transaction falls
 * inside the window. Money stays in integer cents and the end date is passed in,
 * which keeps the function pure and unit-testable.
 */
export function buildBalanceTrend(
  transactions: readonly BalanceTransaction[],
  options: { end: string; months?: number },
): BalanceTrendPoint[] {
  const series = buildIncomeExpenseSeries(transactions, options);
  const firstKey = series.points[0]?.key;
  if (firstKey === undefined) return [];

  let running = balance(
    transactions.filter(
      (transaction) => transaction.occurredOn.slice(0, 7) < firstKey,
    ),
  );

  return series.points.map((point) => {
    running += point.balance;
    return { key: point.key, label: point.label, balance: running };
  });
}
