import { create } from 'zustand';
import { DEFAULT_CATEGORIES } from '../domain/categories';
import { todayLocal } from '../domain/dates';
import { DEFAULT_SETTINGS } from '../domain/types';
const initialState = {
    transactions: [], deletedTransactions: {}, categories: [], investments: [], investmentValueEntries: [],
    goals: [], goalContributions: [], settings: null, openingBalance: null, defaultBudget: null, monthlyBudgets: {},
};
function replaceById(items, value) {
    const index = items.findIndex((item) => item.id === value.id);
    if (index < 0)
        return [...items, value];
    const copy = [...items];
    copy[index] = value;
    return copy;
}
function rehydrateShape(data) {
    const byCategory = {};
    for (const entry of data.defaultCategoryBudgets)
        if (entry.amountCents > 0)
            byCategory[entry.categoryId] = entry.amountCents;
    const defaultTotal = Object.values(byCategory).reduce((sum, value) => sum + value, 0);
    const monthlyBudgets = {};
    for (const entry of data.budgets) {
        const cats = {};
        for (const row of data.categoryBudgets)
            if (row.monthKey === entry.monthKey && row.amountCents > 0)
                cats[row.categoryId] = row.amountCents;
        monthlyBudgets[entry.monthKey] = {
            totalCents: Object.values(cats).reduce((sum, value) => sum + value, 0), byCategory: cats,
            effectiveFrom: entry.monthKey, scope: 'month',
        };
    }
    return {
        transactions: data.transactions, deletedTransactions: {}, categories: data.categories,
        investments: data.investments, investmentValueEntries: data.investmentValueEntries, goals: data.goals,
        goalContributions: data.goalContributions, settings: data.settings, openingBalance: data.openingBalance,
        defaultBudget: { totalCents: defaultTotal, byCategory, effectiveFrom: null, scope: defaultTotal > 0 ? 'default' : 'none' },
        monthlyBudgets,
    };
}
const MUTATIONS = new Set([
    'createTransaction', 'createTransactions', 'updateTransaction', 'deleteTransaction', 'restoreTransaction',
    'createCategory', 'updateCategory', 'setCategoryArchived', 'createInvestment', 'updateInvestment',
    'setInvestmentArchived', 'deleteInvestment', 'createGoal', 'updateGoal', 'setGoalArchived', 'deleteGoal',
    'addGoalContribution', 'deleteGoalContribution', 'setDefaultBudget', 'setBudget', 'clearMonthlyBudgetOverride',
    'setOpeningBalance', 'updateSettings', 'replaceAll', 'clearAllData', 'setLastBackupAt',
]);
export const useFinanceStore = create((set, get) => ({
    ...initialState,
    hydrate: (data) => set(rehydrateShape(data)),
    /**
     * Write-through: SQLite é a fonte de durabilidade; após sucesso, a mesma ação
     * publica a mutação no cache global. Em caso de exceção, o estado fica intacto.
     */
    writeThrough: async (repo, method, args) => {
        const target = repo[method];
        if (!target)
            throw new Error(`Operação desconhecida: ${method}`);
        const result = await target.apply(repo, args);
        const state = get();
        switch (method) {
            case 'createTransaction':
            case 'updateTransaction': {
                const transaction = result;
                set({ transactions: replaceById(state.transactions, transaction) });
                break;
            }
            case 'createTransactions': {
                let transactions = state.transactions;
                for (const transaction of result)
                    transactions = replaceById(transactions, transaction);
                set({ transactions });
                break;
            }
            case 'deleteTransaction': {
                const id = args[0];
                const transaction = state.transactions.find((item) => item.id === id);
                if (transaction)
                    set({ transactions: state.transactions.filter((item) => item.id !== id), deletedTransactions: { ...state.deletedTransactions, [id]: transaction } });
                break;
            }
            case 'restoreTransaction': {
                const id = args[0];
                const transaction = state.deletedTransactions[id];
                if (transaction) {
                    const deletedTransactions = { ...state.deletedTransactions };
                    delete deletedTransactions[id];
                    set({ transactions: replaceById(state.transactions, transaction), deletedTransactions });
                }
                break;
            }
            case 'createCategory':
            case 'updateCategory': {
                set({ categories: replaceById(state.categories, result) });
                break;
            }
            case 'setCategoryArchived': {
                const [id, archived] = args;
                set({ categories: state.categories.map((item) => item.id === id ? { ...item, isArchived: archived } : item) });
                break;
            }
            case 'createInvestment':
            case 'updateInvestment': {
                set({ investments: replaceById(state.investments, result) });
                break;
            }
            case 'setInvestmentArchived': {
                const [id, archived] = args;
                set({ investments: state.investments.map((item) => item.id === id ? { ...item, isArchived: archived } : item) });
                break;
            }
            case 'deleteInvestment': {
                const id = args[0];
                set({ investments: state.investments.filter((item) => item.id !== id), investmentValueEntries: state.investmentValueEntries.filter((item) => item.investmentId !== id) });
                break;
            }
            case 'createGoal':
            case 'updateGoal':
                set({ goals: replaceById(state.goals, result) });
                break;
            case 'setGoalArchived': {
                const [id, archived] = args;
                set({ goals: state.goals.map((item) => item.id === id ? { ...item, isArchived: archived } : item) });
                break;
            }
            case 'deleteGoal': {
                const id = args[0];
                set({ goals: state.goals.filter((item) => item.id !== id), goalContributions: state.goalContributions.filter((item) => item.goalId !== id) });
                break;
            }
            case 'addGoalContribution':
                set({ goalContributions: replaceById(state.goalContributions, result) });
                break;
            case 'deleteGoalContribution': {
                const id = args[0];
                set({ goalContributions: state.goalContributions.filter((item) => item.id !== id) });
                break;
            }
            case 'setDefaultBudget': {
                const byCategory = args[0];
                const cleaned = Object.fromEntries(Object.entries(byCategory).filter(([, value]) => value > 0));
                set({ defaultBudget: { totalCents: Object.values(cleaned).reduce((sum, value) => sum + value, 0), byCategory: cleaned, effectiveFrom: null, scope: Object.keys(cleaned).length ? 'default' : 'none' } });
                break;
            }
            case 'setBudget': {
                const [month, totalCents, values] = args;
                const byCategory = Object.fromEntries(Object.entries(values).filter(([, value]) => value > 0));
                set({ monthlyBudgets: { ...state.monthlyBudgets, [month]: { totalCents, byCategory, effectiveFrom: month, scope: 'month' } } });
                break;
            }
            case 'clearMonthlyBudgetOverride': {
                const month = args[0];
                const monthlyBudgets = { ...state.monthlyBudgets };
                delete monthlyBudgets[month];
                set({ monthlyBudgets });
                break;
            }
            case 'setOpeningBalance':
                set({ openingBalance: result });
                break;
            case 'updateSettings':
                set({ settings: result });
                break;
            case 'replaceAll':
                set(rehydrateShape(args[0]));
                break;
            case 'clearAllData':
                set({
                    ...initialState, categories: [...DEFAULT_CATEGORIES], settings: { ...DEFAULT_SETTINGS },
                    openingBalance: { amountCents: 0, effectiveDate: todayLocal() },
                    defaultBudget: { totalCents: 0, byCategory: {}, effectiveFrom: null, scope: 'none' },
                });
                break;
            case 'setLastBackupAt': break;
        }
        return result;
    },
}));
/** Facadeia mutações existentes das telas através das ações write-through do Zustand. */
export function withWriteThrough(repo) {
    return new Proxy(repo, {
        get(target, property, receiver) {
            const value = Reflect.get(target, property, receiver);
            if (typeof property === 'string' && MUTATIONS.has(property) && typeof value === 'function') {
                return (...args) => useFinanceStore.getState().writeThrough(target, property, args);
            }
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
}
