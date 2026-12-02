import { garantirSchemaMySQL, pool, testarConexao } from '../server/db.js';
import { MysqlFinanceRepository } from '../server/mysqlRepository.js';
import { RepositoryError } from '../src/data/repository.js';
import { DEFAULT_CATEGORIES } from '../src/domain/categories.js';
import { txInput } from './helpers/factories.js';

const NOW = new Date('2026-09-30T01:30:00.000Z');

async function expectRepoError(p, code) {
  await expect(p).rejects.toBeInstanceOf(RepositoryError);
  await p.catch((e) => expect(e.code).toBe(code));
}

beforeAll(async () => {
  await garantirSchemaMySQL();
});

afterAll(async () => {
  await pool.query("DELETE FROM users WHERE id LIKE 'test_user_%'");
  await pool.end();
});

async function setupUser(suffix) {
  const userId = `test_user_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let n = 0;
  const repo = await MysqlFinanceRepository.create(pool, userId, {
    now: () => NOW,
    newId: () => `${suffix}-id-${++n}`,
  });
  await repo.clearAllData();
  const input = (o = {}) => txInput({ account: 'Nubank', ...o });
  return { userId, repo, input };
}

describe('MySQL Real — Conexão, Schema e MysqlFinanceRepository', () => {
  test('conecta ao MySQL real e provisiona todas as tabelas', async () => {
    expect(await testarConexao()).toBe(true);
    const [tables] = await pool.query('SHOW TABLES');
    const names = tables.map((r) => Object.values(r)[0]);
    expect(names).toEqual(
      expect.arrayContaining([
        'users',
        'categories',
        'transactions',
        'investments',
        'investment_value_entries',
        'goals',
        'goal_contributions',
        'default_category_budgets',
        'budgets',
        'category_budgets',
        'settings',
      ]),
    );
  });

  test('semeia categorias padrão por usuário e isola dados entre usuários diferentes', async () => {
    const u1 = await setupUser('u1');
    const u2 = await setupUser('u2');

    expect(await u1.repo.listCategories()).toHaveLength(DEFAULT_CATEGORIES.length);
    await u1.repo.createCategory({ name: 'Pet', type: 'expense', color: '#112233' });
    await u1.repo.createTransaction(u1.input({ description: 'Ração', amountCents: 8900 }));

    expect(await u1.repo.listCategories()).toHaveLength(DEFAULT_CATEGORIES.length + 1);
    expect(await u1.repo.listAllTransactions()).toHaveLength(1);

    // Usuário 2 não enxerga nada do Usuário 1
    expect(await u2.repo.listCategories()).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(await u2.repo.listAllTransactions()).toHaveLength(0);
  });

  test('CRUD completo de lançamentos, soft-delete, restore e sugestões de conta no MySQL', async () => {
    const { repo, input } = await setupUser('tx');
    const criado = await repo.createTransaction(input({ date: '2026-09-10', amountCents: 4500, account: 'Itaú' }));
    expect(criado.amountCents).toBe(4500);

    await repo.createTransaction(input({ date: '2026-09-12', amountCents: 1500, account: ' nubank ' }));
    expect(await repo.listAccountSuggestions()).toEqual(['Itaú', 'nubank']);

    const atualizado = await repo.updateTransaction(criado.id, input({ date: '2026-09-11', amountCents: 5200, account: 'Itaú' }));
    expect(atualizado.amountCents).toBe(5200);
    expect(atualizado.updatedAt).toBe(NOW.toISOString());

    await repo.deleteTransaction(criado.id);
    expect(await repo.listTransactions('2026-09')).toHaveLength(1);
    await expectRepoError(repo.deleteTransaction(criado.id), 'not_found');

    await repo.restoreTransaction(criado.id);
    expect(await repo.listTransactions('2026-09')).toHaveLength(2);
  });

  test('investimentos, histórico de cotações, metas, orçamentos e exportAll/replaceAll no MySQL', async () => {
    const { repo } = await setupUser('full');

    const inv = await repo.createInvestment({
      name: 'Tesouro Selic',
      type: 'renda_fixa',
      investedAmountCents: 100000,
      marketValueCents: 105000,
      purchaseDate: '2026-01-15',
    });
    expect(inv.marketValueCents).toBe(105000);
    expect(await repo.listInvestmentValueEntries()).toHaveLength(2);

    const meta = await repo.createGoal({ name: 'Reserva', targetCents: 500000, targetDate: '2027-12-31' });
    const aporte = await repo.addGoalContribution(meta.id, { amountCents: 50000, date: '2026-09-01', note: 'Depósito' });
    expect(await repo.listGoalContributions()).toHaveLength(1);
    await repo.deleteGoalContribution(aporte.id);
    expect(await repo.listGoalContributions()).toHaveLength(0);

    await repo.setDefaultBudget({ alimentacao: 120000, lazer: 40000 });
    expect((await repo.getDefaultBudget()).totalCents).toBe(160000);

    await repo.setBudget('2026-09', 150000, { alimentacao: 100000, lazer: 50000 });
    expect((await repo.getBudget('2026-09')).scope).toBe('month');
    await repo.clearMonthlyBudgetOverride('2026-09');
    expect((await repo.getBudget('2026-09')).scope).toBe('default');

    await repo.setOpeningBalance({ amountCents: -25000, effectiveDate: '2026-01-01' });
    expect(await repo.getOpeningBalance()).toEqual({ amountCents: -25000, effectiveDate: '2026-01-01' });

    const exportado = await repo.exportAll();
    expect(exportado.investments).toHaveLength(1);
    expect(exportado.goals).toHaveLength(1);

    await repo.clearAllData();
    expect(await repo.listInvestments()).toHaveLength(0);

    await repo.replaceAll(exportado);
    expect(await repo.listInvestments()).toHaveLength(1);
    expect(await repo.listGoals()).toHaveLength(1);
  });
});
