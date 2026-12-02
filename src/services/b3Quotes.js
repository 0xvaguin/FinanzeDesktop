const TICKERS_URL = 'https://brapi.dev/api/v2/tickers';
const REQUEST_TIMEOUT_MS = 12_000;
export class B3QuoteError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'B3QuoteError';
    }
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function messageForStatus(status) {
    if (status === 401 || status === 403) {
        return new B3QuoteError('provider', 'A fonte exige autenticação ou um plano compatível para este ativo.');
    }
    if (status === 429) {
        return new B3QuoteError('rate_limit', 'Limite de consultas atingido. Aguarde um pouco e tente novamente.');
    }
    return new B3QuoteError('provider', 'A fonte de cotações está indisponível no momento.');
}
async function requestTickers(query) {
    const normalized = query.trim();
    if (normalized.length < 2) {
        throw new B3QuoteError('invalid_query', 'Digite pelo menos 2 caracteres para buscar um ativo.');
    }
    const url = `${TICKERS_URL}?search=${encodeURIComponent(normalized)}&limit=20&sortBy=volume&sortOrder=desc`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response;
    try {
        response = await fetch(url, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
    }
    catch {
        if (controller.signal.aborted) {
            throw new B3QuoteError('timeout', 'A consulta demorou demais. Verifique a conexão e tente novamente.');
        }
        throw new B3QuoteError('network', 'Não foi possível conectar à fonte de cotações.');
    }
    finally {
        clearTimeout(timeout);
    }
    if (!response.ok)
        throw messageForStatus(response.status);
    let payload;
    try {
        payload = await response.json();
    }
    catch {
        throw new B3QuoteError('provider', 'A fonte retornou uma resposta inválida.');
    }
    if (!isRecord(payload) || !Array.isArray(payload.results)) {
        throw new B3QuoteError('provider', 'A fonte retornou uma resposta inválida.');
    }
    const requestedAt = typeof payload.requestedAt === 'string' && !Number.isNaN(Date.parse(payload.requestedAt))
        ? payload.requestedAt
        : new Date().toISOString();
    return { items: payload.results.filter(isRecord), requestedAt };
}
function mapTicker(item, requestedAt) {
    const quote = isRecord(item.quote) ? item.quote : null;
    const price = quote?.lastPrice;
    if (typeof item.symbol !== 'string' || !item.symbol.trim() ||
        typeof item.exchange !== 'string' || item.exchange.toUpperCase() !== 'B3' ||
        typeof item.currency !== 'string' || item.currency.toUpperCase() !== 'BRL' ||
        item.isActive !== true || typeof price !== 'number' || !Number.isFinite(price) || price <= 0)
        return null;
    const lastPriceCents = Math.round(price * 100);
    if (!Number.isSafeInteger(lastPriceCents))
        return null;
    const result = {
        symbol: item.symbol.trim().toUpperCase(),
        name: typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : typeof item.longName === 'string' && item.longName.trim() ? item.longName.trim() : item.symbol.trim(),
        assetType: typeof item.assetType === 'string' ? item.assetType.toLowerCase() : 'other',
        exchange: 'B3',
        currency: 'BRL',
        lastPriceCents,
        requestedAt,
    };
    if (typeof item.subType === 'string' && item.subType.trim())
        result.subType = item.subType.toLowerCase();
    if (typeof quote?.changePercent === 'number' && Number.isFinite(quote.changePercent))
        result.changePercent = quote.changePercent;
    return result;
}
/** Busca ativos B3 por ticker ou nome e retorna apenas resultados com preço em BRL. */
export async function searchB3Tickers(query) {
    const { items, requestedAt } = await requestTickers(query);
    return items.map((item) => mapTicker(item, requestedAt)).filter((item) => item !== null);
}
/** Busca um ticker e exige correspondência exata para não aplicar, por exemplo, PETR4F a PETR4. */
export async function fetchB3Quote(symbol) {
    const requested = symbol.trim().toUpperCase();
    if (requested.length < 2)
        throw new B3QuoteError('invalid_query', 'Informe um ticker válido da B3.');
    const matches = await searchB3Tickers(requested);
    const exact = matches.find((item) => item.symbol === requested);
    if (!exact)
        throw new B3QuoteError('not_found', `Não foi encontrada cotação válida para ${requested}.`);
    return exact;
}
