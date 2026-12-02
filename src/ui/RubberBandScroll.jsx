import React, { useEffect, useRef } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { APPLE_MOMENTUM, rubberband } from './motion';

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
    return Boolean(alvo.closest('input, textarea, select, [contenteditable="true"], [role="slider"]'));
}

/**
 * Container de rolagem com efeito elástico (rubber-banding) no topo e no fundo.
 * Zero re-render: o deslocamento vive em um MotionValue e é escrito direto no DOM.
 * Em repouso (y = 0) não há transform nem camada promovida (`will-change: auto`).
 */
export function RubberBandScroll({ children, style, className, maxOvershoot = OVERSHOOT_MAXIMO }) {
    const containerRef = useRef(null);
    const conteudoRef = useRef(null);
    const y = useMotionValue(0);
    const prefereReduzido = useReducedMotion();

    useEffect(() => {
        const elemento = containerRef.current;
        const conteudo = conteudoRef.current;
        if (!elemento || !conteudo)
            return;

        let overshootBruto = 0;
        let timerRetorno = null;
        let animacaoAtiva = null;
        let toqueAtivo = false;
        let ultimoToqueY = 0;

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

        const noTopo = () => elemento.scrollTop <= 0;
        const noFundo = () => elemento.scrollTop + elemento.clientHeight >= elemento.scrollHeight - 1;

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
            if (prefereReduzido)
                return;
            const emOverscroll = y.get() !== 0 || overshootBruto !== 0;
            const naBorda = (noTopo() && evento.deltaY < 0) || (noFundo() && evento.deltaY > 0);
            // Scroll normal: sai antes de qualquer trabalho (custo zero).
            if (!emOverscroll && !naBorda)
                return;
            if (evento.ctrlKey || Math.abs(evento.deltaY) < Math.abs(evento.deltaX))
                return;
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

        const aoIniciarToque = (evento) => {
            if (prefereReduzido || evento.touches.length !== 1)
                return;
            if (alvoInterativoDeEntrada(evento.target))
                return;
            toqueAtivo = true;
            ultimoToqueY = evento.touches[0].clientY;
            cancelarRetorno();
        };

        const aoMoverToque = (evento) => {
            if (!toqueAtivo || prefereReduzido || evento.touches.length !== 1)
                return;
            const atualY = evento.touches[0].clientY;
            const delta = atualY - ultimoToqueY;
            ultimoToqueY = atualY;
            const emOverscroll = y.get() !== 0;
            if (!emOverscroll && !((noTopo() && delta > 0) || (noFundo() && delta < 0)))
                return;
            if (!emOverscroll && temAncestralRolavelNoEixo(evento.target, elemento, -delta))
                return;
            if (evento.cancelable)
                evento.preventDefault();
            aplicarOvershoot(delta);
        };

        const aoFinalizarToque = () => {
            if (!toqueAtivo)
                return;
            toqueAtivo = false;
            iniciarRetorno();
        };

        // wheel/touchmove precisam de preventDefault no overscroll; os demais são passivos.
        elemento.addEventListener('wheel', aoRolar, { passive: false });
        elemento.addEventListener('touchstart', aoIniciarToque, { passive: true });
        elemento.addEventListener('touchmove', aoMoverToque, { passive: false });
        elemento.addEventListener('touchend', aoFinalizarToque, { passive: true });
        elemento.addEventListener('touchcancel', aoFinalizarToque, { passive: true });

        return () => {
            cancelarRetorno();
            cancelarAssinatura();
            aplicarEstilo(0);
            elemento.removeEventListener('wheel', aoRolar);
            elemento.removeEventListener('touchstart', aoIniciarToque);
            elemento.removeEventListener('touchmove', aoMoverToque);
            elemento.removeEventListener('touchend', aoFinalizarToque);
            elemento.removeEventListener('touchcancel', aoFinalizarToque);
        };
    }, [maxOvershoot, prefereReduzido, y]);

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
