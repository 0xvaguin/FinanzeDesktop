import React, { useState } from 'react';
import { PIN_LENGTH, validateEmail, validateName, validatePassword, validatePin } from '../../domain/pin';
import { authService } from '../../services/authRuntime';
import { Button, Chip, Field, Icone, Txt } from '../components';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';
import { PinDots, PinPad } from './PinPad';

export function Onboarding({ onDone }) {
  const { p } = useTheme();
  const [modo, setModo] = useState('login'); // 'login' | 'cadastro'
  const [etapa, setEtapa] = useState('dados'); // 'dados' | 'pin' | 'confirmar'
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacaoSenha, setConfirmacaoSenha] = useState('');
  const [pin, setPin] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const entrarNaConta = async () => {
    const vEmail = validateEmail(email);
    if (!vEmail.ok) {
      setErro(vEmail.message);
      return;
    }
    if (!senha) {
      setErro('Informe sua senha.');
      return;
    }
    setOcupado(true);
    setErro(null);
    const resultado = await authService.login({ email: vEmail.value, password: senha });
    if (!resultado.ok) {
      setErro(resultado.message || 'E-mail ou senha incorretos.');
      setOcupado(false);
      return;
    }
    await onDone();
  };

  const avancarParaPin = () => {
    const vNome = validateName(nome);
    if (!vNome.ok) {
      setErro(vNome.message);
      return;
    }
    const vEmail = validateEmail(email);
    if (!vEmail.ok) {
      setErro(vEmail.message);
      return;
    }
    const vSenha = validatePassword(senha);
    if (!vSenha.ok) {
      setErro(vSenha.message);
      return;
    }
    if (senha !== confirmacaoSenha) {
      setErro('As senhas não conferem.');
      return;
    }
    setErro(null);
    setPin('');
    setConfirmacao('');
    setEtapa('pin');
  };

  const finalizarCadastro = async (pinValidado) => {
    setOcupado(true);
    const resultado = await authService.register({
      name: nome,
      email,
      password: senha,
      pin: pinValidado,
      biometricEnabled: false,
    });
    if (!resultado.ok) {
      setErro(resultado.message || 'Não foi possível criar sua conta.');
      setOcupado(false);
      setEtapa('dados');
      return;
    }
    await onDone();
  };

  const aoDigitarPin = (valor) => {
    setPin(valor);
    setErro(null);
    if (valor.length === PIN_LENGTH) {
      const checagem = validatePin(valor);
      if (!checagem.ok) {
        setErro(checagem.message);
        setPin('');
        return;
      }
      setEtapa('confirmar');
    }
  };

  const aoConfirmarPin = (valor) => {
    setConfirmacao(valor);
    setErro(null);
    if (valor.length === PIN_LENGTH) {
      if (valor !== pin) {
        setErro('Os PINs não conferem. Tente de novo.');
        setConfirmacao('');
        setPin('');
        setEtapa('pin');
        return;
      }
      void finalizarCadastro(valor);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: space.xl,
        backgroundColor: p.bg,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          display: 'flex',
          flexDirection: 'column',
          gap: space.lg,
        }}
      >
        {etapa === 'dados' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.sm }}>
              <Icone nome="wallet-outline" tamanho={52} cor={p.accent} />
              <Txt variant="title">Bem-vindo ao Finanze</Txt>
              <Txt variant="muted" style={{ textAlign: 'center' }}>
                Acesse sua conta pessoal no banco de dados MySQL ou crie seu cadastro seguro.
              </Txt>
            </div>

            <div style={{ display: 'flex', gap: space.sm, justifyContent: 'center' }}>
              <Chip
                label="Entrar na conta"
                selected={modo === 'login'}
                onPress={() => {
                  setModo('login');
                  setErro(null);
                }}
              />
              <Chip
                label="Criar conta"
                selected={modo === 'cadastro'}
                onPress={() => {
                  setModo('cadastro');
                  setErro(null);
                }}
              />
            </div>

            {modo === 'login' ? (
              <>
                <Field
                  label="E-mail"
                  type="email"
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    setErro(null);
                  }}
                  placeholder="seu@email.com"
                  autoFocus
                />
                <Field
                  label="Senha"
                  type="password"
                  value={senha}
                  onChangeText={(t) => {
                    setSenha(t);
                    setErro(null);
                  }}
                  placeholder="Sua senha"
                  onSubmitEditing={entrarNaConta}
                />
                {erro ? (
                  <Txt color={p.danger} style={{ textAlign: 'center' }}>
                    {erro}
                  </Txt>
                ) : null}
                <Button label={ocupado ? 'Entrando...' : 'Entrar'} onPress={entrarNaConta} disabled={ocupado} />
              </>
            ) : (
              <>
                <Field
                  label="Como podemos te chamar?"
                  value={nome}
                  onChangeText={(t) => {
                    setNome(t);
                    setErro(null);
                  }}
                  maxLength={40}
                  placeholder="Seu nome"
                  autoFocus
                />
                <Field
                  label="E-mail"
                  type="email"
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    setErro(null);
                  }}
                  placeholder="seu@email.com"
                />
                <Field
                  label="Senha (mínimo 6 caracteres)"
                  type="password"
                  value={senha}
                  onChangeText={(t) => {
                    setSenha(t);
                    setErro(null);
                  }}
                  placeholder="Crie uma senha"
                />
                <Field
                  label="Confirmar senha"
                  type="password"
                  value={confirmacaoSenha}
                  onChangeText={(t) => {
                    setConfirmacaoSenha(t);
                    setErro(null);
                  }}
                  placeholder="Repita a senha"
                  onSubmitEditing={avancarParaPin}
                />
                {erro ? (
                  <Txt color={p.danger} style={{ textAlign: 'center' }}>
                    {erro}
                  </Txt>
                ) : null}
                <Button label="Continuar para criar PIN" onPress={avancarParaPin} disabled={ocupado} />
              </>
            )}
          </>
        )}

        {(etapa === 'pin' || etapa === 'confirmar') && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.sm }}>
              <Txt variant="title">{etapa === 'pin' ? 'Crie seu PIN de bloqueio' : 'Confirme seu PIN'}</Txt>
              <Txt variant="muted" style={{ textAlign: 'center' }}>
                {etapa === 'pin'
                  ? `${PIN_LENGTH} dígitos para desbloqueio rápido, sem repetir nem usar sequência.`
                  : 'Digite o mesmo PIN novamente.'}
              </Txt>
            </div>
            <PinDots length={(etapa === 'pin' ? pin : confirmacao).length} error={!!erro} />
            {erro ? (
              <Txt color={p.danger} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                {erro}
              </Txt>
            ) : null}
            <PinPad
              value={etapa === 'pin' ? pin : confirmacao}
              onChange={etapa === 'pin' ? aoDigitarPin : aoConfirmarPin}
              disabled={ocupado}
            />
            <Button
              label="Voltar aos dados"
              kind="secondary"
              disabled={ocupado}
              onPress={() => {
                setPin('');
                setConfirmacao('');
                setErro(null);
                setEtapa('dados');
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
