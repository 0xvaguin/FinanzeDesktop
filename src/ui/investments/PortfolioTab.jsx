import React, { useState } from 'react';
import { m } from 'motion/react';
import { APPLE_SPRING, isSkeletonPreview } from '../motion';
import { PortfolioSkeleton } from '../ScreenSkeletons';
import { INVESTMENT_TYPE_LABELS } from '../../domain/types';
import { formatDateBR } from '../../domain/dates';
import { formatBRL, formatQuantity } from '../../domain/money';
import { buildPortfolioHistory, investmentGainCents, summarizePortfolio } from '../../domain/portfolio';
import { useApp } from '../../state/AppProvider';
import { Badge, Button, Card, EmptyState, Fab, Icone, Txt } from '../components';
import { AreaChart } from '../Charts';
import { useRepoData } from '../hooks';
import { MIN_TOUCH, radius, space } from '../theme';
import { useTheme } from '../ThemeProvider';

export function PortfolioTab() {
    const { repo, abrirTela } = useApp();
    const { p } = useTheme();
    const { data: dados, error: erro, reload: recarregar } = useRepoData(async () => ({
        investimentos: await repo.listInvestments(),
        historicoValores: await repo.listInvestmentValueEntries(),
    }), []);
    const adicionarNovo = () => abrirTela('investment');
    const [mostrarArquivados, setMostrarArquivados] = useState(false);

    const todosAtivos = dados?.investimentos ?? [];
    const ativosAtivos = todosAtivos.filter((i) => !i.isArchived);
    const listaArquivados = todosAtivos.filter((i) => i.isArchived);
    const idsAtivos = new Set(ativosAtivos.map((i) => i.id));
    const resumo = summarizePortfolio(ativosAtivos);
    const historico = buildPortfolioHistory((dados?.historicoValores ?? []).filter((entrada) => idsAtivos.has(entrada.investmentId)));
    const corRendimento = resumo.gainCents < 0 ? p.expense : p.income;
    const retornoPercentual = resumo.totalInvestedCents > 0
        ? Math.round((resumo.gainCents * 1000) / resumo.totalInvestedCents) / 10
        : null;

    const dadosGrafico = historico.map((h) => ({
        date: h.date,
        label: formatDateBR(h.date),
        totalMarketValueCents: h.totalMarketValueCents,
    }));

    const kpis = [
        {
            id: 'patrimonio',
            rotulo: 'Patrimônio registrado',
            valor: formatBRL(resumo.totalMarketValueCents),
            icone: 'wallet-outline',
            corIcone: p.accent,
            corValor: p.text,
            detalhe: 'Valor atual na carteira',
        },
        {
            id: 'aplicado',
            rotulo: 'Aplicado',
            valor: formatBRL(resumo.totalInvestedCents),
            icone: 'analytics-outline',
            corIcone: p.muted,
            corValor: p.text,
            detalhe: 'Total investido nos ativos',
        },
        {
            id: 'rendimento',
            rotulo: 'Rendimento',
            valor: `${resumo.gainCents > 0 ? '+' : ''}${formatBRL(resumo.gainCents)}`,
            icone: resumo.gainCents < 0 ? 'arrow-down-outline' : 'arrow-up-outline',
            corIcone: corRendimento,
            corValor: corRendimento,
            detalhe: retornoPercentual !== null
                ? `${retornoPercentual > 0 ? '+' : ''}${String(retornoPercentual).replace('.', ',')}% sobre o aplicado`
                : 'Sem base de valor aplicado',
        },
        {
            id: 'ativos',
            rotulo: 'Ativos ativos',
            valor: String(resumo.count),
            icone: 'trending-up-outline',
            corIcone: p.accent,
            corValor: p.text,
            detalhe: listaArquivados.length > 0
                ? `${listaArquivados.length} ${listaArquivados.length === 1 ? 'arquivado' : 'arquivados'}`
                : 'Nenhum arquivado',
        },
    ];

    const renderizarCartaoAtivo = (ativo) => {
        const ganho = investmentGainCents(ativo);
        const corGanho = ganho < 0 ? p.expense : ganho > 0 ? p.income : p.muted;
        const temQuantidade = ativo.quantityScaled != null && ativo.averagePriceCents != null;
        return (<m.button key={ativo.id} type="button" transition={APPLE_SPRING} whileTap={{ scale: 0.985 }} className="finanze-interactive-row finanze-contain" aria-label={`${ativo.name}, ${INVESTMENT_TYPE_LABELS[ativo.type]}, valor ${ativo.quoteStatus === 'available' ? 'atualizado por cotação da B3' : 'informado manualmente'} ${formatBRL(ativo.marketValueCents)} em ${formatDateBR(ativo.marketValueUpdatedAt)}. Abrir`} onClick={() => abrirTela('investment', { id: ativo.id })} style={{
                minHeight: MIN_TOUCH + 20,
                padding: space.lg,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: space.sm,
                borderRadius: radius.lg,
                border: `1px solid ${p.border}`,
                backgroundColor: p.surface,
                color: p.text,
                opacity: ativo.isArchived ? 0.72 : 1,
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                fontFamily: 'inherit',
            }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.sm }}>
          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Txt variant="heading" numberOfLines={1}>
              {ativo.name}
              {ativo.ticker ? ` · ${ativo.ticker}` : ''}
            </Txt>
            <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={INVESTMENT_TYPE_LABELS[ativo.type]} tone="secondary"/>
              <Badge label={ativo.quoteStatus === 'available' ? 'cotação B3' : 'manual'} tone={ativo.quoteStatus === 'available' ? 'accent' : 'neutral'}/>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
            <Txt variant="heading" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatBRL(ativo.marketValueCents)}
            </Txt>
            <Txt variant="muted" color={corGanho} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
              {ganho > 0 ? '+' : ''}
              {formatBRL(ganho)}
            </Txt>
          </div>
        </div>
        <div style={{
                paddingTop: space.xs,
                borderTop: `1px solid ${p.border}`,
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: space.xs,
            }}>
          <Txt variant="muted" style={{ fontSize: 12 }}>
            {temQuantidade
                ? `${formatQuantity(ativo.quantityScaled, ativo.quantityScale ?? 0)} × ${formatBRL(ativo.averagePriceCents)} · `
                : ''}
            registrado em {formatDateBR(ativo.marketValueUpdatedAt)}
          </Txt>
          <Txt variant="muted" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
            Aplicado: {formatBRL(ativo.investedAmountCents)}
          </Txt>
        </div>
      </m.button>);
    };

    return (<>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
            paddingBottom: 96,
        }}>
        {(!dados && !erro) || isSkeletonPreview() ? (<PortfolioSkeleton />) : erro ? (<EmptyState title="Não foi possível carregar" message={erro} action={<Button label="Tentar novamente" onPress={recarregar}/>}/>) : dados && todosAtivos.length === 0 ? (<EmptyState title="Nenhum ativo cadastrado" message="Cadastre seus ativos para acompanhar os valores que informa ou consulta manualmente." action={<Button label="Cadastrar ativo" onPress={adicionarNovo}/>}/>) : dados ? (<>
            <div className="finanze-kpi-grid">
              {kpis.map((kpi) => (<Card key={kpi.id} style={{ justifyContent: 'space-between', gap: space.sm }}>
                  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                    <Txt variant="label">{kpi.rotulo}</Txt>
                    <Icone nome={kpi.icone} tamanho={18} cor={kpi.corIcone}/>
                  </div>
                  <Txt variant="big" color={kpi.corValor} style={{ fontSize: 26 }}>
                    {kpi.valor}
                  </Txt>
                  <Txt variant="muted" style={{ fontSize: 12 }}>
                    {kpi.detalhe}
                  </Txt>
                </Card>))}
            </div>

            <Txt variant="muted">
              Valores manuais ou preenchidos com cotação resumida B3 via brapi.dev; podem sofrer atraso.
            </Txt>

            <Card>
              <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm }}>
                <Txt variant="label">Evolução do patrimônio registrado</Txt>
                {historico.length >= 2 && (<Txt variant="muted" style={{ fontSize: 12 }}>
                    {formatDateBR(historico[0].date)} — {formatDateBR(historico[historico.length - 1].date)}
                  </Txt>)}
              </div>
              {historico.length >= 2 ? (<>
                  <AreaChart data={dadosGrafico} xKey="label" series={[
                        {
                            key: 'totalMarketValueCents',
                            label: 'Patrimônio registrado',
                            color: p.accent,
                            fillGradient: true,
                        },
                    ]} label={`Evolução do patrimônio registrado, de ${formatBRL(historico[0].totalMarketValueCents)} em ${formatDateBR(historico[0].date)} até ${formatBRL(resumo.totalMarketValueCents)}`}/>
                  <Txt variant="muted">O gráfico só muda nos dias em que você atualiza os valores.</Txt>
                </>) : (<Txt variant="muted">
                  Atualize o valor de mercado dos ativos ao longo do tempo para ver a evolução aqui.
                </Txt>)}
            </Card>

            <div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
              <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                <Txt variant="label">Ativos na carteira</Txt>
                <Txt variant="muted" style={{ fontSize: 12 }}>
                  {ativosAtivos.length} {ativosAtivos.length === 1 ? 'ativo' : 'ativos'}
                </Txt>
              </div>
              {ativosAtivos.length === 0 ? (<Card>
                  <Txt variant="muted">Todos os ativos estão arquivados.</Txt>
                </Card>) : (<div className="finanze-list-grid">
                  {ativosAtivos.map(renderizarCartaoAtivo)}
                </div>)}
            </div>

            {listaArquivados.length > 0 && (<div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
                <Button label={mostrarArquivados ? 'Ocultar arquivados' : `Ver arquivados (${listaArquivados.length})`} kind="secondary" onPress={() => setMostrarArquivados((v) => !v)} style={{ alignSelf: 'flex-start' }}/>
                {mostrarArquivados && (<div className="finanze-list-grid">
                    {listaArquivados.map(renderizarCartaoAtivo)}
                  </div>)}
              </div>)}
          </>) : null}
      </div>
      <Fab onPress={adicionarNovo} label="Novo ativo"/>
    </>);
}
