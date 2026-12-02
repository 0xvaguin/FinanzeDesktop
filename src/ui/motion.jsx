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

export const APPLE_MOMENTUM = {
    type: 'spring',
    visualDuration: 0.42,
    bounce: 0.18,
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

/** Fórmula assintótica de resistência elástica estilo Apple/iOS. */
export function rubberband(overshoot, dimension, constant = 0.55) {
    if (dimension <= 0 || overshoot === 0)
        return 0;
    return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Decide se um evento `wheel` deve acionar rubber-band; nunca intercepta containers sem rolagem. */
export function deveInterceptarOverscrollRoda({
    disabled = false,
    prefereReduzido = false,
    scrollTop = 0,
    clientHeight = 0,
    scrollHeight = 0,
    deltaX = 0,
    deltaY = 0,
    emOverscroll = false,
    ctrlKey = false,
}) {
    if (disabled || prefereReduzido || ctrlKey)
        return false;
    if (scrollHeight <= clientHeight + 1)
        return false;
    if (Math.abs(deltaY) < Math.abs(deltaX) || deltaY === 0)
        return false;
    const noTopo = scrollTop <= 0;
    const noFundo = scrollTop + clientHeight >= scrollHeight - 1;
    return emOverscroll || (noTopo && deltaY < 0) || (noFundo && deltaY > 0);
}

/** Ativa preview visual de skeletons em desenvolvimento via `?skeleton=1` (sem atraso artificial em produção). */
export function isSkeletonPreview() {
    if (!import.meta.env.DEV || typeof window === 'undefined')
        return false;
    return new URLSearchParams(window.location.search).get('skeleton') === '1';
}
