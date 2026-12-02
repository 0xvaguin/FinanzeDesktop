/** Teto financeiro: R$ 1.000.000.000,00 em centavos. */
export const MAX_CENTS = 100_000_000_000;
export function isValidCents(value, opts = {}) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value))
        return false;
    if (value < 0 || value > MAX_CENTS)
        return false;
    if (value === 0 && !opts.allowZero)
        return false;
    return true;
}
/** Centavos assinados para patrimônio/saldo consolidado; limites iguais aos lançamentos. */
export function isValidSignedCents(value) {
    return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= MAX_CENTS;
}
/**
 * Interpreta um valor digitado em pt-BR e devolve centavos inteiros, sem usar
 * ponto flutuante. Retorna null quando o texto e invalido.
 *  "1.234,56" -> 123456 | "1234,5" -> 123450 | "1.234" -> 123400 | "12.50" -> 1250
 *  "R$ 10" -> 1000 | "-5" -> null | "1,234" -> null (3 casas decimais)
 */
export function parseBRL(input) {
    if (typeof input !== 'string')
        return null;
    let text = input.replace(/R\$/gi, '').replace(/\s+/g, '');
    if (text === '')
        return null;
    let intPart;
    let decPart = '';
    if (text.includes(',')) {
        const pieces = text.split(',');
        if (pieces.length !== 2)
            return null;
        const left = pieces[0];
        const right = pieces[1];
        if (!/^\d{1,2}$/.test(right))
            return null;
        if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(left))
            return null;
        intPart = left.replace(/\./g, '');
        decPart = right;
    }
    else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
        intPart = text.replace(/\./g, '');
    }
    else if (/^\d+\.\d{1,2}$/.test(text)) {
        const [l, r] = text.split('.');
        intPart = l;
        decPart = r;
    }
    else if (/^\d+$/.test(text)) {
        intPart = text;
    }
    else {
        return null;
    }
    decPart = decPart.padEnd(2, '0');
    const digits = (intPart + decPart).replace(/^0+(?=\d)/, '');
    if (digits.length > 15)
        return null;
    const cents = Number(digits);
    return Number.isSafeInteger(cents) ? cents : null;
}
/** Formata centavos como "R$ 1.234,56" (deterministico, sem depender de ICU). */
export function formatBRL(cents) {
    const negative = cents < 0;
    const abs = Math.abs(Math.trunc(cents));
    const reais = Math.floor(abs / 100);
    const rest = String(abs % 100).padStart(2, '0');
    const grouped = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${negative ? '-' : ''}R$ ${grouped},${rest}`;
}
/** "1234,56" (sem simbolo nem separador de milhar) - usado no CSV. */
export function formatDecimalBR(cents) {
    const abs = Math.abs(Math.trunc(cents));
    const text = `${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
    return cents < 0 ? `-${text}` : text;
}
/** Percentual digitado em pt-BR: "12", "12,5", "12.5" -> numero; invalido -> null. */
export function parsePercentBR(input) {
    const t = input.replace('%', '').replace(/\s+/g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,4})?$/.test(t))
        return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
}
export const MAX_QUANTITY_SCALE = 8;
const MAX_QUANTITY_SCALED = 1_000_000_000_000_000; // 1e15 (< MAX_SAFE_INTEGER)
/** "10,5" -> {scaled:105, scale:1}; "1.000" -> {scaled:1000, scale:0}; ate 8 casas. Invalido -> null. */
export function parseQuantity(input) {
    const t = input.replace(/\s+/g, '');
    if (t === '')
        return null;
    let intPart;
    let dec = '';
    if (t.includes(',')) {
        const parts = t.split(',');
        if (parts.length !== 2)
            return null;
        const left = parts[0];
        dec = parts[1];
        if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(left) || !/^\d{1,8}$/.test(dec))
            return null;
        intPart = left.replace(/\./g, '');
    }
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
        intPart = t.replace(/\./g, '');
    }
    else if (/^\d+\.\d{1,8}$/.test(t)) {
        [intPart, dec] = t.split('.');
    }
    else if (/^\d+$/.test(t)) {
        intPart = t;
    }
    else
        return null;
    const digits = (intPart + dec).replace(/^0+(?=\d)/, '');
    if (digits.length > 16)
        return null;
    const scaled = Number(digits);
    if (!Number.isSafeInteger(scaled) || scaled > MAX_QUANTITY_SCALED)
        return null;
    return { scaled, scale: dec.length };
}
/** 105/1 -> "10,5"; sem zeros a direita desnecessarios. */
export function formatQuantity(scaled, scale) {
    if (scale === 0)
        return String(scaled).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const s = String(scaled).padStart(scale + 1, '0');
    const int = s.slice(0, -scale).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const dec = s.slice(-scale).replace(/0+$/, '');
    return dec ? `${int},${dec}` : int;
}
/** quantidade x preco medio, em centavos, arredondado (half up) e sem float. null se estourar o teto. */
export function computeInvestedCents(quantityScaled, quantityScale, averagePriceCents) {
    const den = 10n ** BigInt(quantityScale);
    const num = BigInt(quantityScaled) * BigInt(averagePriceCents);
    const cents = (num * 2n + den) / (den * 2n);
    if (cents > BigInt(MAX_CENTS))
        return null;
    return Number(cents);
}
