import { B3QuoteError, fetchB3Quote, searchB3Tickers } from '../src/services/b3Quotes';
function response(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    };
}
const apiTicker = (overrides = {}) => ({
    symbol: 'PETR4', name: 'Petrobras', assetType: 'stock', subType: 'stock', exchange: 'B3', currency: 'BRL',
    isActive: true, quote: { lastPrice: 56.35, changePercent: 0.63 }, ...overrides,
});
describe('cliente de cotações B3', () => {
    afterEach(() => jest.restoreAllMocks());
    test('busca por ticker/nome, aceita apenas ativos B3 BRL ativos com preço', async () => {
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(response(200, {
            requestedAt: '2026-10-13T19:14:49.788Z',
            results: [
                apiTicker(),
                apiTicker({ symbol: 'PETR4F' }),
                apiTicker({ symbol: 'US123', exchange: 'NYSE' }),
                apiTicker({ symbol: 'INATIVO', isActive: false }),
                apiTicker({ symbol: 'USD', currency: 'USD' }),
                apiTicker({ symbol: 'SEM-PRECO', quote: { lastPrice: null } }),
            ],
        }));
        const results = await searchB3Tickers('Petrobras');
        expect(String(fetchMock.mock.calls[0]?.[0])).toContain('search=Petrobras');
        expect(results).toHaveLength(2);
        expect(results[0]).toMatchObject({ symbol: 'PETR4', lastPriceCents: 5635, requestedAt: '2026-10-13T19:14:49.788Z' });
    });
    test('ticker de atualização precisa corresponder exatamente', async () => {
        jest.spyOn(global, 'fetch').mockResolvedValue(response(200, {
            requestedAt: '2026-10-13T19:14:49.788Z', results: [apiTicker({ symbol: 'PETR4F' })],
        }));
        await expect(fetchB3Quote('PETR4')).rejects.toMatchObject({ code: 'not_found' });
    });
    test('recusa pesquisa curta antes de acessar a rede', async () => {
        const fetchMock = jest.spyOn(global, 'fetch');
        await expect(searchB3Tickers('P')).rejects.toBeInstanceOf(B3QuoteError);
        expect(fetchMock).not.toHaveBeenCalled();
    });
    test('traduz limite 429 em mensagem acionável', async () => {
        jest.spyOn(global, 'fetch').mockResolvedValue(response(429, {}));
        await expect(searchB3Tickers('PETR4')).rejects.toMatchObject({ code: 'rate_limit' });
    });
});
