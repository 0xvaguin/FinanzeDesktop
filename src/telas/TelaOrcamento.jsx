import React, { useEffect, useMemo, useState } from 'react';
import { formatMonthLabel } from '../domain/dates';
import { formatBRL } from '../domain/money';
import { useApp } from '../state/AppProvider';
import { useCatalog } from '../ui/catalog';
import { Button, Card, Chip, MonthSwitcher, MoneyInput, Screen, Txt } from '../ui/components';
import { OrcamentoSkeleton } from '../ui/ScreenSkeletons';
import { isSkeletonPreview } from '../ui/motion';
import { space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
const SLIDER_BASE_MAX_CENTAVOS = 250_000; // R$ 2.500
const SLIDER_PASSO_CENTAVOS = 1_000; // R$ 10 por passo
const SLIDER_TETO_CENTAVOS = 250_000_000; // R$ 2.500.000
function calcularMaximoSliderInicial(centavos) {
    const valor = Math.max(0, Math.min(centavos, SLIDER_TETO_CENTAVOS));
    if (valor < SLIDER_BASE_MAX_CENTAVOS)
        return SLIDER_BASE_MAX_CENTAVOS;
    const faixa = Math.floor(valor / SLIDER_BASE_MAX_CENTAVOS) + 1;
    return Math.min(SLIDER_TETO_CENTAVOS, faixa * SLIDER_BASE_MAX_CENTAVOS);
}
export function TelaOrcamento() {
    const { repo, month, setMonth, bump, notify, fecharTela } = useApp();
    const { p } = useTheme();
    const catalogo = useCatalog();
    const [escopo, setEscopo] = useState('default');
    const [limites, setLimites] = useState({});
    const [alcanceSliders, setAlcanceSliders] = useState({});
    const [temAjusteMensal, setTemAjusteMensal] = useState(false);
    const chaveCarregamento = `${escopo}:${month}`;
    const [chavePronta, setChavePronta] = useState(null);
    const pronto = chavePronta === chaveCarregamento;
    const [erro, setErro] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const categoriasDespesa = catalogo.categories.filter((categoria) => categoria.type === 'expense' && !categoria.excludeFromBudget);
    const totalOrcamento = useMemo(() => categoriasDespesa.reduce((soma, categoria) => soma + (limites[categoria.id] ?? 0), 0), [categoriasDespesa, limites]);
    useEffect(() => {
        let ativo = true;
        const requisicao = escopo === 'default' ? repo.getDefaultBudget() : repo.getBudget(month);
        requisicao
            .then((orcamento) => {
            if (!ativo)
                return;
            setErro(null);
            setLimites(orcamento.byCategory);
            setAlcanceSliders(Object.fromEntries(Object.entries(orcamento.byCategory).map(([id, centavos]) => [
                id,
                calcularMaximoSliderInicial(centavos),
            ])));
            setTemAjusteMensal(escopo === 'month' && orcamento.scope === 'month');
            setChavePronta(chaveCarregamento);
        })
            .catch((e) => {
            if (ativo) {
                setErro(e instanceof Error ? e.message : 'Erro ao carregar orçamento.');
                setChavePronta(chaveCarregamento);
            }
        });
        return () => {
            ativo = false;
        };
    }, [repo, month, escopo, chaveCarregamento]);
    const salvar = async () => {
        setSalvando(true);
        setErro(null);
        try {
            const porCategoria = {};
            for (const categoria of categoriasDespesa) {
                porCategoria[categoria.id] = limites[categoria.id] ?? 0;
            }
            if (escopo === 'default') {
                await repo.setDefaultBudget(porCategoria);
                notify('Regra geral de orçamento salva.');
            }
            else {
                await repo.setBudget(month, totalOrcamento, porCategoria);
                setTemAjusteMensal(true);
                notify(`Ajuste de ${formatMonthLabel(month)} salvo. Outros meses não foram alterados.`);
            }
            bump();
            fecharTela();
        }
        catch (e) {
            setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
        }
        finally {
            setSalvando(false);
        }
    };
    const reverterMes = async () => {
        setSalvando(true);
        setErro(null);
        try {
            await repo.clearMonthlyBudgetOverride(month);
            bump();
            notify(`${formatMonthLabel(month)} voltou a usar a regra geral.`);
            fecharTela();
        }
        catch (e) {
            setErro(e instanceof Error ? e.message : 'Não foi possível remover o ajuste.');
        }
        finally {
            setSalvando(false);
        }
    };
    const alterarLimite = (idCategoria, valor) => {
        setLimites((atual) => ({ ...atual, [idCategoria]: valor }));
        setAlcanceSliders((atual) => {
            const alcanceAtual = atual[idCategoria] ?? SLIDER_BASE_MAX_CENTAVOS;
            return valor > alcanceAtual
                ? { ...atual, [idCategoria]: calcularMaximoSliderInicial(valor) }
                : atual;
        });
    };
    return (<Screen>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
            paddingBottom: 48,
        }}>
        <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip label="Regra geral" selected={escopo === 'default'} onPress={() => setEscopo('default')}/>
          <Chip label="Ajuste de um mês" selected={escopo === 'month'} onPress={() => setEscopo('month')}/>
        </div>

        {escopo === 'month' && <MonthSwitcher month={month} onChange={setMonth}/>}

        <Txt variant="muted">
          {escopo === 'default'
            ? 'Este padrão será aplicado aos meses sem ajuste específico. O orçamento total é calculado pela soma dos limites abaixo.'
            : `Os limites editados valem apenas para ${formatMonthLabel(month)}. Os demais meses permanecem inalterados; sem ajuste, este mês usa a regra geral.`}
        </Txt>

        {!pronto || isSkeletonPreview() ? (<OrcamentoSkeleton />) : (<>
            <Card>
              <Txt variant="label">
                Orçamento total{escopo === 'month' ? ` · ${formatMonthLabel(month)}` : ' · regra geral'}
              </Txt>
              <Txt variant="big">{formatBRL(totalOrcamento)}</Txt>
              <Txt variant="muted">
                Total automático: soma dos limites positivos. Categorias excluídas do orçamento (ex.: Investimentos)
                não entram na soma.
              </Txt>
            </Card>

            <Card>
              <Txt variant="label">Limites por categoria</Txt>
              <Txt variant="muted">
                Arraste para ajustar em passos de R$ 10; o campo permite valores exatos até os centavos, inclusive
                acima do alcance do controle deslizante.
              </Txt>

              {categoriasDespesa.map((categoria) => {
                const centavos = limites[categoria.id] ?? 0;
                const sliderMax = alcanceSliders[categoria.id] ?? calcularMaximoSliderInicial(centavos);
                return (<div key={categoria.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: `${space.xs}px 0` }}>
                    <MoneyInput label={categoria.isArchived ? `${categoria.name} · arquivada` : categoria.name} cents={centavos} onChange={(valor) => alterarLimite(categoria.id, valor)}/>
                    <input type="range" aria-label={`Limite de orçamento para ${categoria.name}`} min={0} max={sliderMax} step={SLIDER_PASSO_CENTAVOS} value={Math.min(centavos, sliderMax)} disabled={salvando} onChange={(e) => {
                        const bruto = Number(e.target.value);
                        const proximo = Math.round(bruto / SLIDER_PASSO_CENTAVOS) * SLIDER_PASSO_CENTAVOS;
                        setLimites((atual) => ({ ...atual, [categoria.id]: proximo }));
                        setAlcanceSliders((atual) => {
                            const alcance = atual[categoria.id] ?? sliderMax;
                            if (proximo < alcance - SLIDER_PASSO_CENTAVOS || alcance >= SLIDER_TETO_CENTAVOS) {
                                return atual;
                            }
                            return {
                                ...atual,
                                [categoria.id]: Math.min(SLIDER_TETO_CENTAVOS, Math.max(alcance + SLIDER_BASE_MAX_CENTAVOS, alcance * 2)),
                            };
                        });
                    }} style={{
                        width: '100%',
                        height: 32,
                        accentColor: p.accent,
                        cursor: salvando ? 'not-allowed' : 'pointer',
                    }}/>
                    <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Txt variant="muted">R$ 0</Txt>
                      <Txt variant="muted">até {formatBRL(sliderMax)}</Txt>
                    </div>
                  </div>);
            })}
            </Card>

            {erro ? <Txt color={p.danger}>{erro}</Txt> : null}

            <Button label={salvando
                ? 'Salvando…'
                : escopo === 'default'
                    ? 'Salvar regra geral'
                    : `Salvar ajuste de ${month.slice(5)}/${month.slice(0, 4)}`} onPress={salvar} loading={salvando}/>

            {escopo === 'month' && temAjusteMensal && (<Button label="Remover ajuste e usar regra geral" kind="secondary" onPress={reverterMes} disabled={salvando}/>)}
          </>)}
      </div>
    </Screen>);
}
