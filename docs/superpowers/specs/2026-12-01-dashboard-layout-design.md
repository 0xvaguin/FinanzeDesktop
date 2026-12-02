# Design: Redesign Visual do FinanzeDesktop inspirado no Dashboard.tsx

**Data:** 2026-12-01  
**Abordagem escolhida:** A — Stack atual (React 19 + `useTheme()` + CSS Grid responsivo + `AreaChart` SVG próprio)  
**Princípios:** `/ponytail` (mínimo código novo, reutilização máxima, zero dependências extras)

---

## 1. Intenção e Motivação

Aplicar no `FinanzeDesktop` a arquitetura visual e a hierarquia de informação de `Dashboard.tsx` (barra lateral recolhível, cabeçalho fixo com saudação/ações/avatar, grade de 4 KPIs, gráfico de área com duas séries e grade inferior em 2 colunas), mantendo integralmente a identidade de cor de destaque do Finanze (`#4ADE9A` no tema escuro e `#12A063` no tema claro) e a alternância entre tema escuro, claro e sistema.

Hoje, `src/App.jsx` limita o conteúdo central a `maxWidth: 760` com uma barra lateral fixa de `256px`, e `TelaInicio.jsx` empilha todas as métricas em coluna única dentro de poucos cards grandes. O redesenho libera a largura desktop (`maxWidth: 1280`), organiza as informações em grades responsivas e traz um gráfico de área comparativo real para o fluxo de caixa.

---

## 2. Escopo, Não-Objetivos e Anti-Objetivos

### Objetivos
1. **Casca Desktop & Navegação (`src/App.jsx`, `src/index.css`):**
   - Sidebar recolhível no desktop (`256px` expandida ↔ `76px` recolhida via ícone-toggle no cabeçalho, mantendo tooltips/aria-labels nos botões quando recolhida).
   - Navegação mobile inferior preservada para larguras `< 820px`.
   - Cabeçalho fixo (`sticky`, `64px`) no conteúdo principal com:
     - Botão de recolher/expandir sidebar (`SidebarTrigger` equivalente, oculto no mobile ou adaptado).
     - Saudação contextual (`Olá, <primeiro nome>` na aba Início ou título da aba ativa).
     - Ações à direita: botão de **Busca** (leva para `Extrato` e foca o campo de busca), botão de **Notificações/Alertas** (abre popover com alertas reais: categorias/orçamento acima de 100% ou lançamentos futuros do mês) e **Avatar** com iniciais do usuário (abre atalho de conta/configurações ou bloqueio rápido).
   - Área principal expansível até `maxWidth: 1280` com `minWidth: 0` (evitando estouro horizontal em grids).

2. **Componentes e Gráficos Reutilizáveis (`src/ui/components.jsx`, `src/ui/Charts.jsx`, `src/index.css`):**
   - Classes responsivas em `src/index.css` para grids (`finanze-kpi-grid`: 1 col mobile / 2 col tablet / 4 col desktop `>= 1200px`; `finanze-two-col`: 1 col / 2 col `>= 960px`; `finanze-three-col`), estados de hover sutis e transições suaves.
   - `Badge` (para status como `Dentro`, `Acima`, `Atingida`, `Futuro`), `ProgressBar` reutilizável e `Avatar` com iniciais no `src/ui/components.jsx` (reutilizados em `TelaInicio`, `GoalsTab`, `App.jsx` para evitar duplicação).
   - Novo componente `AreaChart` em `src/ui/Charts.jsx` usando SVG responsivo (`ResizeObserver`, igual ao `LineChart` atual):
     - Suporta 2 séries: série principal preenchida com gradiente vertical usando `p.accent` (`#4ADE9A` / `#12A063`) e série secundária com linha tracejada (`strokeDasharray="4 4"`, ex.: Despesas em `p.expense`).
     - Linhas de grade horizontais tracejadas, eixos X (meses) e Y (valores resumidos em R$), legenda interativa e tooltip flutuante ao passar o mouse / focar pontos.

3. **Dashboard Principal (`src/telas/TelaInicio.jsx` + helper puro em `src/domain/summary.js`):**
   - Barra de topo da página com `MonthSwitcher` e botão rápido `+ Novo lançamento`.
   - **Grade de 4 Cards KPI:**
     1. `Saldo consolidado` (com ícone de carteira e texto auxiliar sobre vigência/data).
     2. `Resultado do mês` (receitas − despesas, com variação ou contagem de lançamentos).
     3. `Receitas` (em `p.income`, com comparação percentual vs mês anterior quando houver base).
     4. `Despesas` (em `p.expense`, com comparação percentual vs mês anterior quando houver base).
   - **Card Largo de Gráfico (`Fluxo de caixa`):**
     - `AreaChart` comparando **Receitas** (linha sólida + gradiente `p.accent`) vs **Despesas** (linha tracejada `p.expense`) nos últimos 6 meses até o mês selecionado (`month`), calculado por uma função pura `computeCashflowSeries(allTransactions, endMonth, count = 6)` em `src/domain/summary.js`.
   - **Grade Inferior em 2 Colunas:**
     - **Coluna Esquerda — `Orçamento e metas`:** Progresso do orçamento geral do mês (`p.accent` dentro do limite, `p.warn` se acima), limites por categoria com `Badge` de status e barras de progresso, além das metas ativas (`repo.listGoals()` + `repo.listGoalContributions()`) com progresso e data-alvo, e botão `Ajustar orçamento`.
     - **Coluna Direita — `Atividade recente` & `Despesas por categoria`:** Lista dos últimos lançamentos do mês selecionado (ponto colorido da categoria, descrição, conta, data e valor formatado) com clique abrindo edição, seguida do detalhamento de despesas por categoria com barras de progresso (ou abas/alternância limpa no mesmo card caso prefira manter altura equilibrada — decisão do construtor mantendo os dois dados acessíveis).

4. **Redesenho das Demais Telas Principais:**
   - **`TelaExtrato.jsx`:** Cabeçalho com `MonthSwitcher` e resumo rápido do filtro (total filtrado, receitas, despesas); card de filtros compacto (busca com ref focável via botão de busca do header, chips de tipo, categoria e conta); grupos por dia dentro de cards limpos no container largo (`maxWidth: 1280`), mantendo o modal de ações (Editar / Repetir / Excluir com Desfazer).
   - **`TelaInvestimentos.jsx` (`PortfolioTab.jsx` e `GoalsTab.jsx`):**
     - `PortfolioTab`: grade de 3–4 KPI cards no topo (`Patrimônio registrado`, `Total aplicado`, `Rendimento`, `Ativos ativos`), gráfico largo de evolução usando o novo `AreaChart` em modo área única com gradiente `p.accent` (quando houver `>= 2` pontos), e lista de ativos em grid/tabela responsiva de 2 colunas no desktop.
     - `GoalsTab`: cards de metas dispostos em grade de 2 colunas no desktop com `ProgressBar` e `Badge` de conclusão.
   - **`TelaConfiguracoes.jsx`:** Grade de 2 colunas no desktop (`finanze-two-col`) organizando os cards (`Tema`, `Saldo inicial consolidado`, `Cadastros`, `Conta e Segurança`, `Backup e dados`, `Conexão MySQL (API)` e `Privacidade`), preservando todos os modais e fluxos destrutivos existentes.

### Não-Objetivos
- Não instalar `tailwindcss`, `recharts`, `lucide-react` ou bibliotecas de componentes externas.
- Não alterar o backend Express/MySQL (`server/`), schema SQL nem fluxos de autenticação/PIN (`Onboarding.jsx`, `LockScreen.jsx`, `ChangePinModal.jsx`).
- Não alterar a assinatura ou comportamento existente de `computeMonthSummary` e `computeConsolidatedBalance` em `src/domain/summary.js` (apenas adicionar a função pura `computeCashflowSeries` com testes Vitest).

### Anti-Objetivos
- Nunca exibir números fictícios/hardcoded no dashboard: todos os KPIs, séries de gráfico, alertas e listas devem derivar exclusivamente dos dados do repositório (com estados vazios claros quando não houver lançamentos).
- Nunca perder a cor de destaque (`#4ADE9A` escuro / `#12A063` claro) nem quebrar o tema claro/escuro.
- Não duplicar lógica de barra de progresso, avatar ou cálculo de comparação entre telas.

---

## 3. Abordagens Consideradas

- **Abordagem A (Escolhida):** Manter React + `useTheme()` + `react-icons/io5` + classes CSS Grid em `src/index.css` e `AreaChart` SVG próprio em `src/ui/Charts.jsx`. Zero novas dependências, consistência total com modais/auth e menor superfície de mudança.
- **Abordagem B (Descartada):** Instalar Tailwind CSS + Recharts + Lucide. Introduziria dois sistemas de estilização paralelos e dezenas de KB de dependências sem necessidade funcional.
- **Abordagem C (Descartada):** CSS Grid + Recharts apenas para gráficos. Ainda adicionaria dependência externa para apenas 2 gráficos.

---

## 4. Arquitetura de Arquivos Afetados

- `src/domain/summary.js` (+ `tests/summary.test.js`): adicionar `computeCashflowSeries(transactions, endMonth, monthsCount)` e `computeMonthDelta(...)` se necessário, 100% cobertos por testes unitários.
- `src/index.css`: estilos responsivos de grid, transições, foco acessível e estilos da sidebar recolhível.
- `src/ui/components.jsx`: `Badge`, `ProgressBar`, `Avatar` e ajustes visuais em `Card` / `Chip` / `Icone` (adicionando ícones necessários de `react-icons/io5`, como busca, sino, menu/recolher sidebar, metas/carteira).
- `src/ui/Charts.jsx`: componente `AreaChart` SVG responsivo com 1 ou 2 séries, gradiente `p.accent`, linha tracejada, grid tracejado, legenda e tooltip interativo (mantendo `LineChart` compatível caso algum lugar use).
- `src/App.jsx`: shell com sidebar recolhível, sticky header (toggle, saudação, busca, notificações, avatar), container `maxWidth: 1280` e foco automático na busca do Extrato quando acionado pelo header.
- `src/telas/TelaInicio.jsx`: novo dashboard com 4 KPIs, `AreaChart` de fluxo de caixa (6 meses), card `Orçamento e metas` e card `Atividade recente` + `Despesas por categoria`.
- `src/telas/TelaExtrato.jsx`: layout largo com resumo do período + filtros + grupos em card.
- `src/telas/TelaInvestimentos.jsx`, `src/ui/investments/PortfolioTab.jsx`, `src/ui/investments/GoalsTab.jsx`: grade de KPIs, `AreaChart` de patrimônio e cards em 2 colunas.
- `src/telas/TelaConfiguracoes.jsx`: grade de 2 colunas para os cards de configuração.
- Verificação final com `npm test`, `npm run lint`, `npm run build` e suíte E2E automatizada com **Playwright** testando login/onboarding, navegação, criação de lançamento, visualização do dashboard/gráfico/KPIs, troca de tema claro/escuro e responsividade desktop/mobile.

---

## 5. Decisões Deixadas ao Construtor

- Pontos de quebra exatos (breakpoints CSS em torno de `820px` e `1180px`–`1200px`) e espaçamentos internos de cada card.
- Formatação abreviada dos ticks do eixo Y no `AreaChart` (ex.: `R$ 1,5k` ou `R$ 500`) e posicionamento do tooltip para não cortar nas bordas do SVG.
- Detalhes de organização do script Playwright de validação (reutilizando usuário temporário de teste no MySQL ou limpando ao final, se aplicável).
