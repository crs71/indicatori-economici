import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { findYearAgo } from './ins-tempo-client.js';
import { getUnemploymentData } from './unemployment-service.js';
import { getSalaryData } from './salary-service.js';
import { calculateRealGrowth } from './synthesis.js';

describe('findYearAgo', () => {
  const luna = (yearMonth, value) => ({ yearMonth, monthLabel: yearMonth, value });

  it('găsește aceeași lună a anului precedent chiar dacă lipsește o lună din serie', () => {
    const history = [luna('2025-06', 1), luna('2025-07', 2), luna('2025-09', 3), luna('2026-07', 4)];
    expect(findYearAgo(history, '2026-07').value).toBe(2);
  });

  it('întoarce null când seria nu ajunge până acolo', () => {
    expect(findYearAgo([luna('2026-07', 4)], '2026-07')).toBeNull();
  });
});

describe('servicii pe datele de rezervă', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('șomajul tinerilor se compară cu rata generală din aceeași lună', async () => {
    const data = await getUnemploymentData();
    expect(data.isFallback).toBe(true);
    expect(data.current.yearMonth).toBe('2026-07');
    expect(data.generalForYouth.yearMonth).toBe(data.currentYouth.yearMonth);
    expect(data.youthGapPoints).toBeCloseTo(30.8 - 6.8, 5);
  });

  it('salariul se compară cu aceeași lună a anului trecut', async () => {
    const data = await getSalaryData();
    expect(data.yearAgo.yearMonth).toBe('2025-07');
    expect(data.growthPct).toBeCloseTo(((5820 - 5517) / 5517) * 100, 5);
  });
});

describe('calculateRealGrowth', () => {
  const inflation = {
    currentRate: 7,
    current: { yearMonth: '2026-11', monthLabel: 'noiembrie 2026', value: 107 },
    history: [
      { yearMonth: '2026-10', monthLabel: 'octombrie 2026', value: 108 },
      { yearMonth: '2026-11', monthLabel: 'noiembrie 2026', value: 107 },
    ],
  };
  const salary = (growthPct) => ({ growthPct, current: { yearMonth: '2026-10' } });

  it('folosește inflația din luna salariului, nu ultima publicată', () => {
    const r = calculateRealGrowth(inflation, salary(5));
    expect(r.realGrowth).toBeCloseTo(-3, 5);
    expect(r.inflationLabel).toBe('octombrie 2026');
  });

  it('acceptă o creștere salarială de exact 0', () => {
    expect(calculateRealGrowth(inflation, salary(0)).realGrowth).toBeCloseTo(-8, 5);
  });

  it('întoarce null când lipsesc date', () => {
    expect(calculateRealGrowth(null, salary(5))).toBeNull();
    expect(calculateRealGrowth(inflation, salary(null))).toBeNull();
  });
});
