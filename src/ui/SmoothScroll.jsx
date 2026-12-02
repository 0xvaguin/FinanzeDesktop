import React, { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { useReducedMotion } from 'motion/react';
import { criarOpcoesLenis } from './motion';

/**
 * Container de rolagem suave com Lenis no desktop (`smoothWheel: true`, `syncTouch: false`).
 * No mobile (`disabled`) ou com movimento reduzido, mantém rolagem nativa sem interceptação.
 */
export function SmoothScroll({ children, style, className, disabled = false, scrollKey }) {
    const containerRef = useRef(null);
    const conteudoRef = useRef(null);
    const lenisRef = useRef(null);
    const prefereReduzido = useReducedMotion();

    useEffect(() => {
        if (scrollKey === undefined)
            return;
        if (disabled) {
            if (typeof window !== 'undefined')
                window.scrollTo(0, 0);
            return;
        }
        if (lenisRef.current) {
            lenisRef.current.resize();
            lenisRef.current.scrollTo(0, { immediate: true });
        }
        else if (containerRef.current) {
            containerRef.current.scrollTop = 0;
        }
    }, [scrollKey, disabled]);

    useEffect(() => {
        if (disabled || prefereReduzido)
            return;
        const wrapper = containerRef.current;
        const content = conteudoRef.current;
        if (!wrapper || !content)
            return;

        const lenis = new Lenis(criarOpcoesLenis(wrapper, content));
        lenisRef.current = lenis;

        return () => {
            lenis.destroy();
            if (lenisRef.current === lenis)
                lenisRef.current = null;
        };
    }, [disabled, prefereReduzido]);

    if (disabled) {
        return (
            <div
                ref={containerRef}
                className={className}
                style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    ...style,
                }}
            >
                {children}
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            className={className}
            style={{
                overflowY: 'auto',
                overflowX: 'hidden',
                flex: 1,
                minHeight: 0,
                overscrollBehaviorY: 'contain',
                ...style,
            }}
        >
            <div
                ref={conteudoRef}
                style={{
                    minHeight: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                {children}
            </div>
        </div>
    );
}
