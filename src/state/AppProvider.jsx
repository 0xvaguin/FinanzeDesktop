import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createApiRepository } from '../data/apiRepository';
import { currentMonth } from '../domain/dates';
import { DEFAULT_SETTINGS } from '../domain/types';
import { authService } from '../services/authRuntime';
import { cleanupExportCache } from '../services/backupService';
import { useFinanceStore, withWriteThrough } from './financeStore';

const ContextoApp = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const valor = useContext(ContextoApp);
  if (!valor) throw new Error('useApp deve ser usado dentro do AppProvider');
  return valor;
}

export function AppProvider({ children }) {
  const repoBase = useMemo(() => createApiRepository(), []);
  const repositorio = useMemo(() => withWriteThrough(repoBase), [repoBase]);

  const [carregandoBanco, setCarregandoBanco] = useState(() => Boolean(authService.getToken()));
  const [configuracoes, setConfiguracoes] = useState(DEFAULT_SETTINGS);
  const [erroInicial, setErroInicial] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [mesSelecionado, setMesSelecionado] = useState(() => currentMonth());
  const [revisao, setRevisao] = useState(0);
  const [avisoToast, setAvisoToast] = useState(null);
  const [catalogo, setCatalogo] = useState({ accountSuggestions: [], categories: [] });
  const [abaAtiva, setAbaAtiva] = useState('inicio');
  const [telaAberta, setTelaAberta] = useState(null);
  const [searchFocusTick, setSearchFocusTick] = useState(0);
  const [searchQueryPreset, setSearchQueryPreset] = useState(null);
  const sequenciaToast = useRef(0);

  const carregarDadosDoUsuario = useCallback(async () => {
    const token = authService.getToken();
    if (!token) {
      setCarregandoBanco(false);
      setErroInicial(null);
      setCatalogo({ accountSuggestions: [], categories: [] });
      return;
    }
    setCarregandoBanco(true);
    setErroInicial(null);
    try {
      const dados = await repoBase.exportAll();
      useFinanceStore.getState().hydrate(dados);
      const configsSalvas = await repoBase.getSettings();
      cleanupExportCache();
      setConfiguracoes(configsSalvas);
      setRevisao((n) => n + 1);
      setCarregandoBanco(false);
    } catch (erro) {
      if (erro?.code === 'unauthorized') {
        await authService.logout();
        setCarregandoBanco(false);
        return;
      }
      setCarregandoBanco(false);
      setErroInicial(
        erro instanceof Error ? erro.message : 'Erro ao conectar ao banco de dados MySQL.',
      );
    }
  }, [repoBase]);

  useEffect(() => {
    let ativo = true;
    Promise.resolve().then(() => {
      if (ativo) void carregarDadosDoUsuario();
    });
    return () => {
      ativo = false;
    };
  }, [carregarDadosDoUsuario, tentativa]);

  useEffect(() => {
    if (!authService.getToken()) return;
    let ativo = true;
    Promise.all([repositorio.listAccountSuggestions(), repositorio.listCategories()])
      .then(([accountSuggestions, categories]) => {
        if (ativo) setCatalogo({ accountSuggestions, categories });
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [repositorio, revisao]);

  const bump = useCallback(() => setRevisao((n) => n + 1), []);
  const notify = useCallback((message, action) => {
    setAvisoToast({ id: ++sequenciaToast.current, message, action });
  }, []);
  const dismissToast = useCallback(() => setAvisoToast(null), []);

  const updateSettings = useCallback(
    async (proximo) => {
      setConfiguracoes(await repositorio.updateSettings(proximo));
    },
    [repositorio],
  );

  const refreshSettings = useCallback(async () => {
    if (!authService.getToken()) return;
    setConfiguracoes(await repositorio.getSettings());
  }, [repositorio]);

  const abrirTela = useCallback((nome, params = {}) => {
    setTelaAberta({ nome, params });
  }, []);

  const fecharTela = useCallback(() => {
    setTelaAberta(null);
  }, []);

  const selecionarAba = useCallback((aba) => {
    setTelaAberta(null);
    setAbaAtiva(aba);
  }, []);

  const goToSearch = useCallback((initialQuery) => {
    setTelaAberta(null);
    setAbaAtiva('extrato');
    setSearchQueryPreset(typeof initialQuery === 'string' ? initialQuery : null);
    setSearchFocusTick((n) => n + 1);
  }, []);

  const consumeSearchQueryPreset = useCallback(() => {
    setSearchQueryPreset(null);
  }, []);

  const valorContexto = useMemo(
    () => ({
      repo: repositorio,
      catalog: catalogo,
      settings: configuracoes,
      updateSettings,
      refreshSettings,
      reloadSessionData: carregarDadosDoUsuario,
      month: mesSelecionado,
      setMonth: setMesSelecionado,
      revision: revisao,
      bump,
      toast: avisoToast,
      notify,
      dismissToast,
      abaAtiva,
      setAbaAtiva: selecionarAba,
      telaAberta,
      abrirTela,
      fecharTela,
      searchFocusTick,
      searchQueryPreset,
      consumeSearchQueryPreset,
      goToSearch,
      loadingInitial: carregandoBanco,
    }),
    [
      repositorio,
      catalogo,
      configuracoes,
      updateSettings,
      refreshSettings,
      carregarDadosDoUsuario,
      mesSelecionado,
      revisao,
      bump,
      avisoToast,
      notify,
      dismissToast,
      abaAtiva,
      selecionarAba,
      telaAberta,
      abrirTela,
      fecharTela,
      searchFocusTick,
      searchQueryPreset,
      consumeSearchQueryPreset,
      goToSearch,
      carregandoBanco,
    ],
  );

  if (erroInicial) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#0B0F14',
          color: '#E8EEF4',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 12,
        }}
      >
        <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
          Não foi possível conectar ao MySQL
        </h2>
        <p style={{ color: '#8FA0B3', textAlign: 'center', margin: 0, maxWidth: 420 }}>
          {erroInicial}
        </p>
        <button
          type="button"
          onClick={() => setTentativa((n) => n + 1)}
          style={{
            minHeight: 44,
            padding: '0 20px',
            borderRadius: 10,
            border: 'none',
            backgroundColor: '#4ADE9A',
            color: '#06261A',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return <ContextoApp.Provider value={valorContexto}>{children}</ContextoApp.Provider>;
}
