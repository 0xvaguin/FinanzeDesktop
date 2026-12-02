import React, { useEffect, useState } from 'react';
export function AnimatedSplashScreen({ children }) {
    const [visivel, setVisivel] = useState(true);
    const [saindo, setSaindo] = useState(false);
    useEffect(() => {
        const timerSaida = setTimeout(() => setSaindo(true), 800);
        const timerOcultar = setTimeout(() => setVisivel(false), 1200);
        return () => {
            clearTimeout(timerSaida);
            clearTimeout(timerOcultar);
        };
    }, []);
    return (<div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      {children}
      {visivel && (<div aria-hidden="true" style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: '#0B0F14',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 99999,
                pointerEvents: 'none',
                opacity: saindo ? 0 : 1,
                transition: 'opacity 0.4s ease',
            }}>
          <img src="/splash-icon.png" alt="Finanze" style={{
                width: 280,
                height: 70,
                objectFit: 'contain',
                transform: saindo ? 'scale(1)' : 'scale(0.96)',
                transition: 'transform 0.4s ease',
            }}/>
        </div>)}
    </div>);
}
