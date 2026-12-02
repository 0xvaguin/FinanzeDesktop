import { goalProgress, savedCentsFor } from '../src/domain/goals';
const c = (goalId, amountCents) => ({ id: `${goalId}-${amountCents}-${Math.random()}`, goalId, amountCents, date: '2026-09-01', createdAt: '2026-09-01T10:00:00.000Z' });
test('savedCentsFor soma so os aportes da meta, aportes e retiradas', () => {
    expect(savedCentsFor('g1', [c('g1', 10000), c('g1', 5000), c('g2', 99999)])).toBe(15000);
    expect(savedCentsFor('g1', [c('g1', 10000), c('g1', -4000)])).toBe(6000);
    expect(savedCentsFor('g1', [])).toBe(0);
});
test('goalProgress: percentual, sem teto em 100, completo quando atinge ou passa a meta', () => {
    expect(goalProgress({ targetCents: 100000 }, 25000)).toEqual({ savedCents: 25000, targetCents: 100000, percent: 25, isComplete: false });
    expect(goalProgress({ targetCents: 100000 }, 100000)).toMatchObject({ percent: 100, isComplete: true });
    expect(goalProgress({ targetCents: 100000 }, 150000)).toMatchObject({ percent: 150, isComplete: true });
    expect(goalProgress({ targetCents: 0 }, 5000)).toEqual({ savedCents: 5000, targetCents: 0, percent: 0, isComplete: false });
});
