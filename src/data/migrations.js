import { DEFAULT_CATEGORIES } from '../domain/categories';
import { currentMonth, monthOf, noonLocalIso, todayLocal } from '../domain/dates';
import { generateId } from '../domain/ids';
import { normalizeText } from '../domain/statement';
/** Cada item leva o banco de user_version N-1 para N. Nunca edite uma migracao publicada. */
export const MIGRATIONS = [
    `
  CREATE TABLE transactions (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income','expense')),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 100000000000),
    date TEXT NOT NULL,
    category_id TEXT NOT NULL,
    account TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT
  );
  CREATE INDEX idx_transactions_date ON transactions(date);

  CREATE TABLE investments (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    ticker TEXT,
    invested_cents INTEGER NOT NULL CHECK (invested_cents > 0 AND invested_cents <= 100000000000),
    market_value_cents INTEGER NOT NULL CHECK (market_value_cents >= 0 AND market_value_cents <= 100000000000),
    market_value_updated_at TEXT NOT NULL,
    purchase_date TEXT NOT NULL,
    note TEXT,
    quote_status TEXT NOT NULL DEFAULT 'manual',
    created_at TEXT NOT NULL
  );

  CREATE TABLE investment_value_entries (
    id TEXT PRIMARY KEY NOT NULL,
    investment_id TEXT NOT NULL REFERENCES investments(id) ON DELETE CASCADE,
    market_value_cents INTEGER NOT NULL CHECK (market_value_cents >= 0 AND market_value_cents <= 100000000000),
    recorded_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_entries_investment ON investment_value_entries(investment_id);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
    // v2: exclusao logica de transacoes (permite "Desfazer")
    `
  ALTER TABLE transactions ADD COLUMN deleted_at TEXT;
  CREATE INDEX idx_transactions_deleted ON transactions(deleted_at);
  `,
    // v3: alinhamento ao ER - contas e categorias como entidades, occurred_at (UTC),
    // orcamento por mes/categoria, quantidade e preco medio, ativos arquivaveis.
    async (tx, ctx) => {
        await tx.exec(`
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL DEFAULT 'other',
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('income','expense')),
        icon_key TEXT NOT NULL,
        color TEXT NOT NULL,
        exclude_from_budget INTEGER NOT NULL DEFAULT 0,
        is_default INTEGER NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE budgets (
        id TEXT PRIMARY KEY NOT NULL,
        month_key TEXT NOT NULL UNIQUE,
        total_cents INTEGER NOT NULL CHECK (total_cents >= 0 AND total_cents <= 100000000000)
      );
      CREATE TABLE category_budgets (
        budget_id TEXT NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0 AND amount_cents <= 100000000000),
        PRIMARY KEY (budget_id, category_id)
      );
      CREATE INDEX idx_category_budgets_budget ON category_budgets(budget_id);
      ALTER TABLE transactions ADD COLUMN account_id TEXT REFERENCES accounts(id);
      ALTER TABLE transactions ADD COLUMN occurred_at TEXT;
      CREATE INDEX idx_transactions_account ON transactions(account_id, date);
      CREATE INDEX idx_transactions_category ON transactions(category_id, date);
      ALTER TABLE investments ADD COLUMN quantity_scaled INTEGER;
      ALTER TABLE investments ADD COLUMN quantity_scale INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE investments ADD COLUMN average_price_cents INTEGER;
      ALTER TABLE investments ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;
    `);
        const nowIso = ctx.now.toISOString();
        for (const c of DEFAULT_CATEGORIES) {
            await tx.run('INSERT INTO categories (id,name,type,icon_key,color,exclude_from_budget,is_default,is_archived,created_at) VALUES (?,?,?,?,?,?,1,0,?)', [c.id, c.name, c.type, c.iconKey, c.color, c.excludeFromBudget ? 1 : 0, nowIso]);
        }
        // Contas: cada nome distinto (sem diferenciar caixa/acento) vira uma conta.
        const rows = await tx.all('SELECT id, account, date FROM transactions');
        const accountByKey = new Map();
        for (const r of rows) {
            const name = String(r.account).trim().replace(/\s+/g, ' ') || 'Conta';
            const key = normalizeText(name);
            let accountId = accountByKey.get(key);
            if (!accountId) {
                accountId = ctx.newId();
                accountByKey.set(key, accountId);
                await tx.run('INSERT INTO accounts (id,name,account_type,is_archived,created_at) VALUES (?,?,?,0,?)', [accountId, name, 'other', nowIso]);
            }
            await tx.run('UPDATE transactions SET account_id = ?, occurred_at = ? WHERE id = ?', [accountId, noonLocalIso(r.date), r.id]);
        }
        // Orcamento unico antigo -> vale desde o primeiro mes com dados (ou o mes atual).
        const old = await tx.all("SELECT value FROM settings WHERE key = 'monthly_budget_cents'");
        const amount = Number(old[0]?.value ?? 0);
        if (amount > 0) {
            const first = [currentMonth(ctx.now), ...rows.map((r) => monthOf(r.date))].sort()[0];
            await tx.run('INSERT INTO budgets (id, month_key, total_cents) VALUES (?,?,?)', [ctx.newId(), first, amount]);
        }
        await tx.run("DELETE FROM settings WHERE key = 'monthly_budget_cents'");
        await tx.exec('ALTER TABLE transactions DROP COLUMN account');
    },
    // v4: metas de economia (ex.: juntar para viagens), com aportes/retiradas em lista (append-only).
    `
  CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    target_cents INTEGER NOT NULL CHECK (target_cents > 0 AND target_cents <= 100000000000),
    target_date TEXT,
    note TEXT,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE goal_contributions (
    id TEXT PRIMARY KEY NOT NULL,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    amount_cents INTEGER NOT NULL,
    date TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_goal_contributions_goal ON goal_contributions(goal_id);
  `,
    // v5: contas passam a ser rótulos livres por lançamento; o histórico é preservado.
    async (tx) => {
        await tx.exec(`
      ALTER TABLE transactions ADD COLUMN account_label TEXT NOT NULL DEFAULT 'Conta';
      UPDATE transactions
      SET account_label = COALESCE(NULLIF(TRIM(accounts.name), ''), 'Conta')
      FROM accounts WHERE accounts.id = transactions.account_id;
      DROP INDEX IF EXISTS idx_transactions_account;
      ALTER TABLE transactions DROP COLUMN account_id;
      DROP TABLE accounts;
      CREATE INDEX IF NOT EXISTS idx_transactions_account_label ON transactions(account_label);
    `);
    },
    // v6: orçamento geral reutilizável; ajustes mensais existentes permanecem isolados.
    async (tx, ctx) => {
        await tx.exec(`
      CREATE TABLE default_category_budgets (
        category_id TEXT PRIMARY KEY NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
        amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0 AND amount_cents <= 100000000000)
      );
    `);
        const monthly = await tx.all('SELECT id, month_key, total_cents FROM budgets ORDER BY month_key');
        for (const budget of monthly) {
            const rows = await tx.all('SELECT category_id, amount_cents FROM category_budgets WHERE budget_id = ?', [budget.id]);
            const allocated = rows.reduce((sum, row) => sum + row.amount_cents, 0);
            const legacyRemainder = Math.max(0, budget.total_cents - allocated);
            if (legacyRemainder > 0) {
                await tx.run(`INSERT INTO category_budgets (budget_id, category_id, amount_cents) VALUES (?, 'outros', ?)
           ON CONFLICT(budget_id, category_id) DO UPDATE SET amount_cents = amount_cents + excluded.amount_cents`, [budget.id, legacyRemainder]);
            }
            await tx.run('UPDATE budgets SET total_cents = ? WHERE id = ?', [Math.max(budget.total_cents, allocated), budget.id]);
        }
        const latest = monthly[monthly.length - 1];
        if (latest) {
            await tx.run(`INSERT INTO default_category_budgets (category_id, amount_cents)
         SELECT category_id, amount_cents FROM category_budgets WHERE budget_id = ?`, [latest.id]);
        }
        const effectiveDate = todayLocal(ctx.now);
        await tx.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('opening_balance_cents', '0')");
        await tx.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', ['opening_balance_date', effectiveDate]);
    },
];
export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;
export async function runMigrations(driver, ctx = { now: new Date(), newId: generateId }) {
    await driver.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      version INTEGER NOT NULL CHECK (version >= 0),
      updated_at TEXT NOT NULL
    )
  `);
    const rows = await driver.all('PRAGMA user_version');
    const current = Number(rows[0]?.user_version ?? 0);
    await driver.run('INSERT INTO schema_version (id, version, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at', [current, ctx.now.toISOString()]);
    if (current > LATEST_SCHEMA_VERSION) {
        throw new Error('O banco de dados foi criado por uma versão mais nova do app.');
    }
    for (let version = current; version < LATEST_SCHEMA_VERSION; version++) {
        const migration = MIGRATIONS[version];
        await driver.transaction(async (tx) => {
            if (typeof migration === 'string')
                await tx.exec(migration);
            else
                await migration(tx, ctx);
            await tx.exec(`PRAGMA user_version = ${version + 1}`);
            await tx.run('UPDATE schema_version SET version = ?, updated_at = ? WHERE id = 1', [version + 1, ctx.now.toISOString()]);
        });
    }
}
