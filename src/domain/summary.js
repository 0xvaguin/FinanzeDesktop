import { addMonths, monthOf } from './dates.js';

const SHORT_MONTH_NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatShortMonth(month) {
    const monthIndex = Number(month.slice(5, 7)) - 1;
    return `${SHORT_MONTH_NAMES[monthIndex]}/${month.slice(2, 4)}`;
}

export function computeMonthSummary(transactions, budget, 
/** Ids de categorias que nao contam no orcamento. */
excludedCategoryIds = []) {
    let income = 0;
    let expense = 0;
    let budgetUsed = 0;
    const byCategory = new Map();
    for (const t of transactions) {
        if (t.type === 'income') {
            income += t.amountCents;
        }
        else {
            expense += t.amountCents;
            byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amountCents);
            if (!excludedCategoryIds.includes(t.categoryId))
                budgetUsed += t.amountCents;
        }
    }
    const budgetCents = budget.totalCents;
    const hasBudget = budgetCents > 0;
    const pct = (used, limit) => Math.round((used * 1000) / limit) / 10;
    return {
        incomeCents: income,
        expenseCents: expense,
        balanceCents: income - expense,
        budgetUsedCents: budgetUsed,
        budgetCents,
        budgetPercent: hasBudget ? pct(budgetUsed, budgetCents) : null,
        budgetStatus: !hasBudget ? 'none' : budgetUsed > budgetCents ? 'over' : 'within',
        categoryLimits: Object.entries(budget.byCategory)
            .filter(([, limit]) => limit > 0)
            .map(([categoryId, limitCents]) => {
            const usedCents = byCategory.get(categoryId) ?? 0;
            return { categoryId, limitCents, usedCents, percent: pct(usedCents, limitCents), status: usedCents > limitCents ? 'over' : 'within' };
        })
            .sort((a, b) => b.percent - a.percent || a.categoryId.localeCompare(b.categoryId)),
        expensesByCategory: [...byCategory.entries()]
            .filter(([, total]) => total > 0)
            .map(([categoryId, totalCents]) => ({ categoryId, totalCents, percent: expense > 0 ? Math.round((totalCents * 1000) / expense) / 10 : 0 }))
            .sort((a, b) => b.totalCents - a.totalCents || a.categoryId.localeCompare(b.categoryId)),
        transactionCount: transactions.length,
    };
}
/** Saldo global até uma data, ou null quando a data consultada precede o saldo inicial. */
export function computeConsolidatedBalance(transactions, openingBalance, throughDate) {
    if (throughDate < openingBalance.effectiveDate)
        return null;
    return transactions.reduce((balance, transaction) => {
        if (transaction.date < openingBalance.effectiveDate || transaction.date > throughDate)
            return balance;
        return balance + (transaction.type === 'income' ? transaction.amountCents : -transaction.amountCents);
    }, openingBalance.amountCents);
}
/** Serie mensal de receitas e despesas em janela continua terminando em `endMonth`. */
export function computeCashflowSeries(transactions, endMonth, monthsCount = 6) {
    const series = [];
    const byMonth = new Map();
    for (let i = monthsCount - 1; i >= 0; i--) {
        const month = addMonths(endMonth, -i);
        const bucket = {
            month,
            label: formatShortMonth(month),
            incomeCents: 0,
            expenseCents: 0,
        };
        series.push(bucket);
        byMonth.set(month, bucket);
    }
    for (const t of transactions) {
        const bucket = byMonth.get(monthOf(t.date));
        if (!bucket)
            continue;
        if (t.type === 'income')
            bucket.incomeCents += t.amountCents;
        else if (t.type === 'expense')
            bucket.expenseCents += t.amountCents;
    }
    return series;
}
/** Variacao percentual entre o mes atual e o anterior (1 casa decimal), ou null sem base positiva. */
export function computeMonthDeltaPercent(currentCents, previousCents) {
    if (previousCents <= 0)
        return null;
    const rounded = Math.round(((currentCents - previousCents) * 1000) / previousCents) / 10;
    return rounded === 0 ? 0 : rounded;
}
