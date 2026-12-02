export function summarizePortfolio(investments) {
    let invested = 0;
    let market = 0;
    for (const i of investments) {
        invested += i.investedAmountCents;
        market += i.marketValueCents;
    }
    return {
        count: investments.length,
        totalInvestedCents: invested,
        totalMarketValueCents: market,
        gainCents: market - invested,
    };
}
export function investmentGainCents(i) {
    return i.marketValueCents - i.investedAmountCents;
}
/** Ordenacao: data e, em empate, ordem de criacao. */
const byRecency = (a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.createdAt.localeCompare(b.createdAt);
export function latestEntry(entries) {
    return [...entries].sort(byRecency).pop();
}
/**
 * Serie do patrimonio registrado: em cada data em que algum valor foi atualizado,
 * soma o ultimo valor conhecido de cada ativo (carrega o valor anterior adiante).
 * Ativos sem entrada ate a data nao contam. O formato e de "degraus" - so muda
 * quando a pessoa atualiza valores.
 */
export function buildPortfolioHistory(entries) {
    const sorted = [...entries].sort(byRecency);
    const dates = [...new Set(sorted.map((e) => e.recordedAt))];
    const latestByInvestment = new Map();
    const points = [];
    let cursor = 0;
    for (const date of dates) {
        while (cursor < sorted.length && sorted[cursor].recordedAt <= date) {
            const e = sorted[cursor];
            latestByInvestment.set(e.investmentId, e.marketValueCents);
            cursor++;
        }
        let total = 0;
        for (const v of latestByInvestment.values())
            total += v;
        points.push({ date, totalMarketValueCents: total });
    }
    return points;
}
