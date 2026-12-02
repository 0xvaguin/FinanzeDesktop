import { LATEST_SCHEMA_VERSION, MIGRATIONS, runMigrations } from '../src/data/migrations';
import { RepositoryError } from '../src/data/repository';
import { SqlFinanceRepository } from '../src/data/sqlRepository';
import { DEFAULT_CATEGORIES } from '../src/domain/categories';
import { txInput } from './helpers/factories';
import { createTestDriver } from './helpers/sqljsDriver';
// 29/09/2026 22:30 local (-03:00) = 30/09 01:30 UTC
const NOW = new Date('2026-09-30T01:30:00.000Z');
async function setup() {
    const driver = await createTestDriver();
    let n = 0;
    const repo = await SqlFinanceRepository.create(driver, { now: () => NOW, newId: () => `id-${++n}` });
    const input = (o = {}) => txInput({ account: 'Nubank', ...o });
    return { driver, repo, input };
}
async function expectRepoError(p, code) {
    await expect(p).rejects.toBeInstanceOf(RepositoryError);
    await p.catch((e) => expect(e.code).toBe(code));
}
describe('migracoes', () => {
    test('aplica e e idempotente', async () => {
        const driver = await createTestDriver();
        await runMigrations(driver);
        await runMigrations(driver);
        const rows = await driver.all('PRAGMA user_version');
        expect(rows[0]?.user_version).toBe(LATEST_SCHEMA_VERSION);
        expect(LATEST_SCHEMA_VERSION).toBe(6);
        const versionTable = await driver.all('SELECT version FROM schema_version WHERE id = 1');
        expect(versionTable[0]?.version).toBe(LATEST_SCHEMA_VERSION);
    });
    test('recusa banco de versao mais nova', async () => {
        const driver = await createTestDriver();
        await driver.exec(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION + 1}`);
        await expect(runMigrations(driver)).rejects.toThrow(/mais nova/);
    });
    test('v2 -> schema atual converte contas em rótulos, preserva dados e orçamento legado', async () => {
        const driver = await createTestDriver();
        await driver.exec(MIGRATIONS[0]);
        await driver.exec(MIGRATIONS[1]);
        await driver.exec('PRAGMA user_version = 2');
        const ins = (id, date, account, deleted = null) => driver.run("INSERT INTO transactions (id,type,amount_cents,date,category_id,account,description,created_at,deleted_at) VALUES (?,'expense',500,?,'lazer',?,'x','2026-08-01T10:00:00.000Z',?)", [id, date, account, deleted]);
        await ins('a', '2026-08-15', 'Nubank');
        await ins('b', '2026-09-02', ' nubank ');
        await ins('c', '2026-09-03', 'Itaú');
        await ins('d', '2026-09-04', 'Antiga', '2026-09-05T00:00:00.000Z');
        await driver.run("INSERT INTO settings (key,value) VALUES ('monthly_budget_cents','300000')");
        let n = 0;
        const repo = await SqlFinanceRepository.create(driver, { now: () => NOW, newId: () => `m-${++n}` });
        expect(await repo.listAccountSuggestions()).toEqual(['Itaú', 'Nubank']);
        const tx = await repo.listAllTransactions();
        expect(tx.map((t) => [t.id, t.account]).sort()).toEqual([['a', 'Nubank'], ['b', 'Nubank'], ['c', 'Itaú']]);
        expect(tx.find((t) => t.id === 'a')?.occurredAt).toBe('2026-08-15T15:00:00.000Z'); // meio-dia local
        expect((await repo.listCategories())).toHaveLength(DEFAULT_CATEGORIES.length);
        expect((await repo.getBudget('2026-07')).totalCents).toBe(300000); // regra geral migrada
        expect((await repo.getBudget('2026-08')).byCategory).toEqual({ outros: 300000 });
        expect((await repo.getBudget('2026-09')).scope).toBe('default');
        expect(await driver.all("SELECT key FROM settings WHERE key = 'monthly_budget_cents'")).toEqual([]);
        const cols = await driver.all('PRAGMA table_info(transactions)');
        expect(cols.map((c) => c.name)).not.toContain('account_id');
        expect(cols.map((c) => c.name)).toEqual(expect.arrayContaining(['account_label', 'occurred_at', 'deleted_at']));
        expect(await driver.all("SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'")).toEqual([]);
    });
});
describe('rótulos de conta', () => {
    test('aceita texto livre, normaliza espaços e sugere nomes usados', async () => {
        const { repo, input } = await setup();
        await repo.createTransaction(input({ account: ' Itaú   Black ' }));
        await repo.createTransaction(input({ account: 'Dinheiro' }));
        expect((await repo.listAccountSuggestions()).sort()).toEqual(['Dinheiro', 'Itaú Black']);
        const edited = await repo.updateTransaction((await repo.listAllTransactions())[0].id, input({ account: 'Carteira' }));
        expect(edited.account).toBe('Carteira');
    });
});
describe('categorias', () => {
    test('padrao semeadas; criar personalizada; nome unico por tipo; atualizar; arquivar', async () => {
        const { repo } = await setup();
        const all = await repo.listCategories();
        expect(all).toHaveLength(DEFAULT_CATEGORIES.length);
        expect(all.find((c) => c.id === 'investimentos')).toMatchObject({ excludeFromBudget: true, isDefault: true });
        const pets = await repo.createCategory({ name: 'Pets', type: 'expense', color: '#F25AD0', excludeFromBudget: false });
        expect(pets).toMatchObject({ isDefault: false, isArchived: false, iconKey: 'tag' });
        await expectRepoError(repo.createCategory({ name: 'pets', type: 'expense', color: '#F25AD0' }), 'validation');
        await repo.createCategory({ name: 'Pets', type: 'income', color: '#F25AD0' }); // outro tipo: permitido
        const up = await repo.updateCategory(pets.id, { name: 'Animais', color: '#5AF2B0', excludeFromBudget: true });
        expect(up).toMatchObject({ name: 'Animais', excludeFromBudget: true, type: 'expense' });
        await expectRepoError(repo.updateCategory(pets.id, { name: 'Lazer', color: '#5AF2B0', excludeFromBudget: false }), 'validation');
        await expectRepoError(repo.createCategory({ name: 'X', type: 'expense', color: 'azul' }), 'validation');
        await repo.setCategoryArchived(pets.id, true);
        await expectRepoError(repo.setCategoryArchived('x', true), 'not_found');
    });
    test('categoria arquivada recusa novos lancamentos', async () => {
        const { repo, input } = await setup();
        await repo.setCategoryArchived('lazer', true);
        await expectRepoError(repo.createTransaction(input({ categoryId: 'lazer' })), 'validation');
        expect((await repo.createTransaction(input({ categoryId: 'moradia' }))).categoryId).toBe('moradia');
    });
});
describe('transacoes', () => {
    test('criar, listar por mes (inclui dia 1 e ultimo dia, exclui vizinhos) e ordenar', async () => {
        const { repo, input } = await setup();
        await repo.createTransaction(input({ date: '2026-08-31' }));
        await repo.createTransaction(input({ date: '2026-09-01', description: 'primeiro' }));
        await repo.createTransaction(input({ date: '2026-09-30', description: 'ultimo' }));
        await repo.createTransaction(input({ date: '2026-10-01' }));
        expect((await repo.listTransactions('2026-09')).map((t) => t.description)).toEqual(['ultimo', 'primeiro']);
        expect(await repo.listAllTransactions()).toHaveLength(4);
    });
    test('guarda a data LOCAL e o instante UTC (22h30 local nao muda o dia do lancamento)', async () => {
        const { repo, input } = await setup();
        const today = await repo.createTransaction(input({ date: '2026-09-29' }));
        expect(today.date).toBe('2026-09-29');
        expect(today.occurredAt).toBe('2026-09-30T01:30:00.000Z'); // UTC ja e dia 30
        expect(today.createdAt).toBe(NOW.toISOString());
        const past = await repo.createTransaction(input({ date: '2026-09-01' }));
        expect(past.occurredAt).toBe('2026-09-02T01:30:00.000Z');
        expect((await repo.listTransactions('2026-09')).map((t) => t.date).sort()).toEqual(['2026-09-01', '2026-09-29']);
    });
    test('editar: preserva createdAt; instante so muda se a data mudou', async () => {
        const { repo, input } = await setup();
        const t = await repo.createTransaction(input({ date: '2026-09-10' }));
        const same = await repo.updateTransaction(t.id, input({ date: '2026-09-10', amountCents: 4200, description: 'Editado' }));
        expect(same).toMatchObject({ createdAt: t.createdAt, occurredAt: t.occurredAt, updatedAt: NOW.toISOString(), account: 'Nubank' });
        const moved = await repo.updateTransaction(t.id, input({ date: '2026-09-12' }));
        expect(moved.occurredAt).toBe('2026-09-13T01:30:00.000Z');
        expect((await repo.listAllTransactions())[0]).toMatchObject({ date: '2026-09-12', amountCents: 1500 });
    });
    test('editar/excluir/restaurar inexistente -> not_found', async () => {
        const { repo, input } = await setup();
        await expectRepoError(repo.updateTransaction('x', input()), 'not_found');
        await expectRepoError(repo.deleteTransaction('x'), 'not_found');
        await expectRepoError(repo.restoreTransaction('x'), 'not_found');
    });
    test('entrada invalida -> validation com erros por campo, nada gravado', async () => {
        const { repo, input } = await setup();
        const p = repo.createTransaction(input({ amountCents: 0, description: '', account: '' }));
        await expectRepoError(p, 'validation');
        await p.catch((e) => expect(Object.keys(e.fieldErrors ?? {}).sort()).toEqual(['account', 'amount', 'description']));
        expect(await repo.listAllTransactions()).toEqual([]);
        await expectRepoError(repo.listTransactions('2026-13'), 'validation');
    });
    test('createTransactions e atomico: um invalido ou falha no meio nao grava nada', async () => {
        const { repo, driver, input } = await setup();
        expect(await repo.createTransactions([input({ description: 'a' }), input({ description: 'b' })])).toHaveLength(2);
        await expectRepoError(repo.createTransactions([input(), input({ amountCents: 0 })]), 'validation');
        driver.failRunIn(1);
        await expectRepoError(repo.createTransactions([input(), input()]), 'storage');
        expect(await repo.listAllTransactions()).toHaveLength(2);
    });
    test('exclusao logica: some das listas, continua no banco, restaurar volta', async () => {
        const { repo, driver, input } = await setup();
        const t = await repo.createTransaction(input({ description: 'apagar' }));
        await repo.deleteTransaction(t.id);
        expect(await repo.listAllTransactions()).toEqual([]);
        expect(await repo.listTransactions('2026-09')).toEqual([]);
        const raw = await driver.all('SELECT deleted_at FROM transactions');
        expect(raw[0]?.deleted_at).toBe(NOW.toISOString());
        expect((await repo.exportAll()).transactions).toEqual([]);
        await expectRepoError(repo.deleteTransaction(t.id), 'not_found');
        await expectRepoError(repo.updateTransaction(t.id, input()), 'not_found');
        await repo.restoreTransaction(t.id);
        expect((await repo.listAllTransactions()).map((x) => x.description)).toEqual(['apagar']);
        await expectRepoError(repo.restoreTransaction(t.id), 'not_found');
    });
    test('falha do banco vira RepositoryError storage (sem vazar detalhes)', async () => {
        const { repo, driver, input } = await setup();
        driver.failRunIn(0);
        const p = repo.createTransaction(input());
        await expectRepoError(p, 'storage');
        await p.catch((e) => expect(e.message).not.toMatch(/injetada/));
    });
});
describe('investimentos e historico', () => {
    const input = { name: 'CDB Banco X', type: 'cdb', investedAmountCents: 100000, purchaseDate: '2026-06-15' };
    test('criar sem valor de mercado: 1 entrada na data da aplicacao', async () => {
        const { repo } = await setup();
        const inv = await repo.createInvestment(input);
        expect(inv).toMatchObject({ marketValueCents: 100000, marketValueUpdatedAt: '2026-06-15', quoteStatus: 'manual', isArchived: false });
        const entries = await repo.listInvestmentValueEntries();
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({ investmentId: inv.id, marketValueCents: 100000, recordedAt: '2026-06-15' });
    });
    test('criar com valor de mercado diferente: 2 entradas (aplicacao e hoje local)', async () => {
        const { repo } = await setup();
        const inv = await repo.createInvestment({ ...input, marketValueCents: 108000 });
        expect(inv.marketValueUpdatedAt).toBe('2026-09-29'); // dia local, nao o UTC (30/09)
        expect((await repo.listInvestmentValueEntries()).map((e) => [e.recordedAt, e.marketValueCents])).toEqual([
            ['2026-06-15', 100000], ['2026-09-29', 108000],
        ]);
    });
    test('atualizar valor de mercado: nova entrada; sem mudanca, sem entrada', async () => {
        const { repo } = await setup();
        const inv = await repo.createInvestment(input);
        const same = await repo.updateInvestment(inv.id, { ...input, name: 'CDB Renomeado', marketValueCents: 100000 });
        expect(same.name).toBe('CDB Renomeado');
        expect(await repo.listInvestmentValueEntries()).toHaveLength(1);
        const up = await repo.updateInvestment(inv.id, { ...input, marketValueCents: 110000 });
        expect(up).toMatchObject({ marketValueCents: 110000, marketValueUpdatedAt: '2026-09-29' });
        expect(await repo.listInvestmentValueEntries()).toHaveLength(2);
    });
    test('cotacao aplicada persiste origem e registra snapshot mesmo com valor inalterado', async () => {
        const { repo, driver } = await setup();
        const created = await repo.createInvestment({
            name: 'PETR4', type: 'acoes', ticker: 'PETR4', investedAmountCents: 100000, purchaseDate: '2026-06-15',
        });
        const refreshed = await repo.updateInvestment(created.id, {
            name: 'PETR4', type: 'acoes', ticker: 'PETR4', investedAmountCents: 100000, marketValueCents: 100000,
            purchaseDate: '2026-06-15', quoteStatus: 'available', quoteRefresh: true,
        });
        expect(refreshed).toMatchObject({ quoteStatus: 'available', marketValueUpdatedAt: '2026-09-29' });
        expect(await driver.all('SELECT quote_status FROM investments WHERE id = ?', [created.id]))
            .toEqual([{ quote_status: 'available' }]);
        expect((await repo.listInvestmentValueEntries()).map((entry) => [entry.recordedAt, entry.marketValueCents]))
            .toEqual([['2026-06-15', 100000], ['2026-09-29', 100000]]);
    });
    test('quantidade e preco medio: valor aplicado calculado, persistido e removivel', async () => {
        const { repo } = await setup();
        const inv = await repo.createInvestment({ name: 'PETR4', type: 'acoes', investedAmountCents: 1, purchaseDate: '2026-06-15', quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333 });
        expect(inv).toMatchObject({ investedAmountCents: 34997, quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333 });
        expect((await repo.listInvestments())[0]).toMatchObject({ quantityScaled: 105, quantityScale: 1, averagePriceCents: 3333 });
        const cleared = await repo.updateInvestment(inv.id, { name: 'PETR4', type: 'acoes', investedAmountCents: 40000, purchaseDate: '2026-06-15', marketValueCents: 34997 });
        expect(cleared.quantityScaled).toBeUndefined();
        expect((await repo.listInvestments())[0]?.quantityScaled).toBeUndefined();
        await expectRepoError(repo.createInvestment({ ...input, quantityScaled: 5, quantityScale: 0 }), 'validation');
    });
    test('arquivar nao apaga historico; excluir apaga ativo e entradas', async () => {
        const { repo } = await setup();
        const a = await repo.createInvestment(input);
        const b = await repo.createInvestment({ ...input, name: 'Outro' });
        await repo.setInvestmentArchived(a.id, true);
        expect((await repo.listInvestments()).find((i) => i.id === a.id)?.isArchived).toBe(true);
        expect(await repo.listInvestmentValueEntries()).toHaveLength(2);
        await repo.deleteInvestment(a.id);
        expect((await repo.listInvestments()).map((i) => i.id)).toEqual([b.id]);
        expect((await repo.listInvestmentValueEntries()).every((e) => e.investmentId === b.id)).toBe(true);
        await expectRepoError(repo.deleteInvestment('x'), 'not_found');
        await expectRepoError(repo.setInvestmentArchived('x', true), 'not_found');
        await expectRepoError(repo.updateInvestment('x', { ...input, marketValueCents: 1 }), 'not_found');
    });
    test('falha no meio da criacao nao deixa ativo pela metade', async () => {
        const { repo, driver } = await setup();
        driver.failRunIn(1);
        await expectRepoError(repo.createInvestment(input), 'storage');
        expect(await repo.listInvestments()).toEqual([]);
        expect(await repo.listInvestmentValueEntries()).toEqual([]);
    });
});
describe('orçamento padrão e ajuste mensal isolado', () => {
    test('a regra geral cobre meses sem ajuste; mudança mensal não afeta os demais', async () => {
        const { repo } = await setup();
        await repo.setDefaultBudget({ lazer: 20000, moradia: 150000 });
        await repo.setBudget('2026-10', 400000, { moradia: 400000 });
        expect(await repo.getBudget('2026-09')).toMatchObject({ totalCents: 170000, byCategory: { lazer: 20000, moradia: 150000 }, scope: 'default' });
        expect(await repo.getBudget('2026-10')).toMatchObject({ totalCents: 400000, byCategory: { moradia: 400000 }, scope: 'month' });
        expect(await repo.getBudget('2026-11')).toMatchObject({ totalCents: 170000, scope: 'default' });
    });
    test('regravar o mesmo mês atualiza o ajuste e remover volta à regra geral', async () => {
        const { repo } = await setup();
        await repo.setDefaultBudget({ lazer: 500 });
        await repo.setBudget('2026-09', 300, { lazer: 300 });
        expect((await repo.getBudget('2026-09')).totalCents).toBe(300);
        await repo.clearMonthlyBudgetOverride('2026-09');
        expect((await repo.getBudget('2026-09')).totalCents).toBe(500);
    });
    test('validacoes: mes, valores e categoria de receita', async () => {
        const { repo } = await setup();
        await expectRepoError(repo.setBudget('2026-13', 1, {}), 'validation');
        await expectRepoError(repo.setBudget('2026-09', -1, {}), 'validation');
        await expectRepoError(repo.setBudget('2026-09', 1, { salario: 100 }), 'validation');
        await expectRepoError(repo.setBudget('2026-09', 1, { fantasma: 100 }), 'validation');
        await expectRepoError(repo.getBudget('x'), 'validation');
    });
});
describe('metas', () => {
    test('criar, listar, editar, arquivar e excluir', async () => {
        const { repo } = await setup();
        const g = await repo.createGoal({ name: 'Viagem', targetCents: 500000, targetDate: '2027-01-01' });
        expect(g).toMatchObject({ name: 'Viagem', targetCents: 500000, targetDate: '2027-01-01', isArchived: false });
        const up = await repo.updateGoal(g.id, { name: 'Viagem Japão', targetCents: 800000 });
        expect(up).toMatchObject({ name: 'Viagem Japão', targetCents: 800000 });
        expect(up.targetDate).toBeUndefined(); // update eh snapshot completo: omitir targetDate remove a data anterior
        await repo.setGoalArchived(g.id, true);
        expect((await repo.listGoals())[0]?.isArchived).toBe(true);
        await repo.deleteGoal(g.id);
        expect(await repo.listGoals()).toEqual([]);
        await expectRepoError(repo.updateGoal('x', { name: 'Y', targetCents: 1 }), 'not_found');
        await expectRepoError(repo.setGoalArchived('x', true), 'not_found');
        await expectRepoError(repo.deleteGoal('x'), 'not_found');
        await expectRepoError(repo.createGoal({ name: '', targetCents: 0 }), 'validation');
    });
    test('aportes e retiradas: historico append-only, saldo e exclusao de item', async () => {
        const { repo } = await setup();
        const g = await repo.createGoal({ name: 'Viagem', targetCents: 500000 });
        const c1 = await repo.addGoalContribution(g.id, { amountCents: 100000, date: '2026-09-01' });
        await repo.addGoalContribution(g.id, { amountCents: 50000, date: '2026-09-15' });
        await repo.addGoalContribution(g.id, { amountCents: -20000, date: '2026-09-20' }); // retirada
        const entries = await repo.listGoalContributions();
        expect(entries).toHaveLength(3);
        expect(entries.reduce((s, e) => s + e.amountCents, 0)).toBe(130000);
        await repo.deleteGoalContribution(c1.id);
        expect(await repo.listGoalContributions()).toHaveLength(2);
        await expectRepoError(repo.addGoalContribution('fantasma', { amountCents: 100, date: '2026-09-01' }), 'not_found');
        await expectRepoError(repo.addGoalContribution(g.id, { amountCents: 0, date: '2026-09-01' }), 'validation');
        await expectRepoError(repo.deleteGoalContribution('x'), 'not_found');
    });
    test('excluir meta apaga os aportes dela, sem afetar outras', async () => {
        const { repo } = await setup();
        const a = await repo.createGoal({ name: 'A', targetCents: 1000 });
        const b = await repo.createGoal({ name: 'B', targetCents: 1000 });
        await repo.addGoalContribution(a.id, { amountCents: 100, date: '2026-09-01' });
        await repo.addGoalContribution(b.id, { amountCents: 200, date: '2026-09-01' });
        await repo.deleteGoal(a.id);
        const left = await repo.listGoalContributions();
        expect(left).toHaveLength(1);
        expect(left[0]?.goalId).toBe(b.id);
    });
});
describe('configuracoes, backup e limpeza', () => {
    test('tema padrao, atualizacao e validacao; ultimo backup', async () => {
        const { repo } = await setup();
        expect(await repo.getSettings()).toEqual({ theme: 'dark', currency: 'BRL' });
        await repo.updateSettings({ theme: 'light', currency: 'BRL' });
        expect((await repo.getSettings()).theme).toBe('light');
        await expectRepoError(repo.updateSettings({ theme: 'azul', currency: 'BRL' }), 'validation');
        expect(await repo.getOpeningBalance()).toEqual({ amountCents: 0, effectiveDate: '2026-09-29' });
        await repo.setOpeningBalance({ amountCents: 500000, effectiveDate: '2026-09-01' });
        expect(await repo.getOpeningBalance()).toEqual({ amountCents: 500000, effectiveDate: '2026-09-01' });
        await repo.setOpeningBalance({ amountCents: -250000, effectiveDate: '2026-09-15' });
        expect(await repo.getOpeningBalance()).toEqual({ amountCents: -250000, effectiveDate: '2026-09-15' });
        expect(await repo.getLastBackupAt()).toBeNull();
        await repo.setLastBackupAt('2026-09-12T10:00:00.000Z');
        expect(await repo.getLastBackupAt()).toBe('2026-09-12T10:00:00.000Z');
    });
    test('limpar tudo apaga dados, saldos e orçamentos e recria só as categorias padrão', async () => {
        const { repo, driver, input } = await setup();
        const t = await repo.createTransaction(input());
        await repo.deleteTransaction(t.id);
        await repo.createTransaction(input());
        await repo.createCategory({ name: 'Pets', type: 'expense', color: '#F25AD0' });
        await repo.setBudget('2026-09', 100, { lazer: 100 });
        await repo.createInvestment({ name: 'X', type: 'cdb', investedAmountCents: 100, purchaseDate: '2026-01-01' });
        const goal = await repo.createGoal({ name: 'Viagem', targetCents: 1000 });
        await repo.addGoalContribution(goal.id, { amountCents: 100, date: '2026-01-01' });
        await repo.updateSettings({ theme: 'light', currency: 'BRL' });
        await repo.clearAllData();
        expect(await driver.all('SELECT id FROM transactions')).toEqual([]);
        expect(await repo.listAccountSuggestions()).toEqual([]);
        expect(await repo.listInvestments()).toEqual([]);
        expect((await repo.getBudget('2026-09')).totalCents).toBe(0);
        expect((await repo.getOpeningBalance()).amountCents).toBe(0);
        expect(await repo.listGoals()).toEqual([]);
        expect(await repo.listGoalContributions()).toEqual([]);
        expect((await repo.listCategories()).map((c) => c.id).sort()).toEqual(DEFAULT_CATEGORIES.map((c) => c.id).sort());
        expect((await repo.getSettings()).theme).toBe('dark');
    });
    test('replaceAll e atomico: falha no meio preserva os dados atuais', async () => {
        const source = await setup();
        await source.repo.createTransaction(source.input({ description: 'do backup 1' }));
        await source.repo.createTransaction(source.input({ description: 'do backup 2' }));
        const data = await source.repo.exportAll();
        const target = await setup();
        await target.repo.createTransaction(target.input({ description: 'dado atual' }));
        target.driver.failRunIn(36); // depois de apagar e inserir quase tudo
        await expectRepoError(target.repo.replaceAll(data), 'storage');
        expect((await target.repo.listAllTransactions()).map((t) => t.description)).toEqual(['dado atual']);
    });
});
