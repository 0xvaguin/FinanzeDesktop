export const EMPTY_BUDGET = { totalCents: 0, byCategory: {}, effectiveFrom: null, scope: 'none' };
function toMap(entries) {
    const result = {};
    for (const entry of entries)
        if (entry.amountCents > 0)
            result[entry.categoryId] = entry.amountCents;
    return result;
}
function view(byCategory, scope, effectiveFrom) {
    const totalCents = Object.values(byCategory).reduce((sum, value) => sum + value, 0);
    return { totalCents, byCategory, scope, effectiveFrom };
}
/**
 * Um ajuste do mês substitui o padrão apenas naquele mês. Sem ajuste, aplica-se
 * o orçamento geral. Nenhuma alteração é propagada para outros meses.
 */
export function resolveBudget(month, monthlyBudgets, monthlyCategoryBudgets, defaultCategoryBudgets = []) {
    const exact = monthlyBudgets.find((budget) => budget.monthKey === month);
    if (exact) {
        const entries = monthlyCategoryBudgets.filter((entry) => entry.monthKey === month);
        return view(toMap(entries), 'month', month);
    }
    const defaults = toMap(defaultCategoryBudgets);
    return Object.keys(defaults).length > 0 ? view(defaults, 'default', null) : EMPTY_BUDGET;
}
