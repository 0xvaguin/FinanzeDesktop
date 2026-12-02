import { computeCashflowSeries, computeConsolidatedBalance, computeMonthDeltaPercent, computeMonthSummary } from '../src/domain/summary';
import { filterOptions, filterTransactions, groupByDay, lastUsedDefaults, normalizeText } from '../src/domain/statement';
import { tx } from './helpers/factories';
const b = (totalCents, byCategory = {}) => ({ totalCents, byCategory });
describe('computeConsolidatedBalance', () => {
    test('parte do saldo inicial na data configurada e soma apenas movimentos até a data consultada', () => {
        const result = computeConsolidatedBalance([
            tx({ date: '2026-08-31', type: 'income', amountCents: 100000 }),
            tx({ date: '2026-09-01', type: 'income', amountCents: 50000 }),
            tx({ date: '2026-09-10', type: 'expense', amountCents: 12000 }),
            tx({ date: '2026-10-01', type: 'income', amountCents: 80000 }),
        ], { amountCents: 200000, effectiveDate: '2026-09-01' }, '2026-09-30');
        expect(result).toBe(238000);
    });
    test('não infere saldo para uma data anterior à vigência do saldo inicial', () => {
        expect(computeConsolidatedBalance([], { amountCents: 1000, effectiveDate: '2026-09-15' }, '2026-09-14')).toBeNull();
    });
});
describe('computeMonthSummary', () => {
    const list = [
        tx({ type: 'income', amountCents: 500000, categoryId: 'salario' }),
        tx({ amountCents: 120000, categoryId: 'moradia' }),
        tx({ amountCents: 30000, categoryId: 'alimentacao' }),
        tx({ amountCents: 50000, categoryId: 'investimentos' }),
    ];
    test('saldo inclui aportes; orcamento usado exclui investimentos', () => {
        const s = computeMonthSummary(list, b(200000), ['investimentos']);
        expect(s.incomeCents).toBe(500000);
        expect(s.expenseCents).toBe(200000);
        expect(s.balanceCents).toBe(300000);
        expect(s.budgetUsedCents).toBe(150000);
        expect(s.budgetPercent).toBe(75);
        expect(s.budgetStatus).toBe('within');
    });
    test('acima do orcamento so quando o uso passa do limite', () => {
        expect(computeMonthSummary(list, b(150000), ['investimentos']).budgetStatus).toBe('within');
        expect(computeMonthSummary(list, b(149999), ['investimentos']).budgetStatus).toBe('over');
    });
    test('sem orcamento', () => {
        const s = computeMonthSummary(list, b(0), ['investimentos']);
        expect(s.budgetStatus).toBe('none');
        expect(s.budgetPercent).toBeNull();
    });
    test('grafico: so categorias com despesa, da maior para a menor', () => {
        const s = computeMonthSummary(list, b(0), ['investimentos']);
        expect(s.expensesByCategory.map((c) => c.categoryId)).toEqual(['moradia', 'investimentos', 'alimentacao']);
    });
    test('categoria fora do orcamento e configuravel (nao so Investimentos)', () => {
        const s = computeMonthSummary(list, b(200000), ['investimentos', 'moradia']);
        expect(s.budgetUsedCents).toBe(30000);
    });
    test('limites por categoria: percentual, estado e ordem', () => {
        const s = computeMonthSummary(list, b(0, { moradia: 100000, alimentacao: 60000, lazer: 5000 }));
        expect(s.categoryLimits).toEqual([
            { categoryId: 'moradia', limitCents: 100000, usedCents: 120000, percent: 120, status: 'over' },
            { categoryId: 'alimentacao', limitCents: 60000, usedCents: 30000, percent: 50, status: 'within' },
            { categoryId: 'lazer', limitCents: 5000, usedCents: 0, percent: 0, status: 'within' },
        ]);
    });
    test('mes vazio', () => {
        const s = computeMonthSummary([], b(100000));
        expect(s).toMatchObject({ incomeCents: 0, expenseCents: 0, balanceCents: 0, budgetPercent: 0, transactionCount: 0 });
        expect(s.expensesByCategory).toEqual([]);
    });
    test('centavos somam sem deriva', () => {
        const many = Array.from({ length: 1000 }, () => tx({ amountCents: 10 }));
        expect(computeMonthSummary(many, b(0)).expenseCents).toBe(10000);
    });
});
describe('extrato', () => {
    test('busca ignora acento e caixa, em descricao e conta', () => {
        const items = [
            tx({ description: 'Almoço', account: 'Nubank' }),
            tx({ description: 'Mercado', account: 'Cartão Itaú' }),
        ];
        expect(filterTransactions(items, { query: 'ALMOCO' })).toHaveLength(1);
        expect(filterTransactions(items, { query: 'cartao' })).toHaveLength(1);
        expect(filterTransactions(items, { query: 'zzz' })).toHaveLength(0);
        expect(filterTransactions(items, { query: '' })).toHaveLength(2);
        expect(normalizeText('Alimentação')).toBe('alimentacao');
    });
    test('filtro por tipo', () => {
        const items = [tx({ type: 'income', categoryId: 'salario' }), tx()];
        expect(filterTransactions(items, { type: 'income' })).toHaveLength(1);
        expect(filterTransactions(items, { type: 'all' })).toHaveLength(2);
    });
    test('agrupa por dia, mais recente primeiro, com saldo do dia', () => {
        const groups = groupByDay([
            tx({ date: '2026-09-01', amountCents: 100 }),
            tx({ date: '2026-09-05', amountCents: 300 }),
            tx({ date: '2026-09-05', type: 'income', categoryId: 'salario', amountCents: 1000 }),
        ]);
        expect(groups.map((g) => g.date)).toEqual(['2026-09-05', '2026-09-01']);
        expect(groups[0]?.items).toHaveLength(2);
        expect(groups[0]?.netCents).toBe(700);
    });
});
test('padroes do formulario: tipo e conta do ultimo lancamento criado', () => {
    expect(lastUsedDefaults([])).toBeNull();
    const items = [
        tx({ createdAt: '2026-09-01T10:00:00.000Z' }),
        tx({ type: 'income', categoryId: 'salario', createdAt: '2026-09-05T10:00:00.000Z' }),
        tx({ createdAt: '2026-09-03T10:00:00.000Z' }),
    ];
    expect(lastUsedDefaults(items)).toEqual({ type: 'income', account: 'Nubank' });
});
test('percentual por categoria soma ~100 e usa uma casa decimal', () => {
    const s = computeMonthSummary([tx({ amountCents: 1000, categoryId: 'moradia' }), tx({ amountCents: 2000, categoryId: 'lazer' })], b(0));
    expect(s.expensesByCategory.map((c) => [c.categoryId, c.percent])).toEqual([['lazer', 66.7], ['moradia', 33.3]]);
});
test('filtros por categoria e conta e opcoes disponiveis', () => {
    const items = [
        tx({ categoryId: 'lazer', accountId: 'a2', account: 'Cartão Itaú' }),
        tx({ categoryId: 'moradia', accountId: 'a1', account: 'Nubank' }),
        tx({ categoryId: 'lazer', accountId: 'a1', account: 'Nubank' }),
    ];
    expect(filterTransactions(items, { categoryId: 'lazer' })).toHaveLength(2);
    expect(filterTransactions(items, { account: 'cartao itau' })).toHaveLength(1);
    expect(filterTransactions(items, { categoryId: 'lazer', account: 'Nubank' })).toHaveLength(1);
    expect(filterTransactions(items, { categoryId: null, account: null })).toHaveLength(3);
    const o = filterOptions(items);
    expect(o.categoryIds.sort()).toEqual(['lazer', 'moradia']);
    expect(o.accounts).toEqual(['Cartão Itaú', 'Nubank']);
});
describe('computeCashflowSeries', () => {
    test('agrega receitas e despesas em janela de 6 meses ordenada do mais antigo ao mais novo e ignora fora da janela', () => {
        const items = [
            tx({ date: '2026-06-30', type: 'income', amountCents: 99999 }),
            tx({ date: '2026-07-05', type: 'income', amountCents: 100000 }),
            tx({ date: '2026-07-20', type: 'expense', amountCents: 45000 }),
            tx({ date: '2026-09-01', type: 'income', amountCents: 20000 }),
            tx({ date: '2026-09-15', type: 'income', amountCents: 30000 }),
            tx({ date: '2026-09-25', type: 'expense', amountCents: 12000 }),
            tx({ date: '2026-12-10', type: 'expense', amountCents: 80000 }),
            tx({ date: '2027-01-01', type: 'expense', amountCents: 55555 }),
        ];
        expect(computeCashflowSeries(items, '2026-12')).toEqual([
            { month: '2026-07', label: 'jul/26', incomeCents: 100000, expenseCents: 45000 },
            { month: '2026-08', label: 'ago/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-09', label: 'set/26', incomeCents: 50000, expenseCents: 12000 },
            { month: '2026-10', label: 'out/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-11', label: 'nov/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-12', label: 'dez/26', incomeCents: 0, expenseCents: 80000 },
        ]);
    });
    test('retorna todos os meses zerados quando nao ha lancamentos', () => {
        expect(computeCashflowSeries([], '2026-12')).toEqual([
            { month: '2026-07', label: 'jul/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-08', label: 'ago/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-09', label: 'set/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-10', label: 'out/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-11', label: 'nov/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-12', label: 'dez/26', incomeCents: 0, expenseCents: 0 },
        ]);
    });
    test('respeita monthsCount customizado cruzando virada de ano', () => {
        expect(computeCashflowSeries([tx({ date: '2025-12-15', type: 'income', amountCents: 5000 })], '2026-02', 3)).toEqual([
            { month: '2025-12', label: 'dez/25', incomeCents: 5000, expenseCents: 0 },
            { month: '2026-01', label: 'jan/26', incomeCents: 0, expenseCents: 0 },
            { month: '2026-02', label: 'fev/26', incomeCents: 0, expenseCents: 0 },
        ]);
    });
});
describe('computeMonthDeltaPercent', () => {
    test('calcula variacao percentual positiva, negativa, zero e arredondada em 1 casa decimal', () => {
        expect(computeMonthDeltaPercent(12500, 10000)).toBe(25);
        expect(computeMonthDeltaPercent(5000, 10000)).toBe(-50);
        expect(computeMonthDeltaPercent(10000, 10000)).toBe(0);
        expect(computeMonthDeltaPercent(40000, 30000)).toBe(33.3);
    });
    test('retorna null quando mes anterior for zero ou negativo', () => {
        expect(computeMonthDeltaPercent(5000, 0)).toBeNull();
        expect(computeMonthDeltaPercent(5000, -100)).toBeNull();
    });
});
