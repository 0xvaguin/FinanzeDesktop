import { COLOR_REGEX } from './categories.js';
import { isValidDateString, isValidMonth } from './dates.js';
import { MAX_QUANTITY_SCALE, computeInvestedCents, isValidCents } from './money.js';
import { INVESTMENT_TYPES, ACCOUNT_TYPES, } from './types.js';
export const DESCRIPTION_MAX = 80;
export const ACCOUNT_MAX = 40;
export const CATEGORY_NAME_MAX = 30;
export const INVESTMENT_NAME_MAX = 60;
export const TICKER_MAX = 12;
export const NOTE_MAX = 200;
export const GOAL_NAME_MAX = 60;
const collapse = (s) => s.trim().replace(/\s+/g, ' ');
/** Validadores mantidos exclusivamente para migração de backups legados. */
export function validateAccountName(name) {
    const value = typeof name === 'string' ? collapse(name) : '';
    if (!value)
        return { ok: false, message: 'Informe o nome da conta.' };
    if (value.length > ACCOUNT_MAX)
        return { ok: false, message: `Use até ${ACCOUNT_MAX} caracteres.` };
    return { ok: true, value };
}
export function isAccountType(value) {
    return ACCOUNT_TYPES.includes(value);
}
export function validateTransactionInput(input, catalog) {
    const errors = {};
    const type = input.type;
    if (type !== 'income' && type !== 'expense')
        errors.type = 'Escolha receita ou despesa.';
    if (!isValidCents(input.amountCents)) {
        errors.amount =
            typeof input.amountCents === 'number' && input.amountCents > 0
                ? 'O valor excede o limite de R$ 1.000.000.000,00.'
                : 'Informe um valor maior que zero.';
    }
    if (!isValidDateString(input.date))
        errors.date = 'Informe uma data válida.';
    if (typeof input.categoryId !== 'string' || input.categoryId === '') {
        errors.category = 'Escolha uma categoria.';
    }
    else if (catalog) {
        const cat = catalog.categories.find((c) => c.id === input.categoryId);
        if (!cat)
            errors.category = 'Categoria não encontrada.';
        else if ((type === 'income' || type === 'expense') && cat.type !== type)
            errors.category = 'Escolha uma categoria válida para este tipo.';
        else if (cat.isArchived && !catalog.allowArchived)
            errors.category = 'Esta categoria está arquivada.';
    }
    const account = typeof input.account === 'string' ? collapse(input.account) : '';
    if (account.length === 0)
        errors.account = 'Informe um rótulo para a conta.';
    else if (account.length > ACCOUNT_MAX)
        errors.account = `Use até ${ACCOUNT_MAX} caracteres.`;
    const description = typeof input.description === 'string' ? collapse(input.description) : '';
    if (description.length === 0)
        errors.description = 'Informe uma descrição.';
    else if (description.length > DESCRIPTION_MAX)
        errors.description = `Use até ${DESCRIPTION_MAX} caracteres.`;
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    return {
        ok: true,
        value: {
            type: type,
            amountCents: input.amountCents,
            date: input.date,
            categoryId: input.categoryId,
            account,
            description,
        },
    };
}
export function validateCategoryInput(input) {
    const errors = {};
    const name = typeof input.name === 'string' ? collapse(input.name) : '';
    if (name.length === 0)
        errors.name = 'Informe o nome da categoria.';
    else if (name.length > CATEGORY_NAME_MAX)
        errors.name = `Use até ${CATEGORY_NAME_MAX} caracteres.`;
    if (input.type !== 'income' && input.type !== 'expense')
        errors.type = 'Escolha receita ou despesa.';
    if (typeof input.color !== 'string' || !COLOR_REGEX.test(input.color))
        errors.color = 'Escolha uma cor.';
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    return {
        ok: true,
        value: { name, type: input.type, color: input.color, excludeFromBudget: input.excludeFromBudget === true },
    };
}
export function validateInvestmentInput(input) {
    const errors = {};
    const name = typeof input.name === 'string' ? collapse(input.name) : '';
    if (name.length === 0)
        errors.name = 'Informe o nome do ativo.';
    else if (name.length > INVESTMENT_NAME_MAX)
        errors.name = `Use até ${INVESTMENT_NAME_MAX} caracteres.`;
    if (!INVESTMENT_TYPES.includes(input.type))
        errors.type = 'Escolha o tipo do ativo.';
    let ticker;
    if (input.ticker !== undefined && input.ticker !== null && input.ticker !== '') {
        if (typeof input.ticker !== 'string')
            errors.ticker = 'Ticker inválido.';
        else {
            ticker = input.ticker.trim().toUpperCase();
            if (ticker.length > TICKER_MAX || !/^[A-Z0-9.\-]+$/.test(ticker))
                errors.ticker = 'Use letras e números (até 12 caracteres).';
        }
    }
    // Quantidade e preco medio: opcionais, mas sempre juntos. Quando presentes, o valor aplicado e calculado.
    const hasQty = input.quantityScaled !== undefined && input.quantityScaled !== null;
    const hasPrice = input.averagePriceCents !== undefined && input.averagePriceCents !== null;
    let quantityScaled;
    let quantityScale;
    let averagePriceCents;
    let invested = input.investedAmountCents;
    if (hasQty !== hasPrice) {
        errors[hasQty ? 'averagePrice' : 'quantity'] = 'Informe quantidade e preço médio juntos.';
    }
    else if (hasQty && hasPrice) {
        const q = input.quantityScaled;
        const sc = input.quantityScale;
        if (typeof q !== 'number' || !Number.isSafeInteger(q) || q <= 0)
            errors.quantity = 'Informe uma quantidade maior que zero.';
        else if (typeof sc !== 'number' || !Number.isInteger(sc) || sc < 0 || sc > MAX_QUANTITY_SCALE)
            errors.quantity = 'Quantidade com casas decimais demais.';
        if (!isValidCents(input.averagePriceCents))
            errors.averagePrice = 'Informe um preço médio maior que zero.';
        if (!errors.quantity && !errors.averagePrice) {
            const total = computeInvestedCents(q, sc, input.averagePriceCents);
            if (total === null || total <= 0)
                errors.quantity = 'Quantidade × preço médio fora do limite permitido.';
            else {
                quantityScaled = q;
                quantityScale = sc;
                averagePriceCents = input.averagePriceCents;
                invested = total;
            }
        }
    }
    if (!errors.quantity && !errors.averagePrice && !isValidCents(invested)) {
        errors.invested = 'Informe um valor aplicado maior que zero (até R$ 1.000.000.000,00).';
    }
    let marketValueCents;
    if (input.marketValueCents !== undefined && input.marketValueCents !== null) {
        if (!isValidCents(input.marketValueCents, { allowZero: true }))
            errors.marketValue = 'Informe um valor de mercado válido (zero ou mais).';
        else
            marketValueCents = input.marketValueCents;
    }
    if (!isValidDateString(input.purchaseDate))
        errors.purchaseDate = 'Informe uma data válida.';
    let note;
    if (input.note !== undefined && input.note !== null && input.note !== '') {
        if (typeof input.note !== 'string')
            errors.note = 'Observação inválida.';
        else {
            note = input.note.trim();
            if (note.length > NOTE_MAX)
                errors.note = `Use até ${NOTE_MAX} caracteres.`;
        }
    }
    const quoteStatuses = ['manual', 'unavailable', 'available'];
    const quoteStatus = input.quoteStatus === undefined ? 'manual' : input.quoteStatus;
    if (!quoteStatuses.includes(quoteStatus))
        errors.quoteStatus = 'Origem da cotação inválida.';
    let quoteRefresh;
    if (input.quoteRefresh !== undefined) {
        if (typeof input.quoteRefresh !== 'boolean')
            errors.quoteRefresh = 'Atualização de cotação inválida.';
        else
            quoteRefresh = input.quoteRefresh;
    }
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    const value = {
        name,
        type: input.type,
        investedAmountCents: invested,
        purchaseDate: input.purchaseDate,
        quoteStatus,
    };
    if (ticker)
        value.ticker = ticker;
    if (quantityScaled !== undefined) {
        value.quantityScaled = quantityScaled;
        value.quantityScale = quantityScale;
        value.averagePriceCents = averagePriceCents;
    }
    if (marketValueCents !== undefined)
        value.marketValueCents = marketValueCents;
    if (note)
        value.note = note;
    if (quoteRefresh !== undefined)
        value.quoteRefresh = quoteRefresh;
    return { ok: true, value };
}
const THEMES = ['dark', 'light', 'system'];
export function validateSettings(input) {
    if (!THEMES.includes(input.theme))
        return { ok: false, errors: { theme: 'Tema inválido.' } };
    return { ok: true, value: { theme: input.theme, currency: 'BRL' } };
}
export function validateBudgetAmounts(month, total, byCategory) {
    if (!isValidMonth(month))
        return { ok: false, message: 'Mês inválido.' };
    if (!isValidCents(total, { allowZero: true }))
        return { ok: false, message: 'Orçamento total inválido.' };
    for (const [id, v] of Object.entries(byCategory)) {
        if (!isValidCents(v, { allowZero: true }))
            return { ok: false, message: `Limite inválido para a categoria ${id}.` };
    }
    return { ok: true };
}
export function validateGoalInput(input) {
    const errors = {};
    const name = typeof input.name === 'string' ? collapse(input.name) : '';
    if (name.length === 0)
        errors.name = 'Informe o nome da meta.';
    else if (name.length > GOAL_NAME_MAX)
        errors.name = `Use até ${GOAL_NAME_MAX} caracteres.`;
    if (!isValidCents(input.targetCents))
        errors.target = 'Informe um valor maior que zero.';
    let targetDate;
    if (input.targetDate !== undefined && input.targetDate !== null && input.targetDate !== '') {
        if (!isValidDateString(input.targetDate))
            errors.targetDate = 'Informe uma data válida.';
        else
            targetDate = input.targetDate;
    }
    let note;
    if (input.note !== undefined && input.note !== null && input.note !== '') {
        if (typeof input.note !== 'string')
            errors.note = 'Observação inválida.';
        else {
            note = input.note.trim();
            if (note.length > NOTE_MAX)
                errors.note = `Use até ${NOTE_MAX} caracteres.`;
        }
    }
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    const value = { name, targetCents: input.targetCents };
    if (targetDate)
        value.targetDate = targetDate;
    if (note)
        value.note = note;
    return { ok: true, value };
}
export function validateGoalContributionInput(input) {
    const errors = {};
    const amount = input.amountCents;
    if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 100_000_000_000) {
        errors.amount = 'Informe um valor diferente de zero (até R$ 1.000.000.000,00).';
    }
    if (!isValidDateString(input.date))
        errors.date = 'Informe uma data válida.';
    let note;
    if (input.note !== undefined && input.note !== null && input.note !== '') {
        if (typeof input.note !== 'string')
            errors.note = 'Observação inválida.';
        else {
            note = input.note.trim();
            if (note.length > NOTE_MAX)
                errors.note = `Use até ${NOTE_MAX} caracteres.`;
        }
    }
    if (Object.keys(errors).length > 0)
        return { ok: false, errors };
    const value = { amountCents: amount, date: input.date };
    if (note)
        value.note = note;
    return { ok: true, value };
}
