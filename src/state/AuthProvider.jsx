import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authRuntime';
import { LockScreen } from '../ui/auth/LockScreen';
import { Onboarding } from '../ui/auth/Onboarding';
import { useTheme } from '../ui/ThemeProvider';
import { useApp } from './AppProvider';

const ContextoAuth = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const valor = useContext(ContextoAuth);
  if (!valor) throw new Error('useAuth fora do AuthProvider');
  return valor;
}

export function AuthProvider({ children }) {
  const { p } = useTheme();
  const { reloadSessionData, setAbaAtiva } = useApp();
  const [fase, setFase] = useState('carregando');
  const [perfil, setPerfil] = useState(null);

  const reloadProfile = useCallback(async () => {
    const pSalvo = await authService.getProfile();
    setPerfil(pSalvo);
    return pSalvo;
  }, []);

  useEffect(() => {
    let ativo = true;
    authService
      .getProfile()
      .then((perfilSalvo) => {
        if (!ativo) return;
        setPerfil(perfilSalvo);
        setFase(perfilSalvo ? 'bloqueado' : 'onboarding');
      })
      .catch(() => {
        if (ativo) setFase('onboarding');
      });
    return () => {
      ativo = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setPerfil(null);
    setAbaAtiva('inicio');
    setFase('onboarding');
    await reloadSessionData();
  }, [reloadSessionData, setAbaAtiva]);

  const valor = useMemo(
    () => ({
      supported: true,
      isUnlocked: fase === 'desbloqueado',
      name: perfil?.name ?? '',
      email: perfil?.email ?? '',
      biometricEnabled: perfil?.biometricEnabled ?? false,
      lock: () => {
        if (perfil) setFase('bloqueado');
      },
      logout,
      reloadProfile,
    }),
    [fase, perfil, logout, reloadProfile],
  );

  const bloqueadoOuOnboarding = fase !== 'desbloqueado';

  return (
    <ContextoAuth.Provider value={valor}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <div
          style={{
            flex: 1,
            display: bloqueadoOuOnboarding ? 'none' : 'flex',
            flexDirection: 'column',
          }}
          aria-hidden={bloqueadoOuOnboarding}
        >
          {children}
        </div>
        {fase === 'onboarding' && (
          <CamadaSobreposicao>
            <Onboarding
              onDone={async () => {
                await reloadProfile();
                await reloadSessionData();
                setFase('desbloqueado');
              }}
            />
          </CamadaSobreposicao>
        )}
        {fase === 'bloqueado' && perfil && (
          <CamadaSobreposicao>
            <LockScreen
              name={perfil.name}
              email={perfil.email}
              biometricEnabled={perfil.biometricEnabled}
              onUnlocked={() => setFase('desbloqueado')}
              onLogout={logout}
            />
          </CamadaSobreposicao>
        )}
        {fase === 'carregando' && (
          <CamadaSobreposicao>
            <div style={{ flex: 1, minHeight: '100vh', backgroundColor: p.bg }} />
          </CamadaSobreposicao>
        )}
      </div>
    </ContextoAuth.Provider>
  );
}

function CamadaSobreposicao({ children }) {
  const { p } = useTheme();
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: p.bg,
        zIndex: 1000,
        overflowY: 'auto',
      }}
    >
      {children}
    </div>
  );
}
