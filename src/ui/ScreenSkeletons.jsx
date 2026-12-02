import React from 'react';
import { radius, space } from './theme';
import { useTheme } from './ThemeProvider';
import { SkeletonBlock, SkeletonCard, SkeletonCircle, SkeletonText } from './Skeleton';

function KpiCardSkeleton() {
    return (
        <SkeletonCard style={{ gap: space.sm }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                <SkeletonBlock width="52%" height={12} borderRadius={6} />
                <SkeletonBlock width={32} height={32} borderRadius={radius.sm} />
            </div>
            <SkeletonBlock width="68%" height={28} borderRadius={8} />
            <SkeletonBlock width="76%" height={12} borderRadius={6} />
        </SkeletonCard>
    );
}

/** Skeleton estrutural da TelaInicio (4 KPIs, gráfico de área e grade inferior 2 colunas). */
export function DashboardSkeleton() {
    const { p } = useTheme();
    const alturasBarras = [42, 68, 54, 82, 61, 92];
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando visão geral"
            style={{ display: 'flex', flexDirection: 'column', gap: space.lg }}
        >
            <div className="finanze-kpi-grid">
                <KpiCardSkeleton />
                <KpiCardSkeleton />
                <KpiCardSkeleton />
                <KpiCardSkeleton />
            </div>

            <SkeletonCard style={{ gap: space.md }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                        <SkeletonBlock width={140} height={16} borderRadius={6} />
                        <SkeletonBlock width={220} height={12} borderRadius={6} />
                    </div>
                    <SkeletonBlock width={86} height={22} borderRadius={radius.pill} />
                </div>
                <div
                    aria-hidden="true"
                    style={{
                        height: 250,
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: space.md,
                        padding: `${space.md}px ${space.sm}px ${space.sm}px`,
                        borderBottom: `1px solid ${p.border}`,
                    }}
                >
                    {alturasBarras.map((pct, i) => (
                        <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8 }}>
                            <SkeletonBlock width="100%" height={`${pct}%`} borderRadius={radius.sm} />
                            <SkeletonBlock width="56%" height={10} borderRadius={4} style={{ alignSelf: 'center' }} />
                        </div>
                    ))}
                </div>
            </SkeletonCard>

            <div className="finanze-two-col">
                <SkeletonCard style={{ gap: space.md }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                        <SkeletonBlock width={150} height={16} borderRadius={6} />
                        <SkeletonBlock width={72} height={22} borderRadius={radius.pill} />
                    </div>
                    <SkeletonBlock width="54%" height={22} borderRadius={6} />
                    <SkeletonBlock width="100%" height={10} borderRadius={radius.pill} />
                    <SkeletonText lines={2} widths={['88%', '64%']} />
                    <div style={{ height: 1, backgroundColor: p.border }} />
                    {Array.from({ length: 2 }, (_, idx) => (
                        <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: space.sm }}>
                                <SkeletonBlock width="42%" height={13} />
                                <SkeletonBlock width={48} height={20} borderRadius={radius.pill} />
                            </div>
                            <SkeletonBlock width="100%" height={8} borderRadius={radius.pill} />
                        </div>
                    ))}
                </SkeletonCard>

                <SkeletonCard style={{ gap: space.md }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
                        <SkeletonBlock width={190} height={16} borderRadius={6} />
                        <SkeletonBlock width={64} height={22} borderRadius={radius.pill} />
                    </div>
                    {Array.from({ length: 4 }, (_, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: space.sm }}>
                            <SkeletonCircle size={10} />
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <SkeletonBlock width="58%" height={13} />
                                <SkeletonBlock width="42%" height={11} />
                            </div>
                            <SkeletonBlock width={78} height={14} />
                        </div>
                    ))}
                </SkeletonCard>
            </div>
        </div>
    );
}

/** Skeleton estrutural da TelaExtrato (faixa resumo, barra de filtros e 7 linhas de transação). */
export function ExtratoSkeleton() {
    const { p } = useTheme();
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando extrato"
            style={{ display: 'flex', flexDirection: 'column', gap: space.md }}
        >
            <div className="finanze-three-col">
                <SkeletonCard>
                    <SkeletonBlock width="48%" height={12} />
                    <SkeletonBlock width="64%" height={24} />
                </SkeletonCard>
                <SkeletonCard>
                    <SkeletonBlock width="48%" height={12} />
                    <SkeletonBlock width="64%" height={24} />
                </SkeletonCard>
                <SkeletonCard>
                    <SkeletonBlock width="52%" height={12} />
                    <SkeletonBlock width="60%" height={24} />
                </SkeletonCard>
            </div>

            <SkeletonCard style={{ gap: space.sm }}>
                <SkeletonBlock width="100%" height={44} borderRadius={radius.md} />
                <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap' }}>
                    <SkeletonBlock width={76} height={36} borderRadius={radius.pill} />
                    <SkeletonBlock width={92} height={36} borderRadius={radius.pill} />
                    <SkeletonBlock width={96} height={36} borderRadius={radius.pill} />
                </div>
            </SkeletonCard>

            <SkeletonCard style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: `${space.sm + 2}px ${space.lg}px`,
                        backgroundColor: p.surface2,
                        borderBottom: `1px solid ${p.border}`,
                    }}
                >
                    <SkeletonBlock width={92} height={12} />
                    <SkeletonBlock width={78} height={12} />
                </div>
                {Array.from({ length: 7 }, (_, idx) => (
                    <div
                        key={idx}
                        style={{
                            minHeight: 64,
                            display: 'flex',
                            alignItems: 'center',
                            gap: space.md,
                            padding: `${space.sm}px ${space.lg}px`,
                            borderBottom: idx === 6 ? 'none' : `1px solid ${p.border}`,
                        }}
                    >
                        <SkeletonCircle size={10} />
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <SkeletonBlock width={`${46 + (idx % 3) * 14}%`} height={14} />
                            <SkeletonBlock width={`${32 + (idx % 2) * 12}%`} height={11} />
                        </div>
                        <SkeletonBlock width={86} height={15} />
                    </div>
                ))}
            </SkeletonCard>
        </div>
    );
}

/** Skeleton estrutural da aba Carteira (4 KPIs, evolução patrimonial e grid de ativos). */
export function PortfolioSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando carteira de investimentos"
            style={{ display: 'flex', flexDirection: 'column', gap: space.md }}
        >
            <div className="finanze-kpi-grid">
                <KpiCardSkeleton />
                <KpiCardSkeleton />
                <KpiCardSkeleton />
                <KpiCardSkeleton />
            </div>

            <SkeletonCard style={{ gap: space.md }}>
                <SkeletonBlock width={210} height={15} />
                <SkeletonBlock width="100%" height={220} borderRadius={radius.md} />
            </SkeletonCard>

            <div className="finanze-list-grid">
                {Array.from({ length: 4 }, (_, idx) => (
                    <SkeletonCard key={idx} style={{ gap: space.sm }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: space.sm }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                                <SkeletonBlock width="62%" height={16} />
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <SkeletonBlock width={74} height={20} borderRadius={radius.pill} />
                                    <SkeletonBlock width={68} height={20} borderRadius={radius.pill} />
                                </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                                <SkeletonBlock width={92} height={16} />
                                <SkeletonBlock width={68} height={12} />
                            </div>
                        </div>
                        <SkeletonBlock width="78%" height={12} />
                    </SkeletonCard>
                ))}
            </div>
        </div>
    );
}

/** Skeleton estrutural da aba Metas (grade 2 colunas com barras de progresso). */
export function GoalsSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando metas"
            className="finanze-two-col"
        >
            {Array.from({ length: 4 }, (_, idx) => (
                <SkeletonCard key={idx} style={{ gap: space.sm }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: space.sm, flex: 1 }}>
                            <SkeletonCircle size={20} />
                            <SkeletonBlock width="58%" height={15} />
                        </div>
                        <SkeletonBlock width={52} height={22} borderRadius={radius.pill} />
                    </div>
                    <SkeletonBlock width="48%" height={20} />
                    <SkeletonBlock width="100%" height={8} borderRadius={radius.pill} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: space.sm }}>
                        <SkeletonBlock width="38%" height={11} />
                        <SkeletonBlock width="34%" height={11} />
                    </div>
                </SkeletonCard>
            ))}
        </div>
    );
}

/** Skeleton estrutural completo de TelaInvestimentos (usado na hidratação inicial do app). */
export function InvestimentosSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando investimentos"
            style={{ padding: space.lg, display: 'flex', flexDirection: 'column', gap: space.md }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.md }}>
                <SkeletonBlock width={170} height={26} />
                <div style={{ display: 'flex', gap: space.sm }}>
                    <SkeletonBlock width={104} height={44} borderRadius={radius.md} />
                    <SkeletonBlock width={128} height={44} borderRadius={radius.md} />
                </div>
            </div>
            <div style={{ display: 'flex', gap: space.sm }}>
                <SkeletonBlock width={88} height={44} borderRadius={radius.pill} />
                <SkeletonBlock width={76} height={44} borderRadius={radius.pill} />
            </div>
            <PortfolioSkeleton />
        </div>
    );
}

/** Skeleton estrutural da TelaOrcamento (card de total + limites por categoria com barra). */
export function OrcamentoSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Carregando orçamento"
            style={{ display: 'flex', flexDirection: 'column', gap: space.md }}
        >
            <SkeletonCard style={{ gap: space.sm }}>
                <SkeletonBlock width="44%" height={12} />
                <SkeletonBlock width="52%" height={32} borderRadius={8} />
                <SkeletonText lines={2} widths={['92%', '68%']} />
            </SkeletonCard>

            <SkeletonCard style={{ gap: space.md }}>
                <SkeletonBlock width="38%" height={12} />
                <SkeletonText lines={2} widths={['94%', '70%']} />
                {Array.from({ length: 4 }, (_, idx) => (
                    <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <SkeletonBlock width="34%" height={12} />
                        <SkeletonBlock width="100%" height={44} borderRadius={radius.md} />
                        <SkeletonBlock width="100%" height={6} borderRadius={radius.pill} />
                    </div>
                ))}
            </SkeletonCard>
        </div>
    );
}
