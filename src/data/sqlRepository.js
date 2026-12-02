import { resolveBudget } from '../domain/budget';
import { DEFAULT_CATEGORIES } from '../domain/categories';
import { isValidDateString, isValidMonth, monthRange, occurredAtFor, todayLocal } from '../domain/dates';
import { isValidSignedCents } from '../domain/money';
import { generateId } from '../domain/ids';
import { normalizeText } from '../domain/statement';
import { DEFAULT_SETTINGS, } from '../domain/types';
import { validateBudgetAmounts, validateCategoryInput, validateGoalContributionInput, validateGoalInput, validateInvestmentInput, validateSettings, validateTransactionInput, } from '../domain/validation';
import { runMigrations } from './migrations';
import { RepositoryError, } from './repository';
const toTransaction = (r) => {
    const t = {
        id: r.id, type: r.type, amountCents: r.amount_cents, date: r.date, occurredAt: r.occurred_at,
        categoryId: r.category_id, account: r.account_label, description: r.description, createdAt: r.created_at,
    };
    if (r.updated_at)
        t.updatedAt = r.updated_at;
    return t;
};
const toInvestment = (r) => {
    const i = {
        id: r.id, name: r.name, type: r.type, investedAmountCents: r.invested_cents,
        marketValueCents: r.market_value_cents, marketValueUpdatedAt: r.market_value_updated_at, purchaseDate: r.purchase_date,
        quoteStatus: (r.quote_status === 'available' || r.quote_status === 'unavailable' ? r.quote_status : 'manual'),
        isArchived: r.is_archived === 1, createdAt: r.created_at,
    };
    if (r.ticker)
        i.ticker = r.ticker;
    if (r.quantity_scaled !== null && r.average_price_cents !== null) {
        i.quantityScaled = r.quantity_scaled;
        i.quantityScale = r.quantity_scale;
        i.averagePriceCents = r.average_price_cents;
    }
    if (r.note)
        i.note = r.note;
    return i;
};
const toEntry = (r) => ({
    id: r.id, investmentId: r.investment_id, marketValueCents: r.market_value_cents, recordedAt: r.recorded_at, createdAt: r.created_at,
});
const toGoal = (r) => {
    const g = { id: r.id, name: r.name, targetCents: r.target_cents, isArchived: r.is_archived === 1, createdAt: r.created_at };
    if (r.target_date)
        g.targetDate = r.target_date;
    if (r.note)
        g.note = r.note;
    return g;
};
const toContribution = (r) => {
    const c = { id: r.id, goalId: r.goal_id, amountCents: r.amount_cents, date: r.date, createdAt: r.created_at };
    if (r.note)
        c.note = r.note;
    return c;
};
const toCategory = (r) => ({
    id: r.id, name: r.name, type: r.type, iconKey: r.icon_key, color: r.color,
    excludeFromBudget: r.exclude_from_budget === 1, isDefault: r.is_default === 1, isArchived: r.is_archived === 1,
});
const TX_SELECT = 'SELECT t.id, t.type, t.amount_cents, t.date, t.occurred_at, t.category_id, t.account_label, ' +
    't.description, t.created_at, t.updated_at FROM transactions t';
const TX_ORDER = 'ORDER BY t.date DESC, t.occurred_at DESC, t.created_at DESC, t.id DESC';
const TX_INSERT = 'INSERT INTO transactions (id, type, amount_cents, date, occurred_at, category_id, account_label, description, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)';
const INV_COLS = 'id, name, type, ticker, quantity_scaled, quantity_scale, average_price_cents, invested_cents, market_value_cents, ' +
    'market_value_updated_at, purchase_date, note, quote_status, is_archived, created_at';
const CAT_COLS = 'id, name, type, icon_key, color, exclude_from_budget, is_default, is_archived, created_at';
export class SqlFinanceRepository {
    db;
    now;
    newId;
    constructor(db, deps) {
        this.db = db;
        this.now = deps.now ?? (() => new Date());
        this.newId = deps.newId ?? generateId;
    }
    static async create(db, deps = {}) {
        try {
            await db.exec('PRAGMA foreign_keys = ON');
            await runMigrations(db, { now: (deps.now ?? (() => new Date()))(), newId: deps.newId ?? generateId });
        }
        catch (e) {
            throw new RepositoryError('storage', 'Não foi possível abrir o banco de dados.');
        }
        return new SqlFinanceRepository(db, deps);
    }
    async guard(fn) {
        try {
            return await fn();
        }
        catch (e) {
            if (e instanceof RepositoryError)
                throw e;
            throw new RepositoryError('storage', 'Não foi possível salvar ou ler seus dados. Tente novamente.');
        }
    }
    fail(message, fieldErrors) {
        throw new RepositoryError('validation', message, fieldErrors);
    }
    async catalog(q) {
        const cats = await q.all('SELECT id, type, is_archived FROM categories');
        return {
            categories: cats.map((c) => ({ id: c.id, type: c.type, isArchived: c.is_archived === 1 })),
        };
    }
    // ---------- rótulos livres de conta ----------
    listAccountSuggestions() {
        return this.guard(async () => {
            const rows = await this.db.all(`SELECT DISTINCT account_label FROM transactions WHERE deleted_at IS NULL AND TRIM(account_label) <> '' ORDER BY account_label COLLATE NOCASE`);
            const labels = new Map();
            for (const row of rows)
                if (!labels.has(normalizeText(row.account_label)))
                    labels.set(normalizeText(row.account_label), row.account_label);
            return [...labels.values()].sort((a, b) => a.localeCompare(b));
        });
    }
    // ---------- categorias ----------
    listCategories() {
        return this.guard(async () => (await this.db.all(`SELECT ${CAT_COLS} FROM categories ORDER BY is_default DESC, rowid`)).map(toCategory));
    }
    async categoryNameTaken(type, name, exceptId) {
        const rows = await this.db.all('SELECT id, name FROM categories WHERE type = ?', [type]);
        const key = normalizeText(name);
        return rows.some((r) => r.id !== exceptId && normalizeText(r.name) === key);
    }
    createCategory(input) {
        return this.guard(async () => {
            const v = validateCategoryInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            if (await this.categoryNameTaken(v.value.type, v.value.name))
                this.fail('Dados inválidos.', { name: 'Já existe uma categoria com este nome.' });
            const cat = { id: this.newId(), ...v.value, iconKey: 'tag', isDefault: false, isArchived: false };
            await this.db.run(`INSERT INTO categories (${CAT_COLS}) VALUES (?,?,?,?,?,?,0,0,?)`, [cat.id, cat.name, cat.type, cat.iconKey, cat.color, cat.excludeFromBudget ? 1 : 0, this.now().toISOString()]);
            return cat;
        });
    }
    updateCategory(id, input) {
        return this.guard(async () => {
            const cur = (await this.db.all(`SELECT ${CAT_COLS} FROM categories WHERE id = ?`, [id]))[0];
            if (!cur)
                throw new RepositoryError('not_found', 'Categoria não encontrada.');
            const v = validateCategoryInput({ ...input, type: cur.type });
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            if (await this.categoryNameTaken(cur.type, v.value.name, id))
                this.fail('Dados inválidos.', { name: 'Já existe uma categoria com este nome.' });
            await this.db.run('UPDATE categories SET name = ?, color = ?, exclude_from_budget = ? WHERE id = ?', [v.value.name, v.value.color, v.value.excludeFromBudget ? 1 : 0, id]);
            return { ...toCategory(cur), name: v.value.name, color: v.value.color, excludeFromBudget: v.value.excludeFromBudget };
        });
    }
    setCategoryArchived(id, archived) {
        return this.guard(async () => {
            const { changes } = await this.db.run('UPDATE categories SET is_archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Categoria não encontrada.');
        });
    }
    // ---------- transacoes ----------
    listTransactions(month) {
        return this.guard(async () => {
            if (!isValidMonth(month))
                throw new RepositoryError('validation', 'Mês inválido.');
            const { start, endExclusive } = monthRange(month);
            const rows = await this.db.all(`${TX_SELECT} WHERE t.deleted_at IS NULL AND t.date >= ? AND t.date < ? ${TX_ORDER}`, [start, endExclusive]);
            return rows.map(toTransaction);
        });
    }
    listAllTransactions() {
        return this.guard(async () => (await this.db.all(`${TX_SELECT} WHERE t.deleted_at IS NULL ${TX_ORDER}`)).map(toTransaction));
    }
    async buildTransaction(input, catalog) {
        const v = validateTransactionInput(input, catalog);
        if (!v.ok)
            this.fail('Dados inválidos.', v.errors);
        const now = this.now();
        return {
            id: this.newId(), ...v.value, occurredAt: occurredAtFor(v.value.date, now), createdAt: now.toISOString(),
        };
    }
    insertTransaction(q, t) {
        return q.run(TX_INSERT, [t.id, t.type, t.amountCents, t.date, t.occurredAt, t.categoryId, t.account, t.description, t.createdAt, null]);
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
            for (const input of inputs)
                built.push(await this.buildTransaction(input, catalog));
            await this.db.transaction(async (tx) => {
                for (const t of built)
                    await this.insertTransaction(tx, t);
            });
            return built;
        });
    }
    updateTransaction(id, input) {
        return this.guard(async () => {
            const v = validateTransactionInput(input, { ...(await this.catalog(this.db)), allowArchived: false });
            const cur = (await this.db.all(`${TX_SELECT} WHERE t.id = ? AND t.deleted_at IS NULL`, [id]))[0];
            if (!cur)
                throw new RepositoryError('not_found', 'Lançamento não encontrado.');
            if (!v.ok) {
                // Editar um lançamento antigo que usa conta/categoria arquivada continua permitido se esses campos nao mudaram.
                const errors = { ...v.errors };
                if (input.categoryId === cur.category_id)
                    delete errors.category;
                if (Object.keys(errors).length > 0)
                    this.fail('Dados inválidos.', errors);
            }
            const value = v.ok ? v.value : validateTransactionInput(input, { ...(await this.catalog(this.db)), allowArchived: true }).value;
            const now = this.now();
            // A data local manda no agrupamento; so recalcula o instante UTC se o dia mudou.
            const occurredAt = value.date === cur.date ? cur.occurred_at : occurredAtFor(value.date, now);
            const updatedAt = now.toISOString();
            await this.db.run('UPDATE transactions SET type=?, amount_cents=?, date=?, occurred_at=?, category_id=?, account_label=?, description=?, updated_at=? WHERE id=?', [value.type, value.amountCents, value.date, occurredAt, value.categoryId, value.account, value.description, updatedAt, id]);
            return { id, ...value, occurredAt, createdAt: cur.created_at, updatedAt };
        });
    }
    deleteTransaction(id) {
        return this.guard(async () => {
            const { changes } = await this.db.run('UPDATE transactions SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', [this.now().toISOString(), id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Lançamento não encontrado.');
        });
    }
    restoreTransaction(id) {
        return this.guard(async () => {
            const { changes } = await this.db.run('UPDATE transactions SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL', [id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Lançamento não encontrado.');
        });
    }
    // ---------- investimentos ----------
    listInvestments() {
        return this.guard(async () => (await this.db.all(`SELECT ${INV_COLS} FROM investments ORDER BY created_at DESC, id`)).map(toInvestment));
    }
    listInvestmentValueEntries() {
        return this.guard(async () => (await this.db.all('SELECT id, investment_id, market_value_cents, recorded_at, created_at FROM investment_value_entries ORDER BY recorded_at, created_at, id')).map(toEntry));
    }
    insertEntry(q, investmentId, valueCents, recordedAt) {
        return q.run('INSERT INTO investment_value_entries (id, investment_id, market_value_cents, recorded_at, created_at) VALUES (?,?,?,?,?)', [this.newId(), investmentId, valueCents, recordedAt, this.now().toISOString()]);
    }
    invValues(i) {
        return [
            i.id, i.name, i.type, i.ticker ?? null, i.quantityScaled ?? null, i.quantityScale ?? 0, i.averagePriceCents ?? null,
            i.investedAmountCents, i.marketValueCents, i.marketValueUpdatedAt, i.purchaseDate, i.note ?? null, i.quoteStatus,
            i.isArchived ? 1 : 0, i.createdAt,
        ];
    }
    createInvestment(input) {
        return this.guard(async () => {
            const v = validateInvestmentInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            const today = todayLocal(this.now());
            const marketValue = v.value.marketValueCents ?? v.value.investedAmountCents;
            const quoteRefresh = v.value.quoteRefresh === true;
            const marketUpdatedAt = quoteRefresh || marketValue !== v.value.investedAmountCents ? today : v.value.purchaseDate;
            const { marketValueCents: _m, quoteRefresh: _quoteRefresh, ...rest } = v.value;
            const inv = {
                id: this.newId(), ...rest, marketValueCents: marketValue, marketValueUpdatedAt: marketUpdatedAt,
                quoteStatus: v.value.quoteStatus ?? 'manual', isArchived: false, createdAt: this.now().toISOString(),
            };
            await this.db.transaction(async (tx) => {
                await tx.run(`INSERT INTO investments (${INV_COLS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, this.invValues(inv));
                // 1a entrada: o valor aplicado, na data da aplicacao.
                await this.insertEntry(tx, inv.id, inv.investedAmountCents, inv.purchaseDate);
                // Se ja nasceu com valor de mercado diferente, registra a 2a entrada (hoje).
                if (marketValue !== inv.investedAmountCents || quoteRefresh)
                    await this.insertEntry(tx, inv.id, marketValue, today);
            });
            return inv;
        });
    }
    updateInvestment(id, input) {
        return this.guard(async () => {
            const v = validateInvestmentInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            const current = (await this.db.all(`SELECT ${INV_COLS} FROM investments WHERE id = ?`, [id]))[0];
            if (!current)
                throw new RepositoryError('not_found', 'Ativo não encontrado.');
            const newMarket = v.value.marketValueCents ?? current.market_value_cents;
            const valueChanged = newMarket !== current.market_value_cents;
            const today = todayLocal(this.now());
            const quoteRefresh = v.value.quoteRefresh === true;
            const shouldRecordUpdate = valueChanged || (quoteRefresh && current.market_value_updated_at !== today);
            const updatedAt = shouldRecordUpdate ? today : current.market_value_updated_at;
            const { marketValueCents: _m, quoteRefresh: _quoteRefresh, ...rest } = v.value;
            const inv = {
                id, ...rest, marketValueCents: newMarket, marketValueUpdatedAt: updatedAt, quoteStatus: v.value.quoteStatus ?? 'manual',
                isArchived: current.is_archived === 1, createdAt: current.created_at,
            };
            await this.db.transaction(async (tx) => {
                await tx.run(`UPDATE investments SET name=?, type=?, ticker=?, quantity_scaled=?, quantity_scale=?, average_price_cents=?, invested_cents=?,
           market_value_cents=?, market_value_updated_at=?, purchase_date=?, note=?, quote_status=? WHERE id=?`, [inv.name, inv.type, inv.ticker ?? null, inv.quantityScaled ?? null, inv.quantityScale ?? 0, inv.averagePriceCents ?? null,
                    inv.investedAmountCents, newMarket, updatedAt, inv.purchaseDate, inv.note ?? null, inv.quoteStatus, id]);
                if (shouldRecordUpdate)
                    await this.insertEntry(tx, id, newMarket, today);
            });
            return inv;
        });
    }
    setInvestmentArchived(id, archived) {
        return this.guard(async () => {
            const { changes } = await this.db.run('UPDATE investments SET is_archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Ativo não encontrado.');
        });
    }
    deleteInvestment(id) {
        return this.guard(async () => {
            await this.db.transaction(async (tx) => {
                await tx.run('DELETE FROM investment_value_entries WHERE investment_id = ?', [id]);
                const { changes } = await tx.run('DELETE FROM investments WHERE id = ?', [id]);
                if (changes === 0)
                    throw new RepositoryError('not_found', 'Ativo não encontrado.');
            });
        });
    }
    // ---------- metas ----------
    listGoals() {
        return this.guard(async () => (await this.db.all('SELECT id, name, target_cents, target_date, note, is_archived, created_at FROM goals ORDER BY created_at DESC, id')).map(toGoal));
    }
    createGoal(input) {
        return this.guard(async () => {
            const v = validateGoalInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            const goal = { id: this.newId(), ...v.value, isArchived: false, createdAt: this.now().toISOString() };
            await this.db.run('INSERT INTO goals (id, name, target_cents, target_date, note, is_archived, created_at) VALUES (?,?,?,?,?,0,?)', [goal.id, goal.name, goal.targetCents, goal.targetDate ?? null, goal.note ?? null, goal.createdAt]);
            return goal;
        });
    }
    updateGoal(id, input) {
        return this.guard(async () => {
            const v = validateGoalInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            const cur = (await this.db.all('SELECT id, name, target_cents, target_date, note, is_archived, created_at FROM goals WHERE id = ?', [id]))[0];
            if (!cur)
                throw new RepositoryError('not_found', 'Meta não encontrada.');
            await this.db.run('UPDATE goals SET name = ?, target_cents = ?, target_date = ?, note = ? WHERE id = ?', [v.value.name, v.value.targetCents, v.value.targetDate ?? null, v.value.note ?? null, id]);
            return { id, ...v.value, isArchived: cur.is_archived === 1, createdAt: cur.created_at };
        });
    }
    setGoalArchived(id, archived) {
        return this.guard(async () => {
            const { changes } = await this.db.run('UPDATE goals SET is_archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Meta não encontrada.');
        });
    }
    deleteGoal(id) {
        return this.guard(async () => {
            await this.db.transaction(async (tx) => {
                await tx.run('DELETE FROM goal_contributions WHERE goal_id = ?', [id]);
                const { changes } = await tx.run('DELETE FROM goals WHERE id = ?', [id]);
                if (changes === 0)
                    throw new RepositoryError('not_found', 'Meta não encontrada.');
            });
        });
    }
    listGoalContributions() {
        return this.guard(async () => (await this.db.all('SELECT id, goal_id, amount_cents, date, note, created_at FROM goal_contributions ORDER BY date, created_at, id')).map(toContribution));
    }
    addGoalContribution(goalId, input) {
        return this.guard(async () => {
            const v = validateGoalContributionInput(input);
            if (!v.ok)
                this.fail('Dados inválidos.', v.errors);
            const goal = (await this.db.all('SELECT id FROM goals WHERE id = ?', [goalId]))[0];
            if (!goal)
                throw new RepositoryError('not_found', 'Meta não encontrada.');
            const c = { id: this.newId(), goalId, ...v.value, createdAt: this.now().toISOString() };
            await this.db.run('INSERT INTO goal_contributions (id, goal_id, amount_cents, date, note, created_at) VALUES (?,?,?,?,?,?)', [c.id, c.goalId, c.amountCents, c.date, c.note ?? null, c.createdAt]);
            return c;
        });
    }
    deleteGoalContribution(id) {
        return this.guard(async () => {
            const { changes } = await this.db.run('DELETE FROM goal_contributions WHERE id = ?', [id]);
            if (changes === 0)
                throw new RepositoryError('not_found', 'Aporte não encontrado.');
        });
    }
    // ---------- orçamento padrão e ajustes mensais ----------
    async readDefaultCategoryBudgets(q = this.db) {
        const rows = await q.all(`SELECT d.category_id, d.amount_cents FROM default_category_budgets d JOIN categories c ON c.id = d.category_id WHERE c.type = 'expense' AND c.exclude_from_budget = 0 ORDER BY d.category_id`);
        return rows.map((row) => ({ categoryId: row.category_id, amountCents: row.amount_cents }));
    }
    getDefaultBudget() {
        return this.guard(async () => resolveBudget('9999-12', [], [], await this.readDefaultCategoryBudgets()));
    }
    getBudget(month) {
        return this.guard(async () => {
            if (!isValidMonth(month))
                throw new RepositoryError('validation', 'Mês inválido.');
            const budgets = await this.db.all('SELECT month_key AS monthKey, total_cents AS totalCents FROM budgets ORDER BY month_key');
            const rows = await this.db.all(`SELECT b.month_key AS monthKey, cb.category_id AS categoryId, cb.amount_cents AS amountCents
         FROM category_budgets cb JOIN budgets b ON b.id = cb.budget_id
         JOIN categories c ON c.id = cb.category_id
         WHERE c.type = 'expense' AND c.exclude_from_budget = 0 ORDER BY b.month_key, cb.category_id`);
            return resolveBudget(month, budgets, rows, await this.readDefaultCategoryBudgets());
        });
    }
    async validateBudgetCategoryMap(byCategory) {
        for (const [id, amount] of Object.entries(byCategory)) {
            if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100_000_000_000)
                this.fail(`Limite inválido para a categoria ${id}.`);
        }
        const cats = await this.db.all('SELECT id, type, exclude_from_budget FROM categories');
        for (const id of Object.keys(byCategory)) {
            const category = cats.find((item) => item.id === id);
            if (!category || category.type !== 'expense' || category.exclude_from_budget === 1)
                this.fail('Limite só vale para categorias incluídas no orçamento.');
        }
    }
    setDefaultBudget(byCategory) {
        return this.guard(async () => {
            await this.validateBudgetCategoryMap(byCategory);
            await this.db.transaction(async (tx) => {
                await tx.run('DELETE FROM default_category_budgets');
                for (const [categoryId, amount] of Object.entries(byCategory)) {
                    if (amount > 0)
                        await tx.run('INSERT INTO default_category_budgets (category_id, amount_cents) VALUES (?,?)', [categoryId, amount]);
                }
            });
        });
    }
    setBudget(month, totalCents, byCategory) {
        return this.guard(async () => {
            const validation = validateBudgetAmounts(month, totalCents, byCategory);
            if (!validation.ok)
                this.fail(validation.message);
            const derivedTotal = Object.values(byCategory).reduce((sum, amount) => sum + amount, 0);
            if (derivedTotal !== totalCents)
                this.fail('O total do orçamento deve ser a soma dos limites por categoria.');
            await this.validateBudgetCategoryMap(byCategory);
            await this.db.transaction(async (tx) => {
                const existing = await tx.all('SELECT id FROM budgets WHERE month_key = ?', [month]);
                let budgetId = existing[0]?.id;
                if (budgetId) {
                    await tx.run('UPDATE budgets SET total_cents = ? WHERE id = ?', [totalCents, budgetId]);
                    await tx.run('DELETE FROM category_budgets WHERE budget_id = ?', [budgetId]);
                }
                else {
                    budgetId = this.newId();
                    await tx.run('INSERT INTO budgets (id, month_key, total_cents) VALUES (?,?,?)', [budgetId, month, totalCents]);
                }
                for (const [categoryId, amount] of Object.entries(byCategory)) {
                    if (amount > 0)
                        await tx.run('INSERT INTO category_budgets (budget_id, category_id, amount_cents) VALUES (?,?,?)', [budgetId, categoryId, amount]);
                }
            });
        });
    }
    clearMonthlyBudgetOverride(month) {
        return this.guard(async () => {
            if (!isValidMonth(month))
                throw new RepositoryError('validation', 'Mês inválido.');
            await this.db.run('DELETE FROM budgets WHERE month_key = ?', [month]);
        });
    }
    // ---------- preferencias / meta ----------
    async readSetting(key) {
        const rows = await this.db.all('SELECT value FROM settings WHERE key = ?', [key]);
        return rows[0]?.value ?? null;
    }
    async writeSetting(q, key, value) {
        await q.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
    }
    getSettings() {
        return this.guard(async () => {
            const theme = await this.readSetting('theme');
            const parsed = validateSettings({ theme: (theme ?? DEFAULT_SETTINGS.theme) });
            return parsed.ok ? parsed.value : { ...DEFAULT_SETTINGS };
        });
    }
    updateSettings(input) {
        return this.guard(async () => {
            const v = validateSettings(input);
            if (!v.ok)
                this.fail('Configurações inválidas.', v.errors);
            await this.writeSetting(this.db, 'theme', v.value.theme);
            return v.value;
        });
    }
    getOpeningBalance() {
        return this.guard(async () => {
            const amount = Number(await this.readSetting('opening_balance_cents') ?? 0);
            const effectiveDate = await this.readSetting('opening_balance_date') ?? todayLocal(this.now());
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
            await this.db.transaction(async (tx) => {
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
            const budgets = await this.db.all('SELECT month_key AS monthKey, total_cents AS totalCents FROM budgets ORDER BY month_key');
            const categoryBudgets = await this.db.all('SELECT b.month_key AS monthKey, cb.category_id AS categoryId, cb.amount_cents AS amountCents FROM category_budgets cb JOIN budgets b ON b.id = cb.budget_id ORDER BY b.month_key, cb.category_id');
            return {
                settings: await this.getSettings(), accounts: [], categories: await this.listCategories(),
                transactions: await this.listAllTransactions(), investments: await this.listInvestments(),
                investmentValueEntries: await this.listInvestmentValueEntries(), goals: await this.listGoals(),
                goalContributions: await this.listGoalContributions(), budgets, categoryBudgets,
                defaultCategoryBudgets: await this.readDefaultCategoryBudgets(), openingBalance: await this.getOpeningBalance(),
            };
        });
    }
    async wipe(q) {
        for (const t of ['category_budgets', 'budgets', 'default_category_budgets', 'goal_contributions', 'goals', 'investment_value_entries', 'investments', 'transactions', 'categories']) {
            await q.run(`DELETE FROM ${t}`);
        }
    }
    async ensureDefaultCategories(q) {
        const nowIso = this.now().toISOString();
        for (const c of DEFAULT_CATEGORIES) {
            await q.run('INSERT OR IGNORE INTO categories (id,name,type,icon_key,color,exclude_from_budget,is_default,is_archived,created_at) VALUES (?,?,?,?,?,?,1,0,?)', [c.id, c.name, c.type, c.iconKey, c.color, c.excludeFromBudget ? 1 : 0, nowIso]);
        }
    }
    replaceAll(data) {
        return this.guard(async () => {
            await this.db.transaction(async (tx) => {
                await this.wipe(tx);
                const nowIso = this.now().toISOString();
                for (const c of data.categories) {
                    await tx.run(`INSERT INTO categories (${CAT_COLS}) VALUES (?,?,?,?,?,?,?,?,?)`, [
                        c.id, c.name, c.type, c.iconKey, c.color, c.excludeFromBudget ? 1 : 0, c.isDefault ? 1 : 0, c.isArchived ? 1 : 0, nowIso,
                    ]);
                }
                await this.ensureDefaultCategories(tx);
                const budgetIds = new Map();
                for (const b of data.budgets) {
                    const id = this.newId();
                    budgetIds.set(b.monthKey, id);
                    await tx.run('INSERT INTO budgets (id, month_key, total_cents) VALUES (?,?,?)', [id, b.monthKey, b.totalCents]);
                }
                for (const cb of data.categoryBudgets) {
                    let budgetId = budgetIds.get(cb.monthKey);
                    if (!budgetId) {
                        budgetId = this.newId();
                        budgetIds.set(cb.monthKey, budgetId);
                        await tx.run('INSERT INTO budgets (id, month_key, total_cents) VALUES (?,?,0)', [budgetId, cb.monthKey]);
                    }
                    await tx.run('INSERT INTO category_budgets (budget_id, category_id, amount_cents) VALUES (?,?,?)', [budgetId, cb.categoryId, cb.amountCents]);
                }
                for (const t of data.transactions) {
                    await tx.run(TX_INSERT, [t.id, t.type, t.amountCents, t.date, t.occurredAt, t.categoryId, t.account, t.description, t.createdAt, t.updatedAt ?? null]);
                }
                for (const entry of data.defaultCategoryBudgets) {
                    if (entry.amountCents > 0)
                        await tx.run('INSERT INTO default_category_budgets (category_id, amount_cents) VALUES (?,?)', [entry.categoryId, entry.amountCents]);
                }
                for (const i of data.investments) {
                    await tx.run(`INSERT INTO investments (${INV_COLS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, this.invValues(i));
                }
                for (const e of data.investmentValueEntries) {
                    await tx.run('INSERT INTO investment_value_entries (id, investment_id, market_value_cents, recorded_at, created_at) VALUES (?,?,?,?,?)', [e.id, e.investmentId, e.marketValueCents, e.recordedAt, e.createdAt]);
                }
                for (const g of data.goals) {
                    await tx.run('INSERT INTO goals (id, name, target_cents, target_date, note, is_archived, created_at) VALUES (?,?,?,?,?,?,?)', [g.id, g.name, g.targetCents, g.targetDate ?? null, g.note ?? null, g.isArchived ? 1 : 0, g.createdAt]);
                }
                for (const gc of data.goalContributions) {
                    await tx.run('INSERT INTO goal_contributions (id, goal_id, amount_cents, date, note, created_at) VALUES (?,?,?,?,?,?)', [gc.id, gc.goalId, gc.amountCents, gc.date, gc.note ?? null, gc.createdAt]);
                }
                await this.writeSetting(tx, 'theme', data.settings.theme);
                await this.writeSetting(tx, 'opening_balance_cents', String(data.openingBalance.amountCents));
                await this.writeSetting(tx, 'opening_balance_date', data.openingBalance.effectiveDate);
            });
        });
    }
    clearAllData() {
        return this.guard(async () => {
            await this.db.transaction(async (tx) => {
                await this.wipe(tx);
                await tx.run('DELETE FROM settings');
                await this.ensureDefaultCategories(tx);
            });
        });
    }
}
