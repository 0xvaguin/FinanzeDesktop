import React from 'react';
import { m } from 'motion/react';
import { APPLE_SPRING, isSkeletonPreview } from '../motion';
import { GoalsSkeleton } from '../ScreenSkeletons';
import { goalProgress, savedCentsFor } from '../../domain/goals';
import { formatDateBR } from '../../domain/dates';
import { formatBRL } from '../../domain/money';
import { useApp } from '../../state/AppProvider';
import { Badge, Button, Card, EmptyState, Fab, Icone, ProgressBar, Txt } from '../components';
import { useRepoData } from '../hooks';
import { radius, space } from '../theme';
import { useTheme } from '../ThemeProvider';

export function GoalsTab() {
    const { repo, abrirTela } = useApp();
    const { p } = useTheme();
    const { data: dados, error: erro, reload: recarregar } = useRepoData(async () => ({
        metas: await repo.listGoals(),
        aportes: await repo.listGoalContributions(),
    }), []);
    const criarNovaMeta = () => abrirTela('goal');
    const metasAtivas = (dados?.metas ?? []).filter((m) => !m.isArchived);
    const metasArquivadas = (dados?.metas ?? []).filter((m) => m.isArchived);

    const renderizarCartaoMeta = (meta) => {
        const guardado = savedCentsFor(meta.id, dados?.aportes ?? []);
        const progresso = goalProgress(meta, guardado);
        const faltante = Math.max(0, meta.targetCents - guardado);
        const corProgresso = progresso.isComplete ? p.income : p.accent;
        return (<div key={meta.id}>
        <Card style={{ padding: 0, opacity: meta.isArchived ? 0.65 : 1, height: '100%' }}>
        <m.button type="button" whileTap={{ scale: 0.985 }} transition={APPLE_SPRING} className="finanze-interactive-row" aria-label={`${meta.name}, guardado ${formatBRL(guardado)} de ${formatBRL(meta.targetCents)}, ${progresso.percent} por cento${progresso.isComplete ? ', meta atingida' : ''}`} onClick={() => abrirTela('goal', { id: meta.id })} style={{
                padding: space.lg,
                borderRadius: radius.lg,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: space.sm,
                border: 'none',
                backgroundColor: 'transparent',
                color: p.text,
                width: '100%',
                height: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                fontFamily: 'inherit',
            }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 0, flex: 1 }}>
              <Icone nome={progresso.isComplete ? 'checkmark-circle-outline' : 'flag-outline'} tamanho={18} cor={corProgresso}/>
              <Txt variant="heading" style={{ flexShrink: 1, minWidth: 0 }} numberOfLines={1}>
                {meta.name}
              </Txt>
            </div>
            <Badge label={progresso.isComplete ? 'Atingida' : `${progresso.percent}%`} tone={progresso.isComplete ? 'accent' : 'secondary'}/>
          </div>

          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.xs }}>
            <Txt variant="heading" color={progresso.isComplete ? p.income : p.text} style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
              {formatBRL(guardado)}
            </Txt>
            <Txt variant="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
              de {formatBRL(meta.targetCents)}
            </Txt>
          </div>

          <ProgressBar value={progresso.percent} max={100} color={corProgresso} ariaLabel={`Progresso de ${meta.name}`}/>

          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.xs }}>
            <Txt variant="muted" style={{ fontSize: 12 }}>
              {meta.targetDate ? `até ${formatDateBR(meta.targetDate)}` : 'Sem prazo definido'}
            </Txt>
            <Txt variant="muted" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
              {progresso.isComplete ? 'Meta concluída' : `Faltam ${formatBRL(faltante)}`}
            </Txt>
          </div>
        </m.button>
      </Card>
      </div>);
    };

    const renderizarSecaoMetas = (titulo, lista, sufixoContagem) => (<div style={{ display: 'flex', flexDirection: 'column', gap: space.sm }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
          <Txt variant="label">{titulo}</Txt>
          <Txt variant="muted" style={{ fontSize: 12 }}>
            {lista.length} {lista.length === 1 ? sufixoContagem.singular : sufixoContagem.plural}
          </Txt>
        </div>
        <div className="finanze-two-col">
          {lista.map(renderizarCartaoMeta)}
        </div>
      </div>);

    return (<>
      <div style={{
            padding: space.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: space.md,
            paddingBottom: 96,
        }}>
        {(!dados && !erro) || isSkeletonPreview() ? (<GoalsSkeleton />) : erro ? (<EmptyState title="Não foi possível carregar" message={erro} action={<Button label="Tentar novamente" onPress={recarregar}/>}/>) : dados && metasAtivas.length === 0 && metasArquivadas.length === 0 ? (<EmptyState title="Nenhuma meta ainda" message="Crie uma meta para juntar dinheiro para uma viagem, uma reserva ou outro objetivo." action={<Button label="Criar meta" onPress={criarNovaMeta}/>}/>) : (<>
            {metasAtivas.length === 0 ? (<Card>
                <Txt variant="muted">Todas as metas estão arquivadas.</Txt>
              </Card>) : (renderizarSecaoMetas('Metas ativas', metasAtivas, { singular: 'meta', plural: 'metas' }))}

            {metasArquivadas.length > 0 && renderizarSecaoMetas('Arquivadas', metasArquivadas, {
                singular: 'arquivada',
                plural: 'arquivadas',
            })}
          </>)}
      </div>
      <Fab onPress={criarNovaMeta} label="Nova meta"/>
    </>);
}
