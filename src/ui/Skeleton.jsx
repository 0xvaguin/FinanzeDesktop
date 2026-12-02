import React from 'react';
import { radius, space } from './theme';
import { useTheme } from './ThemeProvider';

/** Bloco retangular de skeleton com shimmer GPU-friendly (sem backdrop-filter). */
export function SkeletonBlock({ width = '100%', height = 16, borderRadius = radius.sm, style }) {
    return (
        <div
            aria-hidden="true"
            className="finanze-skeleton"
            style={{
                width,
                height,
                borderRadius,
                flexShrink: 0,
                ...style,
            }}
        />
    );
}

/** Conjunto de linhas de texto em proporções naturais. */
export function SkeletonText({ lines = 2, widths, lineHeight = 13, gap = 8, style }) {
    const largurasPadrao = ['100%', '78%', '62%', '85%'];
    return (
        <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap, width: '100%', ...style }}>
            {Array.from({ length: lines }, (_, idx) => {
                const largura = widths?.[idx] ?? largurasPadrao[idx % largurasPadrao.length];
                return <SkeletonBlock key={idx} width={largura} height={lineHeight} borderRadius={6} />;
            })}
        </div>
    );
}

/** Placeholder circular para ícones, avatares e marcadores de categoria. */
export function SkeletonCircle({ size = 36, style }) {
    return (
        <div
            aria-hidden="true"
            className="finanze-skeleton"
            style={{
                width: size,
                height: size,
                borderRadius: '50%',
                flexShrink: 0,
                ...style,
            }}
        />
    );
}

/** Card estrutural de skeleton espelhando exatamente o raio, borda, padding e superfície de `Card`. */
export function SkeletonCard({ children, style, className }) {
    const { p } = useTheme();
    const classes = className ? `finanze-contain ${className}` : 'finanze-contain';
    return (
        <div
            aria-hidden="true"
            className={classes}
            style={{
                backgroundColor: p.surface,
                borderRadius: radius.lg,
                padding: space.lg,
                display: 'flex',
                flexDirection: 'column',
                gap: space.sm,
                border: `1px solid ${p.border}`,
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.12)',
                ...style,
            }}
        >
            {children}
        </div>
    );
}
