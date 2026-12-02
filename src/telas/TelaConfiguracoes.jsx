import React, { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { formatDateBR, toLocalDateString, currentMonth, maskDateBR, parseDateBR, todayLocal } from '../domain/dates';
import { formatBRL } from '../domain/money';
import { validatePassword } from '../domain/pin';
import { exportBackupJson, exportTransactionsCsv, pickAndParseBackup } from '../services/backupService';
import { obterUrlApi, rotuloProvedorBanco, salvarUrlApi, testarConexaoApi } from '../services/apiService';
import { authService } from '../services/authRuntime';
import { useApp } from '../state/AppProvider';
import { useAuth } from '../state/AuthProvider';
import { ChangePinModal } from '../ui/auth/ChangePinModal';
import { Avatar, Button, Field, Icone, MoneyInput, Screen, SwitchToggle, Txt } from '../ui/components';
import { useRepoData } from '../ui/hooks';
import { APPLE_SNAPPY, APPLE_SPRING, VARIANTES_BACKDROP } from '../ui/motion';
import { radius, space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';

const OPCOES_TEMA = [
  { value: 'dark', label: 'Escuro' },
  { value: 'light', label: 'Claro' },
  { value: 'system', label: 'Sistema' },
];

const VARIANTES_SHEET = {
  initial: { opacity: 0, scale: 0.97, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, y: 8 },
};

function SettingsSection({ title, children }) {
  const { p } = useTheme();
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: p.muted,
          padding: '0 6px',
        }}
      >
        {title}
      </span>
      <div
        style={{
          backgroundColor: p.surface,
          borderRadius: 14,
          border: `1px solid ${p.border}`,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {children}
      </div>
    </section>
  );
}

function SettingsRow({ title, subtitle, leftExtra, right, onPress, disabled = false, isLast = false }) {
  const { p } = useTheme();
  const baseStyle = {
    width: '100%',
    minHeight: 56,
    padding: `${space.md}px ${space.lg}px`,
    border: 'none',
    borderBottom: isLast ? 'none' : `1px solid ${p.border}`,
    backgroundColor: 'transparent',
    color: p.text,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    textAlign: 'left',
    fontFamily: 'inherit',
  };

  const content = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: space.md, minWidth: 0, flex: 1 }}>
        {leftExtra}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: p.text, lineHeight: 1.35 }}>
            {title}
          </span>
          {subtitle ? (
            <span
              style={{
                fontSize: 12,
                color: p.muted,
                lineHeight: 1.4,
                fontVariantNumeric: 'tabular-nums',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {subtitle}
            </span>
          ) : null}
        </div>
      </div>
      {right ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: space.xs, flexShrink: 0 }}>
          {right}
        </div>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <m.button
        type="button"
        onClick={onPress}
        disabled={disabled}
        whileTap={disabled ? undefined : { scale: 0.985 }}
        transition={APPLE_SNAPPY}
        className="finanze-interactive-row"
        style={{
          ...baseStyle,
          cursor: disabled ? 'default' : 'pointer',
          opacity: disabled ? 0.55 : 1,
        }}
      >
        {content}
      </m.button>
    );
  }

  return <div style={baseStyle}>{content}</div>;
}

function FocusedModal({ open, onClose, maxWidth = 440, ariaLabel, children }) {
  const { p, scheme } = useTheme();
  return (
    <AnimatePresence>
      {open && (
        <m.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          variants={VARIANTES_BACKDROP}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={APPLE_SNAPPY}
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'var(--finanze-scrim)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: space.xl,
            zIndex: 1200,
          }}
        >
          <m.div
            onClick={(e) => e.stopPropagation()}
            variants={VARIANTES_SHEET}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={APPLE_SNAPPY}
            style={{
              backgroundColor: p.surface,
              borderRadius: radius.lg,
              padding: space.xl,
              display: 'flex',
              flexDirection: 'column',
              gap: space.md,
              border: `1px solid ${p.border}`,
              boxShadow: scheme === 'light' ? '0 20px 50px rgba(15, 23, 42, 0.18)' : '0 24px 64px rgba(0, 0, 0, 0.55)',
              width: '100%',
              maxWidth,
            }}
          >
            {children}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

function CompactActionButton({ label, onPress, disabled = false, danger = false, ariaLabel }) {
  const { p } = useTheme();
  return (
    <m.button
      type="button"
      aria-label={ariaLabel ?? label}
      onClick={onPress}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={APPLE_SNAPPY}
      className="finanze-nav-btn"
      style={{
        height: 32,
        padding: `0 ${space.md}px`,
        borderRadius: radius.sm,
        border: danger ? `1px solid color-mix(in srgb, ${p.danger} 35%, transparent)` : `1px solid ${p.border}`,
        backgroundColor: danger ? `color-mix(in srgb, ${p.danger} 10%, transparent)` : p.surface2,
        color: danger ? p.danger : p.text,
        fontSize: 13,
        fontWeight: 500,
        fontFamily: 'inherit',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </m.button>
  );
}

export function TelaConfiguracoes() {
  const { repo, settings, updateSettings, refreshSettings, bump, setMonth, abrirTela } = useApp();
  const auth = useAuth();
  const { p } = useTheme();

  const [modoDesktop, setModoDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 820 : true));
  const [modalAlterarPin, setModalAlterarPin] = useState(false);
  const [modalAlterarSenha, setModalAlterarSenha] = useState(false);
  const [modalSaldo, setModalSaldo] = useState(false);
  const [modalServidor, setModalServidor] = useState(false);

  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacaoNovaSenha, setConfirmacaoNovaSenha] = useState('');
  const [erroSenha, setErroSenha] = useState(null);

  const ultimoBackup = useRepoData(() => repo.getLastBackupAt(), []);
  const saldoInicialSalvo = useRepoData(() => repo.getOpeningBalance(), []);
  const [dataPadraoHoje] = useState(() => formatDateBR(todayLocal()));
  const [edicaoSaldo, setEdicaoSaldo] = useState(null);
  const [erroSaldoInicial, setErroSaldoInicial] = useState(null);
  const [urlServidor, setUrlServidor] = useState(() => obterUrlApi());
  const [statusApi, setStatusApi] = useState(null);

  const [fluxo, setFluxo] = useState(null);
  const [textoConfirmacao, setTextoConfirmacao] = useState('');
  const [backupFeitoAntes, setBackupFeitoAntes] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [problemasImportacao, setProblemasImportacao] = useState(null);
  const [contagensAtuais, setContagensAtuais] = useState(null);

  useEffect(() => {
    const aoRedimensionar = () => setModoDesktop(window.innerWidth >= 820);
    window.addEventListener('resize', aoRedimensionar);
    return () => window.removeEventListener('resize', aoRedimensionar);
  }, []);

  const dadosSaldoBase = saldoInicialSalvo.data;
  const saldoForm =
    edicaoSaldo && edicaoSaldo.origem === dadosSaldoBase
      ? edicaoSaldo
      : {
          centavos: dadosSaldoBase ? dadosSaldoBase.amountCents : 0,
          negativo: dadosSaldoBase ? dadosSaldoBase.amountCents < 0 : false,
          data: dadosSaldoBase ? formatDateBR(dadosSaldoBase.effectiveDate) : dataPadraoHoje,
        };
  const centavosSaldoInicial = saldoForm.centavos;
  const saldoInicialNegativo = saldoForm.negativo;
  const textoDataSaldoInicial = saldoForm.data;

  const atualizarSaldoForm = (patch) => {
    setEdicaoSaldo({
      origem: dadosSaldoBase,
      centavos: centavosSaldoInicial,
      negativo: saldoInicialNegativo,
      data: textoDataSaldoInicial,
      ...patch,
    });
  };

  useEffect(() => {
    let ativo = true;
    testarConexaoApi(urlServidor)
      .then((res) => {
        if (ativo) {
          const provedor = res.provider || null;
          const nomeBanco = res.database || res.banco || 'finanze';
          const rotulo = rotuloProvedorBanco(provedor);
          setStatusApi({
            ok: true,
            provider: provedor,
            msg: `${rotulo} ativo e conectado (Banco: ${nomeBanco})`,
          });
        }
      })
      .catch((err) => {
        if (ativo) {
          setStatusApi({ ok: false, provider: null, msg: `Falha na conexão: ${err.message}` });
        }
      });
    return () => {
      ativo = false;
    };
  }, [urlServidor]);

  useEffect(() => {
    const temModalAberto = modalSaldo || modalServidor || modalAlterarSenha || Boolean(problemasImportacao) || Boolean(fluxo);
    if (!temModalAberto)
      return;
    const aoTeclar = (e) => {
      if (e.key !== 'Escape' || ocupado)
        return;
      e.preventDefault();
      e.stopPropagation();
      if (fluxo)
        setFluxo(null);
      else if (problemasImportacao)
        setProblemasImportacao(null);
      else if (modalAlterarSenha)
        setModalAlterarSenha(false);
      else if (modalServidor)
        setModalServidor(false);
      else if (modalSaldo)
        setModalSaldo(false);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [modalSaldo, modalServidor, modalAlterarSenha, problemasImportacao, fluxo, ocupado]);

  const executarTarefa = async (tarefa, mensagemSucesso) => {
    setOcupado(true);
    setAviso(null);
    try {
      await tarefa();
      if (mensagemSucesso)
        setAviso(mensagemSucesso);
      ultimoBackup.reload();
      return true;
    } catch (erro) {
      setAviso(erro instanceof Error ? erro.message : 'Algo deu errado. Tente novamente.');
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const salvarSaldoInicial = async () => {
    const dataEfetiva = parseDateBR(textoDataSaldoInicial);
    if (!dataEfetiva) {
      setErroSaldoInicial('Informe uma data válida (dd/mm/aaaa).');
      return;
    }
    setErroSaldoInicial(null);
    const ok = await executarTarefa(async () => {
      await repo.setOpeningBalance({
        amountCents: saldoInicialNegativo ? -Math.abs(centavosSaldoInicial) : Math.abs(centavosSaldoInicial),
        effectiveDate: dataEfetiva,
      });
      saldoInicialSalvo.reload();
      bump();
    }, 'Saldo inicial salvo no MySQL.');
    if (ok) {
      setModalSaldo(false);
    }
  };

  const carregarContagens = async () => {
    const [transacoes, investimentos] = await Promise.all([repo.listAllTransactions(), repo.listInvestments()]);
    setContagensAtuais({ tx: transacoes.length, inv: investimentos.length });
  };

  const iniciarImportacao = () =>
    executarTarefa(async () => {
      const resultado = await pickAndParseBackup();
      if (!resultado)
        return;
      if (!resultado.ok) {
        setProblemasImportacao(resultado.issues.slice(0, 6).map((i) => `${i.path}: ${i.message}`));
        return;
      }
      await carregarContagens();
      setBackupFeitoAntes(false);
      setTextoConfirmacao('');
      setFluxo({ kind: 'import', data: resultado.data, summary: resultado.summary });
    });

  const iniciarLimpeza = () =>
    executarTarefa(async () => {
      await carregarContagens();
      setBackupFeitoAntes(false);
      setTextoConfirmacao('');
      setFluxo({ kind: 'clear' });
    });

  const exportarAntesDeAcaoDestrutiva = () =>
    executarTarefa(async () => {
      await exportBackupJson(repo);
      setBackupFeitoAntes(true);
    });

  const confirmarFluxo = () => {
    const fluxoAtual = fluxo;
    if (!fluxoAtual)
      return;
    void executarTarefa(
      async () => {
        if (fluxoAtual.kind === 'import')
          await repo.replaceAll(fluxoAtual.data);
        else
          await repo.clearAllData();
        await refreshSettings();
        setMonth(currentMonth());
        bump();
        setFluxo(null);
      },
      fluxoAtual.kind === 'import'
        ? 'Backup importado no MySQL. Seus dados foram substituídos.'
        : 'Todos os dados da sua conta foram apagados.',
    );
  };

  const salvarNovaSenha = async () => {
    setErroSenha(null);
    if (!senhaAtual) {
      setErroSenha('Informe sua senha atual.');
      return;
    }
    const v = validatePassword(novaSenha);
    if (!v.ok) {
      setErroSenha(v.message);
      return;
    }
    if (novaSenha !== confirmacaoNovaSenha) {
      setErroSenha('As senhas não conferem.');
      return;
    }
    setOcupado(true);
    const res = await authService.changePassword(senhaAtual, novaSenha);
    setOcupado(false);
    if (!res.ok) {
      setErroSenha(res.message || 'Não foi possível alterar a senha.');
      return;
    }
    setModalAlterarSenha(false);
    setSenhaAtual('');
    setNovaSenha('');
    setConfirmacaoNovaSenha('');
    setAviso('Senha da conta alterada com sucesso.');
  };

  const podeConfirmar = fluxo?.kind === 'clear' ? textoConfirmacao.trim() === 'APAGAR' : !!fluxo;
  const dataUltimoBackup = ultimoBackup.data
    ? formatDateBR(toLocalDateString(new Date(ultimoBackup.data)))
    : null;

  const resumoSaldo = dadosSaldoBase
    ? `${formatBRL(dadosSaldoBase.amountCents)} · válido desde ${formatDateBR(dadosSaldoBase.effectiveDate)}`
    : 'Não definido';

  const urlResumida = urlServidor.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const rotuloProvedor = rotuloProvedorBanco(statusApi?.ok ? statusApi.provider : null);
  const corStatusApi = !statusApi || statusApi.testing ? p.muted : statusApi.ok ? p.accent : p.danger;
  const rotuloStatusApi = !statusApi
    ? 'Verificando...'
    : statusApi.testing
      ? 'Testando...'
      : statusApi.ok
        ? 'Conectado'
        : 'Desconectado';

  return (
    <Screen>
      <div
        style={{
          width: '100%',
          maxWidth: 680,
          margin: '0 auto',
          padding: `${space.xl}px ${space.lg}px 96px`,
          display: 'flex',
          flexDirection: 'column',
          gap: space.xl,
        }}
      >
        <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2
            style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 600,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
              color: p.text,
            }}
          >
            Configurações
          </h2>
          <Txt variant="muted" style={{ fontSize: 13 }}>
            Conta, preferências financeiras e dados salvos no {rotuloProvedor}.
          </Txt>
        </header>

        {aviso && !fluxo && (
          <div
            role="status"
            style={{
              padding: `${space.sm + 2}px ${space.md}px`,
              borderRadius: radius.md,
              backgroundColor: p.surface,
              border: `1px solid ${p.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: space.sm,
            }}
          >
            <Txt style={{ fontSize: 13, color: p.accent }}>{aviso}</Txt>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setAviso(null)}
              className="finanze-icon-btn"
              style={{
                width: 28,
                height: 28,
                borderRadius: radius.sm,
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: p.muted,
              }}
            >
              <Icone nome="close-outline" tamanho={16} cor={p.muted} />
            </button>
          </div>
        )}

        {auth.supported && (
          <SettingsSection title="Conta e Segurança">
            <SettingsRow
              title={auth.name || 'Perfil'}
              subtitle={auth.email || undefined}
              leftExtra={<Avatar name={auth.name || auth.email} size={40} />}
              right={
                <>
                  <CompactActionButton
                    label="Bloquear"
                    ariaLabel="Bloquear agora"
                    onPress={auth.lock}
                  />
                  <CompactActionButton
                    label="Sair"
                    ariaLabel="Sair da conta"
                    onPress={auth.logout}
                  />
                </>
              }
            />
            <SettingsRow
              title="PIN de desbloqueio"
              subtitle="Protege o desbloqueio rápido"
              onPress={() => setModalAlterarPin(true)}
              right={
                <>
                  <span style={{ fontSize: 13, color: p.muted }}>Alterar</span>
                  <Icone nome="chevron-forward" tamanho={16} cor={p.muted} />
                </>
              }
            />
            <SettingsRow
              title="Senha de acesso"
              onPress={() => {
                setSenhaAtual('');
                setNovaSenha('');
                setConfirmacaoNovaSenha('');
                setErroSenha(null);
                setModalAlterarSenha(true);
              }}
              isLast
              right={
                <>
                  <span style={{ fontSize: 13, color: p.muted }}>Alterar</span>
                  <Icone nome="chevron-forward" tamanho={16} cor={p.muted} />
                </>
              }
            />
          </SettingsSection>
        )}

        <SettingsSection title="Preferências e Finanças">
          <SettingsRow
            title="Aparência"
            right={
              <div
                role="radiogroup"
                aria-label="Aparência"
                style={{
                  display: 'inline-flex',
                  padding: 3,
                  borderRadius: 10,
                  backgroundColor: p.surface2,
                  border: `1px solid ${p.border}`,
                  gap: 2,
                }}
              >
                {OPCOES_TEMA.map((opcao) => {
                  const selecionado = settings.theme === opcao.value;
                  return (
                    <m.button
                      key={opcao.value}
                      type="button"
                      role="radio"
                      aria-checked={selecionado}
                      onClick={() => {
                        updateSettings({ ...settings, theme: opcao.value }).catch(() =>
                          setAviso('Não foi possível salvar o tema.'),
                        );
                      }}
                      whileTap={{ scale: 0.97 }}
                      transition={APPLE_SNAPPY}
                      style={{
                        position: 'relative',
                        height: 28,
                        padding: `0 ${space.sm + 2}px`,
                        borderRadius: 7,
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: selecionado ? p.text : p.muted,
                        fontSize: 12,
                        fontWeight: selecionado ? 600 : 500,
                        fontFamily: 'inherit',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {selecionado && (
                        <m.span
                          layoutId="config-tema-pill"
                          transition={APPLE_SPRING}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 7,
                            backgroundColor: p.surface,
                            border: `1px solid ${p.border}`,
                            zIndex: 0,
                          }}
                        />
                      )}
                      <span style={{ position: 'relative', zIndex: 1 }}>{opcao.label}</span>
                    </m.button>
                  );
                })}
              </div>
            }
          />
          <SettingsRow
            title="Saldo inicial consolidado"
            subtitle={resumoSaldo}
            onPress={() => {
              setErroSaldoInicial(null);
              setModalSaldo(true);
            }}
            isLast
            right={
              <>
                <span style={{ fontSize: 13, color: p.muted }}>Editar</span>
                <Icone nome="chevron-forward" tamanho={16} cor={p.muted} />
              </>
            }
          />
        </SettingsSection>

        {!modoDesktop && (
          <SettingsSection title="Cadastros">
            <SettingsRow
              title="Orçamento geral e ajustes mensais"
              onPress={() => abrirTela('budgets')}
              right={<Icone nome="chevron-forward" tamanho={16} cor={p.muted} />}
            />
            <SettingsRow
              title="Categorias"
              onPress={() => abrirTela('manage')}
              isLast
              right={<Icone nome="chevron-forward" tamanho={16} cor={p.muted} />}
            />
          </SettingsSection>
        )}

        <SettingsSection title="Dados e Servidor">
          <SettingsRow
            title="Backup dos dados"
            subtitle={dataUltimoBackup ? `Último backup: ${dataUltimoBackup}` : 'Nunca exportado'}
            right={
              <>
                <CompactActionButton
                  label="JSON"
                  ariaLabel="Exportar backup em JSON"
                  disabled={ocupado}
                  onPress={() => executarTarefa(() => exportBackupJson(repo), 'Backup exportado.')}
                />
                <CompactActionButton
                  label="CSV"
                  ariaLabel="Exportar lançamentos em CSV"
                  disabled={ocupado}
                  onPress={() => executarTarefa(() => exportTransactionsCsv(repo), 'CSV exportado.')}
                />
                <CompactActionButton
                  label="Importar"
                  ariaLabel="Importar backup"
                  disabled={ocupado}
                  onPress={iniciarImportacao}
                />
              </>
            }
          />
          <SettingsRow
            title={statusApi?.ok ? `Servidor ${rotuloProvedor}` : 'Servidor API'}
            subtitle={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    backgroundColor: corStatusApi,
                    flexShrink: 0,
                  }}
                />
                <span>{rotuloStatusApi} · {urlResumida}</span>
              </span>
            }
            onPress={() => setModalServidor(true)}
            isLast
            right={
              <>
                <span style={{ fontSize: 13, color: p.muted }}>Configurar</span>
                <Icone nome="chevron-forward" tamanho={16} cor={p.muted} />
              </>
            }
          />
        </SettingsSection>

        <SettingsSection title="Zona de Perigo">
          <SettingsRow
            title="Apagar todos os dados"
            subtitle="Remove lançamentos, metas e ativos da conta"
            isLast
            right={
              <CompactActionButton
                label="Apagar tudo"
                danger
                disabled={ocupado}
                onPress={iniciarLimpeza}
              />
            }
          />
        </SettingsSection>

        <footer style={{ textAlign: 'center', paddingTop: space.xs }}>
          <Txt variant="muted" style={{ fontSize: 12 }}>
            Finanze 0.2.0 · Seus dados são salvos e isolados na sua conta ({rotuloProvedor}).
          </Txt>
        </footer>
      </div>

      <ChangePinModal
        visible={modalAlterarPin}
        onClose={() => setModalAlterarPin(false)}
        onChanged={() => {
          setModalAlterarPin(false);
          setAviso('PIN alterado com sucesso.');
        }}
      />

      <FocusedModal
        open={modalSaldo}
        onClose={() => !ocupado && setModalSaldo(false)}
        ariaLabel="Saldo inicial consolidado"
      >
        <Txt variant="heading">Saldo inicial consolidado</Txt>
        <Txt variant="muted" style={{ fontSize: 13 }}>
          Lançamentos anteriores à data informada não serão somados no saldo consolidado.
        </Txt>
        <MoneyInput
          label="Valor inicial"
          cents={Math.abs(centavosSaldoInicial)}
          onChange={(valor) => atualizarSaldoForm({ centavos: valor })}
        />
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Txt>Saldo negativo</Txt>
          <SwitchToggle
            accessibilityLabel="Saldo inicial negativo"
            value={saldoInicialNegativo}
            onValueChange={(valor) => atualizarSaldoForm({ negativo: valor })}
          />
        </div>
        <Field
          label="Válido desde"
          value={textoDataSaldoInicial}
          onChangeText={(valor) => atualizarSaldoForm({ data: maskDateBR(valor) })}
          placeholder="dd/mm/aaaa"
          maxLength={10}
        />
        {erroSaldoInicial ? <Txt color={p.danger}>{erroSaldoInicial}</Txt> : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: space.sm, marginTop: space.xs }}>
          <Button
            label="Cancelar"
            kind="secondary"
            onPress={() => setModalSaldo(false)}
            disabled={ocupado}
          />
          <Button
            label="Salvar"
            onPress={salvarSaldoInicial}
            loading={ocupado}
          />
        </div>
      </FocusedModal>

      <FocusedModal
        open={modalServidor}
        onClose={() => !ocupado && setModalServidor(false)}
        ariaLabel={`Servidor ${rotuloProvedor} (API)`}
      >
        <Txt variant="heading">Servidor {rotuloProvedor} (API)</Txt>
        <Txt variant="muted" style={{ fontSize: 13 }}>
          Todas as operações de leitura e gravação acontecem em tempo real no servidor conectado abaixo.
        </Txt>
        <Field
          label="URL da API"
          value={urlServidor}
          onChangeText={(novaUrl) => {
            setUrlServidor(novaUrl);
            salvarUrlApi(novaUrl);
          }}
          placeholder="http://localhost:3001"
        />
        {statusApi && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: corStatusApi,
                flexShrink: 0,
              }}
            />
            <Txt style={{ fontSize: 13 }} color={statusApi.ok ? p.accent : p.danger}>
              {statusApi.msg}
            </Txt>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: space.sm, marginTop: space.xs }}>
          <Button
            label="Fechar"
            kind="secondary"
            onPress={() => setModalServidor(false)}
            disabled={Boolean(statusApi?.testing)}
          />
          <Button
            label="Testar conexão"
            kind="secondary"
            disabled={ocupado}
            loading={Boolean(statusApi?.testing)}
            onPress={async () => {
              try {
                setStatusApi({ ok: true, testing: true, provider: statusApi?.provider ?? null, msg: 'Testando conexão...' });
                const res = await testarConexaoApi(urlServidor);
                const provedor = res.provider || null;
                const nomeBanco = res.database || res.banco || 'finanze';
                setStatusApi({
                  ok: true,
                  provider: provedor,
                  msg: `Conectado ao ${rotuloProvedorBanco(provedor)}! (Banco: ${nomeBanco})`,
                });
              } catch (err) {
                setStatusApi({ ok: false, provider: null, msg: `Falha: ${err.message}` });
              }
            }}
          />
        </div>
      </FocusedModal>

      <FocusedModal
        open={modalAlterarSenha}
        onClose={() => !ocupado && setModalAlterarSenha(false)}
        maxWidth={420}
        ariaLabel="Alterar senha da conta"
      >
        <Txt variant="heading">Alterar senha da conta</Txt>
        <Field
          label="Senha atual"
          type="password"
          value={senhaAtual}
          onChangeText={(t) => {
            setSenhaAtual(t);
            setErroSenha(null);
          }}
          placeholder="Sua senha atual"
        />
        <Field
          label="Nova senha (mínimo 6 caracteres)"
          type="password"
          value={novaSenha}
          onChangeText={(t) => {
            setNovaSenha(t);
            setErroSenha(null);
          }}
          placeholder="Nova senha"
        />
        <Field
          label="Confirmar nova senha"
          type="password"
          value={confirmacaoNovaSenha}
          onChangeText={(t) => {
            setConfirmacaoNovaSenha(t);
            setErroSenha(null);
          }}
          placeholder="Repita a nova senha"
          onSubmitEditing={salvarNovaSenha}
        />
        {erroSenha ? <Txt color={p.danger}>{erroSenha}</Txt> : null}
        <div style={{ display: 'flex', gap: space.sm }}>
          <Button
            label="Cancelar"
            kind="secondary"
            onPress={() => setModalAlterarSenha(false)}
            disabled={ocupado}
            style={{ flex: 1 }}
          />
          <Button
            label={ocupado ? 'Salvando...' : 'Salvar senha'}
            onPress={salvarNovaSenha}
            loading={ocupado}
            style={{ flex: 1 }}
          />
        </div>
      </FocusedModal>

      <FocusedModal
        open={Boolean(problemasImportacao)}
        onClose={() => setProblemasImportacao(null)}
        maxWidth={460}
        ariaLabel="Problemas na importação"
      >
        <Txt variant="heading">Não foi possível importar</Txt>
        <Txt variant="muted">Nada foi alterado. O arquivo tem problemas:</Txt>
        {(problemasImportacao ?? []).map((item) => (
          <Txt key={item} variant="muted">
            • {item}
          </Txt>
        ))}
        <Button label="Entendi" onPress={() => setProblemasImportacao(null)} />
      </FocusedModal>

      <FocusedModal
        open={Boolean(fluxo)}
        onClose={() => !ocupado && setFluxo(null)}
        maxWidth={460}
        ariaLabel={fluxo?.kind === 'import' ? 'Substituir todos os dados' : 'Apagar todos os dados'}
      >
        {fluxo && (
          <>
            <Txt variant="heading">
              {fluxo.kind === 'import' ? 'Substituir todos os dados?' : 'Apagar todos os dados?'}
            </Txt>
            {fluxo.kind === 'import' ? (
              <Txt variant="muted">
                Serão removidos {contagensAtuais?.tx ?? 0} lançamentos e {contagensAtuais?.inv ?? 0} ativos atuais e
                importados {fluxo.summary.transactionCount} lançamentos e {fluxo.summary.investmentCount} ativos
                (backup de {formatDateBR(toLocalDateString(new Date(fluxo.summary.exportedAt)))}).
              </Txt>
            ) : (
              <Txt variant="muted">
                Serão removidos {contagensAtuais?.tx ?? 0} lançamentos, {contagensAtuais?.inv ?? 0} ativos e as
                configurações. Esta ação não pode ser desfeita.
              </Txt>
            )}
            <Button
              label={backupFeitoAntes ? 'Backup atual exportado ✓' : 'Exportar backup atual antes'}
              kind="secondary"
              onPress={exportarAntesDeAcaoDestrutiva}
              disabled={ocupado || backupFeitoAntes}
            />
            {fluxo.kind === 'clear' && (
              <Field
                label="Digite APAGAR para confirmar"
                value={textoConfirmacao}
                onChangeText={setTextoConfirmacao}
              />
            )}
            {aviso ? (
              <Txt variant="muted" color={p.danger}>
                {aviso}
              </Txt>
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
              <Button
                label="Cancelar"
                kind="secondary"
                onPress={() => setFluxo(null)}
                disabled={ocupado}
                style={{ flex: 1 }}
              />
              <Button
                label={
                  backupFeitoAntes
                    ? fluxo.kind === 'import'
                      ? 'Substituir tudo'
                      : 'Apagar tudo'
                    : fluxo.kind === 'import'
                      ? 'Substituir sem backup'
                      : 'Apagar sem backup'
                }
                kind="danger"
                onPress={confirmarFluxo}
                disabled={ocupado || !podeConfirmar}
                style={{ flex: 1 }}
              />
            </div>
          </>
        )}
      </FocusedModal>
    </Screen>
  );
}
