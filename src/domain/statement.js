/** minusculas e sem acentos: "Alimentação" casa com "alimentacao". */
export function normalizeText(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
export function filterTransactions(transactions, filter) {
    const query = normalizeText(filter.query ?? '');
    const type = filter.type ?? 'all';
    return transactions.filter((t) => {
        if (type !== 'all' && t.type !== type)
            return false;
        if (filter.categoryId && t.categoryId !== filter.categoryId)
            return false;
        if (filter.account && normalizeText(t.account) !== normalizeText(filter.account))
            return false;
        if (query === '')
            return true;
        return normalizeText(t.description).includes(query) || normalizeText(t.account).includes(query);
    });
}
/** Agrupa por dia, do mais recente para o mais antigo (desempate por criacao). */
export function groupByDay(transactions) {
    const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt));
    const groups = [];
    for (const t of sorted) {
        let last = groups[groups.length - 1];
        if (!last || last.date !== t.date) {
            last = { date: t.date, items: [], netCents: 0 };
            groups.push(last);
        }
        last.items.push(t);
        last.netCents += t.type === 'income' ? t.amountCents : -t.amountCents;
    }
    return groups;
}
/** Categorias e rótulos de conta presentes nos lançamentos (para filtros e sugestões). */
export function filterOptions(transactions) {
    const categoryIds = [...new Set(transactions.map((t) => t.categoryId))];
    const accounts = [...new Set(transactions.map((t) => t.account.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    return { categoryIds, accounts };
}
/** Padrões do formulário: tipo e rótulo do último lançamento criado (por createdAt). */
export function lastUsedDefaults(transactions) {
    let last;
    for (const t of transactions)
        if (!last || t.createdAt > last.createdAt)
            last = t;
    return last ? { type: last.type, account: last.account } : null;
}
