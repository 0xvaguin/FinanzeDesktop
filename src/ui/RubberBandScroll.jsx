import React, { useEffect, useRef } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { APPLE_MOMENTUM, deveInterceptarOverscrollRoda, rubberband } from './motion';

const CONSTANTE_RESISTENCIA = 0.38;
const OVERSHOOT_MAXIMO = 48;
const IDLE_RETORNO_MS = 80;

function temAncestralRolavelNoEixo(alvo, limite, deltaY) {
    let atual = alvo instanceof Element ? alvo : null;
    while (atual && atual !== limite) {
        const overflowY = window.getComputedStyle(atual).overflowY;
        const podeRolar = (overflowY === 'auto' || overflowY === 'scroll') && atual.scrollHeight > atual.clientHeight + 1;
        if (podeRolar) {
            if (deltaY < 0 && atual.scrollTop > 0)
                return true;
            if (deltaY > 0 && atual.scrollTop + atual.clientHeight < atual.scrollHeight - 1)
                return true;
        }
        atual = atual.parentElement;
    }
    return false;
}

function alvoInterativoDeEntrada(alvo) {
    if (!(alvo instanceof Element))
        return false;
    return Boolean(alvo.closest('input, textarea, select, [contenteditable="true"], [role="slider"], [role="dialog"]'));
}

/**
 * Container de rolagem com efeito elástico (rubber-banding) apenas para wheel no desktop.
 * Em mobile (`disabled`) ou dispositivos touch, deixa a rolagem e física nativas do navegador intactas.
 */
export function RubberBandScroll({ children, style, className, maxOvershoot = OVERSHOOT_MAXIMO, disabled = false, scrollKey }) {
    const containerRef = useRef(null);
    const conteudoRef = useRef(null);
    const y = useMotionValue(0);
    const prefereReduzido = useReducedMotion();

    useEffect(() => {
        if (scrollKey === undefined)
            return;
        if (disabled) {
            if (typeof window !== 'undefined')
                window.scrollTo(0, 0);
            return;
        }
        if (containerRef.current)
            containerRef.current.scrollTop = 0;
        y.set(0);
        if (conteudoRef.current) {
            conteudoRef.current.style.transform = 'none';
            conteudoRef.current.style.willChange = 'auto';
        }
    }, [scrollKey, disabled, y]);

    useEffect(() => {
        const elemento = containerRef.current;
        const conteudo = conteudoRef.current;
        if (!elemento || !conteudo)
            return;

        if (disabled) {
            y.set(0);
            conteudo.style.transform = 'none';
            conteudo.style.willChange = 'auto';
            return;
        }

        let overshootBruto = 0;
        let timerRetorno = null;
        let animacaoAtiva = null;

        const aplicarEstilo = (valor) => {
            if (valor === 0) {
                conteudo.style.transform = 'none';
                conteudo.style.willChange = 'auto';
            }
            else {
                conteudo.style.transform = `translate3d(0, ${valor}px, 0)`;
                conteudo.style.willChange = 'transform';
            }
        };
        const cancelarAssinatura = y.on('change', aplicarEstilo);

        const cancelarRetorno = () => {
            if (timerRetorno !== null) {
                clearTimeout(timerRetorno);
                timerRetorno = null;
            }
            if (animacaoAtiva) {
                animacaoAtiva.stop();
                animacaoAtiva = null;
            }
        };

        const iniciarRetorno = () => {
            cancelarRetorno();
            overshootBruto = 0;
            if (y.get() === 0)
                return;
            animacaoAtiva = animate(y, 0, {
                ...APPLE_MOMENTUM,
                onComplete: () => {
                    animacaoAtiva = null;
                    y.set(0);
                    aplicarEstilo(0);
                },
            });
        };

        const aplicarOvershoot = (deltaBruto) => {
            cancelarRetorno();
            const dimensao = Math.max(240, elemento.clientHeight);
            overshootBruto += deltaBruto;
            const deslocamento = rubberband(overshootBruto, dimensao, CONSTANTE_RESISTENCIA);
            y.set(Math.max(-maxOvershoot, Math.min(maxOvershoot, deslocamento)));
        };

        const aoRolar = (evento) => {
            const emOverscroll = y.get() !== 0 || overshootBruto !== 0;
            if (!deveInterceptarOverscrollRoda({
                disabled,
                prefereReduzido,
                scrollTop: elemento.scrollTop,
                clientHeight: elemento.clientHeight,
                scrollHeight: elemento.scrollHeight,
                deltaX: evento.deltaX,
                deltaY: evento.deltaY,
                emOverscroll,
                ctrlKey: evento.ctrlKey,
            })) {
                return;
            }
            if (alvoInterativoDeEntrada(evento.target))
                return;
            if (!emOverscroll && temAncestralRolavelNoEixo(evento.target, elemento, evento.deltaY))
                return;

            evento.preventDefault();
            aplicarOvershoot(-evento.deltaY * 0.45);
            if (emOverscroll &&
                ((overshootBruto > 0 && evento.deltaY > 0 && y.get() <= 0.5) ||
                    (overshootBruto < 0 && evento.deltaY < 0 && y.get() >= -0.5))) {
                overshootBruto = 0;
                y.set(0);
                return;
            }
            timerRetorno = setTimeout(iniciarRetorno, IDLE_RETORNO_MS);
        };

        // Apenas wheel no desktop: toque usa rolagem e overscroll nativos sem preventDefault.
        elemento.addEventListener('wheel', aoRolar, { passive: false });

        return () => {
            cancelarRetorno();
            cancelarAssinatura();
            aplicarEstilo(0);
            elemento.removeEventListener('wheel', aoRolar);
        };
    }, [disabled, maxOvershoot, prefereReduzido, y]);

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
                    transform: 'none',
                    willChange: 'auto',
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
