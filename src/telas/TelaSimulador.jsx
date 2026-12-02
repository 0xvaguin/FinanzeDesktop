import React, { useMemo, useState } from 'react';
import { formatBRL, parsePercentBR } from '../domain/money';
import { SIMULATION_DISCLAIMER, buildSimulationTable, simulate } from '../domain/simulator';
import { Card, Chip, Field, MoneyInput, Screen, Txt } from '../ui/components';
import { LineChart } from '../ui/Charts';
import { space } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
export function TelaSimulador() {
    const { p } = useTheme();
    const [aporteInicial, setAporteInicial] = useState(0);
    const [aporteMensal, setAporteMensal] = useState(50000);
    const [textoTaxa, setTextoTaxa] = useState('10');
    const [baseTaxa, setBaseTaxa] = useState('annual');
    const [textoMeses, setTextoMeses] = useState('120');
    const [modoTabela, setModoTabela] = useState('yearly');
    const taxa = parsePercentBR(textoTaxa);
    const meses = /^\d+$/.test(textoMeses) ? Number(textoMeses) : NaN;
    const desfecho = useMemo(() => taxa === null
        ? null
        : simulate({
            initialCents: aporteInicial,
            monthlyContributionCents: aporteMensal,
            ratePercent: taxa,
            rateBasis: baseTaxa,
            months: meses,
        }), [aporteInicial, aporteMensal, taxa, baseTaxa, meses]);
    const erros = desfecho && !desfecho.ok ? desfecho.errors : {};
    const resultado = desfecho && desfecho.ok ? desfecho.result : null;
    return (<Screen>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.lg,
            paddingBottom: 48,
        }}>
        <MoneyInput label="Aporte inicial" cents={aporteInicial} onChange={setAporteInicial} error={erros.initial}/>
        <MoneyInput label="Aporte mensal" cents={aporteMensal} onChange={setAporteMensal} error={erros.monthlyContribution}/>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Field label="Taxa de juros (%)" value={textoTaxa} onChangeText={setTextoTaxa} error={taxa === null ? 'Informe um percentual válido, como 10 ou 0,8.' : erros.rate}/>
          <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
            <Chip label="Ao ano" selected={baseTaxa === 'annual'} onPress={() => setBaseTaxa('annual')}/>
            <Chip label="Ao mês" selected={baseTaxa === 'monthly'} onPress={() => setBaseTaxa('monthly')}/>
          </div>
          {resultado && (<Txt variant="muted">
              Equivale a {resultado.monthlyRatePercent.toFixed(2).replace('.', ',')}% ao mês e{' '}
              {resultado.annualRatePercent.toFixed(2).replace('.', ',')}% ao ano.
            </Txt>)}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Field label="Prazo (meses)" value={textoMeses} onChangeText={(t) => setTextoMeses(t.replace(/\D/g, '').slice(0, 3))} error={erros.months}/>
          <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {[12, 60, 120, 240].map((m) => (<Chip key={m} label={m % 12 === 0 ? `${m / 12} ${m === 12 ? 'ano' : 'anos'}` : `${m} meses`} selected={meses === m} onPress={() => setTextoMeses(String(m))}/>))}
          </div>
        </div>

        {erros.result ? <Txt color={p.danger}>{erros.result}</Txt> : null}

        {resultado && (<>
            <Card>
              <Txt variant="label">Valor final estimado</Txt>
              <Txt variant="big">{formatBRL(resultado.finalCents)}</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', gap: space.lg }}>
                <div style={{ flex: 1 }}>
                  <Txt variant="label">Total aportado</Txt>
                  <Txt variant="heading">{formatBRL(resultado.contributedCents)}</Txt>
                </div>
                <div style={{ flex: 1 }}>
                  <Txt variant="label">Rendimento</Txt>
                  <Txt variant="heading" color={p.income}>
                    {formatBRL(resultado.yieldCents)}
                  </Txt>
                </div>
              </div>
              <LineChart label={`Projeção em ${meses} meses: aportado ${formatBRL(resultado.contributedCents)}, valor final ${formatBRL(resultado.finalCents)}`} series={[
                {
                    color: p.muted,
                    dashed: true,
                    points: resultado.series.map((s) => ({ x: s.month, y: s.contributedCents })),
                },
                {
                    color: p.accent,
                    points: resultado.series.map((s) => ({ x: s.month, y: s.balanceCents })),
                },
            ]}/>
              <Txt variant="muted">Linha verde: valor estimado. Tracejada: total aportado.</Txt>
            </Card>

            <Card>
              <Txt variant="label">Tabela de aportes e rendimento</Txt>
              <div style={{ display: 'flex', flexDirection: 'row', gap: space.sm }}>
                <Chip label="Por ano" selected={modoTabela === 'yearly'} onPress={() => setModoTabela('yearly')}/>
                <Chip label="Mês a mês" selected={modoTabela === 'monthly'} onPress={() => setModoTabela('monthly')}/>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', padding: '4px 0' }}>
                {['Período', 'Aportado', 'Rendimento', 'Valor'].map((cabecalho, idx) => (<Txt key={cabecalho} variant="label" style={{
                    flex: idx === 0 ? 0.8 : 1.2,
                    textAlign: idx === 0 ? 'left' : 'right',
                }}>
                    {cabecalho}
                  </Txt>))}
              </div>
              {buildSimulationTable(resultado.series, modoTabela).map((linha) => (<div key={linha.month} aria-label={`${linha.label}: aportado ${formatBRL(linha.contributedCents)}, rendimento ${formatBRL(linha.yieldCents)}, valor ${formatBRL(linha.balanceCents)}`} style={{
                    display: 'flex',
                    flexDirection: 'row',
                    padding: '4px 0',
                    borderTop: `1px solid ${p.border}`,
                }}>
                  <Txt variant="muted" style={{ flex: 0.8 }}>
                    {linha.label}
                  </Txt>
                  <Txt variant="muted" style={{ flex: 1.2, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatBRL(linha.contributedCents)}
                  </Txt>
                  <Txt variant="muted" color={p.income} style={{ flex: 1.2, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatBRL(linha.yieldCents)}
                  </Txt>
                  <Txt variant="body" style={{ flex: 1.2, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatBRL(linha.balanceCents)}
                  </Txt>
                </div>))}
            </Card>

            {resultado.warnings.map((aviso) => (<Card key={aviso}>
                <Txt color={p.warn}>{aviso}</Txt>
              </Card>))}

            <Card>
              <Txt variant="label">Premissas</Txt>
              {resultado.assumptions.map((premissa) => (<Txt key={premissa} variant="muted">
                  • {premissa}
                </Txt>))}
              <Txt variant="muted" style={{ marginTop: space.sm }}>
                {SIMULATION_DISCLAIMER}
              </Txt>
            </Card>
          </>)}
      </div>
    </Screen>);
}
