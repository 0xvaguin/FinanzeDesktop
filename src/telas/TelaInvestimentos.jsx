import React, { useState } from 'react';
import { useApp } from '../state/AppProvider';
import { Button, Chip, Screen, Txt } from '../ui/components';
import { GoalsTab } from '../ui/investments/GoalsTab';
import { PortfolioTab } from '../ui/investments/PortfolioTab';
import { space } from '../ui/theme';

export function TelaInvestimentos() {
    const { abrirTela } = useApp();
    const [subAba, setSubAba] = useState('portfolio');
    const naCarteira = subAba === 'portfolio';

    return (<Screen>
      <div style={{
            paddingLeft: space.lg,
            paddingRight: space.lg,
            paddingTop: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
        }}>
        <div style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: space.md,
        }}>
          <Txt variant="title">Investimentos</Txt>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm }}>
            <Button label="Simulador" kind="secondary" onPress={() => abrirTela('simulator')}/>
            <Button label={naCarteira ? '+ Novo ativo' : '+ Nova meta'} onPress={() => abrirTela(naCarteira ? 'investment' : 'goal')}/>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip label="Carteira" layoutId="investimentos-subaba-pill" selected={naCarteira} onPress={() => setSubAba('portfolio')}/>
          <Chip label="Metas" layoutId="investimentos-subaba-pill" selected={!naCarteira} onPress={() => setSubAba('goals')}/>
        </div>
      </div>
      {naCarteira ? <PortfolioTab /> : <GoalsTab />}
    </Screen>);
}
