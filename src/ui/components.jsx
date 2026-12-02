import React from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
    IoAdd,
    IoAnalyticsOutline,
    IoArrowBack,
    IoArrowDownOutline,
    IoArrowUpOutline,
    IoBackspaceOutline,
    IoCheckmarkCircleOutline,
    IoChevronBack,
    IoChevronDown,
    IoChevronForward,
    IoCloseOutline,
    IoFingerPrintOutline,
    IoFlagOutline,
    IoHomeOutline,
    IoListOutline,
    IoLockClosedOutline,
    IoMenuOutline,
    IoNotificationsOutline,
    IoSearchOutline,
    IoSettingsOutline,
    IoTrendingUpOutline,
    IoWalletOutline,
} from 'react-icons/io5';
import { addMonths, formatMonthLabel } from '../domain/dates';
import { MAX_CENTS, formatBRL } from '../domain/money';
import { MIN_TOUCH, radius, space } from './theme';
import { useTheme } from './ThemeProvider';
import { APPLE_SNAPPY, APPLE_SPRING, VARIANTES_BACKDROP, VARIANTES_MODAL } from './motion';

const ICONES = {
    'home-outline': IoHomeOutline,
    'list-outline': IoListOutline,
    'trending-up-outline': IoTrendingUpOutline,
    'settings-outline': IoSettingsOutline,
    add: IoAdd,
    'chevron-back': IoChevronBack,
    'chevron-forward': IoChevronForward,
    'chevron-down': IoChevronDown,
    'wallet-outline': IoWalletOutline,
    'lock-closed-outline': IoLockClosedOutline,
    'backspace-outline': IoBackspaceOutline,
    'finger-print-outline': IoFingerPrintOutline,
    'close-outline': IoCloseOutline,
    'arrow-back': IoArrowBack,
    'search-outline': IoSearchOutline,
    'notifications-outline': IoNotificationsOutline,
    'menu-outline': IoMenuOutline,
    'arrow-up-outline': IoArrowUpOutline,
    'arrow-down-outline': IoArrowDownOutline,
    'analytics-outline': IoAnalyticsOutline,
    'flag-outline': IoFlagOutline,
    'checkmark-circle-outline': IoCheckmarkCircleOutline,
};

export function Icone({ nome, tamanho = 22, cor, }) {
    const { p } = useTheme();
    const corFinal = cor ?? p.text;
    const Componente = ICONES[nome];
    if (!Componente)
        return null;
    return <Componente size={tamanho} color={corFinal} style={{ flexShrink: 0 }}/>;
}
export function Screen({ children, style, }) {
    const { p } = useTheme();
    return (<div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: p.bg,
            color: p.text,
            minHeight: '100%',
            position: 'relative',
            ...style,
        }}>
      {children}
    </div>);
}
export function Card({ children, style, className, }) {
    const { p } = useTheme();
    const classes = className ? `finanze-contain ${className}` : 'finanze-contain';
    return (<div className={classes} style={{
            backgroundColor: p.surface,
            borderRadius: radius.lg,
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.sm,
            border: `1px solid ${p.border}`,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.12)',
            ...style,
        }}>
      {children}
    </div>);
}
export function Txt({ variant = 'body', color, style, numberOfLines, children, ...rest }) {
    const { p } = useTheme();
    const estilosBase = {
        title: { fontSize: 22, fontWeight: 500, color: p.text, lineHeight: 1.25 },
        heading: { fontSize: 16, fontWeight: 400, color: p.text, lineHeight: 1.35 },
        body: { fontSize: 15, fontWeight: 300, color: p.text, lineHeight: 1.45 },
        muted: { fontSize: 13, fontWeight: 300, color: p.muted, lineHeight: 1.45 },
        label: {
            fontSize: 12,
            fontWeight: 500,
            color: p.muted,
            textTransform: 'uppercase',
            letterSpacing: 0.6,
            lineHeight: 1.3,
        },
        big: {
            fontSize: 32,
            fontWeight: 500,
            color: p.text,
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.2,
        },
    };
    const estiloTruncado = numberOfLines === 1
        ? {
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        }
        : {};
    return (<span aria-label={rest.accessibilityLabel} aria-live={rest.accessibilityLiveRegion} style={{
            display: 'block',
            ...estilosBase[variant],
            ...(color ? { color } : {}),
            ...estiloTruncado,
            ...style,
        }}>
      {children}
    </span>);
}
export function Spinner({ size = 'sm', color, label = 'Carregando' }) {
    const { p } = useTheme();
    const px = size === 'md' ? 22 : 16;
    const stroke = color ?? p.accent;
    return (<svg width={px} height={px} viewBox="0 0 24 24" fill="none" role="status" aria-label={label} style={{
            animation: 'finanze-spin 0.75s linear infinite',
            flexShrink: 0,
            display: 'inline-block',
        }}>
      <circle cx="12" cy="12" r="9.5" stroke={stroke} strokeOpacity="0.22" strokeWidth="2.5"/>
      <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" stroke={stroke} strokeWidth="2.5" strokeLinecap="round"/>
    </svg>);
}
export function Button({ label, onPress, kind = 'primary', disabled, loading = false, style, }) {
    const { p } = useTheme();
    const corFundo = kind === 'primary' ? p.accent : kind === 'danger' ? p.danger : p.surface2;
    const corTexto = kind === 'secondary' ? p.text : kind === 'danger' ? '#FFFFFF' : p.onAccent;
    const inativo = disabled || loading;
    return (<m.button type="button" aria-label={label} aria-busy={loading || undefined} disabled={inativo} onClick={onPress} whileTap={inativo ? undefined : { scale: 0.97 }} whileHover={inativo ? undefined : { scale: 1.01 }} transition={APPLE_SNAPPY} style={{
            minHeight: MIN_TOUCH,
            borderRadius: radius.md,
            backgroundColor: corFundo,
            color: corTexto,
            border: kind === 'secondary' ? `1px solid ${p.border}` : 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.sm,
            padding: `0 ${space.lg}px`,
            fontWeight: 500,
            fontSize: 15,
            cursor: inativo ? 'not-allowed' : 'pointer',
            opacity: inativo ? 0.65 : 1,
            fontFamily: 'inherit',
            ...style,
        }}>
      {loading ? <Spinner size="sm" color={corTexto} label={label}/> : null}
      <span>{label}</span>
    </m.button>);
}
export function Chip({ label, selected, onPress, color, layoutId, }) {
    const { p } = useTheme();
    const corAtiva = color ?? p.accent;
    return (<m.button type="button" aria-label={label} aria-pressed={!!selected} onClick={onPress} whileTap={{ scale: 0.97 }} transition={APPLE_SNAPPY} style={{
            position: 'relative',
            minHeight: MIN_TOUCH,
            padding: `0 ${space.md}px`,
            borderRadius: radius.pill,
            border: `1px solid ${selected ? corAtiva : p.border}`,
            backgroundColor: layoutId ? 'transparent' : selected ? p.surface2 : 'transparent',
            display: 'inline-flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 14,
            color: selected ? p.text : p.muted,
            fontWeight: selected ? 500 : 400,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            overflow: 'hidden',
        }}>
      {layoutId && selected ? (<m.span layoutId={layoutId} transition={APPLE_SPRING} style={{
                position: 'absolute',
                inset: 0,
                borderRadius: radius.pill,
                backgroundColor: p.surface2,
                zIndex: 0,
            }}/>) : null}
      {color ? (<span style={{
                position: 'relative',
                zIndex: 1,
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: color,
                display: 'inline-block',
            }}/>) : null}
      <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
    </m.button>);
}
export function Pill({ label, tone = 'muted' }) {
    const { p } = useTheme();
    const cor = tone === 'warn' ? p.warn : p.muted;
    return (<span style={{
            border: `1px solid ${cor}`,
            borderRadius: radius.pill,
            padding: '1px 8px',
            color: cor,
            fontSize: 11,
            fontWeight: 400,
            display: 'inline-flex',
            alignItems: 'center',
        }}>
      {label}
    </span>);
}
export function IconButton({ icon, label, onPress, style, className, }) {
    const { p } = useTheme();
    const classes = className ? `finanze-icon-btn ${className}` : 'finanze-icon-btn';
    return (<m.button type="button" aria-label={label} title={label} onClick={onPress} className={classes} whileTap={{ scale: 0.93 }} whileHover={{ scale: 1.04 }} transition={APPLE_SNAPPY} style={{
            width: MIN_TOUCH,
            height: MIN_TOUCH,
            borderRadius: radius.md,
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: p.text,
            ...style,
        }}>
      <Icone nome={icon} tamanho={22} cor={p.text}/>
    </m.button>);
}
export function Fab({ onPress, label = 'Novo lançamento', }) {
    const { p } = useTheme();
    return (<m.button type="button" aria-label={label} title={label} onClick={onPress} className="finanze-fab" whileTap={{ scale: 0.93 }} whileHover={{ scale: 1.05 }} transition={APPLE_SNAPPY} style={{
            position: 'fixed',
            right: 24,
            bottom: 84,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: p.accent,
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.4)',
            cursor: 'pointer',
            zIndex: 100,
        }}>
      <Icone nome="add" tamanho={28} cor={p.onAccent}/>
    </m.button>);
}
export function MonthSwitcher({ month, onChange, }) {
    const rotulo = formatMonthLabel(month);
    const rotuloCapitalizado = rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
    return (<div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        }}>
      <IconButton icon="chevron-back" label="Mês anterior" onPress={() => onChange(addMonths(month, -1))}/>
      <Txt variant="heading">{rotuloCapitalizado}</Txt>
      <IconButton icon="chevron-forward" label="Próximo mês" onPress={() => onChange(addMonths(month, 1))}/>
    </div>);
}
export function EmptyState({ title, message, action, }) {
    return (<div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: space.sm,
            padding: space.xl,
        }}>
      <Txt variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Txt>
      {message ? (<Txt variant="muted" style={{ textAlign: 'center', maxWidth: 420 }}>
          {message}
        </Txt>) : null}
      {action ? <div style={{ marginTop: 4 }}>{action}</div> : null}
    </div>);
}
export function Field({ label, error, style, value, onChangeText, onSubmitEditing, placeholder, maxLength, autoFocus, inputMode, type = 'text' }) {
    const { p } = useTheme();
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Txt variant="label">{label}</Txt>
      <input type={type} aria-label={label} value={value ?? ''} placeholder={placeholder} maxLength={maxLength} autoFocus={autoFocus} inputMode={inputMode} onChange={(e) => onChangeText?.(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && onSubmitEditing) {
                e.preventDefault();
                onSubmitEditing();
            }
        }} style={{
            minHeight: MIN_TOUCH,
            borderRadius: radius.md,
            border: `1px solid ${error ? p.danger : p.border}`,
            backgroundColor: p.surface,
            color: p.text,
            padding: `0 ${space.md}px`,
            fontSize: 16,
            fontFamily: 'inherit',
            outline: 'none',
            width: '100%',
            boxSizing: 'border-box',
            ...style,
        }}/>
      {error ? (<Txt variant="muted" color={p.danger}>
          {error}
        </Txt>) : null}
    </div>);
}
/** Campo monetario "estilo caixa": so digitos; o texto exibido e sempre R$ 0,00 -> centavos. */
export function MoneyInput({ label, cents, onChange, error, autoFocus, }) {
    const { p } = useTheme();
    return (<Field label={label} error={error} autoFocus={autoFocus} inputMode="numeric" value={formatBRL(cents)} onChangeText={(texto) => {
            const digitos = texto.replace(/\D/g, '').replace(/^0+/, '');
            const proximo = digitos === '' ? 0 : Number(digitos);
            if (digitos.length <= 12 && proximo <= MAX_CENTS) {
                onChange(proximo);
            }
        }} style={{ fontSize: 24, fontWeight: 500, color: p.text }}/>);
}
export function SwitchToggle({ value, onValueChange, disabled, accessibilityLabel, }) {
    const { p } = useTheme();
    return (<button type="button" role="switch" aria-checked={value} aria-label={accessibilityLabel} disabled={disabled} onClick={() => !disabled && onValueChange(!value)} style={{
            width: 50,
            height: 28,
            borderRadius: 14,
            backgroundColor: value ? p.accent : p.surface2,
            border: `1px solid ${value ? p.accent : p.border}`,
            padding: 2,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.5 : 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            transition: 'background-color 0.15s ease',
            flexShrink: 0,
        }}>
      <m.span animate={{ x: value ? 22 : 0 }} transition={APPLE_SNAPPY} style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: value ? p.onAccent : p.muted,
            display: 'block',
        }}/>
    </button>);
}
export function ConfirmDialog({ visible, title, message, confirmLabel, destructive, loading = false, onConfirm, onCancel, }) {
    const { p } = useTheme();
    return (<AnimatePresence>
      {visible && (<m.div role="dialog" aria-modal="true" onClick={loading ? undefined : onCancel} variants={VARIANTES_BACKDROP} initial="initial" animate="animate" exit="exit" transition={APPLE_SNAPPY} style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'var(--finanze-scrim)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: space.xl,
                zIndex: 1200,
            }}>
          <m.div onClick={(e) => e.stopPropagation()} variants={VARIANTES_MODAL} initial="initial" animate="animate" exit="exit" transition={APPLE_SPRING} style={{
                backgroundColor: p.surface,
                borderRadius: radius.lg,
                padding: space.xl,
                display: 'flex',
                flexDirection: 'column',
                gap: space.md,
                border: `1px solid ${p.border}`,
                width: '100%',
                maxWidth: 420,
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
            }}>
            <Txt variant="heading">{title}</Txt>
            <Txt variant="muted">{message}</Txt>
            <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
              <Button label="Cancelar" kind="secondary" disabled={loading} onPress={onCancel} style={{ flex: 1 }}/>
              <Button label={confirmLabel} kind={destructive ? 'danger' : 'primary'} loading={loading} onPress={onConfirm} style={{ flex: 1 }}/>
            </div>
          </m.div>
        </m.div>)}
    </AnimatePresence>);
}
export function LoadingState() {
    return (<div role="status" aria-busy="true" style={{ padding: space.xl, display: 'flex', justifyContent: 'center' }}>
      <Spinner size="md" label="Carregando"/>
    </div>);
}

/** Selo compacto de status (accent, secondary, warn, danger, neutral). */
export function Badge({ label, tone = 'neutral', style, }) {
    const { p } = useTheme();
    const tons = {
        accent: {
            backgroundColor: `color-mix(in srgb, ${p.accent} 16%, transparent)`,
            color: p.accent,
            borderColor: `color-mix(in srgb, ${p.accent} 34%, transparent)`,
        },
        secondary: {
            backgroundColor: p.surface2,
            color: p.text,
            borderColor: p.border,
        },
        warn: {
            backgroundColor: `color-mix(in srgb, ${p.warn} 16%, transparent)`,
            color: p.warn,
            borderColor: `color-mix(in srgb, ${p.warn} 34%, transparent)`,
        },
        danger: {
            backgroundColor: `color-mix(in srgb, ${p.danger} 16%, transparent)`,
            color: p.danger,
            borderColor: `color-mix(in srgb, ${p.danger} 34%, transparent)`,
        },
        neutral: {
            backgroundColor: 'transparent',
            color: p.muted,
            borderColor: p.border,
        },
    };
    const estiloTom = tons[tone] ?? tons.neutral;
    return (<span style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.pill,
            padding: '2px 10px',
            fontSize: 11,
            fontWeight: 400,
            lineHeight: 1.4,
            borderWidth: 1,
            borderStyle: 'solid',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            ...estiloTom,
            ...style,
        }}>
      {label}
    </span>);
}

/** Barra de progresso acessível com largura visual limitada entre 0 e 100%. */
export function ProgressBar({ value, max = 100, color, trackColor, height = 8, ariaLabel, }) {
    const { p } = useTheme();
    const maxSeguro = Number.isFinite(max) && max > 0 ? max : 100;
    const valorSeguro = Number.isFinite(value) ? Math.max(0, value) : 0;
    const percentual = Math.min(100, Math.max(0, (valorSeguro / maxSeguro) * 100));
    const larguraVisual = valorSeguro <= 0 ? 0 : Math.max(2, percentual);
    const valorAtual = Math.min(maxSeguro, Math.round(valorSeguro * 100) / 100);
    return (<div role="progressbar" aria-label={ariaLabel} aria-valuemin={0} aria-valuemax={maxSeguro} aria-valuenow={valorAtual} style={{
            height,
            borderRadius: radius.pill,
            backgroundColor: trackColor ?? p.surface2,
            overflow: 'hidden',
            width: '100%',
        }}>
      <div style={{
            height: '100%',
            width: `${larguraVisual}%`,
            backgroundColor: color ?? p.accent,
            borderRadius: radius.pill,
            transition: 'width 0.25s ease',
        }}/>
    </div>);
}

function extrairIniciais(name) {
    const limpo = String(name ?? '').trim();
    if (!limpo)
        return 'F';
    const partes = limpo.split(/\s+/).filter(Boolean);
    if (partes.length === 1)
        return ([...partes[0]][0] ?? 'F').toUpperCase();
    const primeira = [...partes[0]][0] ?? '';
    const ultima = [...partes[partes.length - 1]][0] ?? '';
    return `${primeira}${ultima}`.toUpperCase() || 'F';
}

/** Avatar circular exibindo 1 ou 2 iniciais em caixa alta. */
export function Avatar({ name, size = 32, style, }) {
    const { p } = useTheme();
    const iniciais = extrairIniciais(name);
    return (<span style={{
            width: size,
            height: size,
            borderRadius: '50%',
            backgroundColor: p.surface2,
            border: `1px solid ${p.border}`,
            color: p.text,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: Math.max(11, Math.round(size * 0.4)),
            fontWeight: 400,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: 0.4,
            userSelect: 'none',
            flexShrink: 0,
            ...style,
        }}>
      {iniciais}
    </span>);
}
