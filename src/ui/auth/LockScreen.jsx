import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { APPLE_SNAPPY, APPLE_SPRING, VARIANTES_BACKDROP, VARIANTES_MODAL, VARIANTES_POPOVER } from '../motion';
import { PIN_LENGTH, isLocked, validatePin } from '../../domain/pin';
import { authService } from '../../services/authRuntime';
import { Button, Field, Icone, Spinner, Txt } from '../components';
import { MIN_TOUCH, radius, space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { PinDots, PinPad } from './PinPad';

const formatarTempoRestante = (ms) => {
  const segundos = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
};

export function LockScreen({ name, email, onUnlocked, onLogout }) {
  const { p } = useTheme();
  const [pin, setPin] = useState('');
  const [mensagem, setMensagem] = useState(null);
  const [bloqueadoAte, setBloqueadoAte] = useState(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [ocupado, setOcupado] = useState(false);

  const [esqueciPin, setEsqueciPin] = useState(false);
  const [senhaConta, setSenhaConta] = useState('');
  const [novoPin, setNovoPin] = useState('');
  const [erroReset, setErroReset] = useState(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef(null);
  const botaoMenuRef = useRef(null);

  const estaBloqueado = isLocked(bloqueadoAte, agora);

  const estiloItemMenu = {
    width: '100%',
    minHeight: MIN_TOUCH,
    padding: `${space.sm}px ${space.md}px`,
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: radius.sm,
    cursor: 'pointer',
    textAlign: 'left',
    fontFamily: 'inherit',
    display: 'flex',
    alignItems: 'center',
  };

  useEffect(() => {
    if (!menuAberto) return;
    const aoClicarFora = (evento) => {
      if (menuRef.current && !menuRef.current.contains(evento.target)) {
        setMenuAberto(false);
      }
    };
    const aoPressionarTecla = (evento) => {
      if (evento.key === 'Escape') {
        setMenuAberto(false);
        botaoMenuRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', aoClicarFora);
    document.addEventListener('keydown', aoPressionarTecla);
    return () => {
      document.removeEventListener('pointerdown', aoClicarFora);
      document.removeEventListener('keydown', aoPressionarTecla);
    };
  }, [menuAberto]);

  useEffect(() => {
    authService.getProfile().then((perfil) => {
      if (perfil && perfil.lockedUntil) setBloqueadoAte(perfil.lockedUntil);
    });
  }, []);

  useEffect(() => {
    if (!estaBloqueado) return;
    const intervalo = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(intervalo);
  }, [estaBloqueado]);

  const verificarPin = async (valor) => {
    setOcupado(true);
    const resultado = await authService.verifyPin(valor);
    setOcupado(false);
    setPin('');
    if (resultado.ok) {
      onUnlocked();
      return;
    }
    setAgora(Date.now());
    if (resultado.reason === 'locked') {
      setBloqueadoAte(resultado.lockedUntil);
      setMensagem(null);
    } else if (resultado.reason === 'wrong') {
      setBloqueadoAte(resultado.lockedUntil);
      setMensagem(
        resultado.lockedUntil
          ? 'PIN incorreto.'
          : `PIN incorreto. ${resultado.attemptsBeforeLock} ${resultado.attemptsBeforeLock === 1 ? 'tentativa' : 'tentativas'} antes do bloqueio temporário.`,
      );
    } else {
      setMensagem(resultado.message || 'Não foi possível validar o PIN.');
    }
  };

  const aoAlterarPin = (valor) => {
    setPin(valor);
    setMensagem(null);
    if (valor.length === PIN_LENGTH) {
      void verificarPin(valor);
    }
  };

  const redefinirPinComSenha = async () => {
    setErroReset(null);
    if (!senhaConta) {
      setErroReset('Informe a senha da sua conta.');
      return;
    }
    const vPin = validatePin(novoPin);
    if (!vPin.ok) {
      setErroReset(vPin.message);
      return;
    }
    setOcupado(true);
    const res = await authService.resetPinWithPassword(senhaConta, novoPin);
    setOcupado(false);
    if (!res.ok) {
      setErroReset(res.message || 'Não foi possível redefinir o PIN.');
      return;
    }
    setBloqueadoAte(null);
    setEsqueciPin(false);
    onUnlocked();
  };

  return (
    <div
      style={{
        position: 'relative',
        minHeight: '100vh',
        padding: space.xl,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xl,
        backgroundColor: p.bg,
      }}
    >
      <div
        ref={menuRef}
        style={{
          position: 'absolute',
          top: space.lg,
          right: space.lg,
          zIndex: 20,
        }}
      >
        <button
          ref={botaoMenuRef}
          type="button"
          aria-label="Opções da tela de bloqueio"
          title="Opções"
          aria-expanded={menuAberto}
          aria-haspopup="dialog"
          onClick={() => setMenuAberto((aberto) => !aberto)}
          style={{
            backgroundColor: 'transparent',
            border: 'none',
            padding: 8,
            minWidth: MIN_TOUCH,
            minHeight: MIN_TOUCH,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: p.muted,
          }}
        >
          <Icone nome="settings-outline" tamanho={22} cor={p.muted} />
        </button>

        <AnimatePresence>
          {menuAberto && (
            <m.div
              role="dialog"
              aria-label="Opções de acesso"
              className="finanze-glass"
              variants={VARIANTES_POPOVER}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={APPLE_SNAPPY}
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                right: 0,
                transformOrigin: 'top right',
                backgroundColor: `color-mix(in srgb, ${p.surface} 88%, transparent)`,
                border: `1px solid color-mix(in srgb, ${p.border} 85%, transparent)`,
                borderRadius: radius.md,
                boxShadow: '0 14px 36px rgba(0, 0, 0, 0.32)',
                minWidth: 210,
                padding: space.xs,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuAberto(false);
                  setSenhaConta('');
                  setNovoPin('');
                  setErroReset(null);
                  setEsqueciPin(true);
                }}
                style={estiloItemMenu}
              >
                <Txt>Esqueci meu PIN</Txt>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuAberto(false);
                    onLogout();
                  }}
                  style={estiloItemMenu}
                >
                  <Txt color={p.danger}>Sair / Trocar de conta</Txt>
                </button>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.xs }}>
        <Icone nome="lock-closed-outline" tamanho={44} cor={p.accent} />
        <Txt variant="title">Olá, {name}</Txt>
        {email ? <Txt variant="muted">{email}</Txt> : null}
        <Txt variant="muted">Digite seu PIN para desbloquear</Txt>
      </div>

      <PinDots length={pin.length} error={!!mensagem} />

      <div style={{ minHeight: 40, display: 'flex', alignItems: 'center', gap: space.sm }} aria-live="polite" aria-busy={ocupado || undefined}>
        {ocupado ? (
          <Spinner size="sm" label="Verificando PIN" />
        ) : estaBloqueado && bloqueadoAte ? (
          <Txt color={p.warn} style={{ textAlign: 'center' }}>
            Muitas tentativas. Tente novamente em {formatarTempoRestante(bloqueadoAte - agora)}.
          </Txt>
        ) : mensagem ? (
          <Txt color={p.danger} style={{ textAlign: 'center' }}>
            {mensagem}
          </Txt>
        ) : null}
      </div>

      <PinPad value={pin} onChange={aoAlterarPin} disabled={ocupado || estaBloqueado || esqueciPin} />

      <AnimatePresence>
        {esqueciPin && (
          <m.div
            role="dialog"
            aria-modal="true"
            variants={VARIANTES_BACKDROP}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={APPLE_SNAPPY}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'var(--finanze-scrim)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: space.xl,
              zIndex: 1400,
            }}
          >
            <m.div
              variants={VARIANTES_MODAL}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={APPLE_SPRING}
              style={{
                backgroundColor: p.surface,
                borderRadius: radius.lg,
                padding: space.xl,
                display: 'flex',
                flexDirection: 'column',
                gap: space.md,
                border: `1px solid ${p.border}`,
                width: '100%',
                maxWidth: 420,
              }}
            >
            <Txt variant="heading">Redefinir PIN com sua senha</Txt>
            <Txt variant="muted">
              Confirme a senha da sua conta ({email || name}) para definir um novo PIN de 6 dígitos. Seus dados no MySQL permanecem intactos.
            </Txt>
            <Field
              label="Senha da conta"
              type="password"
              value={senhaConta}
              onChangeText={(t) => {
                setSenhaConta(t);
                setErroReset(null);
              }}
              placeholder="Sua senha"
            />
            <Field
              label="Novo PIN (6 dígitos)"
              inputMode="numeric"
              maxLength={6}
              value={novoPin}
              onChangeText={(t) => {
                setNovoPin(t.replace(/\D/g, ''));
                setErroReset(null);
              }}
              placeholder="Ex.: 482915"
              onSubmitEditing={redefinirPinComSenha}
            />
            {erroReset ? (
              <Txt variant="muted" color={p.danger}>
                {erroReset}
              </Txt>
            ) : null}
            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
              <Button
                label="Cancelar"
                kind="secondary"
                onPress={() => setEsqueciPin(false)}
                disabled={ocupado}
                style={{ flex: 1 }}
              />
              <Button
                label={ocupado ? 'Salvando...' : 'Salvar novo PIN'}
                onPress={redefinirPinComSenha}
                loading={ocupado}
                style={{ flex: 1 }}
              />
            </div>
          </m.div>
        </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
