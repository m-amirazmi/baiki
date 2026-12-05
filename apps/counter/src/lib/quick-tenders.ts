const ROUND_STEPS = [1000, 5000, 10000] as const;

/** Exact total first, then the next RM10 / RM50 / RM100 note that covers it. */
export function quickTenders(totalSen: number): number[] {
  const amounts = [totalSen, ...ROUND_STEPS.map((step) => Math.ceil(totalSen / step) * step)];
  return amounts.filter((value, index) => value > 0 && amounts.indexOf(value) === index);
}
