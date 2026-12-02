/** Presets de física estilo Apple/macOS (molas criticamente amortecidas e momento). */
export const APPLE_SPRING = {
    type: 'spring',
    visualDuration: 0.34,
    bounce: 0,
};

export const APPLE_SNAPPY = {
    type: 'spring',
    visualDuration: 0.24,
    bounce: 0,
};

export const VARIANTES_BACKDROP = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
};

/** Modais e popovers animam apenas transform e opacity (sem filter) para custo mínimo de GPU. */
export const VARIANTES_MODAL = {
    initial: { opacity: 0, scale: 0.96, y: 6 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: 6 },
};

export const VARIANTES_POPOVER = {
    initial: { opacity: 0, scale: 0.96, y: -4 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: -4 },
};

/** Impede o Lenis de interceptar rolagem dentro de diálogos ou áreas marcadas manualmente. */
export function deveIgnorarLenis(node) {
    return Boolean(node?.closest?.('[role="dialog"], [data-lenis-prevent]'));
}

/** Configuração padrão do Lenis: suave no wheel do desktop, toque sempre nativo. */
export function criarOpcoesLenis(wrapper, content) {
    return {
        wrapper,
        content,
        eventsTarget: wrapper,
        autoRaf: true,
        smoothWheel: true,
        syncTouch: false,
        allowNestedScroll: true,
        lerp: 0.12,
        prevent: deveIgnorarLenis,
    };
}

/** Ativa preview visual de skeletons em desenvolvimento via `?skeleton=1` (sem atraso artificial em produção). */
export function isSkeletonPreview() {
    if (!import.meta.env.DEV || typeof window === 'undefined')
        return false;
    return new URLSearchParams(window.location.search).get('skeleton') === '1';
}
