import React, { useEffect, useId, useRef, useState } from 'react';
import { formatBRL } from '../domain/money';
import { radius } from './theme';
import { useTheme } from './ThemeProvider';

const MARGEM_INTERNA = 8;
const FATORES_ESCALA = [1, 2, 2.5, 5, 10];

function useContainerWidth(ref, larguraPadrao = 320) {
    const [largura, setLargura] = useState(larguraPadrao);
    useEffect(() => {
        const elemento = ref.current;
        if (!elemento)
            return;
        const atualizar = () => {
            const novaLargura = Math.round(elemento.getBoundingClientRect().width);
            if (novaLargura > 0)
                setLargura(novaLargura);
        };
        atualizar();
        if (typeof ResizeObserver !== 'undefined') {
            const observador = new ResizeObserver(atualizar);
            observador.observe(elemento);
            return () => observador.disconnect();
        }
        window.addEventListener('resize', atualizar);
        return () => window.removeEventListener('resize', atualizar);
    }, [ref]);
    return largura;
}

function formatarDecimalCompacto(valor) {
    const arredondado = Math.round(valor * 10) / 10;
    return Number.isInteger(arredondado)
        ? String(arredondado)
        : arredondado.toFixed(1).replace('.', ',');
}

/** Numero do dia (UTC, apenas como escala) de uma data YYYY-MM-DD. */
// eslint-disable-next-line react-refresh/only-export-components
export function dayNumber(data) {
    return Math.floor(Date.UTC(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10))) / 86_400_000);
}

/** Formata centavos de forma abreviada para rótulos de eixo (ex.: R$ 1,5k, R$ 1,2M). */
// eslint-disable-next-line react-refresh/only-export-components
export function formatCompactBRL(cents) {
    if (typeof cents !== 'number' || !Number.isFinite(cents))
        return 'R$ 0';
    const prefixo = cents < 0 ? '-' : '';
    const reais = Math.abs(cents) / 100;
    if (reais === 0)
        return 'R$ 0';
    if (reais >= 1_000_000_000)
        return `${prefixo}R$ ${formatarDecimalCompacto(reais / 1_000_000_000)}B`;
    if (reais >= 1_000_000)
        return `${prefixo}R$ ${formatarDecimalCompacto(reais / 1_000_000)}M`;
    if (reais >= 1_000)
        return `${prefixo}R$ ${formatarDecimalCompacto(reais / 1_000)}k`;
    if (reais < 10 && Math.round(Math.abs(cents)) % 100 !== 0)
        return `${prefixo}R$ ${reais.toFixed(2).replace('.', ',')}`;
    return `${prefixo}R$ ${Math.round(reais)}`;
}

function proximoPassoLimpo(passoBruto) {
    const seguro = Math.max(passoBruto, 1e-6);
    const exp = Math.floor(Math.log10(seguro));
    const mag = 10 ** exp;
    const norm = seguro / mag;
    for (const fator of FATORES_ESCALA) {
        if (norm <= fator + 1e-9) {
            return Number((fator * mag).toPrecision(10));
        }
    }
    return Number((10 * mag).toPrecision(10));
}

function montarQuatroTicks(minY, passo) {
    const ticks = [0, 1, 2, 3].map((i) => {
        const valor = minY + passo * i;
        return Math.abs(valor) < 1e-12 ? 0 : Number(valor.toPrecision(10));
    });
    return { minY: ticks[0], maxY: ticks[3], ticks };
}

/** Calcula limites seguros e 4 ticks igualmente espaçados para o eixo Y. */
// eslint-disable-next-line react-refresh/only-export-components
export function computeChartBounds(values) {
    const validos = Array.isArray(values)
        ? values.filter((v) => typeof v === 'number' && Number.isFinite(v))
        : [];
    if (validos.length === 0)
        return montarQuatroTicks(0, 100);
    const minBruto = Math.min(...validos);
    const maxBruto = Math.max(...validos);
    if (minBruto === 0 && maxBruto === 0)
        return montarQuatroTicks(0, 100);
    if (minBruto >= 0) {
        return montarQuatroTicks(0, proximoPassoLimpo(maxBruto / 3));
    }
    if (maxBruto <= 0) {
        const passo = proximoPassoLimpo(Math.abs(minBruto) / 3);
        return montarQuatroTicks(-passo * 3, passo);
    }
    let passo = proximoPassoLimpo((maxBruto - minBruto) / 3);
    let minY = Math.floor(minBruto / passo) * passo;
    while (minY + passo * 3 < maxBruto - 1e-9) {
        const seguinte = proximoPassoLimpo(passo * 1.05);
        passo = seguinte > passo ? seguinte : passo * 2;
        minY = Math.floor(minBruto / passo) * passo;
    }
    return montarQuatroTicks(minY, passo);
}

function construirCaminhoMonotono(pontos) {
    if (pontos.length === 0)
        return '';
    if (pontos.length === 1)
        return `M${pontos[0].x.toFixed(1)} ${pontos[0].y.toFixed(1)}`;
    if (pontos.length === 2) {
        return `M${pontos[0].x.toFixed(1)} ${pontos[0].y.toFixed(1)} L${pontos[1].x.toFixed(1)} ${pontos[1].y.toFixed(1)}`;
    }
    const n = pontos.length;
    const inclinacoes = [];
    for (let i = 0; i < n - 1; i++) {
        const dx = pontos[i + 1].x - pontos[i].x;
        inclinacoes.push(dx === 0 ? 0 : (pontos[i + 1].y - pontos[i].y) / dx);
    }
    const tangentes = new Array(n).fill(0);
    tangentes[0] = inclinacoes[0];
    tangentes[n - 1] = inclinacoes[n - 2];
    for (let i = 1; i < n - 1; i++) {
        const m0 = inclinacoes[i - 1];
        const m1 = inclinacoes[i];
        if (m0 * m1 <= 0) {
            tangentes[i] = 0;
        }
        else {
            const media = (m0 + m1) / 2;
            const limite = 3 * Math.min(Math.abs(m0), Math.abs(m1));
            tangentes[i] = Math.sign(media) * Math.min(Math.abs(media), limite);
        }
    }
    let d = `M${pontos[0].x.toFixed(1)} ${pontos[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const dx = (pontos[i + 1].x - pontos[i].x) / 3;
        const cp1x = pontos[i].x + dx;
        const cp1y = pontos[i].y + tangentes[i] * dx;
        const cp2x = pontos[i + 1].x - dx;
        const cp2y = pontos[i + 1].y - tangentes[i + 1] * dx;
        d += ` C${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${pontos[i + 1].x.toFixed(1)} ${pontos[i + 1].y.toFixed(1)}`;
    }
    return d;
}

export function LineChart({ series, height = 140, label, }) {
    const { p } = useTheme();
    const containerRef = useRef(null);
    const largura = useContainerWidth(containerRef);
    const todosPontos = series.flatMap((s) => s.points);
    if (todosPontos.length === 0)
        return null;
    const valoresX = todosPontos.map((pt) => pt.x);
    const valoresY = todosPontos.map((pt) => pt.y);
    const minX = Math.min(...valoresX);
    const maxX = Math.max(...valoresX);
    let minY = Math.min(...valoresY);
    let maxY = Math.max(...valoresY);
    if (maxY === minY) {
        maxY += 1;
        minY = Math.max(0, minY - 1);
    }
    const folga = (maxY - minY) * 0.08;
    minY = Math.max(0, minY - folga);
    maxY += folga;
    const larguraUtil = Math.max(0, largura - MARGEM_INTERNA * 2);
    const converterX = (x) => MARGEM_INTERNA + (maxX === minX ? larguraUtil / 2 : ((x - minX) / (maxX - minX)) * larguraUtil);
    const converterY = (y) => height - MARGEM_INTERNA - ((y - minY) / (maxY - minY)) * (height - MARGEM_INTERNA * 2);
    const gerarCaminhoSvg = (serie) => {
        const ordenados = [...serie.points].sort((a, b) => a.x - b.x);
        let d = '';
        ordenados.forEach((ponto, indice) => {
            const x = converterX(ponto.x);
            const y = converterY(ponto.y);
            if (indice === 0) {
                d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
            }
            else if (serie.step) {
                const anterior = ordenados[indice - 1];
                d += ` L${x.toFixed(1)} ${converterY(anterior.y).toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)}`;
            }
            else {
                d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
            }
        });
        return d;
    };
    return (<div ref={containerRef} role="img" aria-label={label} style={{ height, width: '100%' }}>
      {largura > 0 && (<svg width={largura} height={height} style={{ display: 'block', overflow: 'visible' }}>
          <path d={`M${MARGEM_INTERNA} ${height - MARGEM_INTERNA} L${largura - MARGEM_INTERNA} ${height - MARGEM_INTERNA}`} stroke={p.border} strokeWidth={1}/>
          {series.map((serie, idx) => serie.points.length === 1 ? (<circle key={idx} cx={converterX(serie.points[0].x)} cy={converterY(serie.points[0].y)} r={4} fill={serie.color}/>) : (<path key={idx} d={gerarCaminhoSvg(serie)} stroke={serie.color} strokeWidth={2.5} fill="none" strokeDasharray={serie.dashed ? '6 6' : undefined} strokeLinejoin="round"/>))}
        </svg>)}
    </div>);
}

function lerNumeroFinito(valor) {
    if (valor === null || valor === undefined || valor === '')
        return null;
    const num = Number(valor);
    return Number.isFinite(num) ? num : null;
}

/** Gráfico de área/linha SVG responsivo com grade, legenda e tooltip interativo. */
export function AreaChart({ data = [], xKey = 'label', series = [], height = 250, label, formatValue = formatBRL, }) {
    const { p } = useTheme();
    const containerRef = useRef(null);
    const svgRef = useRef(null);
    const largura = useContainerWidth(containerRef);
    const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const [indiceAtivo, setIndiceAtivo] = useState(null);

    if (!Array.isArray(data) || data.length === 0 || !Array.isArray(series) || series.length === 0) {
        return (<div ref={containerRef} role="img" aria-label={label ?? 'Gráfico sem dados'} style={{
                minHeight: height,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: p.muted,
                fontSize: 13,
                textAlign: 'center',
            }}>
        Sem dados suficientes para exibir o gráfico.
      </div>);
    }

    const todosValores = [];
    for (const linha of data) {
        for (const s of series) {
            const v = lerNumeroFinito(linha?.[s.key]);
            if (v !== null)
                todosValores.push(v);
        }
    }
    const { minY, maxY, ticks } = computeChartBounds(todosValores);
    const rotulosY = ticks.map((t) => formatCompactBRL(t));
    const maiorRotulo = Math.max(...rotulosY.map((t) => t.length), 4);
    const padEsquerda = Math.min(84, Math.max(52, maiorRotulo * 7 + 12));
    const padDireita = 14;
    const padTopo = 12;
    const padBase = 28;
    const areaW = Math.max(40, largura - padEsquerda - padDireita);
    const areaH = Math.max(40, height - padTopo - padBase);

    const xPorIndice = (idx) => (data.length <= 1 ? padEsquerda + areaW / 2 : padEsquerda + (idx / (data.length - 1)) * areaW);
    const yPorValor = (val) => padTopo + areaH - ((val - minY) / (maxY - minY)) * areaH;
    const yBase = yPorValor(Math.max(minY, Math.min(maxY, 0)));

    const maxRotulosX = Math.max(2, Math.floor(areaW / 58));
    const passoX = data.length <= maxRotulosX ? 1 : Math.ceil(data.length / maxRotulosX);
    const minDistUltimoX = Math.max(2, Math.ceil(passoX * 0.7));
    const deveExibirRotuloX = (idx) => passoX === 1 || idx === 0 || idx === data.length - 1 || (idx % passoX === 0 && data.length - 1 - idx >= minDistUltimoX);

    const indiceSeguro = indiceAtivo !== null && indiceAtivo >= 0 && indiceAtivo < data.length ? indiceAtivo : null;
    const dadoAtivo = indiceSeguro !== null ? data[indiceSeguro] : null;
    const ancoraX = indiceSeguro !== null ? xPorIndice(indiceSeguro) : 0;
    const tooltipNaEsquerda = ancoraX > largura * 0.55;
    const tooltipMaxW = Math.min(240, Math.max(140, largura - 16));
    const tooltipOffset = tooltipNaEsquerda
        ? Math.max(8, Math.min(Math.round(largura - ancoraX + 12), Math.max(8, largura - tooltipMaxW - 8)))
        : Math.max(8, Math.min(Math.round(ancoraX + 12), Math.max(8, largura - tooltipMaxW - 8)));
    const tooltipBoxMaxW = Math.min(tooltipMaxW, Math.max(120, largura - tooltipOffset - 8));

    const atualizarPorPonteiro = (clientX) => {
        const svg = svgRef.current;
        if (!svg)
            return;
        const rect = svg.getBoundingClientRect();
        const relX = clientX - rect.left;
        if (data.length <= 1) {
            setIndiceAtivo(0);
            return;
        }
        const razao = (relX - padEsquerda) / areaW;
        const idx = Math.round(razao * (data.length - 1));
        setIndiceAtivo(Math.max(0, Math.min(data.length - 1, idx)));
    };

    const aoTeclar = (evento) => {
        if (evento.key === 'ArrowRight') {
            evento.preventDefault();
            setIndiceAtivo((atual) => (atual === null ? 0 : Math.min(data.length - 1, atual + 1)));
        }
        else if (evento.key === 'ArrowLeft') {
            evento.preventDefault();
            setIndiceAtivo((atual) => (atual === null ? data.length - 1 : Math.max(0, atual - 1)));
        }
        else if (evento.key === 'Escape') {
            setIndiceAtivo(null);
        }
    };

    return (<div ref={containerRef} className="finanze-chart" tabIndex={0} onKeyDown={aoTeclar} onBlur={() => setIndiceAtivo(null)} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
        {series.map((s) => (<div key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {s.dashed ? (<span style={{
                    width: 16,
                    height: 0,
                    borderTop: `2px dashed ${s.color}`,
                    display: 'inline-block',
                }}/>) : (<span style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    backgroundColor: s.color,
                    display: 'inline-block',
                }}/>)}
            <span style={{ fontSize: 12, fontWeight: 400, color: p.muted }}>{s.label}</span>
          </div>))}
      </div>

      <div style={{ position: 'relative', width: '100%', height }}>
        <svg ref={svgRef} role="img" aria-label={label ?? 'Gráfico de área'} width={largura} height={height} onPointerMove={(e) => atualizarPorPonteiro(e.clientX)} onPointerDown={(e) => atualizarPorPonteiro(e.clientX)} onPointerLeave={() => setIndiceAtivo(null)} style={{ display: 'block', touchAction: 'pan-y', cursor: 'crosshair' }}>
          <defs>
            {series.map((s, idx) => s.fillGradient ? (<linearGradient key={s.key} id={`${idPrefix}-grad-${idx}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28}/>
                  <stop offset="100%" stopColor={s.color} stopOpacity={0.02}/>
                </linearGradient>) : null)}
          </defs>

          {ticks.map((tick, idx) => {
            const y = yPorValor(tick);
            return (<g key={idx}>
                <line x1={padEsquerda} y1={y} x2={largura - padDireita} y2={y} stroke={p.border} strokeWidth={1} strokeDasharray={idx === 0 ? undefined : '3 3'}/>
                <text x={padEsquerda - 8} y={y + 4} textAnchor="end" fill={p.muted} fontSize={11} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {rotulosY[idx]}
                </text>
              </g>);
        })}

          {data.map((linha, idx) => {
            if (!deveExibirRotuloX(idx))
                return null;
            const anchor = data.length <= 1 ? 'middle' : idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle';
            return (<text key={idx} x={xPorIndice(idx)} y={height - 8} textAnchor={anchor} fill={p.muted} fontSize={11}>
                {String(linha?.[xKey] ?? '')}
              </text>);
        })}

          {series.map((s, sIdx) => {
            const pontos = [];
            data.forEach((linha, idx) => {
                const valor = lerNumeroFinito(linha?.[s.key]);
                if (valor !== null) {
                    pontos.push({ x: xPorIndice(idx), y: yPorValor(valor) });
                }
            });
            if (pontos.length === 0)
                return null;
            if (pontos.length === 1) {
                return <circle key={s.key} cx={pontos[0].x} cy={pontos[0].y} r={4.5} fill={s.color}/>;
            }
            const caminhoLinha = construirCaminhoMonotono(pontos);
            const primeiro = pontos[0];
            const ultimo = pontos[pontos.length - 1];
            const caminhoArea = `${caminhoLinha} L${ultimo.x.toFixed(1)} ${yBase.toFixed(1)} L${primeiro.x.toFixed(1)} ${yBase.toFixed(1)} Z`;
            return (<g key={s.key}>
                {s.fillGradient && <path d={caminhoArea} fill={`url(#${idPrefix}-grad-${sIdx})`}/>}
                <path d={caminhoLinha} fill="none" stroke={s.color} strokeWidth={2.4} strokeDasharray={s.dashed ? '5 5' : undefined} strokeLinecap="round" strokeLinejoin="round"/>
              </g>);
        })}

          {indiceSeguro !== null && (<g>
              <line x1={ancoraX} y1={padTopo} x2={ancoraX} y2={padTopo + areaH} stroke={p.muted} strokeOpacity={0.45} strokeWidth={1} strokeDasharray="3 3"/>
              {series.map((s) => {
                const valor = lerNumeroFinito(dadoAtivo?.[s.key]);
                if (valor === null)
                    return null;
                return (<circle key={s.key} cx={ancoraX} cy={yPorValor(valor)} r={4.5} fill={s.color} stroke={p.surface} strokeWidth={2}/>);
            })}
            </g>)}
        </svg>

        {dadoAtivo && (<div style={{
                position: 'absolute',
                top: 8,
                ...(tooltipNaEsquerda
                    ? { right: tooltipOffset }
                    : { left: tooltipOffset }),
                maxWidth: tooltipBoxMaxW,
                backgroundColor: p.surface,
                border: `1px solid ${p.border}`,
                borderRadius: radius.md,
                padding: '8px 12px',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                pointerEvents: 'none',
                zIndex: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
            }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: p.muted, textTransform: 'uppercase', letterSpacing: 0.4 }}>
              {String(dadoAtivo?.[xKey] ?? '')}
            </span>
            {series.map((s) => {
                const valor = lerNumeroFinito(dadoAtivo?.[s.key]);
                return (<div key={s.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 12 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: p.muted }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: s.color, flexShrink: 0 }}/>
                    {s.label}
                  </span>
                  <span style={{ fontWeight: 400, color: p.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {valor !== null ? formatValue(valor) : '—'}
                  </span>
                </div>);
            })}
          </div>)}
      </div>
    </div>);
}
