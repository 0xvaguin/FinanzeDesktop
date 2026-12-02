import { MAX_CENTS } from '../src/domain/money';
import { validateAccountName, validateBudgetAmounts, validateCategoryInput, validateInvestmentInput, validateSettings, validateTransactionInput, } from '../src/domain/validation';
import { txInput } from './helpers/factories';
const catalog = {
    categories: [
        { id: 'alimentacao', type: 'expense', isArchived: false },
        { id: 'velha', type: 'expense', isArchived: true },
        { id: 'salario', type: 'income', isArchived: false },
    ],
};
describe('validateTransactionInput', () => {
    test('aceita e normaliza (aparar e colapsar espacos)', () => {
        const r = validateTransactionInput(txInput({ description: '  Almoço   com   time ' }));
        expect(r.ok).toBe(true);
        if (r.ok) {
            expect(r.value.description).toBe('Almoço com time');
        }
    });
    test('aceita valor no teto e recusa acima dele', () => {
        expect(validateTransactionInput(txInput({ amountCents: MAX_CENTS })).ok).toBe(true);
        const r = validateTransactionInput(txInput({ amountCents: MAX_CENTS + 1 }));
        expect(r.ok).toBe(false);
        if (!r.ok)
            expect(r.errors.amount).toMatch(/limite/);
    });
    test.each([0, -100, 10.5, NaN, Infinity, '100'])('recusa valor %j', (amountCents) => {
        const r = validateTransactionInput(txInput({ amountCents }));
        expect(r.ok).toBe(false);
        if (!r.ok)
            expect(r.errors.amount).toBeDefined();
    });
    test('cada erro fica no campo certo', () => {
        const r = validateTransactionInput({
            type: 'x', amountCents: 0, date: '2026-02-30', categoryId: '', account: '', description: '',
        });
        expect(r.ok).toBe(false);
        if (!r.ok) {
            expect(Object.keys(r.errors).sort()).toEqual(['account', 'amount', 'category', 'date', 'description', 'type']);
        }
    });
    test('rótulo de conta é livre; categoria precisa existir e combinar com o tipo', () => {
        expect(validateTransactionInput(txInput(), catalog).ok).toBe(true);
        const wrongType = validateTransactionInput(txInput({ type: 'income', categoryId: 'alimentacao' }), catalog);
        expect(wrongType.ok).toBe(false);
        if (!wrongType.ok)
            expect(wrongType.errors.category).toBeDefined();
        expect(validateTransactionInput(txInput({ type: 'income', categoryId: 'salario' }), catalog).ok).toBe(true);
        expect(validateTransactionInput(txInput({ categoryId: 'nao-existe' }), catalog).ok).toBe(false);
        expect(validateTransactionInput(txInput({ account: 'Conta nova' }), catalog).ok).toBe(true);
    });
    test('categorias arquivadas: recusadas em novos registros, aceitas na importação', () => {
        expect(validateTransactionInput(txInput({ categoryId: 'velha' }), catalog).ok).toBe(false);
        expect(validateTransactionInput(txInput({ categoryId: 'velha' }), { ...catalog, allowArchived: true }).ok).toBe(true);
    });
    test('limite de texto: 80 na descricao', () => {
        expect(validateTransactionInput(txInput({ description: 'a'.repeat(80) })).ok).toBe(true);
        expect(validateTransactionInput(txInput({ description: 'a'.repeat(81) })).ok).toBe(false);
    });
    test('datas futuras sao permitidas', () => {
        expect(validateTransactionInput(txInput({ date: '2031-01-01' })).ok).toBe(true);
    });
});
describe('validateInvestmentInput', () => {
    const base = { name: 'CDB Banco X', type: 'cdb', investedAmountCents: 100000, purchaseDate: '2026-09-01' };
    test('aceita minimo e normaliza ticker', () => {
        expect(validateInvestmentInput(base).ok).toBe(true);
        const r = validateInvestmentInput({ ...base, type: 'acoes', ticker: ' petr4 ', note: ' bom ' });
        expect(r.ok).toBe(true);
        if (r.ok) {
            expect(r.value.ticker).toBe('PETR4');
            expect(r.value.note).toBe('bom');
        }
    });
    test('valor de mercado pode ser zero, mas nao negativo', () => {
        expect(validateInvestmentInput({ ...base, marketValueCents: 0 }).ok).toBe(true);
        expect(validateInvestmentInput({ ...base, marketValueCents: -1 }).ok).toBe(false);
    });
    test('status de cotacao conhecido e validado', () => {
        expect(validateInvestmentInput({ ...base, quoteStatus: 'available' }).ok).toBe(true);
        expect(validateInvestmentInput({ ...base, quoteStatus: 'unknown' }).ok).toBe(false);
    });
    test('erros por campo', () => {
        const r = validateInvestmentInput({ name: '', type: 'bitcoin', investedAmountCents: 0, purchaseDate: 'x', ticker: '!!' });
        expect(r.ok).toBe(false);
        if (!r.ok)
            expect(Object.keys(r.errors).sort()).toEqual(['invested', 'name', 'purchaseDate', 'ticker', 'type']);
    });
});
describe('quantidade e preco medio', () => {
    const base = { name: 'PETR4', type: 'acoes', investedAmountCents: 1, purchaseDate: '2026-09-01' };
    test('juntos: o valor aplicado e calculado (arredondado, sem float)', () => {
        const r = validateInvestmentInput({ ...base, quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333 }); // 10,5 x 33,33
        expect(r.ok).toBe(true);
        if (r.ok)
            expect(r.value.investedAmountCents).toBe(34997); // 349,965 -> 349,97
    });
    test('um sem o outro e recusado', () => {
        const a = validateInvestmentInput({ ...base, quantityScaled: 10, quantityScale: 0 });
        const b = validateInvestmentInput({ ...base, averagePriceCents: 100 });
        expect(a.ok).toBe(false);
        expect(b.ok).toBe(false);
        if (!a.ok)
            expect(a.errors.averagePrice).toBeDefined();
        if (!b.ok)
            expect(b.errors.quantity).toBeDefined();
    });
    test('invalidos: quantidade zero, casas demais, total acima do teto', () => {
        expect(validateInvestmentInput({ ...base, quantityScaled: 0, quantityScale: 0, averagePriceCents: 100 }).ok).toBe(false);
        expect(validateInvestmentInput({ ...base, quantityScaled: 1, quantityScale: 9, averagePriceCents: 100 }).ok).toBe(false);
        expect(validateInvestmentInput({ ...base, quantityScaled: 1_000_000_000, quantityScale: 0, averagePriceCents: 100_000_000_000 }).ok).toBe(false);
    });
    test('sem quantidade, usa o valor aplicado informado', () => {
        const r = validateInvestmentInput({ ...base, investedAmountCents: 5000 });
        expect(r.ok && r.value.investedAmountCents).toBe(5000);
    });
});
describe('contas, categorias, orcamento e configuracoes', () => {
    test('nome de conta', () => {
        expect(validateAccountName('  Nu   bank ')).toEqual({ ok: true, value: 'Nu bank' });
        expect(validateAccountName('   ').ok).toBe(false);
        expect(validateAccountName('c'.repeat(41)).ok).toBe(false);
    });
    test('categoria: nome, tipo e cor', () => {
        expect(validateCategoryInput({ name: 'Pets', type: 'expense', color: '#FFAA00' }).ok).toBe(true);
        const r = validateCategoryInput({ name: '', type: 'x', color: 'vermelho' });
        expect(r.ok).toBe(false);
        if (!r.ok)
            expect(Object.keys(r.errors).sort()).toEqual(['color', 'name', 'type']);
        expect(validateCategoryInput({ name: 'a'.repeat(31), type: 'income', color: '#000000' }).ok).toBe(false);
    });
    test('valores de orcamento', () => {
        expect(validateBudgetAmounts('2026-09', 300000, { moradia: 100000, lazer: 0 }).ok).toBe(true);
        expect(validateBudgetAmounts('2026-13', 0, {}).ok).toBe(false);
        expect(validateBudgetAmounts('2026-09', -1, {}).ok).toBe(false);
        expect(validateBudgetAmounts('2026-09', 0, { lazer: 1.5 }).ok).toBe(false);
        expect(validateBudgetAmounts('2026-09', MAX_CENTS + 1, {}).ok).toBe(false);
    });
    test('configuracoes: so o tema', () => {
        expect(validateSettings({ theme: 'dark' }).ok).toBe(true);
        expect(validateSettings({ theme: 'system' }).ok).toBe(true);
        expect(validateSettings({ theme: 'azul' }).ok).toBe(false);
    });
});
