/**
 * Datas do app sao SEMPRE datas de calendario locais (YYYY-MM-DD).
 * Nunca usar Date#toISOString() para "hoje": converte para UTC e, no Brasil
 * (UTC-3), depois das 21h o "hoje" viraria o dia seguinte.
 */
const pad = (n, size = 2) => String(n).padStart(size, '0');
export function toLocalDateString(date) {
    return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function todayLocal(now = new Date()) {
    return toLocalDateString(now);
}
export function isValidDateString(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1)
        return false;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return day <= daysInMonth;
}
export function isValidMonth(value) {
    return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
export function monthOf(date) {
    return date.slice(0, 7);
}
export function currentMonth(now = new Date()) {
    return monthOf(todayLocal(now));
}
export function addMonths(month, delta) {
    const year = Number(month.slice(0, 4));
    const m = Number(month.slice(5, 7)) - 1 + delta;
    const y = year + Math.floor(m / 12);
    const mm = ((m % 12) + 12) % 12;
    return `${pad(y, 4)}-${pad(mm + 1)}`;
}
/** Intervalo semiaberto [start, endExclusive) em strings YYYY-MM-DD. */
export function monthRange(month) {
    return { start: `${month}-01`, endExclusive: `${addMonths(month, 1)}-01` };
}
export function isFutureDate(date, today) {
    return date > today;
}
const MONTH_NAMES = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
export function formatMonthLabel(month) {
    const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month;
    return `${name} de ${month.slice(0, 4)}`;
}
/** "29/09/2026" */
export function formatDateBR(date) {
    return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}
/** Leva o dia de `date` para `month` (YYYY-MM), limitando ao ultimo dia do mes (31 -> 28/30). */
export function clampDayToMonth(date, month) {
    const day = Number(date.slice(8, 10));
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}
/** Mascara de digitacao "ddmmaaaa" -> "dd/mm/aaaa" (aceita colar com barras). */
export function maskDateBR(input) {
    const d = input.replace(/\D/g, '').slice(0, 8);
    if (d.length <= 2)
        return d;
    if (d.length <= 4)
        return `${d.slice(0, 2)}/${d.slice(2)}`;
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}
/** "29/09/2026" -> "2026-09-29"; null se incompleta ou impossivel. */
export function parseDateBR(text) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
    if (!m)
        return null;
    const iso = `${m[3]}-${m[2]}-${m[1]}`;
    return isValidDateString(iso) ? iso : null;
}
/** Soma dias a uma data de calendario (usa UTC so como calculadora, sem fuso). */
export function addDays(date, delta) {
    const t = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + delta);
    const d = new Date(t);
    return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
/**
 * Instante (UTC, ISO) de um lancamento na `date` local, com a hora local de `now`.
 * A `date` local continua sendo a fonte para agrupar por dia/mes; o instante serve para
 * ordenar dentro do dia. Ex.: 01/09 as 22h30 (-03:00) = 2026-09-02T01:30:00Z, mas date = 2026-09-01.
 */
export function occurredAtFor(date, now = new Date()) {
    return new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), now.getHours(), now.getMinutes(), now.getSeconds(), 0).toISOString();
}
/** Meio-dia local da data (usado ao converter dados antigos, que nao tinham hora). */
export function noonLocalIso(date) {
    return new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), 12, 0, 0, 0).toISOString();
}
