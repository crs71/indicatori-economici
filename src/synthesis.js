/**
 * synthesis.js
 * Creșterea reală a salariului: creșterea anuală a salariului minus inflația
 * anuală din ACEEAȘI lună. Cele două serii INS nu se opresc mereu în aceeași
 * lună, deci ultimele lor valori nu sunt neapărat comparabile.
 */
export function calculateRealGrowth(inflation, salary) {
  if (!inflation || salary?.growthPct == null) return null;
  const sameMonth = inflation.history?.find((h) => h.yearMonth === salary.current.yearMonth);
  const inflationRate = sameMonth ? sameMonth.value - 100 : inflation.currentRate;
  return {
    realGrowth: salary.growthPct - inflationRate,
    inflationRate,
    inflationLabel: (sameMonth ?? inflation.current).monthLabel,
  };
}
