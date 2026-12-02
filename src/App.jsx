import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, m } from 'motion/react';
import { formatDateBR, isFutureDate, todayLocal } from './domain/dates';
import { formatBRL } from './domain/money';
import { computeMonthSummary } from './domain/summary';
import { AnimatedSplashScreen } from './ui/AnimatedSplashScreen';
import { AppProvider, useApp } from './state/AppProvider';
import { AuthProvider, useAuth } from './state/AuthProvider';
import { rotuloProvedorBanco, testarConexaoApi } from './services/apiService';
import { ThemeProvider, useTheme } from './ui/ThemeProvider';
import { ToastHost } from './ui/Toast';
import { useCatalog } from './ui/catalog';
import { Avatar, Badge, Button, IconButton, Icone, Spinner, Txt } from './ui/components';
import { useRepoData } from './ui/hooks';
import { MIN_TOUCH, radius, space } from './ui/theme';
import { APPLE_SNAPPY, APPLE_SPRING, VARIANTES_BACKDROP, VARIANTES_MODAL, VARIANTES_POPOVER, isSkeletonPreview } from './ui/motion';
import { CommandPalette } from './ui/CommandPalette';
import { RubberBandScroll } from './ui/RubberBandScroll';
import { DashboardSkeleton, ExtratoSkeleton, InvestimentosSkeleton } from './ui/ScreenSkeletons';
import { TelaInicio } from './telas/TelaInicio';
import { TelaExtrato } from './telas/TelaExtrato';
import { TelaInvestimentos } from './telas/TelaInvestimentos';
import { TelaConfiguracoes } from './telas/TelaConfiguracoes';
import { TelaLancamento } from './telas/TelaLancamento';
import { TelaAtivo } from './telas/TelaAtivo';
import { TelaMeta } from './telas/TelaMeta';
import { TelaOrcamento } from './telas/TelaOrcamento';
import { TelaCategorias } from './telas/TelaCategorias';
import { TelaSimulador } from './telas/TelaSimulador';

const ABAS_PRINCIPAIS = [
    { id: 'inicio', titulo: 'Início', icone: 'home-outline' },
    { id: 'extrato', titulo: 'Extrato', icone: 'list-outline' },
    { id: 'investimentos', titulo: 'Investimentos', icone: 'trending-up-outline' },
    { id: 'configuracoes', titulo: 'Configurações', icone: 'settings-outline' },
];

const ATALHOS_SIDEBAR = [
    { nome: 'budgets', rotulo: 'Orçamentos', icone: 'wallet-outline' },
    { nome: 'manage', rotulo: 'Categorias', icone: 'flag-outline' },
    { nome: 'simulator', rotulo: 'Simulador de Juros', icone: 'analytics-outline' },
];

const formatarPercentual = (numero) => String(numero).replace('.', ',');

function extrairPrimeiroNome(nome) {
    const limpo = String(nome ?? '').trim();
    if (!limpo)
        return '';
    return limpo.split(/\s+/)[0] ?? '';
}

function obterTituloTelaSecundaria(tela) {
    switch (tela.nome) {
        case 'transaction':
            if (tela.params.id)
                return 'Editar lançamento';
            if (tela.params.repeatId)
                return 'Repetir lançamento';
            return 'Novo lançamento';
        case 'investment':
            return tela.params.id ? 'Editar ativo' : 'Novo ativo';
        case 'goal':
            return tela.params.id ? 'Editar meta' : 'Nova meta';
        case 'budgets':
            return 'Orçamento';
        case 'manage':
            return 'Categorias e contas';
        case 'simulator':
            return 'Simulador';
    }
}

function renderizarConteudoSecundario(tela) {
    switch (tela.nome) {
        case 'transaction':
            return <TelaLancamento params={tela.params}/>;
        case 'investment':
            return <TelaAtivo params={tela.params}/>;
        case 'goal':
            return <TelaMeta params={tela.params}/>;
        case 'budgets':
            return <TelaOrcamento />;
        case 'manage':
            return <TelaCategorias />;
        case 'simulator':
            return <TelaSimulador />;
    }
}

function CascaAplicativo() {
    const { repo, month, abaAtiva, setAbaAtiva, telaAberta, abrirTela, fecharTela, goToSearch, loadingInitial, settings, updateSettings } = useApp();
    const forcarSkeleton = isSkeletonPreview();
    const { p, scheme } = useTheme();
    const { name, email, isUnlocked } = useAuth();
    const catalogo = useCatalog();
    const [modoDesktop, setModoDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 820 : true));
    const [sidebarRecolhida, setSidebarRecolhida] = useState(false);
    const [notificacoesAbertas, setNotificacoesAbertas] = useState(false);
    const [commandPaletteAberta, setCommandPaletteAberta] = useState(false);
    const [provedorBanco, setProvedorBanco] = useState(null);
    const notificacoesRef = useRef(null);
    const botaoNotificacoesRef = useRef(null);
    const podeUsarCommandPalette = isUnlocked && !loadingInitial;
    const paletteVisivel = podeUsarCommandPalette && commandPaletteAberta;

    const { data: dadosAlertas, loading: carregandoAlertas, error: erroAlertas, reload: recarregarAlertas } = useRepoData(async () => {
        const [transacoes, orcamento] = await Promise.all([
            repo.listTransactions(month),
            repo.getBudget(month),
        ]);
        return { transacoes, orcamento };
    }, [month]);

    useEffect(() => {
        const aoRedimensionar = () => setModoDesktop(window.innerWidth >= 820);
        window.addEventListener('resize', aoRedimensionar);
        return () => window.removeEventListener('resize', aoRedimensionar);
    }, []);

    useEffect(() => {
        let ativo = true;
        testarConexaoApi()
            .then((res) => {
            if (ativo && res?.provider)
                setProvedorBanco(res.provider);
        })
            .catch(() => {
            if (ativo)
                setProvedorBanco(null);
        });
        return () => {
            ativo = false;
        };
    }, []);

    useEffect(() => {
        if (!notificacoesAbertas)
            return;
        const aoClicarFora = (evento) => {
            if (notificacoesRef.current && !notificacoesRef.current.contains(evento.target)) {
                setNotificacoesAbertas(false);
            }
        };
        document.addEventListener('pointerdown', aoClicarFora);
        return () => document.removeEventListener('pointerdown', aoClicarFora);
    }, [notificacoesAbertas]);

    useEffect(() => {
        const aoTeclar = (evento) => {
            if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
                if (!podeUsarCommandPalette)
                    return;
                evento.preventDefault();
                setNotificacoesAbertas(false);
                setCommandPaletteAberta((aberta) => !aberta);
                return;
            }
            if (evento.key !== 'Escape')
                return;
            if (paletteVisivel)
                return;
            if (notificacoesAbertas) {
                setNotificacoesAbertas(false);
                botaoNotificacoesRef.current?.focus();
                return;
            }
            if (telaAberta) {
                fecharTela();
            }
        };
        window.addEventListener('keydown', aoTeclar);
        return () => window.removeEventListener('keydown', aoTeclar);
    }, [podeUsarCommandPalette, paletteVisivel, notificacoesAbertas, telaAberta, fecharTela]);

    const selecionarAba = (aba) => {
        setNotificacoesAbertas(false);
        setAbaAtiva(aba);
    };

    const abrirModal = (nome, params) => {
        setNotificacoesAbertas(false);
        abrirTela(nome, params);
    };

    const acionarBusca = () => {
        setNotificacoesAbertas(false);
        goToSearch();
    };

    const alertas = useMemo(() => {
        if (!dadosAlertas)
            return [];
        const lista = [];
        const resumo = computeMonthSummary(dadosAlertas.transacoes, dadosAlertas.orcamento, catalogo.excludedCategoryIds);
        if (resumo.budgetStatus === 'over') {
            const excesso = resumo.budgetUsedCents - resumo.budgetCents;
            lista.push({
                id: 'budget-over',
                titulo: 'Orçamento mensal acima do limite',
                detalhe: `${formatBRL(excesso)} acima de ${formatBRL(resumo.budgetCents)} (${formatarPercentual(resumo.budgetPercent ?? 0)}%).`,
                tone: 'warn',
                acao: 'budgets',
            });
        }
        for (const cat of resumo.categoryLimits) {
            if (cat.status === 'over') {
                lista.push({
                    id: `cat-over-${cat.categoryId}`,
                    titulo: `${catalogo.categoryName(cat.categoryId)} acima do limite`,
                    detalhe: `${formatBRL(cat.usedCents)} de ${formatBRL(cat.limitCents)} (${formatarPercentual(cat.percent)}%).`,
                    tone: 'warn',
                    acao: 'budgets',
                });
            }
        }
        const hoje = todayLocal();
        const futuras = dadosAlertas.transacoes
            .filter((t) => isFutureDate(t.date, hoje))
            .sort((a, b) => a.date.localeCompare(b.date));
        if (futuras.length > 0) {
            const primeira = futuras[0];
            lista.push({
                id: 'future-txs',
                titulo: futuras.length === 1
                    ? `1 lançamento futuro (${formatDateBR(primeira.date)})`
                    : `${futuras.length} lançamentos futuros neste mês`,
                detalhe: futuras.length === 1
                    ? `${primeira.description} · ${formatBRL(primeira.amountCents)}`
                    : `Próximo em ${formatDateBR(primeira.date)}.`,
                tone: 'accent',
                acao: 'extrato',
            });
        }
        return lista;
    }, [dadosAlertas, catalogo]);

    const temAlertaWarn = alertas.some((a) => a.tone === 'warn');
    const primeiroNome = extrairPrimeiroNome(name);
    const tituloAbaAtual = ABAS_PRINCIPAIS.find((aba) => aba.id === abaAtiva)?.titulo ?? 'Início';
    const tituloCabecalho = abaAtiva === 'inicio' && primeiroNome ? `Olá, ${primeiroNome}` : tituloAbaAtual;

    return (<div style={{
            minHeight: '100dvh',
            height: modoDesktop ? '100dvh' : undefined,
            overflowX: modoDesktop ? undefined : 'clip',
            display: 'flex',
            flexDirection: modoDesktop ? 'row' : 'column',
            backgroundColor: p.bg,
            color: p.text,
        }}>
      {/* Barra Lateral (Desktop) */}
      {modoDesktop && (<aside aria-label="Navegação principal" className="finanze-glass" style={{
                width: sidebarRecolhida ? 76 : 256,
                flexShrink: 0,
                backgroundColor: `color-mix(in srgb, ${p.surface} 82%, transparent)`,
                borderRight: `1px solid color-mix(in srgb, ${p.border} 80%, transparent)`,
                display: 'flex',
                flexDirection: 'column',
                padding: sidebarRecolhida ? `${space.lg}px ${space.sm}px` : space.lg,
                gap: space.md,
                position: 'sticky',
                top: 0,
                height: '100vh',
                boxSizing: 'border-box',
                overflowX: 'hidden',
                overflowY: 'auto',
            }}>
          <div title="Finanze — Finanças Pessoais" style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: sidebarRecolhida ? 'center' : 'flex-start',
                padding: sidebarRecolhida ? `${space.xs}px 0` : `${space.xs}px ${space.sm}px`,
                marginBottom: space.xs,
                minHeight: 42,
            }}>
            <img
              src={sidebarRecolhida ? '/adaptive-icon.png' : '/splash-icon.png'}
              alt="Finanze"
              style={{
                height: sidebarRecolhida ? 32 : 30,
                width: sidebarRecolhida ? 32 : 'auto',
                maxWidth: '100%',
                objectFit: 'contain',
                objectPosition: sidebarRecolhida ? 'center' : 'left center',
                display: 'block',
                flexShrink: 0,
                backgroundColor: 'transparent',
                filter: !sidebarRecolhida && scheme === 'light' ? 'invert(1) hue-rotate(180deg)' : undefined,
              }}
            />
          </div>

          <m.button type="button" aria-label="Novo lançamento" title="Novo lançamento" onClick={() => abrirModal('transaction')} whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.01 }} transition={APPLE_SNAPPY} style={{
                minHeight: MIN_TOUCH,
                width: '100%',
                padding: sidebarRecolhida ? 0 : `0 ${space.md}px`,
                borderRadius: radius.md,
                backgroundColor: p.accent,
                color: p.onAccent,
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: space.xs,
                fontWeight: 700,
                fontSize: 15,
                cursor: 'pointer',
                fontFamily: 'inherit',
            }}>
            <Icone nome="add" tamanho={22} cor={p.onAccent}/>
            {!sidebarRecolhida && <span style={{ whiteSpace: 'nowrap' }}>Novo lançamento</span>}
          </m.button>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
            {ABAS_PRINCIPAIS.map((aba) => {
                const selecionada = abaAtiva === aba.id && !telaAberta;
                const corItem = selecionada ? p.accent : p.muted;
                return (<button key={aba.id} type="button" aria-label={aba.titulo} title={aba.titulo} aria-current={selecionada ? 'page' : undefined} className="finanze-nav-btn" onClick={() => selecionarAba(aba.id)} style={{
                        position: 'relative',
                        minHeight: MIN_TOUCH,
                        width: '100%',
                        padding: sidebarRecolhida ? 0 : `0 ${space.md}px`,
                        borderRadius: radius.md,
                        border: '1px solid transparent',
                        backgroundColor: 'transparent',
                        color: selecionada ? p.text : p.muted,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: sidebarRecolhida ? 'center' : 'flex-start',
                        gap: sidebarRecolhida ? 0 : space.md,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: 15,
                        fontWeight: selecionada ? 700 : 500,
                        textAlign: 'left',
                    }}>
                  {selecionada && (<m.span layoutId="sidebar-active-pill" transition={APPLE_SPRING} style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: radius.md,
                            backgroundColor: p.surface2,
                            border: `1px solid ${p.border}`,
                            zIndex: 0,
                        }}/>)}
                  <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center' }}>
                    <Icone nome={aba.icone} tamanho={20} cor={corItem}/>
                  </span>
                  {!sidebarRecolhida && <span style={{ position: 'relative', zIndex: 1, whiteSpace: 'nowrap' }}>{aba.titulo}</span>}
                </button>);
            })}

            <div style={{
                height: 1,
                backgroundColor: p.border,
                margin: `${space.sm}px 0`,
            }}/>

            {!sidebarRecolhida && (<Txt variant="label" style={{ padding: `0 ${space.sm}px`, marginBottom: 2 }}>
                Atalhos
              </Txt>)}
            {ATALHOS_SIDEBAR.map((atalho) => {
                const ativo = telaAberta?.nome === atalho.nome;
                return (<button key={atalho.nome} type="button" aria-label={atalho.rotulo} title={atalho.rotulo} className="finanze-nav-btn" onClick={() => abrirModal(atalho.nome)} style={{
                        minHeight: 40,
                        width: '100%',
                        padding: sidebarRecolhida ? 0 : `0 ${space.md}px`,
                        borderRadius: radius.md,
                        border: 'none',
                        backgroundColor: ativo ? p.surface2 : 'transparent',
                        color: ativo ? p.accent : p.muted,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: sidebarRecolhida ? 'center' : 'flex-start',
                        gap: sidebarRecolhida ? 0 : space.md,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: 14,
                        fontWeight: ativo ? 700 : 500,
                        textAlign: 'left',
                    }}>
                  <Icone nome={atalho.icone} tamanho={18} cor={ativo ? p.accent : p.muted}/>
                  {!sidebarRecolhida && <span style={{ whiteSpace: 'nowrap' }}>{atalho.rotulo}</span>}
                </button>);
            })}
          </nav>

          <div title={`${rotuloProvedorBanco(provedorBanco)} ativo`} aria-label={`${rotuloProvedorBanco(provedorBanco)} ativo`} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                minHeight: 20,
            }}>
            <span aria-hidden="true" style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: p.accent,
                flexShrink: 0,
            }}/>
            {!sidebarRecolhida && (<Txt variant="muted" style={{ fontSize: 11, textAlign: 'center', whiteSpace: 'nowrap' }}>
                {rotuloProvedorBanco(provedorBanco)} ativo
              </Txt>)}
          </div>
        </aside>)}

      {/* Conteudo Principal */}
      <main style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            backgroundColor: p.bg,
        }}>
        <header className="finanze-glass" style={{
            position: 'sticky',
            top: 0,
            zIndex: 40,
            height: 64,
            minHeight: 64,
            backgroundColor: `color-mix(in srgb, ${p.surface} 82%, transparent)`,
            borderBottom: `1px solid color-mix(in srgb, ${p.border} 80%, transparent)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: `0 ${modoDesktop ? space.xl : space.md}px`,
            gap: space.md,
            flexShrink: 0,
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: space.sm,
            minWidth: 0,
            flex: 1,
        }}>
            {modoDesktop && (<IconButton icon="menu-outline" label="Alternar barra lateral" onPress={() => setSidebarRecolhida((recolhida) => !recolhida)}/>)}
            {!modoDesktop && (<img src="/adaptive-icon.png" alt="Finanze" style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}/>)}
            <h1 style={{
                margin: 0,
                fontSize: modoDesktop ? 18 : 16,
                fontWeight: 700,
                lineHeight: 1.35,
                color: p.text,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
            }}>
              {tituloCabecalho}
            </h1>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: space.xs,
            flexShrink: 0,
        }}>
            {modoDesktop ? (<button type="button" aria-label="Busca rápida (Ctrl+K)" title="Busca rápida (Ctrl+K)" onClick={() => {
                setNotificacoesAbertas(false);
                setCommandPaletteAberta(true);
            }} className="finanze-nav-btn" style={{
                height: 36,
                padding: `0 ${space.sm + 2}px`,
                borderRadius: radius.pill,
                border: `1px solid ${p.border}`,
                backgroundColor: p.surface2,
                color: p.muted,
                display: 'inline-flex',
                alignItems: 'center',
                gap: space.sm,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 13,
                marginRight: 4,
            }}>
                <Icone nome="search-outline" tamanho={16} cor={p.muted}/>
                <span>Buscar...</span>
                <kbd style={{
                    fontFamily: 'inherit',
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 6px',
                    borderRadius: 6,
                    backgroundColor: p.surface,
                    border: `1px solid ${p.border}`,
                    color: p.muted,
                }}>Ctrl K</kbd>
              </button>) : (<IconButton icon="search-outline" label="Buscar lançamentos" onPress={acionarBusca}/>)}

            <div ref={notificacoesRef} style={{ position: 'relative' }}>
              <button ref={botaoNotificacoesRef} type="button" aria-label="Notificações" title="Notificações" aria-expanded={notificacoesAbertas} aria-haspopup="dialog" className="finanze-icon-btn" onClick={() => setNotificacoesAbertas((aberta) => !aberta)} style={{
            position: 'relative',
            width: MIN_TOUCH,
            height: MIN_TOUCH,
            borderRadius: radius.md,
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: p.text,
        }}>
                <Icone nome="notifications-outline" tamanho={22} cor={p.text}/>
                {(alertas.length > 0 || erroAlertas) && (<span aria-hidden="true" style={{
                position: 'absolute',
                top: 10,
                right: 10,
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: temAlertaWarn || erroAlertas ? p.warn : p.accent,
                border: `2px solid ${p.surface}`,
            }}/>)}
              </button>

              <AnimatePresence>
                {notificacoesAbertas && (<m.div role="dialog" aria-label="Notificações do mês" className="finanze-glass" variants={VARIANTES_POPOVER} initial="initial" animate="animate" exit="exit" transition={APPLE_SNAPPY} style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  transformOrigin: 'top right',
                  width: 'min(340px, calc(100vw - 80px))',
                  backgroundColor: `color-mix(in srgb, ${p.surface} 88%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${p.border} 85%, transparent)`,
                  borderRadius: radius.lg,
                  boxShadow: '0 16px 40px rgba(0, 0, 0, 0.35)',
                  padding: space.md,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: space.sm,
                  zIndex: 60,
              }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                    <Txt variant="heading" style={{ fontSize: 14 }}>
                      Notificações
                    </Txt>
                    <Badge label={erroAlertas ? 'Erro' : String(alertas.length)} tone={erroAlertas ? 'warn' : alertas.length > 0 ? (temAlertaWarn ? 'warn' : 'accent') : 'neutral'}/>
                  </div>
                  <div style={{ height: 1, backgroundColor: p.border }}/>
                  {carregandoAlertas ? (<div role="status" aria-busy="true" style={{ display: 'flex', alignItems: 'center', gap: space.sm, padding: `${space.sm}px 0` }}>
                      <Spinner size="sm" label="Carregando notificações"/>
                      <Txt variant="muted" style={{ fontSize: 13 }}>Carregando alertas…</Txt>
                    </div>) : erroAlertas ? (<div style={{ display: 'flex', flexDirection: 'column', gap: space.sm, padding: `${space.xs}px 0` }}>
                      <Txt variant="muted" color={p.danger} style={{ fontSize: 13 }}>
                        {erroAlertas}
                      </Txt>
                      <Button label="Tentar novamente" kind="secondary" onPress={recarregarAlertas} style={{ alignSelf: 'flex-start', minHeight: 36, padding: `0 ${space.md}px`, fontSize: 13 }}/>
                    </div>) : alertas.length === 0 ? (<Txt variant="muted" style={{ padding: `${space.sm}px 0` }}>
                      Nenhum alerta para este mês
                    </Txt>) : (<div style={{ display: 'flex', flexDirection: 'column', gap: space.xs, maxHeight: 320, overflowY: 'auto' }}>
                      {alertas.map((alerta) => (<button key={alerta.id} type="button" className="finanze-interactive-row" onClick={() => {
                        if (alerta.acao === 'budgets')
                            abrirModal('budgets');
                        else
                            selecionarAba('extrato');
                    }} style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 4,
                        padding: space.sm,
                        borderRadius: radius.md,
                        border: `1px solid ${p.border}`,
                        backgroundColor: p.surface2,
                        color: p.text,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        textAlign: 'left',
                        width: '100%',
                    }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, width: '100%' }}>
                            <Txt style={{ fontSize: 13, fontWeight: 700 }} numberOfLines={1}>
                              {alerta.titulo}
                            </Txt>
                            <Badge label={alerta.tone === 'warn' ? 'Acima' : 'Futuro'} tone={alerta.tone}/>
                          </div>
                          <Txt variant="muted" style={{ fontSize: 12 }}>
                            {alerta.detalhe}
                          </Txt>
                        </button>))}
                    </div>)}
                </m.div>)}
              </AnimatePresence>
            </div>

            <button type="button" aria-label="Abrir configurações" title={name ? `${name} · Abrir configurações` : 'Abrir configurações'} className="finanze-icon-btn" onClick={() => selecionarAba('configuracoes')} style={{
            minWidth: MIN_TOUCH,
            height: MIN_TOUCH,
            padding: 4,
            borderRadius: radius.pill,
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: p.text,
        }}>
              <Avatar name={name || email} size={34}/>
            </button>
          </div>
        </header>

        <RubberBandScroll disabled={!modoDesktop} scrollKey={abaAtiva}>
          <div style={{
              width: '100%',
              maxWidth: 1280,
              minWidth: 0,
              margin: '0 auto',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
          }}>
            {loadingInitial || forcarSkeleton ? (<div style={{ padding: space.lg, flex: 1, display: 'flex', flexDirection: 'column' }}>
                {abaAtiva === 'extrato' ? <ExtratoSkeleton /> : abaAtiva === 'investimentos' ? <InvestimentosSkeleton /> : <DashboardSkeleton />}
              </div>) : (<div key={abaAtiva} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {abaAtiva === 'inicio' && <TelaInicio />}
                {abaAtiva === 'extrato' && <TelaExtrato />}
                {abaAtiva === 'investimentos' && <TelaInvestimentos />}
                {abaAtiva === 'configuracoes' && <TelaConfiguracoes />}
              </div>)}
          </div>
        </RubberBandScroll>
      </main>

      {/* Barra de Abas Inferior (Mobile) */}
      {!modoDesktop && (<nav aria-label="Abas principais" style={{
                position: 'fixed',
                left: 0,
                right: 0,
                bottom: 0,
                minHeight: 58,
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                backgroundColor: p.surface,
                borderTop: `1px solid ${p.border}`,
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-around',
                zIndex: 200,
            }}>
          {ABAS_PRINCIPAIS.map((aba) => {
                const selecionada = abaAtiva === aba.id && !telaAberta;
                const cor = selecionada ? p.accent : p.muted;
                return (<button key={aba.id} type="button" aria-current={selecionada ? 'page' : undefined} onClick={() => selecionarAba(aba.id)} className="finanze-pressable" style={{
                        position: 'relative',
                        flex: 1,
                        minHeight: 56,
                        backgroundColor: 'transparent',
                        border: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 2,
                        color: cor,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: 12,
                        fontWeight: selecionada ? 600 : 400,
                    }}>
                {selecionada && (<span aria-hidden="true" style={{
                            position: 'absolute',
                            top: 4,
                            width: 36,
                            height: 3,
                            borderRadius: radius.pill,
                            backgroundColor: p.accent,
                        }}/>)}
                <Icone nome={aba.icone} tamanho={22} cor={cor}/>
                <span>{aba.titulo}</span>
              </button>);
            })}
        </nav>)}

      {/* Modal / Tela Secundaria (Lancamento, Ativo, Meta, Orcamento, Categorias, Simulador) */}
      <AnimatePresence>
        {telaAberta && (<m.div role="dialog" aria-modal="true" onClick={() => modoDesktop && fecharTela()} variants={VARIANTES_BACKDROP} initial="initial" animate="animate" exit="exit" transition={modoDesktop ? APPLE_SNAPPY : { duration: 0.14 }} style={{
                  position: 'fixed',
                  inset: 0,
                  backgroundColor: modoDesktop ? 'var(--finanze-scrim)' : p.bg,
                  display: 'flex',
                  alignItems: modoDesktop ? 'center' : 'stretch',
                  justifyContent: 'center',
                  padding: modoDesktop ? space.xl : 0,
                  zIndex: 900,
                  overflowY: modoDesktop ? 'auto' : 'hidden',
              }}>
            <m.div onClick={(e) => e.stopPropagation()} variants={modoDesktop ? VARIANTES_MODAL : VARIANTES_BACKDROP} initial="initial" animate="animate" exit="exit" transition={modoDesktop ? APPLE_SPRING : { duration: 0.14 }} style={{
                  backgroundColor: p.bg,
                  borderRadius: modoDesktop ? radius.lg : 0,
                  border: modoDesktop ? `1px solid ${p.border}` : 'none',
                  width: '100%',
                  maxWidth: modoDesktop ? 620 : '100%',
                  height: modoDesktop ? undefined : '100dvh',
                  maxHeight: modoDesktop ? '90vh' : '100dvh',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxShadow: modoDesktop ? '0 24px 64px rgba(0, 0, 0, 0.55)' : 'none',
              }}>
              <header style={{
                  minHeight: 56,
                  backgroundColor: p.surface,
                  borderBottom: `1px solid ${p.border}`,
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: `0 ${space.md}px`,
                  gap: space.sm,
                  flexShrink: 0,
              }}>
                <IconButton icon="arrow-back" label="Voltar" onPress={fecharTela}/>
                <Txt variant="heading" style={{ flex: 1 }}>
                  {obterTituloTelaSecundaria(telaAberta)}
                </Txt>
              </header>
              <div style={{ flex: 1, overflowY: 'auto' }}>{renderizarConteudoSecundario(telaAberta)}</div>
            </m.div>
          </m.div>)}
      </AnimatePresence>

      <CommandPalette
        open={paletteVisivel}
        onClose={() => setCommandPaletteAberta(false)}
        currentTab={abaAtiva}
        currentScreen={telaAberta?.nome ?? null}
        onSelectAction={(actionId) => {
            if (actionId === 'new-transaction')
                abrirModal('transaction');
            else if (actionId === 'new-expense')
                abrirModal('transaction', { prefillType: 'expense' });
            else if (actionId === 'new-income')
                abrirModal('transaction', { prefillType: 'income' });
            else if (actionId === 'toggle-theme')
                void updateSettings({ ...settings, theme: scheme === 'light' ? 'dark' : 'light' });
            else if (actionId === 'new-goal')
                abrirModal('goal');
            else if (actionId === 'new-asset')
                abrirModal('investment');
        }}
        onSelectNavigation={(item) => {
            if (item.tab)
                selecionarAba(item.tab);
            else if (item.screen)
                abrirModal(item.screen);
        }}
        onSelectTransaction={(tx) => abrirModal('transaction', { id: tx.id })}
        onSeeAllInExtrato={(q) => goToSearch(q)}
      />

      <ToastHost />
    </div>);
}

export default function App() {
    return (<LazyMotion features={() => import('./ui/motionFeatures.js').then((mod) => mod.default)} strict>
      <MotionConfig reducedMotion="user">
        <AnimatedSplashScreen>
          <AppProvider>
            <ThemeProvider>
              <AuthProvider>
                <CascaAplicativo />
              </AuthProvider>
            </ThemeProvider>
          </AppProvider>
        </AnimatedSplashScreen>
      </MotionConfig>
    </LazyMotion>);
}
