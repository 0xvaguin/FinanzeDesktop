import { formatDateBR } from '../domain/dates';
import { formatBRL } from '../domain/money';

const MAX_RECENT_TRANSACTIONS = 4;
const MAX_SEARCH_TRANSACTIONS = 8;

export function normalizeSearchText(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

const NAVIGATION_ITEMS = [
    { id: 'nav:inicio', kind: 'nav', tab: 'inicio', title: 'Início', icon: 'home-outline', keywords: ['dashboard', 'resumo', 'painel', 'inicio'] },
    { id: 'nav:extrato', kind: 'nav', tab: 'extrato', title: 'Extrato', icon: 'list-outline', keywords: ['transacoes', 'lancamentos', 'historico', 'busca'] },
    { id: 'nav:investimentos', kind: 'nav', tab: 'investimentos', title: 'Investimentos', icon: 'trending-up-outline', keywords: ['carteira', 'ativos', 'metas', 'acoes', 'b3'] },
    { id: 'nav:budgets', kind: 'nav', screen: 'budgets', title: 'Orçamento', icon: 'wallet-outline', keywords: ['limites', 'gastos', 'mensal', 'orcamento'] },
    { id: 'nav:manage', kind: 'nav', screen: 'manage', title: 'Categorias e contas', icon: 'flag-outline', keywords: ['categorias', 'contas', 'cartoes', 'bancos'] },
    { id: 'nav:simulator', kind: 'nav', screen: 'simulator', title: 'Simulador de Juros', icon: 'analytics-outline', keywords: ['juros', 'compostos', 'calculadora', 'simulacao'] },
    { id: 'nav:configuracoes', kind: 'nav', tab: 'configuracoes', title: 'Configurações', icon: 'settings-outline', keywords: ['perfil', 'pin', 'tema', 'backup', 'sincronizacao', 'ajustes'] },
];

function createQuickActions(scheme) {
    return [
        {
            id: 'action:new-transaction',
            kind: 'action',
            actionId: 'new-transaction',
            title: 'Novo lançamento',
            subtitle: 'Registrar receita ou despesa',
            icon: 'add',
            keywords: ['criar', 'adicionar', 'lancamento', 'transacao'],
        },
        {
            id: 'action:new-expense',
            kind: 'action',
            actionId: 'new-expense',
            title: 'Nova despesa',
            subtitle: 'Registrar saída rápida',
            icon: 'arrow-down-outline',
            keywords: ['gasto', 'pagar', 'saida', 'despesa'],
        },
        {
            id: 'action:new-income',
            kind: 'action',
            actionId: 'new-income',
            title: 'Nova receita',
            subtitle: 'Registrar entrada rápida',
            icon: 'arrow-up-outline',
            keywords: ['ganho', 'salario', 'entrada', 'receita'],
        },
        {
            id: 'action:toggle-theme',
            kind: 'action',
            actionId: 'toggle-theme',
            title: 'Alternar tema (Escuro / Claro)',
            subtitle: scheme === 'light' ? 'Atualmente claro' : 'Atualmente escuro',
            icon: 'settings-outline',
            keywords: ['tema', 'escuro', 'claro', 'dark', 'light', 'aparencia'],
        },
        {
            id: 'action:new-goal',
            kind: 'action',
            actionId: 'new-goal',
            title: 'Nova meta',
            subtitle: 'Criar objetivo financeiro',
            icon: 'flag-outline',
            keywords: ['meta', 'objetivo', 'economia', 'reserva'],
        },
        {
            id: 'action:new-asset',
            kind: 'action',
            actionId: 'new-asset',
            title: 'Novo ativo',
            subtitle: 'Adicionar investimento na carteira',
            icon: 'trending-up-outline',
            keywords: ['investimento', 'ativo', 'acao', 'fii', 'renda fixa'],
        },
    ];
}

function matchesTextFields(nq, fields) {
    for (const field of fields) {
        if (normalizeSearchText(field).includes(nq))
            return true;
    }
    return false;
}

function compareTransactionsByRecency(a, b) {
    const dateDiff = String(b.date ?? '').localeCompare(String(a.date ?? ''));
    if (dateDiff !== 0)
        return dateDiff;
    return String(b.occurredAt ?? '').localeCompare(String(a.occurredAt ?? ''));
}

function scoreTransaction(tx, nq, categoryName) {
    const desc = normalizeSearchText(tx.description);
    if (desc.startsWith(nq))
        return 3;
    if (desc.includes(nq))
        return 2;

    const brl = formatBRL(tx.amountCents);
    const brlCompact = brl.replace(/\./g, '');
    const dateBr = tx.date ? formatDateBR(tx.date) : '';
    const haystacks = [categoryName, tx.account, tx.date, dateBr, brl, brlCompact];
    for (const item of haystacks) {
        if (normalizeSearchText(item).includes(nq))
            return 1;
    }
    return 0;
}

export function buildCommandSections({
    query = '',
    transactions = [],
    categoriesById = {},
    currentTab = 'inicio',
    currentScreen = null,
    scheme = 'dark',
} = {}) {
    const rawQuery = String(query ?? '');
    const nq = normalizeSearchText(rawQuery);
    const actions = createQuickActions(scheme);

    const matchedActions = nq
        ? actions.filter((item) => matchesTextFields(nq, [item.title, item.subtitle, ...item.keywords]))
        : actions;

    const navItemsWithActive = NAVIGATION_ITEMS.map((item) => ({
        ...item,
        isActive: currentScreen ? item.screen === currentScreen : item.tab === currentTab,
    }));

    const matchedNav = nq
        ? navItemsWithActive.filter((item) => matchesTextFields(nq, [item.title, ...item.keywords]))
        : navItemsWithActive;

    let txItems;
    let totalTransactionMatches;

    if (!nq) {
        const recent = [...transactions].sort(compareTransactionsByRecency).slice(0, MAX_RECENT_TRANSACTIONS);
        totalTransactionMatches = recent.length;
        txItems = recent.map((tx) => {
            const cat = categoriesById[tx.categoryId];
            return {
                id: `tx:${tx.id}`,
                kind: 'transaction',
                transaction: tx,
                title: tx.description || cat?.name || 'Lançamento',
                categoryName: cat?.name ?? 'Sem categoria',
                categoryColor: cat?.color ?? '#8FA0B3',
                dateFormatted: tx.date ? formatDateBR(tx.date) : '',
                amountFormatted: formatBRL(tx.amountCents),
            };
        });
    }
    else {
        const scored = [];
        for (const tx of transactions) {
            const cat = categoriesById[tx.categoryId];
            const categoryName = cat?.name ?? '';
            const score = scoreTransaction(tx, nq, categoryName);
            if (score > 0) {
                scored.push({ tx, cat, categoryName, score });
            }
        }
        scored.sort((a, b) => {
            if (b.score !== a.score)
                return b.score - a.score;
            return compareTransactionsByRecency(a.tx, b.tx);
        });
        totalTransactionMatches = scored.length;
        txItems = scored.slice(0, MAX_SEARCH_TRANSACTIONS).map(({ tx, cat, categoryName }) => ({
            id: `tx:${tx.id}`,
            kind: 'transaction',
            transaction: tx,
            title: tx.description || categoryName || 'Lançamento',
            categoryName: categoryName || 'Sem categoria',
            categoryColor: cat?.color ?? '#8FA0B3',
            dateFormatted: tx.date ? formatDateBR(tx.date) : '',
            amountFormatted: formatBRL(tx.amountCents),
        }));
        if (totalTransactionMatches > MAX_SEARCH_TRANSACTIONS) {
            txItems.push({
                id: 'tx:see-all',
                kind: 'see-all',
                title: `Ver todos os ${totalTransactionMatches} resultados no Extrato`,
                query: rawQuery.trim(),
                totalMatches: totalTransactionMatches,
                icon: 'search-outline',
            });
        }
    }

    const sections = [];
    if (matchedActions.length > 0) {
        sections.push({ id: 'actions', title: 'Ações rápidas', items: matchedActions });
    }
    if (matchedNav.length > 0) {
        sections.push({ id: 'navigation', title: 'Navegação', items: matchedNav });
    }
    if (txItems.length > 0) {
        sections.push({
            id: 'transactions',
            title: nq ? 'Lançamentos' : 'Lançamentos recentes',
            items: txItems,
        });
    }

    const flatItems = sections.flatMap((section) => section.items);

    return {
        sections,
        flatItems,
        totalTransactionMatches,
    };
}
