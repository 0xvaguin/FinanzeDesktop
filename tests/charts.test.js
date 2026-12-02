import { computeChartBounds, formatCompactBRL } from '../src/ui/Charts';

function expectEvenlySpacedTicks(bounds) {
    expect(Array.isArray(bounds.ticks)).toBe(true);
    expect(bounds.ticks).toHaveLength(4);
    expect(Number.isFinite(bounds.minY)).toBe(true);
    expect(Number.isFinite(bounds.maxY)).toBe(true);
    expect(bounds.minY).toBeLessThan(bounds.maxY);
    expect(bounds.ticks[0]).toBe(bounds.minY);
    expect(bounds.ticks[3]).toBe(bounds.maxY);

    const step1 = bounds.ticks[1] - bounds.ticks[0];
    const step2 = bounds.ticks[2] - bounds.ticks[1];
    const step3 = bounds.ticks[3] - bounds.ticks[2];
    expect(step1).toBeGreaterThan(0);
    expect(step2).toBeCloseTo(step1, 8);
    expect(step3).toBeCloseTo(step1, 8);
}

describe('formatCompactBRL', () => {
    test.each([
        [0, 'R$ 0'],
        [50000, 'R$ 500'],
        [100000, 'R$ 1k'],
        [150000, 'R$ 1,5k'],
        [100000000, 'R$ 1M'],
        [120000000, 'R$ 1,2M'],
        [-50000, '-R$ 500'],
        [-150000, '-R$ 1,5k'],
        [-120000000, '-R$ 1,2M'],
    ])('formata %d centavos como %s', (cents, esperado) => {
        expect(formatCompactBRL(cents)).toBe(esperado);
    });

    test('trata valores abaixo de 1 real e não finitos com segurança', () => {
        expect(formatCompactBRL(50)).toBe('R$ 0,50');
        expect(formatCompactBRL(-50)).toBe('-R$ 0,50');
        expect(formatCompactBRL(NaN)).toBe('R$ 0');
    });
});

describe('computeChartBounds', () => {
    test('retorna escala segura com 4 ticks quando o array está vazio', () => {
        const bounds = computeChartBounds([]);
        expectEvenlySpacedTicks(bounds);
        expect(bounds.minY).toBe(0);
    });

    test('retorna escala segura com 4 ticks quando todos os valores são zero', () => {
        const bounds = computeChartBounds([0, 0, 0, 0]);
        expectEvenlySpacedTicks(bounds);
        expect(bounds.minY).toBe(0);
        expect(bounds.maxY).toBeGreaterThan(0);
    });

    test('retorna escala segura para valor constante único ou repetido', () => {
        const single = computeChartBounds([50000]);
        expectEvenlySpacedTicks(single);
        expect(single.minY).toBeLessThanOrEqual(50000);
        expect(single.maxY).toBeGreaterThanOrEqual(50000);

        const repeated = computeChartBounds([120000, 120000, 120000]);
        expectEvenlySpacedTicks(repeated);
        expect(repeated.minY).toBeLessThanOrEqual(120000);
        expect(repeated.maxY).toBeGreaterThanOrEqual(120000);
    });

    test('calcula limites e ticks limpos para faixa positiva normal', () => {
        const bounds = computeChartBounds([30000, 82000, 145000, 110000]);
        expectEvenlySpacedTicks(bounds);
        expect(bounds.minY).toBe(0);
        expect(bounds.maxY).toBeGreaterThanOrEqual(145000);
    });

    test('cobre faixas negativas e mistas sem perder valores extremos', () => {
        const mixed = computeChartBounds([-50000, 100000]);
        expectEvenlySpacedTicks(mixed);
        expect(mixed.minY).toBeLessThanOrEqual(-50000);
        expect(mixed.maxY).toBeGreaterThanOrEqual(100000);

        const negativeOnly = computeChartBounds([-120000, -30000]);
        expectEvenlySpacedTicks(negativeOnly);
        expect(negativeOnly.minY).toBeLessThanOrEqual(-120000);
        expect(negativeOnly.maxY).toBeGreaterThanOrEqual(-30000);
    });
});
