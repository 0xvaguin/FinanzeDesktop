import React, { useEffect } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useApp } from '../state/AppProvider';
import { MIN_TOUCH, radius, space } from './theme';
import { useTheme } from './ThemeProvider';
import { APPLE_SPRING } from './motion';
/** Aviso temporario no rodape. Com acao (Desfazer) fica 6 s; sem acao, 2,5 s. */
export function ToastHost() {
    const { toast, dismissToast } = useApp();
    const { p } = useTheme();
    useEffect(() => {
        if (!toast)
            return;
        const temporizador = setTimeout(dismissToast, toast.action ? 6000 : 2500);
        return () => clearTimeout(temporizador);
    }, [toast, dismissToast]);
    return (<div style={{
            position: 'fixed',
            left: space.lg,
            right: space.lg,
            bottom: 84,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 1300,
        }}>
      <AnimatePresence>
        {toast && (<m.div key={toast.id} role="alert" aria-live="polite" className="finanze-glass" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }} transition={APPLE_SPRING} style={{
                pointerEvents: 'auto',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.md,
                backgroundColor: `color-mix(in srgb, ${p.surface2} 86%, transparent)`,
                border: `1px solid color-mix(in srgb, ${p.border} 85%, transparent)`,
                borderRadius: radius.md,
                paddingLeft: space.lg,
                paddingRight: toast.action ? 0 : space.lg,
                minHeight: MIN_TOUCH,
                width: '100%',
                maxWidth: 480,
                boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45)',
            }}>
            <span style={{ flex: 1, color: p.text, fontSize: 14 }}>{toast.message}</span>
            {toast.action ? (<button type="button" aria-label={toast.action.label} onClick={() => {
                    const acao = toast.action;
                    dismissToast();
                    acao?.onPress();
                }} style={{
                    minHeight: MIN_TOUCH,
                    padding: `0 ${space.lg}px`,
                    backgroundColor: 'transparent',
                    border: 'none',
                    color: p.accent,
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                }}>
                {toast.action.label}
              </button>) : null}
          </m.div>)}
      </AnimatePresence>
    </div>);
}
