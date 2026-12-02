import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppProvider';
import { darkPalette, lightPalette } from './theme';
const ContextoTema = createContext({ p: darkPalette, scheme: 'dark' });
export function ThemeProvider({ children }) {
    const { settings } = useApp();
    const [prefereClaroSistema, setPrefereClaroSistema] = useState(() => {
        if (typeof window === 'undefined' || !window.matchMedia)
            return false;
        return window.matchMedia('(prefers-color-scheme: light)').matches;
    });
    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia)
            return;
        const midia = window.matchMedia('(prefers-color-scheme: light)');
        const aoMudar = (evento) => setPrefereClaroSistema(evento.matches);
        midia.addEventListener('change', aoMudar);
        return () => midia.removeEventListener('change', aoMudar);
    }, []);
    const esquema = settings.theme === 'system' ? (prefereClaroSistema ? 'light' : 'dark') : settings.theme;
    const paleta = esquema === 'light' ? lightPalette : darkPalette;
    useEffect(() => {
        document.body.style.backgroundColor = paleta.bg;
        document.body.style.color = paleta.text;
        document.documentElement.style.colorScheme = esquema;
        document.documentElement.style.setProperty('--finanze-surface-solid', paleta.surface);
        document.documentElement.style.setProperty('--finanze-scrim', esquema === 'light' ? 'rgba(15, 23, 42, 0.36)' : 'rgba(6, 10, 15, 0.58)');
        document.documentElement.style.setProperty('--finanze-skeleton-base', esquema === 'light' ? 'rgba(15, 23, 32, 0.07)' : 'rgba(143, 160, 179, 0.11)');
        document.documentElement.style.setProperty('--finanze-skeleton-highlight', esquema === 'light' ? 'rgba(255, 255, 255, 0.65)' : 'rgba(232, 238, 244, 0.08)');
    }, [paleta, esquema]);
    const valor = useMemo(() => ({ p: paleta, scheme: esquema }), [paleta, esquema]);
    return <ContextoTema.Provider value={valor}>{children}</ContextoTema.Provider>;
}
// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ContextoTema);
