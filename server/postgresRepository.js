import { resolveBudget } from '../src/domain/budget.js';
import { DEFAULT_CATEGORIES } from '../src/domain/categories.js';
import { isValidDateString, isValidMonth, monthRange, occurredAtFor, todayLocal } from '../src/domain/dates.js';
import { generateId } from '../src/domain/ids.js';
import { isValidSignedCents } from '../src/domain/money.js';
import { normalizeText } from '../src/domain/statement.js';
import { DEFAULT_SETTINGS } from '../src/domain/types.js';
import {
  validateBudgetAmounts,
  validateCategoryInput,
  validateGoalContributionInput,
  validateGoalInput,
  validateInvestmentInput,
  validateSettings,
  validateTransactionInput,
} from '../src/domain/validation.js';
import { RepositoryError } from '../src/data/repository.js';

const toTransaction = (r) => {
  const t = {
    id: r.id,
    type: r.type,
    amountCents: Number(r.amount_cents),
    date: String(r.date),
    occurredAt: String(r.occurred_at),
    categoryId: r.category_id,
    account: r.account_label,
    description: r.description,
    createdAt: String(r.created_at),
  };
  if (r.updated_at) t.updatedAt = String(r.updated_at);
  return t;
};

const toInvestment = (r) => {
  const i = {
    id: r.id,
    name: r.name,
    type: r.type,
    investedAmountCents: Number(r.invested_cents),
    marketValueCents: Number(r.market_value_cents),
    marketValueUpdatedAt: String(r.market_value_updated_at),
    purchaseDate: String(r.purchase_date),
    quoteStatus: r.quote_status === 'available' || r.quote_status === 'unavailable' ? r.quote_status : 'manual',
    isArchived: Number(r.is_archived) === 1,
    createdAt: String(r.created_at),
  };
  if (r.ticker) i.ticker = r.ticker;
  if (r.quantity_scaled !== null && r.average_price_cents !== null) {
    i.quantityScaled = Number(r.quantity_scaled);
    i.quantityScale = Number(r.quantity_scale);
    i.averagePriceCents = Number(r.average_price_cents);
  }
  if (r.note) i.note = r.note;
  return i;
};

const toEntry = (r) => ({
  id: r.id,
  investmentId: r.investment_id,
  marketValueCents: Number(r.market_value_cents),
  recordedAt: String(r.recorded_at),
  createdAt: String(r.created_at),
});

const toGoal = (r) => {
  const g = {
    id: r.id,
    name: r.name,
    targetCents: Number(r.target_cents),
    isArchived: Number(r.is_archived) === 1,
    createdAt: String(r.created_at),
  };
  if (r.target_date) g.targetDate = String(r.target_date);
  if (r.note) g.note = r.note;
  return g;
};

const toContribution = (r) => {
  const c = {
    id: r.id,
    goalId: r.goal_id,
    amountCents: Number(r.amount_cents),
    date: String(r.date),
    createdAt: String(r.created_at),
  };
  if (r.note) c.note = r.note;
  return c;
};

const toCategory = (r) => ({
  id: r.id,
  name: r.name,
  type: r.type,
  iconKey: r.icon_key,
  color: r.color,
  excludeFromBudget: Number(r.exclude_from_budget) === 1,
  isDefault: Number(r.is_default) === 1,
  isArchived: Number(r.is_archived) === 1,
});

const TX_SELECT =
  'SELECT t.id, t.type, t.amount_cents, t.date, t.occurred_at, t.category_id, t.account_label, ' +
  't.description, t.created_at, t.updated_at FROM transactions t';
const TX_ORDER = 'ORDER BY t.date DESC, t.occurred_at DESC, t.created_at DESC, t.id DESC';
const TX_INSERT =
  'INSERT INTO transactions (user_id, id, type, amount_cents, date, occurred_at, category_id, account_label, description, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)';
const INV_COLS =
  'id, name, type, ticker, quantity_scaled, quantity_scale, average_price_cents, invested_cents, market_value_cents, ' +
  'market_value_updated_at, purchase_date, note, quote_status, is_archived, created_at';
const CAT_COLS = 'id, name, type, icon_key, color, exclude_from_budget, is_default, is_archived, created_at';

function wrapPgClient(poolOrClient) {
  return {
    all: async (sql, params = []) => {
      const res = await poolOrClient.query(sql, params);
      return res.rows;
    },
    run: async (sql, params = []) => {
      const res = await poolOrClient.query(sql, params);
      return { changes: res.rowCount ?? 0 };
    },
  };
}

export class PostgresFinanceRepository {
  pool;
  db;
  userId;
  now;
  newId;

  constructor(pool, userId, deps = {}) {
    this.pool = pool;
    this.db = wrapPgClient(pool);
    this.userId = String(userId);
    this.now = deps.now ?? (() => new Date());
    this.newId = deps.newId ?? generateId;
  }

  static async create(pool, userId, deps = {}) {
    const repo = new PostgresFinanceRepository(pool, userId, deps);
    try {
      const rows = await repo.db.all('SELECT COUNT(*) AS cnt FROM categories WHERE user_id = $1', [repo.userId]);
      if (Number(rows[0]?.cnt ?? 0) === 0) {
        await repo.ensureDefaultCategories(repo.db);
      }
      const hasBal = await repo.readSetting('opening_balance_cents');
      if (hasBal === null) {
        await repo.writeSetting(repo.db, 'opening_balance_cents', '0');
        await repo.writeSetting(repo.db, 'opening_balance_date', todayLocal(repo.now()));
      }
    } catch {
      throw new RepositoryError('storage', 'Não foi possível abrir o banco de dados PostgreSQL.');
    }
    return repo;
  }

  async transaction(fn) {
    const client = await this.pool.connect();
    const tx = wrapPgClient(client);
    try {
      await client.query('BEGIN');
      const res = await fn(tx);
      await client.query('COMMIT');
      return res;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async guard(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof RepositoryError) throw e;
      throw new RepositoryError('storage', 'Não foi possível salvar ou ler seus dados no PostgreSQL. Tente novamente.');
    }
  }

  fail(message, fieldErrors) {
    throw new RepositoryError('validation', message, fieldErrors);
  }

  async catalog(q) {
    const cats = await q.all('SELECT id, type, is_archived FROM categories WHERE user_id = $1', [this.userId]);
    return {
      categories: cats.map((c) => ({ id: c.id, type: c.type, isArchived: Number(c.is_archived) === 1 })),
    };
  }

  // ---------- rótulos livres de conta ----------
  listAccountSuggestions() {
    return this.guard(async () => {
      const rows = await this.db.all(
        `SELECT DISTINCT account_label FROM transactions
         WHERE user_id = $1 AND deleted_at IS NULL AND TRIM(account_label) <> ''
         ORDER BY account_label`,
        [this.userId],
      );
      const labels = new Map();
      for (const row of rows) {
        if (!labels.has(normalizeText(row.account_label))) {
          labels.set(normalizeText(row.account_label), row.account_label);
        }
      }
      return [...labels.values()].sort((a, b) => a.localeCompare(b));
    });
  }

  // ---------- categorias ----------
  listCategories() {
    return this.guard(async () =>
      (
        await this.db.all(
          `SELECT ${CAT_COLS} FROM categories WHERE user_id = $1 ORDER BY is_default DESC, sort_order ASC`,
          [this.userId],
        )
      ).map(toCategory),
    );
  }

  async categoryNameTaken(type, name, exceptId) {
    const rows = await this.db.all('SELECT id, name FROM categories WHERE user_id = $1 AND type = $2', [
      this.userId,
      type,
    ]);
    const key = normalizeText(name);
    return rows.some((r) => r.id !== exceptId && normalizeText(r.name) === key);
  }

  createCategory(input) {
    return this.guard(async () => {
      const v = validateCategoryInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      if (await this.categoryNameTaken(v.value.type, v.value.name)) {
        this.fail('Dados inválidos.', { name: 'Já existe uma categoria com este nome.' });
      }
      const cat = { id: this.newId(), ...v.value, iconKey: 'tag', isDefault: false, isArchived: false };
      await this.db.run(
        `INSERT INTO categories (user_id, ${CAT_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,0,0,$8)`,
        [this.userId, cat.id, cat.name, cat.type, cat.iconKey, cat.color, cat.excludeFromBudget ? 1 : 0, this.now().toISOString()],
      );
      return cat;
    });
  }

  updateCategory(id, input) {
    return this.guard(async () => {
      const cur = (
        await this.db.all(`SELECT ${CAT_COLS} FROM categories WHERE user_id = $1 AND id = $2`, [this.userId, id])
      )[0];
      if (!cur) throw new RepositoryError('not_found', 'Categoria não encontrada.');
      const v = validateCategoryInput({ ...input, type: cur.type });
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      if (await this.categoryNameTaken(cur.type, v.value.name, id)) {
        this.fail('Dados inválidos.', { name: 'Já existe uma categoria com este nome.' });
      }
      await this.db.run(
        'UPDATE categories SET name = $1, color = $2, exclude_from_budget = $3 WHERE user_id = $4 AND id = $5',
        [v.value.name, v.value.color, v.value.excludeFromBudget ? 1 : 0, this.userId, id],
      );
      return { ...toCategory(cur), name: v.value.name, color: v.value.color, excludeFromBudget: v.value.excludeFromBudget };
    });
  }

  setCategoryArchived(id, archived) {
    return this.guard(async () => {
      const { changes } = await this.db.run(
        'UPDATE categories SET is_archived = $1 WHERE user_id = $2 AND id = $3',
        [archived ? 1 : 0, this.userId, id],
      );
      if (changes === 0) throw new RepositoryError('not_found', 'Categoria não encontrada.');
    });
  }

  // ---------- transacoes ----------
  listTransactions(month) {
    return this.guard(async () => {
      if (!isValidMonth(month)) throw new RepositoryError('validation', 'Mês inválido.');
      const { start, endExclusive } = monthRange(month);
      const rows = await this.db.all(
        `${TX_SELECT} WHERE t.user_id = $1 AND t.deleted_at IS NULL AND t.date >= $2 AND t.date < $3 ${TX_ORDER}`,
        [this.userId, start, endExclusive],
      );
      return rows.map(toTransaction);
    });
  }

  listAllTransactions() {
    return this.guard(async () =>
      (
        await this.db.all(`${TX_SELECT} WHERE t.user_id = $1 AND t.deleted_at IS NULL ${TX_ORDER}`, [this.userId])
      ).map(toTransaction),
    );
  }

  async buildTransaction(input, catalog) {
    const v = validateTransactionInput(input, catalog);
    if (!v.ok) this.fail('Dados inválidos.', v.errors);
    const now = this.now();
    return {
      id: this.newId(),
      ...v.value,
      occurredAt: occurredAtFor(v.value.date, now),
      createdAt: now.toISOString(),
    };
  }

  insertTransaction(q, t) {
    return q.run(TX_INSERT, [
      this.userId,
      t.id,
      t.type,
      t.amountCents,
      t.date,
      t.occurredAt,
      t.categoryId,
      t.account,
      t.description,
      t.createdAt,
      t.updatedAt ?? null,
    ]);
  }

  createTransaction(input) {
    return this.guard(async () => {
      const t = await this.buildTransaction(input, await this.catalog(this.db));
      await this.insertTransaction(this.db, t);
      return t;
    });
  }

  createTransactions(inputs) {
    return this.guard(async () => {
      const catalog = await this.catalog(this.db);
      const built = [];
      for (const input of inputs) built.push(await this.buildTransaction(input, catalog));
      await this.transaction(async (tx) => {
        for (const t of built) await this.insertTransaction(tx, t);
      });
      return built;
    });
  }

  updateTransaction(id, input) {
    return this.guard(async () => {
      const v = validateTransactionInput(input, { ...(await this.catalog(this.db)), allowArchived: false });
      const cur = (
        await this.db.all(`${TX_SELECT} WHERE t.user_id = $1 AND t.id = $2 AND t.deleted_at IS NULL`, [this.userId, id])
      )[0];
      if (!cur) throw new RepositoryError('not_found', 'Lançamento não encontrado.');
      if (!v.ok) {
        const errors = { ...v.errors };
        if (input.categoryId === cur.category_id) delete errors.category;
        if (Object.keys(errors).length > 0) this.fail('Dados inválidos.', errors);
      }
      const value = v.ok
        ? v.value
        : validateTransactionInput(input, { ...(await this.catalog(this.db)), allowArchived: true }).value;
      const now = this.now();
      const occurredAt = value.date === cur.date ? cur.occurred_at : occurredAtFor(value.date, now);
      const updatedAt = now.toISOString();
      await this.db.run(
        'UPDATE transactions SET type=$1, amount_cents=$2, date=$3, occurred_at=$4, category_id=$5, account_label=$6, description=$7, updated_at=$8 WHERE user_id=$9 AND id=$10',
        [
          value.type,
          value.amountCents,
          value.date,
          occurredAt,
          value.categoryId,
          value.account,
          value.description,
          updatedAt,
          this.userId,
          id,
        ],
      );
      return { id, ...value, occurredAt, createdAt: String(cur.created_at), updatedAt };
    });
  }

  deleteTransaction(id) {
    return this.guard(async () => {
      const { changes } = await this.db.run(
        'UPDATE transactions SET deleted_at = $1 WHERE user_id = $2 AND id = $3 AND deleted_at IS NULL',
        [this.now().toISOString(), this.userId, id],
      );
      if (changes === 0) throw new RepositoryError('not_found', 'Lançamento não encontrado.');
    });
  }

  restoreTransaction(id) {
    return this.guard(async () => {
      const { changes } = await this.db.run(
        'UPDATE transactions SET deleted_at = NULL WHERE user_id = $1 AND id = $2 AND deleted_at IS NOT NULL',
        [this.userId, id],
      );
      if (changes === 0) throw new RepositoryError('not_found', 'Lançamento não encontrado.');
    });
  }

  // ---------- investimentos ----------
  listInvestments() {
    return this.guard(async () =>
      (
        await this.db.all(`SELECT ${INV_COLS} FROM investments WHERE user_id = $1 ORDER BY created_at DESC, id`, [
          this.userId,
        ])
      ).map(toInvestment),
    );
  }

  listInvestmentValueEntries() {
    return this.guard(async () =>
      (
        await this.db.all(
          'SELECT id, investment_id, market_value_cents, recorded_at, created_at FROM investment_value_entries WHERE user_id = $1 ORDER BY recorded_at, created_at, id',
          [this.userId],
        )
      ).map(toEntry),
    );
  }

  insertEntry(q, investmentId, valueCents, recordedAt) {
    return q.run(
      'INSERT INTO investment_value_entries (user_id, id, investment_id, market_value_cents, recorded_at, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
      [this.userId, this.newId(), investmentId, valueCents, recordedAt, this.now().toISOString()],
    );
  }

  invValues(i) {
    return [
      this.userId,
      i.id,
      i.name,
      i.type,
      i.ticker ?? null,
      i.quantityScaled ?? null,
      i.quantityScale ?? 0,
      i.averagePriceCents ?? null,
      i.investedAmountCents,
      i.marketValueCents,
      i.marketValueUpdatedAt,
      i.purchaseDate,
      i.note ?? null,
      i.quoteStatus,
      i.isArchived ? 1 : 0,
      i.createdAt,
    ];
  }

  createInvestment(input) {
    return this.guard(async () => {
      const v = validateInvestmentInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      const today = todayLocal(this.now());
      const marketValue = v.value.marketValueCents ?? v.value.investedAmountCents;
      const quoteRefresh = v.value.quoteRefresh === true;
      const marketUpdatedAt = quoteRefresh || marketValue !== v.value.investedAmountCents ? today : v.value.purchaseDate;
      const rest = { ...v.value };
      delete rest.marketValueCents;
      delete rest.quoteRefresh;
      const inv = {
        id: this.newId(),
        ...rest,
        marketValueCents: marketValue,
        marketValueUpdatedAt: marketUpdatedAt,
        quoteStatus: v.value.quoteStatus ?? 'manual',
        isArchived: false,
        createdAt: this.now().toISOString(),
      };
      await this.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO investments (user_id, ${INV_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          this.invValues(inv),
        );
        await this.insertEntry(tx, inv.id, inv.investedAmountCents, inv.purchaseDate);
        if (marketValue !== inv.investedAmountCents || quoteRefresh) {
          await this.insertEntry(tx, inv.id, marketValue, today);
        }
      });
      return inv;
    });
  }

  updateInvestment(id, input) {
    return this.guard(async () => {
      const v = validateInvestmentInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      const current = (
        await this.db.all(`SELECT ${INV_COLS} FROM investments WHERE user_id = $1 AND id = $2`, [this.userId, id])
      )[0];
      if (!current) throw new RepositoryError('not_found', 'Ativo não encontrado.');
      const curMarket = Number(current.market_value_cents);
      const newMarket = v.value.marketValueCents ?? curMarket;
      const valueChanged = newMarket !== curMarket;
      const today = todayLocal(this.now());
      const quoteRefresh = v.value.quoteRefresh === true;
      const shouldRecordUpdate = valueChanged || (quoteRefresh && current.market_value_updated_at !== today);
      const updatedAt = shouldRecordUpdate ? today : String(current.market_value_updated_at);
      const rest = { ...v.value };
      delete rest.marketValueCents;
      delete rest.quoteRefresh;
      const inv = {
        id,
        ...rest,
        marketValueCents: newMarket,
        marketValueUpdatedAt: updatedAt,
        quoteStatus: v.value.quoteStatus ?? 'manual',
        isArchived: Number(current.is_archived) === 1,
        createdAt: String(current.created_at),
      };
      await this.transaction(async (tx) => {
        await tx.run(
          `UPDATE investments SET name=$1, type=$2, ticker=$3, quantity_scaled=$4, quantity_scale=$5, average_price_cents=$6, invested_cents=$7,
           market_value_cents=$8, market_value_updated_at=$9, purchase_date=$10, note=$11, quote_status=$12 WHERE user_id=$13 AND id=$14`,
          [
            inv.name,
            inv.type,
            inv.ticker ?? null,
            inv.quantityScaled ?? null,
            inv.quantityScale ?? 0,
            inv.averagePriceCents ?? null,
            inv.investedAmountCents,
            newMarket,
            updatedAt,
            inv.purchaseDate,
            inv.note ?? null,
            inv.quoteStatus,
            this.userId,
            id,
          ],
        );
        if (shouldRecordUpdate) await this.insertEntry(tx, id, newMarket, today);
      });
      return inv;
    });
  }

  setInvestmentArchived(id, archived) {
    return this.guard(async () => {
      const { changes } = await this.db.run(
        'UPDATE investments SET is_archived = $1 WHERE user_id = $2 AND id = $3',
        [archived ? 1 : 0, this.userId, id],
      );
      if (changes === 0) throw new RepositoryError('not_found', 'Ativo não encontrado.');
    });
  }

  deleteInvestment(id) {
    return this.guard(async () => {
      await this.transaction(async (tx) => {
        await tx.run('DELETE FROM investment_value_entries WHERE user_id = $1 AND investment_id = $2', [this.userId, id]);
        const { changes } = await tx.run('DELETE FROM investments WHERE user_id = $1 AND id = $2', [this.userId, id]);
        if (changes === 0) throw new RepositoryError('not_found', 'Ativo não encontrado.');
      });
    });
  }

  // ---------- metas ----------
  listGoals() {
    return this.guard(async () =>
      (
        await this.db.all(
          'SELECT id, name, target_cents, target_date, note, is_archived, created_at FROM goals WHERE user_id = $1 ORDER BY created_at DESC, id',
          [this.userId],
        )
      ).map(toGoal),
    );
  }

  createGoal(input) {
    return this.guard(async () => {
      const v = validateGoalInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      const goal = { id: this.newId(), ...v.value, isArchived: false, createdAt: this.now().toISOString() };
      await this.db.run(
        'INSERT INTO goals (user_id, id, name, target_cents, target_date, note, is_archived, created_at) VALUES ($1,$2,$3,$4,$5,$6,0,$7)',
        [this.userId, goal.id, goal.name, goal.targetCents, goal.targetDate ?? null, goal.note ?? null, goal.createdAt],
      );
      return goal;
    });
  }

  updateGoal(id, input) {
    return this.guard(async () => {
      const v = validateGoalInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      const cur = (
        await this.db.all(
          'SELECT id, name, target_cents, target_date, note, is_archived, created_at FROM goals WHERE user_id = $1 AND id = $2',
          [this.userId, id],
        )
      )[0];
      if (!cur) throw new RepositoryError('not_found', 'Meta não encontrada.');
      await this.db.run(
        'UPDATE goals SET name = $1, target_cents = $2, target_date = $3, note = $4 WHERE user_id = $5 AND id = $6',
        [v.value.name, v.value.targetCents, v.value.targetDate ?? null, v.value.note ?? null, this.userId, id],
      );
      return { id, ...v.value, isArchived: Number(cur.is_archived) === 1, createdAt: String(cur.created_at) };
    });
  }

  setGoalArchived(id, archived) {
    return this.guard(async () => {
      const { changes } = await this.db.run('UPDATE goals SET is_archived = $1 WHERE user_id = $2 AND id = $3', [
        archived ? 1 : 0,
        this.userId,
        id,
      ]);
      if (changes === 0) throw new RepositoryError('not_found', 'Meta não encontrada.');
    });
  }

  deleteGoal(id) {
    return this.guard(async () => {
      await this.transaction(async (tx) => {
        await tx.run('DELETE FROM goal_contributions WHERE user_id = $1 AND goal_id = $2', [this.userId, id]);
        const { changes } = await tx.run('DELETE FROM goals WHERE user_id = $1 AND id = $2', [this.userId, id]);
        if (changes === 0) throw new RepositoryError('not_found', 'Meta não encontrada.');
      });
    });
  }

  listGoalContributions() {
    return this.guard(async () =>
      (
        await this.db.all(
          'SELECT id, goal_id, amount_cents, date, note, created_at FROM goal_contributions WHERE user_id = $1 ORDER BY date, created_at, id',
          [this.userId],
        )
      ).map(toContribution),
    );
  }

  addGoalContribution(goalId, input) {
    return this.guard(async () => {
      const v = validateGoalContributionInput(input);
      if (!v.ok) this.fail('Dados inválidos.', v.errors);
      const goal = (
        await this.db.all('SELECT id FROM goals WHERE user_id = $1 AND id = $2', [this.userId, goalId])
      )[0];
      if (!goal) throw new RepositoryError('not_found', 'Meta não encontrada.');
      const c = { id: this.newId(), goalId, ...v.value, createdAt: this.now().toISOString() };
      await this.db.run(
        'INSERT INTO goal_contributions (user_id, id, goal_id, amount_cents, date, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [this.userId, c.id, c.goalId, c.amountCents, c.date, c.note ?? null, c.createdAt],
      );
      return c;
    });
  }

  deleteGoalContribution(id) {
    return this.guard(async () => {
      const { changes } = await this.db.run('DELETE FROM goal_contributions WHERE user_id = $1 AND id = $2', [
        this.userId,
        id,
      ]);
      if (changes === 0) throw new RepositoryError('not_found', 'Aporte não encontrado.');
    });
  }

  // ---------- orçamento padrão e ajustes mensais ----------
  async readDefaultCategoryBudgets(q = this.db) {
    const rows = await q.all(
      `SELECT d.category_id, d.amount_cents
       FROM default_category_budgets d
       JOIN categories c ON c.user_id = d.user_id AND c.id = d.category_id
       WHERE d.user_id = $1 AND c.type = 'expense' AND c.exclude_from_budget = 0
       ORDER BY d.category_id`,
      [this.userId],
    );
    return rows.map((row) => ({ categoryId: row.category_id, amountCents: Number(row.amount_cents) }));
  }

  getDefaultBudget() {
    return this.guard(async () => resolveBudget('9999-12', [], [], await this.readDefaultCategoryBudgets()));
  }

  getBudget(month) {
    return this.guard(async () => {
      if (!isValidMonth(month)) throw new RepositoryError('validation', 'Mês inválido.');
      const budgets = (
        await this.db.all('SELECT month_key AS "monthKey", total_cents AS "totalCents" FROM budgets WHERE user_id = $1 ORDER BY month_key', [
          this.userId,
        ])
      ).map((b) => ({ monthKey: b.monthKey, totalCents: Number(b.totalCents) }));
      const rows = (
        await this.db.all(
          `SELECT b.month_key AS "monthKey", cb.category_id AS "categoryId", cb.amount_cents AS "amountCents"
           FROM category_budgets cb
           JOIN budgets b ON b.user_id = cb.user_id AND b.id = cb.budget_id
           JOIN categories c ON c.user_id = cb.user_id AND c.id = cb.category_id
           WHERE cb.user_id = $1 AND c.type = 'expense' AND c.exclude_from_budget = 0
           ORDER BY b.month_key, cb.category_id`,
          [this.userId],
        )
      ).map((r) => ({ monthKey: r.monthKey, categoryId: r.categoryId, amountCents: Number(r.amountCents) }));
      return resolveBudget(month, budgets, rows, await this.readDefaultCategoryBudgets());
    });
  }

  async validateBudgetCategoryMap(byCategory) {
    for (const [id, amount] of Object.entries(byCategory)) {
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100_000_000_000) {
        this.fail(`Limite inválido para a categoria ${id}.`);
      }
    }
    const cats = await this.db.all('SELECT id, type, exclude_from_budget FROM categories WHERE user_id = $1', [
      this.userId,
    ]);
    for (const id of Object.keys(byCategory)) {
      const category = cats.find((item) => item.id === id);
      if (!category || category.type !== 'expense' || Number(category.exclude_from_budget) === 1) {
        this.fail('Limite só vale para categorias incluídas no orçamento.');
      }
    }
  }

  setDefaultBudget(byCategory) {
    return this.guard(async () => {
      await this.validateBudgetCategoryMap(byCategory);
      await this.transaction(async (tx) => {
        await tx.run('DELETE FROM default_category_budgets WHERE user_id = $1', [this.userId]);
        for (const [categoryId, amount] of Object.entries(byCategory)) {
          if (amount > 0) {
            await tx.run(
              'INSERT INTO default_category_budgets (user_id, category_id, amount_cents) VALUES ($1,$2,$3)',
              [this.userId, categoryId, amount],
            );
          }
        }
      });
    });
  }

  setBudget(month, totalCents, byCategory) {
    return this.guard(async () => {
      const validation = validateBudgetAmounts(month, totalCents, byCategory);
      if (!validation.ok) this.fail(validation.message);
      const derivedTotal = Object.values(byCategory).reduce((sum, amount) => sum + amount, 0);
      if (derivedTotal !== totalCents) {
        this.fail('O total do orçamento deve ser a soma dos limites por categoria.');
      }
      await this.validateBudgetCategoryMap(byCategory);
      await this.transaction(async (tx) => {
        const existing = await tx.all('SELECT id FROM budgets WHERE user_id = $1 AND month_key = $2', [
          this.userId,
          month,
        ]);
        let budgetId = existing[0]?.id;
        if (budgetId) {
          await tx.run('UPDATE budgets SET total_cents = $1 WHERE user_id = $2 AND id = $3', [
            totalCents,
            this.userId,
            budgetId,
          ]);
          await tx.run('DELETE FROM category_budgets WHERE user_id = $1 AND budget_id = $2', [this.userId, budgetId]);
        } else {
          budgetId = this.newId();
          await tx.run('INSERT INTO budgets (user_id, id, month_key, total_cents) VALUES ($1,$2,$3,$4)', [
            this.userId,
            budgetId,
            month,
            totalCents,
          ]);
        }
        for (const [categoryId, amount] of Object.entries(byCategory)) {
          if (amount > 0) {
            await tx.run(
              'INSERT INTO category_budgets (user_id, budget_id, category_id, amount_cents) VALUES ($1,$2,$3,$4)',
              [this.userId, budgetId, categoryId, amount],
            );
          }
        }
      });
    });
  }

  clearMonthlyBudgetOverride(month) {
    return this.guard(async () => {
      if (!isValidMonth(month)) throw new RepositoryError('validation', 'Mês inválido.');
      await this.transaction(async (tx) => {
        const existing = await tx.all('SELECT id FROM budgets WHERE user_id = $1 AND month_key = $2', [
          this.userId,
          month,
        ]);
        for (const b of existing) {
          await tx.run('DELETE FROM category_budgets WHERE user_id = $1 AND budget_id = $2', [this.userId, b.id]);
        }
        await tx.run('DELETE FROM budgets WHERE user_id = $1 AND month_key = $2', [this.userId, month]);
      });
    });
  }

  // ---------- preferencias / meta ----------
  async readSetting(key) {
    const rows = await this.db.all('SELECT setting_value FROM settings WHERE user_id = $1 AND setting_key = $2', [
      this.userId,
      key,
    ]);
    return rows[0]?.setting_value ?? null;
  }

  async writeSetting(q, key, value) {
    await q.run(
      'INSERT INTO settings (user_id, setting_key, setting_value) VALUES ($1, $2, $3) ON CONFLICT (user_id, setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value',
      [this.userId, key, String(value)],
    );
  }

  getSettings() {
    return this.guard(async () => {
      const theme = await this.readSetting('theme');
      const parsed = validateSettings({ theme: theme ?? DEFAULT_SETTINGS.theme });
      return parsed.ok ? parsed.value : { ...DEFAULT_SETTINGS };
    });
  }

  updateSettings(input) {
    return this.guard(async () => {
      const v = validateSettings(input);
      if (!v.ok) this.fail('Configurações inválidas.', v.errors);
      await this.writeSetting(this.db, 'theme', v.value.theme);
      return v.value;
    });
  }

  getOpeningBalance() {
    return this.guard(async () => {
      const amount = Number((await this.readSetting('opening_balance_cents')) ?? 0);
      const effectiveDate = (await this.readSetting('opening_balance_date')) ?? todayLocal(this.now());
      return {
        amountCents: isValidSignedCents(amount) ? amount : 0,
        effectiveDate: isValidDateString(effectiveDate) ? effectiveDate : todayLocal(this.now()),
      };
    });
  }

  setOpeningBalance(input) {
    return this.guard(async () => {
      if (!isValidSignedCents(input.amountCents) || !isValidDateString(input.effectiveDate)) {
        this.fail('Informe um valor inicial válido e uma data válida.');
      }
      await this.transaction(async (tx) => {
        await this.writeSetting(tx, 'opening_balance_cents', String(input.amountCents));
        await this.writeSetting(tx, 'opening_balance_date', input.effectiveDate);
      });
      return { ...input };
    });
  }

  getLastBackupAt() {
    return this.guard(() => this.readSetting('last_backup_at'));
  }

  setLastBackupAt(iso) {
    return this.guard(() => this.writeSetting(this.db, 'last_backup_at', iso));
  }

  // ---------- exportacao / importacao / limpeza ----------
  exportAll() {
    return this.guard(async () => {
      const budgets = (
        await this.db.all('SELECT month_key AS "monthKey", total_cents AS "totalCents" FROM budgets WHERE user_id = $1 ORDER BY month_key', [
          this.userId,
        ])
      ).map((b) => ({ monthKey: b.monthKey, totalCents: Number(b.totalCents) }));
      const categoryBudgets = (
        await this.db.all(
          `SELECT b.month_key AS "monthKey", cb.category_id AS "categoryId", cb.amount_cents AS "amountCents"
           FROM category_budgets cb
           JOIN budgets b ON b.user_id = cb.user_id AND b.id = cb.budget_id
           WHERE cb.user_id = $1
           ORDER BY b.month_key, cb.category_id`,
          [this.userId],
        )
      ).map((cb) => ({ monthKey: cb.monthKey, categoryId: cb.categoryId, amountCents: Number(cb.amountCents) }));
      return {
        settings: await this.getSettings(),
        accounts: [],
        categories: await this.listCategories(),
        transactions: await this.listAllTransactions(),
        investments: await this.listInvestments(),
        investmentValueEntries: await this.listInvestmentValueEntries(),
        goals: await this.listGoals(),
        goalContributions: await this.listGoalContributions(),
        budgets,
        categoryBudgets,
        defaultCategoryBudgets: await this.readDefaultCategoryBudgets(),
        openingBalance: await this.getOpeningBalance(),
      };
    });
  }

  async wipe(q) {
    for (const t of [
      'category_budgets',
      'budgets',
      'default_category_budgets',
      'goal_contributions',
      'goals',
      'investment_value_entries',
      'investments',
      'transactions',
      'categories',
    ]) {
      await q.run(`DELETE FROM ${t} WHERE user_id = $1`, [this.userId]);
    }
  }

  async ensureDefaultCategories(q) {
    const nowIso = this.now().toISOString();
    for (const c of DEFAULT_CATEGORIES) {
      await q.run(
        'INSERT INTO categories (user_id, id, name, type, icon_key, color, exclude_from_budget, is_default, is_archived, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,1,0,$8) ON CONFLICT (user_id, id) DO NOTHING',
        [this.userId, c.id, c.name, c.type, c.iconKey, c.color, c.excludeFromBudget ? 1 : 0, nowIso],
      );
    }
  }

  replaceAll(data) {
    return this.guard(async () => {
      await this.transaction(async (tx) => {
        await this.wipe(tx);
        const nowIso = this.now().toISOString();
        for (const c of data.categories ?? []) {
          await tx.run(`INSERT INTO categories (user_id, ${CAT_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [
            this.userId,
            c.id,
            c.name,
            c.type,
            c.iconKey ?? 'tag',
            c.color,
            c.excludeFromBudget ? 1 : 0,
            c.isDefault ? 1 : 0,
            c.isArchived ? 1 : 0,
            nowIso,
          ]);
        }
        await this.ensureDefaultCategories(tx);
        const budgetIds = new Map();
        for (const b of data.budgets ?? []) {
          const id = this.newId();
          budgetIds.set(b.monthKey, id);
          await tx.run('INSERT INTO budgets (user_id, id, month_key, total_cents) VALUES ($1,$2,$3,$4)', [
            this.userId,
            id,
            b.monthKey,
            b.totalCents,
          ]);
        }
        for (const cb of data.categoryBudgets ?? []) {
          let budgetId = budgetIds.get(cb.monthKey);
          if (!budgetId) {
            budgetId = this.newId();
            budgetIds.set(cb.monthKey, budgetId);
            await tx.run('INSERT INTO budgets (user_id, id, month_key, total_cents) VALUES ($1,$2,$3,0)', [
              this.userId,
              budgetId,
              cb.monthKey,
            ]);
          }
          await tx.run('INSERT INTO category_budgets (user_id, budget_id, category_id, amount_cents) VALUES ($1,$2,$3,$4)', [
            this.userId,
            budgetId,
            cb.categoryId,
            cb.amountCents,
          ]);
        }
        for (const t of data.transactions ?? []) {
          await tx.run(TX_INSERT, [
            this.userId,
            t.id,
            t.type,
            t.amountCents,
            t.date,
            t.occurredAt ?? occurredAtFor(t.date, this.now()),
            t.categoryId,
            t.account,
            t.description,
            t.createdAt,
            t.updatedAt ?? null,
          ]);
        }
        for (const entry of data.defaultCategoryBudgets ?? []) {
          if (entry.amountCents > 0) {
            await tx.run('INSERT INTO default_category_budgets (user_id, category_id, amount_cents) VALUES ($1,$2,$3)', [
              this.userId,
              entry.categoryId,
              entry.amountCents,
            ]);
          }
        }
        for (const i of data.investments ?? []) {
          await tx.run(
            `INSERT INTO investments (user_id, ${INV_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
            this.invValues(i),
          );
        }
        for (const e of data.investmentValueEntries ?? []) {
          await tx.run(
            'INSERT INTO investment_value_entries (user_id, id, investment_id, market_value_cents, recorded_at, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
            [this.userId, e.id, e.investmentId, e.marketValueCents, e.recordedAt, e.createdAt],
          );
        }
        for (const g of data.goals ?? []) {
          await tx.run(
            'INSERT INTO goals (user_id, id, name, target_cents, target_date, note, is_archived, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
            [this.userId, g.id, g.name, g.targetCents, g.targetDate ?? null, g.note ?? null, g.isArchived ? 1 : 0, g.createdAt],
          );
        }
        for (const gc of data.goalContributions ?? []) {
          await tx.run(
            'INSERT INTO goal_contributions (user_id, id, goal_id, amount_cents, date, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
            [this.userId, gc.id, gc.goalId, gc.amountCents, gc.date, gc.note ?? null, gc.createdAt],
          );
        }
        if (data.settings?.theme) {
          await this.writeSetting(tx, 'theme', data.settings.theme);
        }
        if (data.openingBalance) {
          await this.writeSetting(tx, 'opening_balance_cents', String(data.openingBalance.amountCents));
          await this.writeSetting(tx, 'opening_balance_date', data.openingBalance.effectiveDate);
        }
      });
    });
  }

  clearAllData() {
    return this.guard(async () => {
      await this.transaction(async (tx) => {
        await this.wipe(tx);
        await tx.run('DELETE FROM settings WHERE user_id = $1', [this.userId]);
        await this.ensureDefaultCategories(tx);
        await this.writeSetting(tx, 'opening_balance_cents', '0');
        await this.writeSetting(tx, 'opening_balance_date', todayLocal(this.now()));
      });
    });
  }
}
