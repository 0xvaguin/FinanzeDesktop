import { resolveBudget } from '../src/domain/budget';
const monthlyBudgets = [{ monthKey: '2026-08', totalCents: 500000 }];
const monthlyCategories = [
    { monthKey: '2026-08', categoryId: 'lazer', amountCents: 0 },
    { monthKey: '2026-08', categoryId: 'moradia', amountCents: 150000 },
];
const defaults = [
    { categoryId: 'lazer', amountCents: 20000 },
    { categoryId: 'moradia', amountCents: 300000 },
];
describe('resolveBudget', () => {
    test('usa a regra geral em qualquer mês sem ajuste', () => {
        expect(resolveBudget('2026-03', monthlyBudgets, monthlyCategories, defaults)).toMatchObject({
            totalCents: 320000, byCategory: { lazer: 20000, moradia: 300000 }, scope: 'default', effectiveFrom: null,
        });
        expect(resolveBudget('2027-01', monthlyBudgets, monthlyCategories, defaults).totalCents).toBe(320000);
    });
    test('ajuste mensal substitui o padrão somente no mês exato', () => {
        expect(resolveBudget('2026-08', monthlyBudgets, monthlyCategories, defaults)).toMatchObject({
            totalCents: 150000, byCategory: { moradia: 150000 }, scope: 'month', effectiveFrom: '2026-08',
        });
        expect(resolveBudget('2026-09', monthlyBudgets, monthlyCategories, defaults).totalCents).toBe(320000);
    });
    test('sem regra geral nem ajuste: orçamento vazio', () => {
        expect(resolveBudget('2026-01', [], [], [])).toMatchObject({ totalCents: 0, byCategory: {}, scope: 'none' });
    });
    test('total sempre decorre da soma dos limites positivos', () => {
        const result = resolveBudget('2026-08', monthlyBudgets, monthlyCategories, defaults);
        expect(result.totalCents).toBe(Object.values(result.byCategory).reduce((sum, value) => sum + value, 0));
    });
});
