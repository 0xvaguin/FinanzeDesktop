import { describe, expect, it } from 'vitest';
import { buildCommandSections, normalizeSearchText } from '../src/ui/commandSearch';

const CATEGORIES = {
    alimentacao: { id: 'alimentacao', name: 'Alimentação', color: '#F59E0B' },
    salario: { id: 'salario', name: 'Salário', color: '#4ADE9A' },
    transporte: { id: 'transporte', name: 'Transporte', color: '#38BDF8' },
};

function makeTx(id, overrides = {}) {
    return {
        id,
        type: 'expense',
        amountCents: 1500,
        date: '2026-11-10',
        occurredAt: '2026-11-10T12:00:00.000Z',
        categoryId: 'alimentacao',
        account: 'Nubank',
        description: `Compra ${id}`,
        ...overrides,
    };
}

describe('commandSearch', () => {
    it('normaliza acentos e maiúsculas/minúsculas', () => {
        expect(normalizeSearchText('  Alimentação Rápida  ')).toBe('alimentacao rapida');
        expect(normalizeSearchText('ORÇAMENTO')).toBe('orcamento');
    });

    it('com query vazia exibe ações rápidas, navegação (marcando tela ativa) e até 4 lançamentos recentes', () => {
        const txs = [
            makeTx('1', { date: '2026-11-01' }),
            makeTx('2', { date: '2026-11-05' }),
            makeTx('3', { date: '2026-11-03' }),
            makeTx('4', { date: '2026-11-09' }),
            makeTx('5', { date: '2026-11-12' }),
            makeTx('6', { date: '2026-11-08' }),
        ];

        const { sections } = buildCommandSections({
            query: '',
            transactions: txs,
            categoriesById: CATEGORIES,
            currentTab: 'extrato',
        });

        expect(sections.map((s) => s.id)).toEqual(['actions', 'navigation', 'transactions']);

        const navSection = sections.find((s) => s.id === 'navigation');
        const activeNav = navSection.items.find((item) => item.isActive);
        expect(activeNav?.tab).toBe('extrato');

        const txSection = sections.find((s) => s.id === 'transactions');
        expect(txSection.items).toHaveLength(4);
        expect(txSection.items.map((item) => item.transaction.id)).toEqual(['5', '4', '6', '2']);
    });

    it('busca sem acentos por descrição, categoria, conta e valor BRL', () => {
        const txs = [
            makeTx('1', { description: 'Pão na chapa', categoryId: 'alimentacao', account: 'Itaú', amountCents: 1250, date: '2026-11-15' }),
            makeTx('2', { description: 'Uber centro', categoryId: 'transporte', account: 'Carteira', amountCents: 3490, date: '2026-11-16' }),
            makeTx('3', { description: 'Salário mensal', type: 'income', categoryId: 'salario', account: 'Bradesco', amountCents: 540000, date: '2026-11-05' }),
        ];

        const porDescricaoSemAcento = buildCommandSections({
            query: 'pao',
            transactions: txs,
            categoriesById: CATEGORIES,
        });
        expect(porDescricaoSemAcento.sections.find((s) => s.id === 'transactions')?.items.map((i) => i.transaction.id)).toEqual(['1']);

        const porCategoriaSemAcento = buildCommandSections({
            query: 'alimentacao',
            transactions: txs,
            categoriesById: CATEGORIES,
        });
        expect(porCategoriaSemAcento.sections.find((s) => s.id === 'transactions')?.items.map((i) => i.transaction.id)).toEqual(['1']);

        const porContaSemAcento = buildCommandSections({
            query: 'itau',
            transactions: txs,
            categoriesById: CATEGORIES,
        });
        expect(porContaSemAcento.sections.find((s) => s.id === 'transactions')?.items.map((i) => i.transaction.id)).toEqual(['1']);

        const porValorBRL = buildCommandSections({
            query: '5.400,00',
            transactions: txs,
            categoriesById: CATEGORIES,
        });
        expect(porValorBRL.sections.find((s) => s.id === 'transactions')?.items.map((i) => i.transaction.id)).toEqual(['3']);
        expect(porValorBRL.sections.find((s) => s.id === 'transactions')?.items[0].amountFormatted).toBe('R$ 5.400,00');

        const porValorSemPonto = buildCommandSections({
            query: '5400,00',
            transactions: txs,
            categoriesById: CATEGORIES,
        });
        expect(porValorSemPonto.sections.find((s) => s.id === 'transactions')?.items.map((i) => i.transaction.id)).toEqual(['3']);
    });

    it('ordena por relevância (início da descrição > contém > categoria/conta/valor) e data mais recente', () => {
        const txs = [
            makeTx('cat', { description: 'Restaurante', categoryId: 'transporte', date: '2026-11-25' }),
            makeTx('contains', { description: 'Corrida de uber', categoryId: 'transporte', date: '2026-11-26' }),
            makeTx('starts-old', { description: 'Uber mercado', categoryId: 'transporte', date: '2026-11-10' }),
            makeTx('starts-new', { description: 'Uber trabalho', categoryId: 'transporte', date: '2026-11-20' }),
        ];

        const { sections } = buildCommandSections({
            query: 'uber',
            transactions: txs,
            categoriesById: CATEGORIES,
        });

        const txItems = sections.find((s) => s.id === 'transactions')?.items ?? [];
        expect(txItems.map((i) => i.transaction.id)).toEqual(['starts-new', 'starts-old', 'contains']);
    });

    it('limita a 8 lançamentos e adiciona "Ver todos os N resultados no Extrato" quando houver mais', () => {
        const txs = Array.from({ length: 12 }, (_, idx) =>
            makeTx(`cafe-${idx + 1}`, {
                description: `Café ${idx + 1}`,
                date: `2026-11-${String(idx + 1).padStart(2, '0')}`,
            }),
        );

        const { sections, totalTransactionMatches } = buildCommandSections({
            query: 'cafe',
            transactions: txs,
            categoriesById: CATEGORIES,
        });

        expect(totalTransactionMatches).toBe(12);
        const txSection = sections.find((s) => s.id === 'transactions');
        expect(txSection.items).toHaveLength(9); // 8 lançamentos + 1 linha "Ver todos"
        expect(txSection.items.slice(0, 8).every((item) => item.kind === 'transaction')).toBe(true);
        expect(txSection.items[8]).toMatchObject({
            kind: 'see-all',
            title: 'Ver todos os 12 resultados no Extrato',
            query: 'cafe',
            totalMatches: 12,
        });
    });

    it('omite seções vazias quando nenhum item corresponde', () => {
        const { sections, flatItems } = buildCommandSections({
            query: 'zzzz-inexistente-999',
            transactions: [makeTx('1')],
            categoriesById: CATEGORIES,
        });

        expect(sections).toEqual([]);
        expect(flatItems).toEqual([]);
    });
});
