import { DEFAULT_CATEGORIES } from './categories';
import { currentMonth, isValidDateString, isValidMonth, monthOf, noonLocalIso, todayLocal } from './dates';
import { generateId } from './ids';
import { isValidCents, isValidSignedCents } from './money';
import { normalizeText } from './statement';
import { isAccountType, validateAccountName, validateCategoryInput, validateGoalContributionInput, validateGoalInput, validateInvestmentInput, validateSettings, validateTransactionInput, } from './validation';
export const BACKUP_APP = 'finanze';
/** v2: contas/categorias/orcamentos como entidades, occurredAt, quantidade e preco medio. A v1 ainda e lida. */
export const BACKUP_SCHEMA_VERSION = 4;
export const MAX_BACKUP_CHARS = 25_000_000;
export const MAX_ITEMS = 200_000;
const MAX_ERRORS_REPORTED = 20;
export function buildBackupFile(data, exportedAtIso) {
    return { app: BACKUP_APP, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: exportedAtIso, ...data };
}
/** Mantém rótulos de conta diretamente nos lançamentos; contas legadas não são exportadas. */
export function serializeBackup(data, exportedAtIso) {
    const file = buildBackupFile(data, exportedAtIso);
    return JSON.stringify({ ...file, accounts: [] }, null, 2);
}
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIso = (v) => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
const nonEmptyId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100;
/** Converte um arquivo v1 (conta em texto, orcamento unico) para o formato v2, antes da validacao. */
function upgradeV1(raw, now) {
    const nowIso = now.toISOString();
    const accounts = new Map();
    const txs = Array.isArray(raw.transactions)
        ? raw.transactions.map((t) => {
            if (!isRecord(t) || typeof t.account !== 'string')
                return t;
            const name = t.account.trim().replace(/\s+/g, ' ');
            const key = normalizeText(name);
            let acc = accounts.get(key);
            if (!acc) {
                acc = { id: generateId(), name, type: 'other', isArchived: false, createdAt: nowIso };
                accounts.set(key, acc);
            }
            const { account: _old, ...rest } = t;
            return { ...rest, accountId: acc.id, occurredAt: isValidDateString(t.date) ? noonLocalIso(t.date) : t.date };
        })
        : raw.transactions;
    const settings = isRecord(raw.settings) ? raw.settings : {};
    const monthly = typeof settings.monthlyBudgetCents === 'number' ? settings.monthlyBudgetCents : 0;
    const months = Array.isArray(txs) ? txs.filter(isRecord).map((t) => t.date).filter(isValidDateString).map(monthOf) : [];
    const firstMonth = [currentMonth(now), ...months].sort()[0];
    return {
        ...raw,
        schemaVersion: 3,
        settings: { theme: settings.theme, currency: 'BRL' },
        accounts: [...accounts.values()],
        categories: DEFAULT_CATEGORIES,
        transactions: txs,
        investments: Array.isArray(raw.investments) ? raw.investments.map((i) => (isRecord(i) ? { isArchived: false, ...i } : i)) : raw.investments,
        goals: [],
        goalContributions: [],
        budgets: monthly > 0 ? [{ monthKey: firstMonth, totalCents: monthly }] : [],
        categoryBudgets: [],
    };
}
/** v2 -> v3: so adiciona metas vazias (nao existiam ainda). */
function upgradeV2(raw) {
    return { ...raw, schemaVersion: 3, goals: raw.goals ?? [], goalContributions: raw.goalContributions ?? [] };
}
/** v3 -> v4: contas viram rótulos; saldos e orçamento geral ganham campos próprios. */
function upgradeV3(raw, now) {
    const accounts = Array.isArray(raw.accounts) ? raw.accounts.filter(isRecord) : [];
    const names = new Map(accounts.map((account) => [String(account.id), String(account.name ?? 'Conta').trim() || 'Conta']));
    const transactions = Array.isArray(raw.transactions) ? raw.transactions.map((item) => {
        if (!isRecord(item))
            return item;
        const label = typeof item.account === 'string' ? item.account : names.get(String(item.accountId)) ?? 'Conta';
        const { accountId: _legacyId, ...rest } = item;
        return { ...rest, account: label };
    }) : raw.transactions;
    const budgets = Array.isArray(raw.budgets) ? raw.budgets.filter(isRecord) : [];
    const categoryBudgets = Array.isArray(raw.categoryBudgets) ? raw.categoryBudgets.filter(isRecord).map((entry) => ({ ...entry })) : [];
    for (const budget of budgets) {
        const monthKey = String(budget.monthKey ?? '');
        const allocated = categoryBudgets.filter((entry) => entry.monthKey === monthKey)
            .reduce((sum, entry) => sum + (typeof entry.amountCents === 'number' ? entry.amountCents : 0), 0);
        const remainder = Math.max(0, (typeof budget.totalCents === 'number' ? budget.totalCents : 0) - allocated);
        if (remainder > 0) {
            const other = categoryBudgets.find((entry) => entry.monthKey === monthKey && entry.categoryId === 'outros');
            if (other)
                other.amountCents = Number(other.amountCents) + remainder;
            else
                categoryBudgets.push({ monthKey, categoryId: 'outros', amountCents: remainder });
        }
    }
    const orderedMonths = budgets.map((budget) => String(budget.monthKey)).sort();
    const lastMonth = orderedMonths[orderedMonths.length - 1];
    const defaultCategoryBudgets = lastMonth
        ? categoryBudgets.filter((entry) => entry.monthKey === lastMonth).map(({ categoryId, amountCents }) => ({ categoryId, amountCents }))
        : [];
    return {
        ...raw, schemaVersion: 4, accounts: [], transactions, budgets, categoryBudgets,
        defaultCategoryBudgets,
        openingBalance: { amountCents: 0, effectiveDate: todayLocal(now) },
    };
}
/**
 * Valida o arquivo INTEIRO antes de qualquer gravacao. Entrada externa nao confiavel:
 * nada e aproveitado sem passar pelas mesmas regras do formulario. Valores derivados
 * (valor de mercado atual) é recalculado. Aceita backups v1, v2, v3 e v4.
 */
export function parseBackup(text, now = new Date()) {
    const issues = [];
    const add = (path, message) => {
        if (issues.length < MAX_ERRORS_REPORTED)
            issues.push({ path, message });
    };
    const fail = () => ({ ok: false, issues });
    if (typeof text !== 'string' || text.length === 0) {
        add('arquivo', 'O arquivo está vazio.');
        return fail();
    }
    if (text.length > MAX_BACKUP_CHARS) {
        add('arquivo', 'O arquivo é grande demais para ser importado.');
        return fail();
    }
    let parsed;
    try {
        parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
    }
    catch {
        add('arquivo', 'O arquivo não é um JSON válido.');
        return fail();
    }
    if (!isRecord(parsed) || parsed.app !== BACKUP_APP) {
        add('arquivo', 'Este arquivo não parece ser um backup do Finanze.');
        return fail();
    }
    if (![1, 2, 3, 4].includes(parsed.schemaVersion)) {
        add('schemaVersion', typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > BACKUP_SCHEMA_VERSION
            ? 'Este backup foi criado por uma versão mais nova do app. Atualize o Finanze para importá-lo.'
            : 'Versão do backup não reconhecida.');
        return fail();
    }
    const raw = parsed.schemaVersion === 1 ? upgradeV3(upgradeV1(parsed, now), now)
        : parsed.schemaVersion === 2 ? upgradeV3(upgradeV2(parsed), now)
            : parsed.schemaVersion === 3 ? upgradeV3(parsed, now) : parsed;
    if (!isIso(raw.exportedAt))
        add('exportedAt', 'Data de exportação inválida.');
    const settingsResult = isRecord(raw.settings) ? validateSettings(raw.settings) : null;
    if (!settingsResult)
        add('settings', 'Configurações ausentes.');
    else if (!settingsResult.ok)
        for (const [k, m] of Object.entries(settingsResult.errors))
            add(`settings.${k}`, m);
    for (const key of ['accounts', 'categories', 'transactions', 'investments', 'investmentValueEntries', 'goals', 'goalContributions', 'budgets', 'categoryBudgets', 'defaultCategoryBudgets']) {
        const v = raw[key];
        if (!Array.isArray(v))
            add(key, 'Lista ausente ou inválida.');
        else if (v.length > MAX_ITEMS)
            add(key, 'Itens demais no arquivo.');
    }
    if (!isRecord(raw.openingBalance) || !isValidSignedCents(raw.openingBalance.amountCents) || !isValidDateString(raw.openingBalance.effectiveDate)) {
        add('openingBalance', 'Saldo inicial inválido.');
    }
    if (issues.length > 0)
        return fail();
    const seen = (set, path, id) => {
        if (!nonEmptyId(id)) {
            add(`${path}.id`, 'Identificador inválido.');
            return false;
        }
        if (set.has(id)) {
            add(`${path}.id`, 'Identificador repetido.');
            return false;
        }
        set.add(id);
        return true;
    };
    // ---- contas ----
    const accounts = [];
    const accIds = new Set();
    raw.accounts.forEach((item, idx) => {
        const path = `accounts[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(accIds, path, item.id);
        const name = validateAccountName(item.name);
        if (!name.ok)
            add(`${path}.name`, name.message);
        if (!isAccountType(item.type))
            add(`${path}.type`, 'Tipo de conta inválido.');
        if (typeof item.isArchived !== 'boolean')
            add(`${path}.isArchived`, 'Valor inválido.');
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        if (idOk && name.ok && isAccountType(item.type) && typeof item.isArchived === 'boolean' && isIso(item.createdAt)) {
            accounts.push({ id: item.id, name: name.value, type: item.type, isArchived: item.isArchived, createdAt: item.createdAt });
        }
    });
    // ---- categorias ----
    const categories = [];
    const catIds = new Set();
    raw.categories.forEach((item, idx) => {
        const path = `categories[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(catIds, path, item.id);
        const v = validateCategoryInput(item);
        if (!v.ok)
            for (const [k, m] of Object.entries(v.errors))
                add(`${path}.${k}`, m);
        if (typeof item.iconKey !== 'string' || !/^[a-z0-9-]{1,30}$/.test(item.iconKey))
            add(`${path}.iconKey`, 'Ícone inválido.');
        if (typeof item.isDefault !== 'boolean')
            add(`${path}.isDefault`, 'Valor inválido.');
        if (typeof item.isArchived !== 'boolean')
            add(`${path}.isArchived`, 'Valor inválido.');
        if (idOk && v.ok && typeof item.iconKey === 'string' && /^[a-z0-9-]{1,30}$/.test(item.iconKey) && typeof item.isDefault === 'boolean' && typeof item.isArchived === 'boolean') {
            categories.push({ id: item.id, ...v.value, iconKey: item.iconKey, isDefault: item.isDefault, isArchived: item.isArchived });
        }
    });
    if (issues.length > 0)
        return fail();
    const catalog = { categories, allowArchived: true };
    // ---- transacoes ----
    const transactions = [];
    const txIds = new Set();
    raw.transactions.forEach((item, idx) => {
        const path = `transactions[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(txIds, path, item.id);
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        if (!isIso(item.occurredAt))
            add(`${path}.occurredAt`, 'Data/hora da ocorrência inválida.');
        if (item.updatedAt !== undefined && !isIso(item.updatedAt))
            add(`${path}.updatedAt`, 'Data de atualização inválida.');
        const v = validateTransactionInput(item, catalog);
        if (!v.ok) {
            for (const [k, m] of Object.entries(v.errors))
                add(`${path}.${k}`, m);
            return;
        }
        if (idOk && issues.length === 0) {
            const t = {
                id: item.id, ...v.value, occurredAt: item.occurredAt,
                createdAt: item.createdAt,
            };
            if (typeof item.updatedAt === 'string')
                t.updatedAt = item.updatedAt;
            transactions.push(t);
        }
    });
    const investmentsBase = [];
    const invIds = new Set();
    raw.investments.forEach((item, idx) => {
        const path = `investments[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(invIds, path, item.id);
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        if (typeof item.isArchived !== 'boolean')
            add(`${path}.isArchived`, 'Valor inválido.');
        const v = validateInvestmentInput({ ...item, marketValueCents: undefined, quoteRefresh: undefined });
        if (!v.ok) {
            for (const [k, m] of Object.entries(v.errors))
                add(`${path}.${k}`, m);
            return;
        }
        if (idOk && issues.length === 0) {
            const { marketValueCents: _ignored, ...rest } = v.value;
            investmentsBase.push({ id: item.id, ...rest, quoteStatus: rest.quoteStatus ?? 'manual', isArchived: item.isArchived, createdAt: item.createdAt });
        }
    });
    const entries = [];
    const entryIds = new Set();
    raw.investmentValueEntries.forEach((item, idx) => {
        const path = `investmentValueEntries[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(entryIds, path, item.id);
        if (!nonEmptyId(item.investmentId) || !invIds.has(item.investmentId))
            add(`${path}.investmentId`, 'Referencia um ativo que não existe no arquivo.');
        if (!isValidCents(item.marketValueCents, { allowZero: true }))
            add(`${path}.marketValueCents`, 'Valor inválido.');
        if (!isValidDateString(item.recordedAt))
            add(`${path}.recordedAt`, 'Data inválida.');
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        if (idOk && issues.length === 0) {
            entries.push({
                id: item.id, investmentId: item.investmentId, marketValueCents: item.marketValueCents,
                recordedAt: item.recordedAt, createdAt: item.createdAt,
            });
        }
    });
    // ---- metas ----
    const goals = [];
    const goalIds = new Set();
    raw.goals.forEach((item, idx) => {
        const path = `goals[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(goalIds, path, item.id);
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        if (typeof item.isArchived !== 'boolean')
            add(`${path}.isArchived`, 'Valor inválido.');
        const v = validateGoalInput(item);
        if (!v.ok) {
            for (const [k, m] of Object.entries(v.errors))
                add(`${path}.${k}`, m);
            return;
        }
        if (idOk && typeof item.isArchived === 'boolean' && issues.length === 0) {
            goals.push({ id: item.id, ...v.value, isArchived: item.isArchived, createdAt: item.createdAt });
        }
    });
    const goalContributions = [];
    const gcIds = new Set();
    raw.goalContributions.forEach((item, idx) => {
        const path = `goalContributions[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        const idOk = seen(gcIds, path, item.id);
        if (!nonEmptyId(item.goalId) || !goalIds.has(item.goalId))
            add(`${path}.goalId`, 'Referencia uma meta que não existe no arquivo.');
        if (!isIso(item.createdAt))
            add(`${path}.createdAt`, 'Data de criação inválida.');
        const v = validateGoalContributionInput(item);
        if (!v.ok) {
            for (const [k, m] of Object.entries(v.errors))
                add(`${path}.${k}`, m);
            return;
        }
        if (idOk && issues.length === 0) {
            goalContributions.push({ id: item.id, goalId: item.goalId, ...v.value, createdAt: item.createdAt });
        }
    });
    // ---- orcamentos ----
    const budgets = [];
    const budgetMonths = new Set();
    raw.budgets.forEach((item, idx) => {
        const path = `budgets[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        if (!isValidMonth(item.monthKey))
            add(`${path}.monthKey`, 'Mês inválido.');
        else if (budgetMonths.has(item.monthKey))
            add(`${path}.monthKey`, 'Mês repetido.');
        else
            budgetMonths.add(item.monthKey);
        if (!isValidCents(item.totalCents, { allowZero: true }))
            add(`${path}.totalCents`, 'Valor inválido.');
        if (issues.length === 0)
            budgets.push({ monthKey: item.monthKey, totalCents: item.totalCents });
    });
    const categoryBudgets = [];
    const cbKeys = new Set();
    raw.categoryBudgets.forEach((item, idx) => {
        const path = `categoryBudgets[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        if (!isValidMonth(item.monthKey))
            add(`${path}.monthKey`, 'Mês inválido.');
        if (!nonEmptyId(item.categoryId) || !catIds.has(item.categoryId))
            add(`${path}.categoryId`, 'Referencia uma categoria que não existe no arquivo.');
        if (!isValidCents(item.amountCents, { allowZero: true }))
            add(`${path}.amountCents`, 'Valor inválido.');
        const key = `${String(item.monthKey)}|${String(item.categoryId)}`;
        if (cbKeys.has(key))
            add(path, 'Limite repetido para o mesmo mês e categoria.');
        cbKeys.add(key);
        if (issues.length === 0) {
            categoryBudgets.push({ monthKey: item.monthKey, categoryId: item.categoryId, amountCents: item.amountCents });
        }
    });
    const defaultCategoryBudgets = [];
    const defaultCategoryIds = new Set();
    raw.defaultCategoryBudgets.forEach((item, idx) => {
        const path = `defaultCategoryBudgets[${idx}]`;
        if (!isRecord(item))
            return add(path, 'Item inválido.');
        if (!nonEmptyId(item.categoryId) || !catIds.has(item.categoryId))
            add(`${path}.categoryId`, 'Referencia uma categoria que não existe no arquivo.');
        if (!isValidCents(item.amountCents, { allowZero: true }))
            add(`${path}.amountCents`, 'Valor inválido.');
        if (typeof item.categoryId === 'string' && defaultCategoryIds.has(item.categoryId))
            add(`${path}.categoryId`, 'Limite padrão repetido para a mesma categoria.');
        if (typeof item.categoryId === 'string')
            defaultCategoryIds.add(item.categoryId);
        if (issues.length === 0)
            defaultCategoryBudgets.push({ categoryId: item.categoryId, amountCents: item.amountCents });
    });
    if (issues.length > 0)
        return fail();
    const investments = [];
    for (const base of investmentsBase) {
        const mine = entries
            .filter((e) => e.investmentId === base.id)
            .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.createdAt.localeCompare(b.createdAt));
        const last = mine[mine.length - 1];
        if (!last) {
            add(`investments(${base.name})`, 'Ativo sem nenhum valor no histórico.');
            continue;
        }
        investments.push({ ...base, marketValueCents: last.marketValueCents, marketValueUpdatedAt: last.recordedAt });
    }
    if (issues.length > 0)
        return fail();
    const settings = settingsResult.value;
    return {
        ok: true,
        data: { settings, accounts: [], categories, transactions, investments, investmentValueEntries: entries, goals, goalContributions, budgets, categoryBudgets, defaultCategoryBudgets, openingBalance: raw.openingBalance },
        summary: { exportedAt: raw.exportedAt, transactionCount: transactions.length, investmentCount: investments.length },
    };
}
