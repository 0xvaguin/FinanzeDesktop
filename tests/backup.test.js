import { MAX_BACKUP_CHARS, parseBackup, serializeBackup } from '../src/domain/backup';
import { DEFAULT_CATEGORIES } from '../src/domain/categories';
import { SqlFinanceRepository } from '../src/data/sqlRepository';
import { createTestDriver } from './helpers/sqljsDriver';
import { txInput } from './helpers/factories';
const NOW = new Date('2026-09-30T01:30:00.000Z');
async function populatedRepo() {
    const driver = await createTestDriver();
    let n = 0;
    const repo = await SqlFinanceRepository.create(driver, { now: () => NOW, newId: () => `id-${++n}` });
    const pets = await repo.createCategory({ name: 'Pets', type: 'expense', color: '#F25AD0', excludeFromBudget: true });
    await repo.createTransaction(txInput({ account: 'Nubank', amountCents: 123456, description: 'Aluguel; "com aspas"', categoryId: 'moradia' }));
    await repo.createTransaction(txInput({ account: 'Nubank', type: 'income', categoryId: 'salario', amountCents: 500000, description: 'Salário' }));
    await repo.createTransaction(txInput({ account: 'Nubank', categoryId: pets.id, description: 'Ração' }));
    const inv = await repo.createInvestment({ name: 'PETR4', type: 'acoes', investedAmountCents: 1, quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333, marketValueCents: 36000, purchaseDate: '2026-06-01' });
    await repo.updateInvestment(inv.id, { name: 'PETR4', type: 'acoes', investedAmountCents: 1, quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333, marketValueCents: 37000, purchaseDate: '2026-06-01', quoteStatus: 'available', quoteRefresh: true });
    await repo.setDefaultBudget({ moradia: 150000 });
    await repo.setBudget('2026-09', 150000, { moradia: 150000 });
    await repo.setOpeningBalance({ amountCents: 123000, effectiveDate: '2026-01-01' });
    const goal = await repo.createGoal({ name: 'Viagem', targetCents: 500000, targetDate: '2027-01-01' });
    await repo.addGoalContribution(goal.id, { amountCents: 100000, date: '2026-09-01' });
    await repo.addGoalContribution(goal.id, { amountCents: -20000, date: '2026-09-10', note: 'emergência' });
    await repo.updateSettings({ theme: 'light', currency: 'BRL' });
    return repo;
}
const valid = async () => JSON.parse(serializeBackup(await (await populatedRepo()).exportAll(), NOW.toISOString()));
const parse = (o) => parseBackup(JSON.stringify(o), NOW);
const paths = (r) => (r.ok ? [] : r.issues.map((i) => i.path));
const hasPath = (r, re) => paths(r).some((p) => re.test(p));
describe('exportar -> importar (v4)', () => {
    test('ida e volta preserva lançamentos, categorias, orçamentos e investimentos sem mudar o modelo de investimentos', async () => {
        const repo = await populatedRepo();
        const original = await repo.exportAll();
        const text = serializeBackup(original, NOW.toISOString());
        expect(JSON.parse(text).schemaVersion).toBe(4);
        expect(JSON.parse(text).transactions[0]).toHaveProperty('account');
        expect(JSON.parse(text).accounts).toEqual([]);
        const parsed = parseBackup(text, NOW);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok)
            return;
        expect(parsed.summary).toEqual({ exportedAt: NOW.toISOString(), transactionCount: 3, investmentCount: 1 });
        expect(parsed.data.goals).toHaveLength(1);
        expect(parsed.data.goalContributions).toHaveLength(2);
        const fresh = await SqlFinanceRepository.create(await createTestDriver());
        await fresh.replaceAll(parsed.data);
        const restored = await fresh.exportAll();
        expect(restored.accounts).toEqual([]);
        expect(restored.categories).toEqual(original.categories);
        expect(restored.transactions).toEqual(original.transactions);
        expect(restored.investments).toEqual(original.investments);
        expect(restored.investmentValueEntries).toEqual(original.investmentValueEntries);
        expect(restored.goals).toEqual(original.goals);
        expect(restored.goalContributions).toEqual(original.goalContributions);
        expect(restored.budgets).toEqual(original.budgets);
        expect(restored.categoryBudgets).toEqual(original.categoryBudgets);
        expect(restored.defaultCategoryBudgets).toEqual(original.defaultCategoryBudgets);
        expect(restored.openingBalance).toEqual(original.openingBalance);
        expect(restored.settings).toEqual(original.settings);
        expect(restored.investments[0]).toMatchObject({ marketValueCents: 37000, quantityScaled: 105, averagePriceCents: 3333, quoteStatus: 'available' });
        expect((await fresh.getBudget('2026-10')).byCategory).toEqual({ moradia: 150000 });
    });
    test('tolera BOM no inicio do arquivo', async () => {
        expect(parseBackup('\uFEFF' + JSON.stringify(await valid()), NOW).ok).toBe(true);
    });
});
describe('arquivos v2 (sem metas) ainda sao lidos', () => {
    test('ganham goals e goalContributions vazios', async () => {
        const f = await valid();
        f.schemaVersion = 2;
        delete f.goals;
        delete f.goalContributions;
        const r = parseBackup(JSON.stringify(f), NOW);
        expect(r.ok).toBe(true);
        if (r.ok) {
            expect(r.data.goals).toEqual([]);
            expect(r.data.goalContributions).toEqual([]);
        }
    });
});
describe('arquivos v1 (formato antigo) ainda sao lidos e convertidos', () => {
    const v1 = () => ({
        app: 'finanze', schemaVersion: 1, exportedAt: '2026-09-12T10:00:00.000Z',
        settings: { theme: 'dark', monthlyBudgetCents: 250000, currency: 'BRL' },
        transactions: [
            { id: 't1', type: 'expense', amountCents: 5000, date: '2026-08-10', categoryId: 'lazer', account: 'Nubank', description: 'Cinema', createdAt: '2026-08-10T12:00:00.000Z' },
            { id: 't2', type: 'expense', amountCents: 7000, date: '2026-09-02', categoryId: 'moradia', account: ' nubank ', description: 'Luz', createdAt: '2026-09-02T12:00:00.000Z' },
            { id: 't3', type: 'income', amountCents: 900000, date: '2026-09-05', categoryId: 'salario', account: 'Itaú', description: 'Salário', createdAt: '2026-09-05T12:00:00.000Z' },
        ],
        investments: [{ id: 'i1', name: 'CDB', type: 'cdb', investedAmountCents: 100000, purchaseDate: '2026-06-01', quoteStatus: 'manual', createdAt: '2026-06-01T12:00:00.000Z', marketValueCents: 1, marketValueUpdatedAt: '2026-06-01' }],
        investmentValueEntries: [{ id: 'e1', investmentId: 'i1', marketValueCents: 100000, recordedAt: '2026-06-01', createdAt: '2026-06-01T12:00:00.000Z' }],
    });
    test('contas deduplicadas, instante ao meio-dia local, orcamento no 1o mes, categorias padrao', async () => {
        const r = parse(v1());
        expect(r.ok).toBe(true);
        if (!r.ok)
            return;
        expect(r.data.accounts).toEqual([]);
        expect(r.data.transactions.filter((t) => t.account === 'Nubank')).toHaveLength(2);
        expect(r.data.transactions.find((t) => t.id === 't1')).toMatchObject({ occurredAt: '2026-08-10T15:00:00.000Z', account: 'Nubank' });
        expect(r.data.budgets).toEqual([{ monthKey: '2026-08', totalCents: 250000 }]);
        expect(r.data.defaultCategoryBudgets).toEqual([{ categoryId: 'outros', amountCents: 250000 }]);
        expect(r.data.categories).toHaveLength(DEFAULT_CATEGORIES.length);
        expect(r.data.investments[0]).toMatchObject({ isArchived: false, marketValueCents: 100000 });
        expect(r.data.settings).toEqual({ theme: 'dark', currency: 'BRL' });
        expect(r.data.goals).toEqual([]);
        expect(r.data.goalContributions).toEqual([]);
    });
    test('importar v1 num banco novo funciona de ponta a ponta', async () => {
        const r = parse(v1());
        if (!r.ok)
            throw new Error('v1 deveria ser valido');
        const repo = await SqlFinanceRepository.create(await createTestDriver());
        await repo.replaceAll(r.data);
        expect((await repo.listTransactions('2026-09')).map((t) => t.account).sort()).toEqual(['Itaú', 'Nubank']);
        expect((await repo.getBudget('2026-09')).totalCents).toBe(250000);
    });
    test('v1 invalido continua sendo recusado por inteiro', () => {
        const f = v1();
        f.transactions[0].amountCents = 0;
        f.transactions[1].categoryId = 'salario'; // categoria de receita numa despesa
        const r = parse(f);
        expect(r.ok).toBe(false);
        expect(hasPath(r, /^transactions\[0\]\.amount$/)).toBe(true);
        expect(hasPath(r, /^transactions\[1\]\.category$/)).toBe(true);
    });
    test('v1 sem orcamento nao cria orcamento', () => {
        const f = v1();
        f.settings.monthlyBudgetCents = 0;
        const r = parse(f);
        expect(r.ok && r.data.budgets).toEqual([]);
    });
});
describe('arquivos invalidos sao recusados por inteiro', () => {
    test('vazio, nao-JSON, outro app, versao nova/desconhecida, grande demais', async () => {
        expect(parseBackup('').ok).toBe(false);
        expect(parseBackup('{nao e json').ok).toBe(false);
        expect(parse({ app: 'outro', schemaVersion: 2 }).ok).toBe(false);
        expect(parse([1, 2]).ok).toBe(false);
        const newer = parse({ ...(await valid()), schemaVersion: 5 });
        expect(newer.ok).toBe(false);
        if (!newer.ok)
            expect(newer.issues[0]?.message).toMatch(/versão mais nova/);
        expect(parse({ ...(await valid()), schemaVersion: 'x' }).ok).toBe(false);
        expect(parseBackup('x'.repeat(MAX_BACKUP_CHARS + 1)).ok).toBe(false);
    });
    test('valor invalido, categoria do tipo errado e data impossivel apontam o item', async () => {
        const f = await valid();
        const expense = f.transactions.find((t) => t.type === 'expense');
        const income = f.transactions.find((t) => t.type === 'income');
        expense.amountCents = 0;
        income.categoryId = 'alimentacao';
        income.date = '2026-02-30';
        const r = parse(f);
        expect(hasPath(r, /^transactions\[\d+\]\.amount$/)).toBe(true);
        expect(hasPath(r, /^transactions\[\d+\]\.category$/)).toBe(true);
        expect(hasPath(r, /^transactions\[\d+\]\.date$/)).toBe(true);
    });
    test('rótulo vazio ou categoria inexistente; instante inválido', async () => {
        const f = await valid();
        f.transactions[0].account = '';
        f.transactions[1].categoryId = 'nao-existe';
        f.transactions[2].occurredAt = 'ontem';
        const r = parse(f);
        expect(hasPath(r, /^transactions\[0\]\.account$/)).toBe(true);
        expect(hasPath(r, /^transactions\[1\]\.category$/)).toBe(true);
        expect(hasPath(r, /^transactions\[2\]\.occurredAt$/)).toBe(true);
    });
    test('registros antigos com conta/categoria arquivadas sao aceitos', async () => {
        const f = await valid();
        f.categories.find((c) => c.id === 'moradia').isArchived = true;
        expect(parse(f).ok).toBe(true);
    });
    test('centavos fracionarios / acima do teto; ids repetidos', async () => {
        const f = await valid();
        f.transactions[0].amountCents = 10.5;
        f.transactions[1].amountCents = 100_000_000_001;
        f.transactions[2].id = f.transactions[1].id;
        const r = parse(f);
        expect(hasPath(r, /^transactions\[0\]\.amount$/)).toBe(true);
        expect(hasPath(r, /^transactions\[1\]\.amount$/)).toBe(true);
        expect(paths(r)).toContain('transactions[2].id');
    });
    test('aporte apontando para meta inexistente', async () => {
        const f = await valid();
        f.goalContributions[0].goalId = 'fantasma';
        expect(hasPath(parse(f), /goalContributions\[0\]\.goalId/)).toBe(true);
    });
    test('valor de aporte zero e invalido', async () => {
        const f = await valid();
        f.goalContributions[0].amountCents = 0;
        expect(hasPath(parse(f), /goalContributions\[0\]\.amount/)).toBe(true);
    });
    test('entrada apontando para ativo inexistente; ativo sem historico', async () => {
        const f = await valid();
        f.investmentValueEntries[0].investmentId = 'fantasma';
        expect(hasPath(parse(f), /investmentValueEntries\[0\]\.investmentId/)).toBe(true);
        const g = await valid();
        g.investmentValueEntries = [];
        expect(parse(g).ok).toBe(false);
    });
    test('categorias malformadas', async () => {
        const f = await valid();
        f.categories[0].color = 'vermelho';
        f.categories[1].iconKey = '<script>';
        f.categories[2].id = f.categories[3].id;
        const r = parse(f);
        expect(paths(r)).toEqual(expect.arrayContaining(['categories[0].color', 'categories[1].iconKey', 'categories[3].id']));
    });
    test('orcamentos: mes invalido, repetido, categoria desconhecida', async () => {
        const f = await valid();
        f.budgets.push({ monthKey: '2026-13', totalCents: 1 }, { monthKey: f.budgets[0].monthKey, totalCents: 2 });
        f.categoryBudgets.push({ monthKey: '2026-09', categoryId: 'fantasma', amountCents: 1 });
        const r = parse(f);
        expect(paths(r)).toEqual(expect.arrayContaining(['budgets[1].monthKey', 'budgets[2].monthKey']));
        expect(hasPath(r, /categoryBudgets\[\d+\]\.categoryId/)).toBe(true);
    });
    test('quantidade sem preco medio em ativo', async () => {
        const f = await valid();
        delete f.investments[0].averagePriceCents;
        expect(hasPath(parse(f), /investments\[0\]/)).toBe(true);
    });
    test('listas ausentes e configuracoes invalidas', async () => {
        const f = await valid();
        delete f.transactions;
        delete f.accounts;
        f.settings.theme = 'roxo';
        expect(paths(parse(f))).toEqual(expect.arrayContaining(['transactions', 'accounts', 'settings.theme']));
    });
    test('valor de mercado atual e recalculado do historico, nao confiado do arquivo', async () => {
        const f = await valid();
        f.investments[0].marketValueCents = 999_999;
        const r = parse(f);
        expect(r.ok && r.data.investments[0]?.marketValueCents).toBe(37000);
    });
    test('limita a quantidade de erros reportados', async () => {
        const f = await valid();
        f.transactions = Array.from({ length: 100 }, (_, i) => ({ ...f.transactions[0], id: `x${i}`, amountCents: 0 }));
        const r = parse(f);
        expect(r.ok).toBe(false);
        if (!r.ok)
            expect(r.issues.length).toBeLessThanOrEqual(20);
    });
});
