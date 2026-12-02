import React, { useEffect, useState } from 'react';
import { PIN_LENGTH } from '../../domain/pin';
import { Icone } from '../components';
import { space } from '../theme';
import { useTheme } from '../ThemeProvider';
export function PinDots({ length, error }) {
    const { p } = useTheme();
    return (<div aria-label={`${length} de ${PIN_LENGTH} dígitos informados`} style={{ display: 'flex', flexDirection: 'row', gap: space.md, justifyContent: 'center' }}>
      {Array.from({ length: PIN_LENGTH }, (_, indice) => (<div key={indice} style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                border: `1.5px solid ${error ? p.danger : p.accent}`,
                backgroundColor: indice < length ? (error ? p.danger : p.accent) : 'transparent',
                transition: 'background-color 0.12s ease',
            }}/>))}
    </div>);
}
/** Teclado numerico proprio (com suporte ao clique e ao teclado fisico do PC). */
export function PinPad({ value, onChange, disabled, leftSlot, }) {
    const { p } = useTheme();
    const [modoDesktop, setModoDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 820 : true));
    useEffect(() => {
        const aoRedimensionar = () => setModoDesktop(window.innerWidth >= 820);
        window.addEventListener('resize', aoRedimensionar);
        return () => window.removeEventListener('resize', aoRedimensionar);
    }, []);
    const digitar = (digito) => {
        if (!disabled && value.length < PIN_LENGTH) {
            onChange(value + digito);
        }
    };
    const apagarUltimo = () => {
        if (!disabled && value.length > 0) {
            onChange(value.slice(0, -1));
        }
    };
    useEffect(() => {
        const aoTeclar = (evento) => {
            if (disabled)
                return;
            const tag = evento.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || evento.target?.isContentEditable)
                return;
            if (/^[0-9]$/.test(evento.key)) {
                evento.preventDefault();
                if (value.length < PIN_LENGTH)
                    onChange(value + evento.key);
            }
            else if (evento.key === 'Backspace') {
                evento.preventDefault();
                if (value.length > 0)
                    onChange(value.slice(0, -1));
            }
        };
        window.addEventListener('keydown', aoTeclar);
        return () => window.removeEventListener('keydown', aoTeclar);
    }, [disabled, value, onChange]);
    if (modoDesktop) {
        return leftSlot ? <div style={{ display: 'flex', justifyContent: 'center' }}>{leftSlot}</div> : null;
    }
    const estiloTecla = {
        width: 76,
        height: 76,
        borderRadius: 38,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: p.surface,
        border: `1px solid ${p.border}`,
        opacity: disabled ? 0.4 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'inherit',
    };
    const renderizarDigito = (digito) => (<button key={digito} type="button" aria-label={digito} disabled={disabled} onClick={() => digitar(digito)} style={estiloTecla}>
      <span style={{ color: p.text, fontSize: 26, fontWeight: 600 }}>{digito}</span>
    </button>);
    return (<div style={{ display: 'flex', flexDirection: 'column', gap: space.md, alignItems: 'center' }}>
      {[
            ['1', '2', '3'],
            ['4', '5', '6'],
            ['7', '8', '9'],
        ].map((linha) => (<div key={linha.join('')} style={{ display: 'flex', flexDirection: 'row', gap: space.lg }}>
          {linha.map(renderizarDigito)}
        </div>))}
      <div style={{ display: 'flex', flexDirection: 'row', gap: space.lg }}>
        <div style={{ width: 76, height: 76, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {leftSlot}
        </div>
        {renderizarDigito('0')}
        <button type="button" aria-label="Apagar último dígito" disabled={disabled || value.length === 0} onClick={apagarUltimo} style={{
            ...estiloTecla,
            backgroundColor: 'transparent',
            border: 'none',
            opacity: disabled || value.length === 0 ? 0.3 : 1,
        }}>
          <Icone nome="backspace-outline" tamanho={28} cor={p.text}/>
        </button>
      </div>
    </div>);
}
