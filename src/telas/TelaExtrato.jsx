import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { APPLE_SNAPPY, APPLE_SPRING, VARIANTES_BACKDROP, VARIANTES_MODAL, isSkeletonPreview } from '../ui/motion';
import { ExtratoSkeleton } from '../ui/ScreenSkeletons';
import { formatDateBR, isFutureDate, todayLocal } from '../domain/dates';
import { formatBRL } from '../domain/money';
import { filterOptions, filterTransactions, groupByDay } from '../domain/statement';
import { useApp } from '../state/AppProvider';
import { useCatalog } from '../ui/catalog';
import {
    Badge,
    Button,
    Card,
    Chip,
    ConfirmDialog,
    EmptyState,
    Fab,
    Icone,
    MonthSwitcher,
    Pill,
    Screen,
    Txt,
} from '../ui/components';
import { useRepoData } from '../ui/hooks';
import { MIN_TOUCH, radius, space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';

export function TelaExtrato() {
    const { repo, month, setMonth, bump, notify, abrirTela, searchFocusTick, searchQueryPreset, consumeSearchQueryPreset } = useApp();
    const { p } = useTheme();
    const catalogo = useCatalog();
    const searchInputRef = useRef(null);

    const [modoDesktop, setModoDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 820 : true));
    const [buscaLocal, setBuscaLocal] = useState('');
    const busca = searchQueryPreset ?? buscaLocal;
    const setBusca = (valor) => {
        if (searchQueryPreset !== null) {
            consumeSearchQueryPreset();
        }
        setBuscaLocal(valor);
    };
    const [tipo, setTipo] = useState('all');
    const [categoriaId, setCategoriaId] = useState(null);
    const [contaSelecionada, setContaSelecionada] = useState(null);
    const [itemSelecionado, setItemSelecionado] = useState(null);
    const [confirmarExclusao, setConfirmarExclusao] = useState(null);
    const [erroAcao, setErroAcao] = useState(null);

    useEffect(() => {
        const aoRedimensionar = () => setModoDesktop(window.innerWidth >= 820);
        window.addEventListener('resize', aoRedimensionar);
        return () => window.removeEventListener('resize', aoRedimensionar);
    }, []);

    useEffect(() => {
        if (searchFocusTick > 0) {
            searchInputRef.current?.focus();
        }
    }, [searchFocusTick]);

    const consultaAtual = useRepoData(() => repo.listTransactions(month), [month]);
    const hoje = todayLocal();

    const transacoesFiltradas = useMemo(() => filterTransactions(consultaAtual.data ?? [], {
        query: busca,
        type: tipo,
        categoryId: categoriaId,
        account: contaSelecionada,
    }), [consultaAtual.data, busca, tipo, categoriaId, contaSelecionada]);

    const gruposPorDia = useMemo(() => groupByDay(transacoesFiltradas), [transacoesFiltradas]);

    const resumoFiltro = useMemo(() => {
        let receitasCents = 0;
        let despesasCents = 0;
        for (const t of transacoesFiltradas) {
            if (t.type === 'income') {
                receitasCents += t.amountCents;
            }
            else {
                despesasCents += t.amountCents;
            }
        }
        return {
            receitasCents,
            despesasCents,
            net: receitasCents - despesasCents,
        };
    }, [transacoesFiltradas]);

    const opcoesFiltro = useMemo(() => filterOptions(consultaAtual.data ?? []), [consultaAtual.data]);
    const temFiltroAtivo = busca.trim() !== '' || tipo !== 'all' || categoriaId !== null || contaSelecionada !== null;
    const mesVazio = (consultaAtual.data?.length ?? 0) === 0;

    const limparFiltros = () => {
        setBusca('');
        setTipo('all');
        setCategoriaId(null);
        setContaSelecionada(null);
    };

    const executarExclusao = async () => {
        if (!confirmarExclusao)
            return;
        try {
            const id = confirmarExclusao.id;
            await repo.deleteTransaction(id);
            setConfirmarExclusao(null);
            bump();
            notify('Lançamento excluído.', {
                label: 'Desfazer',
                onPress: () => {
                    repo
                        .restoreTransaction(id)
                        .then(bump)
                        .catch(() => setErroAcao('Não foi possível desfazer.'));
                },
            });
        }
        catch (erro) {
            setConfirmarExclusao(null);
            setErroAcao(erro instanceof Error ? erro.message : 'Não foi possível excluir.');
        }
    };

    return (<Screen>
      <div style={{
            padding: space.lg,
            paddingBottom: 96,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
        }}>
        {/* Cabeçalho da página */}
        <div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: space.md,
        }}>
          <Txt variant="title">Extrato</Txt>
          <div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            flexWrap: 'wrap',
        }}>
            <MonthSwitcher month={month} onChange={setMonth}/>
            {modoDesktop && (<Button label="+ Novo lançamento" onPress={() => abrirTela('transaction')}/>)}
          </div>
        </div>

        {/* Faixa de resumo dos lançamentos filtrados */}
        {consultaAtual.data && (<div className="finanze-three-col">
            <Card>
              <Txt variant="label">Receitas filtradas</Txt>
              <Txt variant="heading" color={p.income} style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
                {formatBRL(resumoFiltro.receitasCents)}
              </Txt>
            </Card>
            <Card>
              <Txt variant="label">Despesas filtradas</Txt>
              <Txt variant="heading" color={p.expense} style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
                {formatBRL(resumoFiltro.despesasCents)}
              </Txt>
            </Card>
            <Card>
              <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                <Txt variant="label">Saldo do filtro</Txt>
                <Badge label={`${transacoesFiltradas.length} itens`} tone={temFiltroAtivo ? 'accent' : 'neutral'}/>
              </div>
              <Txt variant="heading" color={resumoFiltro.net >= 0 ? p.text : p.expense} style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
                {formatBRL(resumoFiltro.net)}
              </Txt>
            </Card>
          </div>)}

        {/* Barra de filtros */}
        <Card style={{ gap: space.sm }}>
          <div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: space.sm,
        }}>
            <div style={{
            flex: '1 1 240px',
            minWidth: 0,
            minHeight: MIN_TOUCH,
            borderRadius: radius.md,
            border: `1px solid ${p.border}`,
            backgroundColor: p.bg,
            padding: `0 ${space.md}px`,
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.sm,
        }}>
              <Icone nome="search-outline" tamanho={18} cor={p.muted}/>
              <input ref={searchInputRef} aria-label="Buscar por descrição ou conta" placeholder="Buscar por descrição ou conta" value={busca} onChange={(e) => setBusca(e.target.value)} style={{
            flex: 1,
            minWidth: 0,
            minHeight: MIN_TOUCH - 2,
            border: 'none',
            backgroundColor: 'transparent',
            color: p.text,
            fontSize: 15,
            fontFamily: 'inherit',
            outline: 'none',
        }}/>
            </div>

            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <Chip label="Todos" layoutId="extrato-tipo-pill" selected={tipo === 'all'} onPress={() => setTipo('all')}/>
              <Chip label="Receitas" layoutId="extrato-tipo-pill" selected={tipo === 'income'} onPress={() => setTipo('income')} color={p.income}/>
              <Chip label="Despesas" layoutId="extrato-tipo-pill" selected={tipo === 'expense'} onPress={() => setTipo('expense')} color={p.expense}/>
            </div>

            {temFiltroAtivo && (<Button label="Limpar filtros" kind="secondary" onPress={limparFiltros}/>)}
          </div>

          {opcoesFiltro.categoryIds.length > 1 && (<div aria-label="Filtrar por categoria" style={{
                display: 'flex',
                flexDirection: 'row',
                gap: space.sm,
                overflowX: 'auto',
                paddingBottom: 2,
            }}>
              <Chip label="Todas as categorias" selected={categoriaId === null} onPress={() => setCategoriaId(null)}/>
              {opcoesFiltro.categoryIds.map((id) => (<Chip key={id} label={catalogo.categoryName(id)} color={catalogo.categoryColor(id)} selected={categoriaId === id} onPress={() => setCategoriaId(categoriaId === id ? null : id)}/>))}
            </div>)}

          {opcoesFiltro.accounts.length > 1 && (<div aria-label="Filtrar por conta" style={{
                display: 'flex',
                flexDirection: 'row',
                gap: space.sm,
                overflowX: 'auto',
                paddingBottom: 2,
            }}>
              <Chip label="Todas as contas" selected={contaSelecionada === null} onPress={() => setContaSelecionada(null)}/>
              {opcoesFiltro.accounts.map((rotulo) => (<Chip key={rotulo} label={rotulo} selected={contaSelecionada === rotulo} onPress={() => setContaSelecionada(contaSelecionada === rotulo ? null : rotulo)}/>))}
            </div>)}

          {erroAcao ? (<Txt variant="muted" color={p.danger}>
              {erroAcao}
            </Txt>) : null}
        </Card>

        {/* Lista de lançamentos agrupados por dia */}
        {(!consultaAtual.data && !consultaAtual.error) || isSkeletonPreview() ? (<ExtratoSkeleton />) : consultaAtual.error ? (<Card>
            <EmptyState title="Não foi possível carregar" message={consultaAtual.error} action={<Button label="Tentar novamente" onPress={consultaAtual.reload}/>}/>
          </Card>) : consultaAtual.data && gruposPorDia.length === 0 ? (mesVazio ? (<Card>
              <EmptyState title="Nenhum lançamento neste mês" message="Registre uma receita ou despesa para começar o extrato deste mês." action={<Button label="Registrar lançamento" onPress={() => abrirTela('transaction')}/>}/>
            </Card>) : (<Card>
              <EmptyState title="Nada encontrado" message="Nenhum lançamento corresponde à busca." action={temFiltroAtivo ? (<Button label="Limpar filtros" kind="secondary" onPress={limparFiltros}/>) : undefined}/>
            </Card>)) : (<div style={{ display: 'flex', flexDirection: 'column', gap: space.md }}>
            {gruposPorDia.map((secao) => (<Card key={secao.date} style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                <div style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: space.sm,
                    padding: `${space.sm + 2}px ${space.lg}px`,
                    backgroundColor: p.surface2,
                    borderBottom: `1px solid ${p.border}`,
                }}>
                  <Txt variant="label">{formatDateBR(secao.date)}</Txt>
                  <Txt variant="muted" color={secao.netCents < 0 ? p.expense : secao.netCents > 0 ? p.income : p.muted} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 400 }}>
                    {formatBRL(secao.netCents)}
                  </Txt>
                </div>
                {secao.items.map((lancamento, indice) => {
                    const sinal = lancamento.type === 'income' ? '+' : '-';
                    const ehUltimo = indice === secao.items.length - 1;
                    return (<m.button key={lancamento.id} type="button" transition={APPLE_SPRING} whileTap={{ scale: 0.985 }} className="finanze-interactive-row finanze-contain" aria-label={`${lancamento.description}, ${lancamento.type === 'income' ? 'receita' : 'despesa'} de ${formatBRL(lancamento.amountCents)}, ${catalogo.categoryName(lancamento.categoryId)}, ${lancamento.account}. Abrir opções`} onClick={() => setItemSelecionado(lancamento)} style={{
                            minHeight: 64,
                            display: 'flex',
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: space.md,
                            padding: `${space.sm}px ${space.lg}px`,
                            backgroundColor: 'transparent',
                            color: p.text,
                            border: 'none',
                            borderBottom: ehUltimo ? 'none' : `1px solid ${p.border}`,
                            width: '100%',
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                        }}>
                      <span style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor: catalogo.categoryColor(lancamento.categoryId, p.muted),
                            flexShrink: 0,
                        }}/>
                      <div style={{
                            flex: 1,
                            minWidth: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                        }}>
                        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Txt style={{ flexShrink: 1 }} numberOfLines={1}>
                            {lancamento.description}
                          </Txt>
                          {isFutureDate(lancamento.date, hoje) && <Pill label="Futuro" tone="warn"/>}
                        </div>
                        <Txt variant="muted" numberOfLines={1}>
                          {catalogo.categoryName(lancamento.categoryId)} · {lancamento.account}
                        </Txt>
                      </div>
                      <Txt color={lancamento.type === 'income' ? p.income : p.expense} style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 400, flexShrink: 0 }}>
                        {sinal}
                        {formatBRL(lancamento.amountCents)}
                      </Txt>
                    </m.button>);
                })}
              </Card>))}
          </div>)}
      </div>

      <Fab onPress={() => abrirTela('transaction')}/>

      <AnimatePresence>
        {itemSelecionado && (<m.div role="dialog" aria-modal="true" onClick={() => setItemSelecionado(null)} variants={VARIANTES_BACKDROP} initial="initial" animate="animate" exit="exit" transition={APPLE_SNAPPY} style={{
                  position: 'fixed',
                  inset: 0,
                  backgroundColor: 'var(--finanze-scrim)',
                  display: 'flex',
                  alignItems: modoDesktop ? 'center' : 'flex-end',
                  justifyContent: 'center',
                  padding: modoDesktop ? space.lg : 0,
                  zIndex: 1100,
              }}>
            <m.div onClick={(e) => e.stopPropagation()} variants={VARIANTES_MODAL} initial="initial" animate="animate" exit="exit" transition={APPLE_SPRING} style={{
                  backgroundColor: p.surface,
                  borderTopLeftRadius: radius.lg,
                  borderTopRightRadius: radius.lg,
                  borderBottomLeftRadius: modoDesktop ? radius.lg : 0,
                  borderBottomRightRadius: modoDesktop ? radius.lg : 0,
                  border: `1px solid ${p.border}`,
                  padding: space.lg,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: space.sm,
                  width: '100%',
                  maxWidth: 520,
                  boxShadow: modoDesktop ? '0 20px 50px rgba(0, 0, 0, 0.45)' : 'none',
              }}>
              <Txt variant="heading" numberOfLines={1}>
                {itemSelecionado.description}
              </Txt>
              <Button label="Editar" kind="secondary" onPress={() => {
                  const id = itemSelecionado.id;
                  setItemSelecionado(null);
                  abrirTela('transaction', { id });
              }}/>
              <Button label="Repetir" kind="secondary" onPress={() => {
                  const id = itemSelecionado.id;
                  setItemSelecionado(null);
                  abrirTela('transaction', { repeatId: id });
              }}/>
              <Button label="Excluir" kind="danger" onPress={() => {
                  setConfirmarExclusao(itemSelecionado);
                  setItemSelecionado(null);
              }}/>
            </m.div>
          </m.div>)}
      </AnimatePresence>

      <ConfirmDialog visible={!!confirmarExclusao} title="Excluir lançamento?" message={confirmarExclusao
            ? `“${confirmarExclusao.description}” (${formatBRL(confirmarExclusao.amountCents)}) será removido. Esta ação não pode ser desfeita.`
            : ''} confirmLabel="Excluir" destructive onConfirm={executarExclusao} onCancel={() => setConfirmarExclusao(null)}/>
    </Screen>);
}
