// Daily series of the Trends tab derived from data.json (pure logic): per-day sums of dated events, and
// running totals of them.

import { addDays, dayStart } from '../core/utils.js';
import { NOW } from '../core/store.js';

/**
 * [[day start, ...sums]] for every local day from the first event to NOW, empty days included (zeros).
 * events: [[unix, ...values]], in any order; the values of the events of a day are added up.
 */
export function dailySums(events) {
  if (!events.length) return [];
  const width = events[0].length - 1;
  const byDay = new Map();
  for (const [t, ...values] of events) {
    const day = dayStart(t);
    const sums = byDay.get(day) || Array(width).fill(0);
    byDay.set(day, sums.map((s, i) => s + values[i]));
  }
  const days = [];
  for (let day = Math.min(...byDay.keys()); day <= NOW; day = addDays(day, 1)) {
    days.push([day, ...(byDay.get(day) || Array(width).fill(0))]);
  }
  return days;
}

/** The same rows with each value replaced by its running total since the first day. */
export function runningTotals(days) {
  let totals = null;
  return days.map(([day, ...values]) => {
    totals = totals ? totals.map((s, i) => s + values[i]) : values;
    return [day, ...totals];
  });
}
