import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useFinanceStore } from '../state/financeStore';
import { buildCommandSections } from './commandSearch';
import { Icone, Txt } from './components';
import { APPLE_SNAPPY, VARIANTES_BACKDROP } from './motion';
import { radius, space } from './theme';
import { useTheme } from './ThemeProvider';

const LISTBOX_ID = 'finanze-command-listbox';

const VARIANTES_SPOTLIGHT = {
    initial: { opacity: 0, scale: 0.97, y: -8 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.97, y: -8 },
};

function getOptionId(itemId) {
    return `cmd-opt-${itemId}`;
}

export function CommandPalette({
    open,
    onClose,
    onSelectAction,
    onSelectNavigation,
    onSelectTransaction,
    onSeeAllInExtrato,
    currentTab,
    currentScreen,
}) {
    const { p, scheme } = useTheme();
    const transactions = useFinanceStore((s) => s.transactions);
    const categories = useFinanceStore((s) => s.categories);

    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const [activeIndex, setActiveIndex] = useState(0);

    const inputRef = useRef(null);
    const previousFocusRef = useRef(null);
    const itemRefs = useRef(new Map());
    const lastPointerRef = useRef({ x: -1, y: -1 });
    const shouldRestoreFocusRef = useRef(false);

    const categoriesById = useMemo(() => {
        const map = {};
        for (const cat of categories) {
            map[cat.id] = cat;
        }
        return map;
    }, [categories]);

    const { sections, flatItems } = useMemo(() => buildCommandSections({
        query: deferredQuery,
        transactions,
        categoriesById,
        currentTab,
        currentScreen,
        scheme,
    }), [deferredQuery, transactions, categoriesById, currentTab, currentScreen, scheme]);

    const clampedIndex = flatItems.length > 0 ? Math.min(activeIndex, flatItems.length - 1) : -1;
    const activeItem = clampedIndex >= 0 ? flatItems[clampedIndex] : null;

    useEffect(() => {
        if (open) {
            previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            shouldRestoreFocusRef.current = false;
            lastPointerRef.current = { x: -1, y: -1 };
            const raf = requestAnimationFrame(() => {
                inputRef.current?.focus();
            });
            return () => cancelAnimationFrame(raf);
        }
        if (shouldRestoreFocusRef.current) {
            shouldRestoreFocusRef.current = false;
            const target = previousFocusRef.current;
            if (target && target.isConnected) {
                requestAnimationFrame(() => target.focus());
            }
        }
    }, [open]);

    useEffect(() => {
        if (!open || !activeItem)
            return;
        const el = itemRefs.current.get(activeItem.id);
        if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'nearest' });
        }
    }, [open, activeItem]);

    const closeWithFocusRestore = () => {
        shouldRestoreFocusRef.current = true;
        setQuery('');
        setActiveIndex(0);
        onClose();
    };

    const executeItem = (item) => {
        if (!item)
            return;
        setQuery('');
        setActiveIndex(0);
        onClose();
        if (item.kind === 'action') {
            onSelectAction(item.actionId);
            return;
        }
        if (item.kind === 'nav') {
            onSelectNavigation(item);
            return;
        }
        if (item.kind === 'transaction') {
            onSelectTransaction(item.transaction);
            return;
        }
        if (item.kind === 'see-all') {
            onSeeAllInExtrato(item.query);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeWithFocusRestore();
            return;
        }
        if (flatItems.length === 0)
            return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % flatItems.length);
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            executeItem(activeItem);
        }
    };

    const indexById = useMemo(() => {
        const map = new Map();
        flatItems.forEach((item, idx) => map.set(item.id, idx));
        return map;
    }, [flatItems]);

    return (
        <AnimatePresence>
            {open && (
                <m.div
                    variants={VARIANTES_BACKDROP}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={APPLE_SNAPPY}
                    onClick={closeWithFocusRestore}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'var(--finanze-scrim)',
                        zIndex: 950,
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'flex-start',
                        paddingTop: '14vh',
                        paddingLeft: 12,
                        paddingRight: 12,
                    }}
                >
                    <m.div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Busca rápida"
                        className="finanze-glass"
                        variants={VARIANTES_SPOTLIGHT}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        transition={APPLE_SNAPPY}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={handleKeyDown}
                        style={{
                            width: 'min(580px, calc(100vw - 24px))',
                            maxHeight: 'min(520px, 72vh)',
                            borderRadius: 16,
                            border: `1px solid color-mix(in srgb, ${p.border} 90%, transparent)`,
                            backgroundColor: `color-mix(in srgb, ${p.surface} 90%, transparent)`,
                            boxShadow: scheme === 'light'
                                ? '0 24px 60px rgba(15, 23, 42, 0.22)'
                                : '0 24px 64px rgba(0, 0, 0, 0.6)',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            color: p.text,
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: space.sm + 2,
                                padding: `${space.md}px ${space.lg}px`,
                                borderBottom: `1px solid ${p.border}`,
                                flexShrink: 0,
                            }}
                        >
                            <Icone nome="search-outline" tamanho={20} cor={p.muted} />
                            <input
                                ref={inputRef}
                                type="text"
                                role="combobox"
                                aria-expanded="true"
                                aria-controls={LISTBOX_ID}
                                aria-autocomplete="list"
                                aria-activedescendant={activeItem ? getOptionId(activeItem.id) : undefined}
                                aria-label="Buscar ações, telas e lançamentos"
                                placeholder="Buscar ações, telas ou lançamentos..."
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setActiveIndex(0);
                                }}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    border: 'none',
                                    outline: 'none',
                                    backgroundColor: 'transparent',
                                    color: p.text,
                                    fontFamily: 'inherit',
                                    fontSize: 16,
                                    fontWeight: 400,
                                    lineHeight: 1.4,
                                }}
                            />
                            {query && (
                                <button
                                    type="button"
                                    aria-label="Limpar busca"
                                    onClick={() => {
                                        setQuery('');
                                        setActiveIndex(0);
                                        inputRef.current?.focus();
                                    }}
                                    className="finanze-icon-btn"
                                    style={{
                                        width: 28,
                                        height: 28,
                                        borderRadius: radius.sm,
                                        border: 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        color: p.muted,
                                    }}
                                >
                                    <Icone nome="close-outline" tamanho={16} cor={p.muted} />
                                </button>
                            )}
                        </div>

                        <div
                            id={LISTBOX_ID}
                            role="listbox"
                            aria-label="Resultados da busca"
                            style={{
                                flex: 1,
                                overflowY: 'auto',
                                padding: `${space.sm}px`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: space.sm,
                            }}
                        >
                            {sections.length === 0 ? (
                                <div
                                    style={{
                                        padding: `${space.xl}px ${space.md}px`,
                                        textAlign: 'center',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 6,
                                    }}
                                >
                                    <Txt variant="heading" style={{ fontSize: 15 }}>
                                        Nenhum resultado encontrado
                                    </Txt>
                                    <Txt variant="muted" style={{ fontSize: 13 }}>
                                        Tente outro termo para ações, telas ou lançamentos.
                                    </Txt>
                                </div>
                            ) : (
                                sections.map((section) => (
                                    <div key={section.id} role="group" aria-label={section.title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        <Txt
                                            variant="label"
                                            style={{
                                                fontSize: 11,
                                                padding: `4px ${space.sm + 2}px`,
                                                color: p.muted,
                                            }}
                                        >
                                            {section.title}
                                        </Txt>
                                        {section.items.map((item) => {
                                            const itemIndex = indexById.get(item.id) ?? -1;
                                            const isSelected = itemIndex === clampedIndex;
                                            return (
                                                <button
                                                    key={item.id}
                                                    ref={(node) => {
                                                        if (node)
                                                            itemRefs.current.set(item.id, node);
                                                        else
                                                            itemRefs.current.delete(item.id);
                                                    }}
                                                    id={getOptionId(item.id)}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    onClick={() => executeItem(item)}
                                                    onMouseMove={(e) => {
                                                        if (e.clientX === lastPointerRef.current.x && e.clientY === lastPointerRef.current.y)
                                                            return;
                                                        lastPointerRef.current = { x: e.clientX, y: e.clientY };
                                                        if (itemIndex >= 0 && itemIndex !== clampedIndex) {
                                                            setActiveIndex(itemIndex);
                                                        }
                                                    }}
                                                    style={{
                                                        width: '100%',
                                                        minHeight: 44,
                                                        padding: `${space.sm}px ${space.sm + 4}px`,
                                                        borderRadius: radius.md,
                                                        border: 'none',
                                                        backgroundColor: isSelected
                                                            ? `color-mix(in srgb, ${p.accent} ${scheme === 'light' ? '16%' : '18%'}, transparent)`
                                                            : 'transparent',
                                                        color: p.text,
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: space.md,
                                                        cursor: 'pointer',
                                                        fontFamily: 'inherit',
                                                        textAlign: 'left',
                                                    }}
                                                >
                                                    {item.kind === 'transaction' ? (
                                                        <>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: space.sm + 2, minWidth: 0, flex: 1 }}>
                                                                <span
                                                                    aria-hidden="true"
                                                                    style={{
                                                                        width: 9,
                                                                        height: 9,
                                                                        borderRadius: '50%',
                                                                        backgroundColor: item.categoryColor,
                                                                        flexShrink: 0,
                                                                    }}
                                                                />
                                                                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                                                                    <span
                                                                        style={{
                                                                            fontSize: 14,
                                                                            fontWeight: 500,
                                                                            color: p.text,
                                                                            overflow: 'hidden',
                                                                            textOverflow: 'ellipsis',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {item.title}
                                                                    </span>
                                                                    <span
                                                                        style={{
                                                                            fontSize: 12,
                                                                            color: p.muted,
                                                                            overflow: 'hidden',
                                                                            textOverflow: 'ellipsis',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {item.categoryName} · {item.transaction.account} · {item.dateFormatted}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <span
                                                                style={{
                                                                    fontSize: 14,
                                                                    fontWeight: 600,
                                                                    fontVariantNumeric: 'tabular-nums',
                                                                    color: item.transaction.type === 'income' ? p.accent : p.text,
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                {item.transaction.type === 'income' ? `+${item.amountFormatted}` : `-${item.amountFormatted}`}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: space.sm + 2, minWidth: 0, flex: 1 }}>
                                                                <Icone
                                                                    nome={item.icon}
                                                                    tamanho={18}
                                                                    cor={isSelected ? p.accent : p.muted}
                                                                />
                                                                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                                                                    <span
                                                                        style={{
                                                                            fontSize: 14,
                                                                            fontWeight: 500,
                                                                            color: item.kind === 'see-all' ? p.accent : p.text,
                                                                            overflow: 'hidden',
                                                                            textOverflow: 'ellipsis',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {item.title}
                                                                    </span>
                                                                    {item.subtitle && (
                                                                        <span style={{ fontSize: 12, color: p.muted }}>
                                                                            {item.subtitle}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            {item.kind === 'nav' && item.isActive && (
                                                                <span
                                                                    style={{
                                                                        fontSize: 11,
                                                                        fontWeight: 600,
                                                                        padding: '2px 8px',
                                                                        borderRadius: radius.pill,
                                                                        backgroundColor: p.surface2,
                                                                        border: `1px solid ${p.border}`,
                                                                        color: p.accent,
                                                                        flexShrink: 0,
                                                                    }}
                                                                >
                                                                    Ativa
                                                                </span>
                                                            )}
                                                        </>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))
                            )}
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: space.md,
                                padding: `${space.sm}px ${space.lg}px`,
                                borderTop: `1px solid ${p.border}`,
                                backgroundColor: `color-mix(in srgb, ${p.surface2} 65%, transparent)`,
                                fontSize: 12,
                                color: p.muted,
                                flexShrink: 0,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: space.md, flexWrap: 'wrap' }}>
                                <span><strong style={{ color: p.text, fontWeight: 600 }}>↑↓</strong> navegar</span>
                                <span><strong style={{ color: p.text, fontWeight: 600 }}>↵</strong> selecionar</span>
                                <span><strong style={{ color: p.text, fontWeight: 600 }}>Esc</strong> fechar</span>
                            </div>
                        </div>
                    </m.div>
                </m.div>
            )}
        </AnimatePresence>
    );
}
