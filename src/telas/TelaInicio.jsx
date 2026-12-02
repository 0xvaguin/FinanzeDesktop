import React from 'react';
import { addDays, addMonths, formatDateBR, monthRange } from '../domain/dates';
import { goalProgress, savedCentsFor } from '../domain/goals';
import { formatBRL } from '../domain/money';
import {
    computeCashflowSeries,
    computeConsolidatedBalance,
    computeMonthDeltaPercent,
    computeMonthSummary,
} from '../domain/summary';
import { useApp } from '../state/AppProvider';
import { useCatalog } from '../ui/catalog';
import { AreaChart } from '../ui/Charts';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Fab,
    Icone,
    MonthSwitcher,
    ProgressBar,
    Screen,
    Txt,
} from '../ui/components';
import { DashboardSkeleton } from '../ui/ScreenSkeletons';
import { isSkeletonPreview } from '../ui/motion';
import { useRepoData } from '../ui/hooks';
import { radius, space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';

const formatarPercentual = (numero) => String(numero).replace('.', ',');

function formatarDeltaMes(delta) {
    if (delta === null)
        return 'Sem base no mês anterior';
    const sinal = delta > 0 ? '+' : '';
    return `${sinal}${formatarPercentual(delta)}% vs mês anterior`;
}

function CartaoKpi({ titulo, icone, corIcone, valor, corValor, hint, corHint, accessibilityLabel }) {
    const { p } = useTheme();
    return (
        <Card style={{ justifyContent: 'space-between', gap: space.sm }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                <Txt variant="label" numberOfLines={1}>
                    {titulo}
                </Txt>
                <span
                    aria-hidden="true"
                    style={{
                        width: 34,
                        height: 34,
                        borderRadius: radius.md,
                        backgroundColor: `color-mix(in srgb, ${corIcone} 14%, transparent)`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                    }}
                >
                    <Icone nome={icone} tamanho={18} cor={corIcone} />
                </span>
            </div>
            <Txt
                variant="big"
                color={corValor ?? p.text}
                accessibilityLabel={accessibilityLabel}
                style={{ fontSize: 24, lineHeight: 1.2 }}
            >
                {valor}
            </Txt>
            <Txt variant="muted" color={corHint ?? p.muted} style={{ fontSize: 12 }}>
                {hint}
            </Txt>
        </Card>
    );
}

function LinhaProgressoCategoria({ cor, nome, resumoTexto, badge, percentual, corBarra, ariaLabel }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: space.sm,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                        aria-hidden="true"
                        style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: cor,
                            flexShrink: 0,
                        }}
                    />
                    <Txt style={{ fontSize: 14 }} numberOfLines={1}>
                        {nome}
                    </Txt>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: space.xs, flexShrink: 0 }}>
                    {resumoTexto}
                    {badge}
                </div>
            </div>
            <ProgressBar
                value={percentual}
                max={100}
                color={corBarra}
                height={6}
                ariaLabel={ariaLabel}
            />
        </div>
    );
}

export function TelaInicio() {
    const { repo, month, setMonth, abrirTela } = useApp();
    const { p } = useTheme();
    const catalogo = useCatalog();

    const { data: dados, error: erro, reload: recarregar } = useRepoData(async () => {
        const [
            transacoesMes,
            todasTransacoes,
            orcamento,
            saldoInicial,
            metas,
            aportes,
        ] = await Promise.all([
            repo.listTransactions(month),
            repo.listAllTransactions(),
            repo.getBudget(month),
            repo.getOpeningBalance(),
            repo.listGoals(),
            repo.listGoalContributions(),
        ]);
        return {
            mes: month,
            transacoesMes,
            todasTransacoes,
            orcamento,
            saldoInicial,
            metas,
            aportes,
        };
    }, [month]);

    const novoLancamento = () => abrirTela('transaction');
    const mesDados = dados?.mes ?? month;

    const resumo = dados
        ? computeMonthSummary(dados.transacoesMes, dados.orcamento, catalogo.excludedCategoryIds)
        : null;
    const fimDoMes = addDays(monthRange(mesDados).endExclusive, -1);
    const saldoConsolidado = dados
        ? computeConsolidatedBalance(dados.todasTransacoes, dados.saldoInicial, fimDoMes)
        : null;

    const mesAnterior = addMonths(mesDados, -1);
    const faixaMesAnterior = monthRange(mesAnterior);
    const resumoMesAnterior = dados
        ? computeMonthSummary(
            dados.todasTransacoes.filter(
                (t) => t.date >= faixaMesAnterior.start && t.date < faixaMesAnterior.endExclusive,
            ),
            { totalCents: 0, byCategory: {} },
            catalogo.excludedCategoryIds,
        )
        : null;

    const deltaReceitas = resumo && resumoMesAnterior
        ? computeMonthDeltaPercent(resumo.incomeCents, resumoMesAnterior.incomeCents)
        : null;
    const deltaDespesas = resumo && resumoMesAnterior
        ? computeMonthDeltaPercent(resumo.expenseCents, resumoMesAnterior.expenseCents)
        : null;

    const serieFluxo = dados ? computeCashflowSeries(dados.todasTransacoes, mesDados, 6) : [];
    const todasMetasAtivas = dados ? dados.metas.filter((m) => !m.isArchived) : [];
    const metasAtivas = todasMetasAtivas.slice(0, 4);
    const lancamentosRecentes = dados
        ? [...dados.transacoesMes]
            .sort(
                (a, b) =>
                    (b.date ?? '').localeCompare(a.date ?? '') ||
                    (b.occurredAt ?? '').localeCompare(a.occurredAt ?? '') ||
                    (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
            )
            .slice(0, 6)
        : [];

    const semDadosAinda = Boolean(
        dados && dados.todasTransacoes.length === 0 && saldoConsolidado === null,
    );

    return (
        <Screen>
            <div
                style={{
                    padding: space.lg,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: space.lg,
                    paddingBottom: 96,
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: space.md,
                    }}
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                        <Txt variant="title">Visão geral</Txt>
                        <Txt variant="muted">Resumo financeiro do período</Txt>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: space.sm,
                        }}
                    >
                        <div
                            style={{
                                backgroundColor: p.surface,
                                border: `1px solid ${p.border}`,
                                borderRadius: radius.md,
                                padding: '2px 4px',
                                minWidth: 224,
                            }}
                        >
                            <MonthSwitcher month={month} onChange={setMonth} />
                        </div>
                        <Button
                            label="+ Novo lançamento"
                            onPress={novoLancamento}
                            style={{ whiteSpace: 'nowrap' }}
                        />
                    </div>
                </div>

                {(!dados && !erro) || isSkeletonPreview() ? (
                    <DashboardSkeleton />
                ) : erro ? (
                    <EmptyState
                        title="Não foi possível carregar"
                        message={erro}
                        action={<Button label="Tentar novamente" onPress={recarregar} />}
                    />
                ) : semDadosAinda ? (
                    <Card>
                        <EmptyState
                            title="Nenhum lançamento ainda"
                            message="Registre sua primeira receita ou despesa para acompanhar seus indicadores e gráficos aqui."
                            action={<Button label="Registrar lançamento" onPress={novoLancamento} />}
                        />
                    </Card>
                ) : resumo ? (
                    <>
                        <div className="finanze-kpi-grid">
                            <CartaoKpi
                                titulo="Saldo consolidado"
                                icone="wallet-outline"
                                corIcone={p.accent}
                                valor={saldoConsolidado === null ? '—' : formatBRL(saldoConsolidado)}
                                corValor={
                                    saldoConsolidado === null
                                        ? p.muted
                                        : saldoConsolidado < 0
                                            ? p.expense
                                            : p.text
                                }
                                hint={
                                    saldoConsolidado === null
                                        ? 'Defina o saldo inicial em Configurações'
                                        : `Até ${formatDateBR(fimDoMes)} · inclui datas futuras do mês`
                                }
                                accessibilityLabel={
                                    saldoConsolidado === null
                                        ? 'Saldo consolidado indisponível'
                                        : `Saldo consolidado ${formatBRL(saldoConsolidado)}`
                                }
                            />

                            <CartaoKpi
                                titulo="Resultado do mês"
                                icone="analytics-outline"
                                corIcone={resumo.balanceCents < 0 ? p.expense : p.accent}
                                valor={formatBRL(resumo.balanceCents)}
                                corValor={resumo.balanceCents < 0 ? p.expense : p.text}
                                hint={`${resumo.transactionCount} ${resumo.transactionCount === 1 ? 'lançamento' : 'lançamentos'} no mês`}
                                accessibilityLabel={`Resultado do mês ${formatBRL(resumo.balanceCents)}`}
                            />

                            <CartaoKpi
                                titulo="Receitas"
                                icone="arrow-up-outline"
                                corIcone={p.income}
                                valor={formatBRL(resumo.incomeCents)}
                                corValor={p.income}
                                hint={formatarDeltaMes(deltaReceitas)}
                                corHint={
                                    deltaReceitas === null || deltaReceitas === 0
                                        ? p.muted
                                        : deltaReceitas > 0
                                            ? p.income
                                            : p.expense
                                }
                                accessibilityLabel={`Receitas ${formatBRL(resumo.incomeCents)}`}
                            />

                            <CartaoKpi
                                titulo="Despesas"
                                icone="arrow-down-outline"
                                corIcone={p.expense}
                                valor={formatBRL(resumo.expenseCents)}
                                corValor={p.expense}
                                hint={formatarDeltaMes(deltaDespesas)}
                                corHint={
                                    deltaDespesas === null || deltaDespesas === 0
                                        ? p.muted
                                        : deltaDespesas > 0
                                            ? p.expense
                                            : p.income
                                }
                                accessibilityLabel={`Despesas ${formatBRL(resumo.expenseCents)}`}
                            />
                        </div>

                        <Card>
                            <div
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: space.sm,
                                }}
                            >
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    <Txt variant="heading">Fluxo de caixa</Txt>
                                    <Txt variant="muted">Receitas e despesas nos últimos 6 meses</Txt>
                                </div>
                                {serieFluxo.length > 0 && (
                                    <Badge
                                        label={`${serieFluxo[0].label} – ${serieFluxo[serieFluxo.length - 1].label}`}
                                        tone="neutral"
                                    />
                                )}
                            </div>
                            <AreaChart
                                data={serieFluxo}
                                xKey="label"
                                height={250}
                                label="Fluxo de caixa dos últimos 6 meses"
                                series={[
                                    { key: 'incomeCents', label: 'Receitas', color: p.accent, fillGradient: true },
                                    { key: 'expenseCents', label: 'Despesas', color: p.expense, dashed: true },
                                ]}
                            />
                        </Card>

                        <div className="finanze-two-col">
                            <Card style={{ gap: space.md }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        justifyContent: 'space-between',
                                        gap: space.sm,
                                    }}
                                >
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        <Txt variant="heading">Orçamento e metas</Txt>
                                        <Txt variant="muted">
                                            Orçamento de {mesDados.slice(5)}/{mesDados.slice(0, 4)} e metas ativas
                                        </Txt>
                                    </div>
                                    <Badge
                                        label={
                                            resumo.budgetStatus === 'over'
                                                ? 'Acima'
                                                : resumo.budgetStatus === 'within'
                                                    ? 'Dentro'
                                                    : 'Sem limite'
                                        }
                                        tone={
                                            resumo.budgetStatus === 'over'
                                                ? 'warn'
                                                : resumo.budgetStatus === 'within'
                                                    ? 'accent'
                                                    : 'neutral'
                                        }
                                    />
                                </div>

                                {resumo.budgetStatus === 'none' ? (
                                    <Txt variant="muted">Nenhum limite total definido para este mês.</Txt>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        <Txt variant="heading" style={{ fontVariantNumeric: 'tabular-nums' }}>
                                            {formatBRL(resumo.budgetUsedCents)} de {formatBRL(resumo.budgetCents)}
                                        </Txt>
                                        <ProgressBar
                                            value={resumo.budgetPercent ?? 0}
                                            max={100}
                                            color={resumo.budgetStatus === 'over' ? p.warn : p.accent}
                                            height={10}
                                            ariaLabel={`Orçamento mensal: ${formatarPercentual(resumo.budgetPercent ?? 0)} por cento utilizado`}
                                        />
                                        <Txt variant="muted" style={{ fontSize: 12 }}>
                                            {resumo.budgetStatus === 'over'
                                                ? `${formatBRL(resumo.budgetUsedCents - resumo.budgetCents)} acima do orçamento de referência (${formatarPercentual(resumo.budgetPercent ?? 0)}%).`
                                                : `${formatarPercentual(resumo.budgetPercent ?? 0)}% do orçamento de referência.`}{' '}
                                            Não conta categorias marcadas como fora do orçamento.
                                        </Txt>
                                    </div>
                                )}

                                {resumo.categoryLimits.length > 0 && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
                                        <Txt variant="label">Limites por categoria</Txt>
                                        {resumo.categoryLimits.map((limite) => {
                                            const corCategoria = catalogo.categoryColor(limite.categoryId);
                                            const nomeCategoria = catalogo.categoryName(limite.categoryId);
                                            return (
                                                <LinhaProgressoCategoria
                                                    key={limite.categoryId}
                                                    cor={corCategoria}
                                                    nome={nomeCategoria}
                                                    resumoTexto={
                                                        <Txt
                                                            color={limite.status === 'over' ? p.warn : p.text}
                                                            style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}
                                                        >
                                                            {formatBRL(limite.usedCents)} / {formatBRL(limite.limitCents)}
                                                        </Txt>
                                                    }
                                                    badge={
                                                        <Badge
                                                            label={
                                                                limite.status === 'over'
                                                                    ? 'Acima'
                                                                    : `${formatarPercentual(limite.percent)}%`
                                                            }
                                                            tone={limite.status === 'over' ? 'warn' : 'accent'}
                                                        />
                                                    }
                                                    percentual={limite.percent}
                                                    corBarra={limite.status === 'over' ? p.warn : corCategoria}
                                                    ariaLabel={`${nomeCategoria}: ${formatBRL(limite.usedCents)} de ${formatBRL(limite.limitCents)}, ${formatarPercentual(limite.percent)} por cento do limite`}
                                                />
                                            );
                                        })}
                                    </div>
                                )}

                                <div style={{ height: 1, backgroundColor: p.border }} />

                                <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: space.sm,
                                        }}
                                    >
                                        <Txt variant="label">Metas ativas</Txt>
                                        <Badge
                                            label={String(todasMetasAtivas.length)}
                                            tone={todasMetasAtivas.length > 0 ? 'secondary' : 'neutral'}
                                        />
                                    </div>

                                    {metasAtivas.length === 0 ? (
                                        <Txt variant="muted">Nenhuma meta ativa no momento.</Txt>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
                                            {metasAtivas.map((meta) => {
                                                const guardado = savedCentsFor(meta.id, dados.aportes);
                                                const progresso = goalProgress(meta, guardado);
                                                return (
                                                    <button
                                                        key={meta.id}
                                                        type="button"
                                                        className="finanze-interactive-row"
                                                        onClick={() => abrirTela('goal', { id: meta.id })}
                                                        aria-label={`${meta.name}, ${formatBRL(progresso.savedCents)} de ${formatBRL(meta.targetCents)}, ${formatarPercentual(progresso.percent)} por cento${progresso.isComplete ? ', meta atingida' : ''}`}
                                                        style={{
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: 6,
                                                            padding: space.sm,
                                                            borderRadius: radius.md,
                                                            border: `1px solid ${p.border}`,
                                                            backgroundColor: p.surface2,
                                                            color: p.text,
                                                            width: '100%',
                                                            textAlign: 'left',
                                                            cursor: 'pointer',
                                                            fontFamily: 'inherit',
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: space.sm,
                                                                width: '100%',
                                                            }}
                                                        >
                                                            <Txt style={{ fontWeight: 500, fontSize: 14 }} numberOfLines={1}>
                                                                {meta.name}
                                                            </Txt>
                                                            <Badge
                                                                label={
                                                                    progresso.isComplete
                                                                        ? 'Atingida'
                                                                        : `${formatarPercentual(progresso.percent)}%`
                                                                }
                                                                tone={progresso.isComplete ? 'accent' : 'secondary'}
                                                            />
                                                        </div>
                                                        <Txt variant="muted" style={{ fontSize: 12 }}>
                                                            {formatBRL(progresso.savedCents)} de {formatBRL(meta.targetCents)}
                                                            {meta.targetDate ? ` · até ${formatDateBR(meta.targetDate)}` : ''}
                                                        </Txt>
                                                        <ProgressBar
                                                            value={progresso.percent}
                                                            max={100}
                                                            color={progresso.isComplete ? p.income : p.accent}
                                                            trackColor={p.surface}
                                                            height={6}
                                                            ariaLabel={`${meta.name}: ${formatarPercentual(progresso.percent)} por cento`}
                                                        />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, marginTop: 'auto' }}>
                                    <Button
                                        label={
                                            resumo.budgetStatus === 'none' && resumo.categoryLimits.length === 0
                                                ? 'Definir orçamento'
                                                : 'Ajustar orçamento'
                                        }
                                        kind="secondary"
                                        onPress={() => abrirTela('budgets')}
                                    />
                                    <Button
                                        label="Nova meta"
                                        kind="secondary"
                                        onPress={() => abrirTela('goal')}
                                    />
                                </div>
                            </Card>

                            <Card style={{ gap: space.md }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        justifyContent: 'space-between',
                                        gap: space.sm,
                                    }}
                                >
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        <Txt variant="heading">Atividade recente e despesas</Txt>
                                        <Txt variant="muted">Últimos lançamentos e gastos por categoria</Txt>
                                    </div>
                                    <Badge
                                        label={`${resumo.transactionCount} no mês`}
                                        tone={resumo.transactionCount > 0 ? 'secondary' : 'neutral'}
                                    />
                                </div>

                                {lancamentosRecentes.length === 0 ? (
                                    <Txt variant="muted">Nenhum lançamento registrado neste mês.</Txt>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
                                        {lancamentosRecentes.map((t) => {
                                            const sinal = t.type === 'income' ? '+' : '-';
                                            return (
                                                <button
                                                    key={t.id}
                                                    type="button"
                                                    className="finanze-interactive-row"
                                                    onClick={() => abrirTela('transaction', { id: t.id })}
                                                    aria-label={`${t.description}, ${t.type === 'income' ? 'receita' : 'despesa'} de ${formatBRL(t.amountCents)}, editar lançamento`}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: space.sm,
                                                        padding: `${space.sm}px ${space.md}px`,
                                                        borderRadius: radius.md,
                                                        border: `1px solid ${p.border}`,
                                                        backgroundColor: p.surface2,
                                                        color: p.text,
                                                        width: '100%',
                                                        textAlign: 'left',
                                                        cursor: 'pointer',
                                                        fontFamily: 'inherit',
                                                    }}
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        style={{
                                                            width: 10,
                                                            height: 10,
                                                            borderRadius: 5,
                                                            backgroundColor: catalogo.categoryColor(t.categoryId, p.muted),
                                                            flexShrink: 0,
                                                        }}
                                                    />
                                                    <div
                                                        style={{
                                                            flex: 1,
                                                            minWidth: 0,
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: 2,
                                                        }}
                                                    >
                                                        <Txt style={{ fontWeight: 500, fontSize: 14 }} numberOfLines={1}>
                                                            {t.description}
                                                        </Txt>
                                                        <Txt variant="muted" style={{ fontSize: 12 }} numberOfLines={1}>
                                                            {catalogo.categoryName(t.categoryId)}
                                                            {t.account ? ` · ${t.account}` : ''} · {formatDateBR(t.date)}
                                                        </Txt>
                                                    </div>
                                                    <Txt
                                                        color={t.type === 'income' ? p.income : p.expense}
                                                        style={{
                                                            fontVariantNumeric: 'tabular-nums',
                                                            fontWeight: 400,
                                                            fontSize: 14,
                                                            flexShrink: 0,
                                                        }}
                                                    >
                                                        {sinal}
                                                        {formatBRL(t.amountCents)}
                                                    </Txt>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                <div style={{ height: 1, backgroundColor: p.border }} />

                                <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
                                    <Txt variant="label">Despesas por categoria</Txt>
                                    {resumo.expensesByCategory.length === 0 ? (
                                        <Txt variant="muted">Nenhuma despesa registrada neste mês.</Txt>
                                    ) : (
                                        resumo.expensesByCategory.map((item) => {
                                            const corCategoria = catalogo.categoryColor(item.categoryId);
                                            const nomeCategoria = catalogo.categoryName(item.categoryId);
                                            return (
                                                <LinhaProgressoCategoria
                                                    key={item.categoryId}
                                                    cor={corCategoria}
                                                    nome={nomeCategoria}
                                                    resumoTexto={
                                                        <Txt style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                                                            {formatBRL(item.totalCents)} · {formatarPercentual(item.percent)}%
                                                        </Txt>
                                                    }
                                                    percentual={item.percent}
                                                    corBarra={corCategoria}
                                                    ariaLabel={`${nomeCategoria}, ${formatBRL(item.totalCents)}, ${formatarPercentual(item.percent)} por cento das despesas`}
                                                />
                                            );
                                        })
                                    )}
                                </div>
                            </Card>
                        </div>
                    </>
                ) : null}
            </div>
            <Fab onPress={novoLancamento} />
        </Screen>
    );
}
