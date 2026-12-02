# Dashboard Layout Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar no `FinanzeDesktop` o layout e a hierarquia visual do `Dashboard.tsx` (sidebar recolhível, cabeçalho fixo com saudação/busca/notificações/avatar, grade de 4 KPIs, gráfico de área com duas séries, grade em 2 colunas e telas secundárias responsivas em grade), preservando a cor de destaque (`#4ADE9A` no escuro / `#12A063` no claro).

**Architecture:** Mantém a stack atual (React 19 + Vite + `useTheme()` + `react-icons/io5`) sem adicionar dependências externas. Adiciona funções puras de agregação temporal em `src/domain/summary.js`, classes CSS Grid responsivas em `src/index.css`, primitivos reutilizáveis (`Badge`, `ProgressBar`, `Avatar`) em `src/ui/components.jsx`, componente `AreaChart` SVG responsivo em `src/ui/Charts.jsx`, shell desktop atualizado em `src/App.jsx` e redesenho das 4 telas principais (`TelaInicio`, `TelaExtrato`, `TelaInvestimentos`, `TelaConfiguracoes`).

**Tech Stack:** React 19, Vite 8, `react-icons/io5`, `zustand`, Vitest, ESLint 10, Playwright 1.65+.

**Spec:** `docs/superpowers/specs/2026-12-01-dashboard-layout-design.md`

## Global Constraints

- Zero novas dependências de runtime: não instalar Tailwind CSS, Recharts, Lucide ou libs externas.
- Preservar integralmente `darkPalette` (`accent: '#4ADE9A'`, `bg: '#0B0F14'`, `surface: '#131A22'`, `surface2: '#1B2430'`, `border: '#263241'`) e `lightPalette` (`accent: '#12A063'`, `bg: '#F5F7FA'`, `surface: '#FFFFFF'`, `surface2: '#EDF1F6'`, `border: '#D8E0EA'`).
- Todos os textos de interface em português brasileiro (`pt-BR`) e valores monetários formatados via `formatBRL()`.
- Nenhum dado fictício/hardcoded no dashboard: KPIs, séries, orçamentos, metas, alertas e atividade recente devem vir do repositório real.
- Manter compatibilidade com todos os 255 testes existentes (`npm test`), `npm run lint` e `npm run build`, além de validar E2E no navegador via Playwright.
- Nota de ambiente: este workspace não é um repositório Git; não executar `git commit` nem depender de `git diff`.

## Review Focus

1. **Mês vazio ou sem histórico anterior:** `computeCashflowSeries` e deltas vs mês anterior quando `month` anterior tem `0` receitas/despesas devem retornar `null` no percentual (sem `NaN`/`Infinity`) e exibir mensagem amigável no card.
2. **Saldo inicial ainda não vigente (`saldoConsolidado === null`) ou negativo:** KPI de saldo consolidado deve exibir aviso de vigência sem quebrar a grade de 4 cards, e saldos negativos devem usar `p.expense`.
3. **Série de `AreaChart` com 0 pontos, 1 ponto ou valores todos zero:** não pode dividir por zero na escala Y nem quebrar labels do eixo ou tooltip; com valores iguais ou zero, o gráfico deve renderizar linha/área estável.
4. **Sidebar recolhida + viewport mobile (`< 820px`):** ao recolher sidebar no desktop (`76px`), cada item mantém `aria-label` e `title` acessíveis e o conteúdo central (`minWidth: 0`) não sofre estouro horizontal; no mobile (`390px`), o botão de toggle não quebra o header e a navegação inferior continua visível.
5. **Busca pelo cabeçalho e popover de notificações:** clicar no ícone de busca no header muda para `extrato` e foca o campo de busca; clicar no sino abre/fecha popover com alertas reais do mês (orçamento acima de 100%, categorias estouradas, lançamentos futuros) e fecha com `Escape` ou clique fora.

---

### Task 1: Domain Helpers for Cashflow Series & Month Comparison

**Files:**
- Modify: `src/domain/summary.js:1-53`
- Test: `tests/summary.test.js:1-124`

**Interfaces:**
- Consumes: `addMonths`, `monthOf` from `src/domain/dates.js`, `computeMonthSummary` from `src/domain/summary.js`.
- Produces:
  - `computeCashflowSeries(transactions, endMonth, monthsCount = 6)` -> `Array<{ month: string, label: string, incomeCents: number, expenseCents: number }>` (ordered oldest to `endMonth`, 6 entries by default; `label` short like `'jul/26'` or `'dez/26'`).
  - `computeMonthDeltaPercent(currentCents, previousCents)` -> `number | null` (rounded to 1 decimal, `null` when `previousCents <= 0`).

- [ ] **Step 1: Write failing tests in `tests/summary.test.js`**
  Add tests for:
  - `computeCashflowSeries`: aggregates 6 months ending at `'2026-12'`, ignores transactions outside the 6-month window, returns zeroed months when empty, preserves chronological order oldest -> newest.
  - `computeMonthDeltaPercent`: returns `25` for `(12500, 10000)`, `-50` for `(5000, 10000)`, `null` when `previousCents === 0` or negative.

- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/summary.test.js`
  Expected: FAIL (`computeCashflowSeries` / `computeMonthDeltaPercent` not exported).

- [ ] **Step 3: Implement `computeCashflowSeries` and `computeMonthDeltaPercent` in `src/domain/summary.js`**
  Use `addMonths` and `monthOf` from `./dates`. Format short month labels deterministically (e.g. `['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']`).

- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run tests/summary.test.js`
  Expected: PASS (all existing + new tests green).

---

### Task 2: Responsive CSS Grid, UI Primitives & SVG AreaChart

**Files:**
- Modify: `src/index.css:1-47`
- Modify: `src/ui/components.jsx:1-364`
- Modify: `src/ui/Charts.jsx:1-74`
- Test: `tests/charts.test.js` (new lightweight test for pure scale/formatting helpers exported by `src/ui/Charts.jsx`)

**Interfaces:**
- Consumes: `useTheme()` from `src/ui/ThemeProvider.jsx`, `radius`/`space`/`MIN_TOUCH` from `src/ui/theme.js`, `react-icons/io5`.
- Produces:
  - CSS classes in `src/index.css`: `.finanze-kpi-grid`, `.finanze-two-col`, `.finanze-three-col`, `.finanze-btn-hover`, `.finanze-nav-btn`, `.finanze-card`, `.finanze-header-btn`.
  - Exports in `src/ui/components.jsx`: existing exports + `Badge({ label, tone = 'neutral' })` (`'accent' | 'secondary' | 'warn' | 'danger' | 'neutral'`), `ProgressBar({ value, max = 100, color, trackColor, height = 8, ariaLabel })`, `Avatar({ name, size = 32 })`, and new `Icone` names: `'search-outline'`, `'notifications-outline'`, `'menu-outline'`, `'chevron-collapse'`, `'arrow-up-outline'`, `'arrow-down-outline'`, `'analytics-outline'`, `'flag-outline'`, `'checkmark-circle-outline'`.
  - Exports in `src/ui/Charts.jsx`: existing `dayNumber`, `LineChart` + `formatCompactBRL(cents)` + `AreaChart({ data, xKey = 'label', series, height = 250, label, formatValue })` where each entry in `series` is `{ key, label, color, dashed?: boolean, fillGradient?: boolean }`.

- [ ] **Step 1: Write `tests/charts.test.js` for `formatCompactBRL` and chart domain edge cases**
  Test `formatCompactBRL(0)` -> `'R$ 0'`, `formatCompactBRL(150000)` -> `'R$ 1,5k'`, `formatCompactBRL(50000)` -> `'R$ 500'`, `formatCompactBRL(120000000)` -> `'R$ 1,2M'`, and `computeChartBounds` (0 values, single point, identical values).

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/charts.test.js`
  Expected: FAIL (`formatCompactBRL` / `computeChartBounds` not defined).

- [ ] **Step 3: Update `src/index.css` with responsive grids & subtle interaction classes**
  Add `.finanze-kpi-grid` (1 col default, 2 cols `>= 600px`, 4 cols `>= 1180px`), `.finanze-two-col` (1 col default, 2 cols `>= 960px`), `.finanze-three-col` (1 col, 2 cols `>= 640px`, 3 cols `>= 1100px`), `.finanze-list-grid` (1 col, 2 cols `>= 960px`), smooth transitions and hover/focus-visible styles.

- [ ] **Step 4: Add `Badge`, `ProgressBar`, `Avatar` and new `Icone` cases in `src/ui/components.jsx`**
  Keep all existing component signatures backward-compatible. Add `Badge`, `ProgressBar`, `Avatar` (initials extracted cleanly from `name`, styled with `p.surface2` / `p.accent` subtle border).

- [ ] **Step 5: Implement `formatCompactBRL`, `computeChartBounds`, and `AreaChart` in `src/ui/Charts.jsx`**
  Render responsive SVG with `ResizeObserver`, horizontal dashed `CartesianGrid` lines (4 ticks), smooth/monotone or clean polyline + SVG `<linearGradient>` fill for `fillGradient: true` series, dashed stroke for `dashed: true`, X/Y axis labels, legend row, and interactive hover/focus point highlight + floating tooltip box inside SVG/container bounds.

- [ ] **Step 6: Verify tests & lint**
  Run: `npx vitest run tests/charts.test.js` and `npm run lint`
  Expected: PASS.

---

### Task 3: Desktop Shell, Collapsible Sidebar & Sticky Header

**Files:**
- Modify: `src/state/AppProvider.jsx:17-155`
- Modify: `src/App.jsx:1-323`

**Interfaces:**
- Consumes: `Avatar`, `Badge`, `IconButton`, `Icone`, `Txt` from `src/ui/components.jsx`; `useAuth()` from `src/state/AuthProvider.jsx`; `computeMonthSummary` from `src/domain/summary.js`; `isFutureDate`, `todayLocal`, `formatDateBR` from `src/domain/dates.js`; `formatBRL` from `src/domain/money.js`.
- Produces:
  - `AppProvider` adds `searchFocusTick` & `goToSearch()` (sets `abaAtiva('extrato')`, closes any open secondary modal, increments `searchFocusTick`).
  - `CascaAplicativo` (`src/App.jsx`):
    - Collapsible desktop sidebar (`256px` ↔ `76px`, state `sidebarRecolhida`), with Finanze logo, primary `Novo lançamento` CTA (`p.accent`), main tabs (`Início`, `Extrato`, `Investimentos`, `Configurações`), divider, `Atalhos` (`Orçamentos`, `Categorias`, `Simulador de Juros`), and DB status footer.
    - Sticky `64px` top header (`zIndex: 40`) inside `<main>`:
      - Left: sidebar toggle button (`aria-label="Alternar barra lateral"`) on desktop, greeting/title (`Olá, <primeiroNome>` on `inicio`, or tab title on other tabs).
      - Right: Search button (`aria-label="Buscar lançamentos"`, calls `goToSearch()`), Notifications bell button (`aria-label="Notificações"` with unread badge dot when over-budget or future transactions exist in current `month`, opening a dropdown popover listing them), and `Avatar` button (navigates to `configuracoes` or locks).
    - Main content wrapper widened from `maxWidth: 760` to `maxWidth: 1280` with `minWidth: 0`.
    - Mobile bottom nav preserved for `< 820px`.

- [ ] **Step 1: Update `src/state/AppProvider.jsx`**
  Expose `searchFocusTick` and `goToSearch` in context value without breaking existing consumers.

- [ ] **Step 2: Refactor `src/App.jsx` shell**
  Implement collapsible sidebar, sticky 64px header with greeting + search + notification bell popover (reading `listTransactions(month)`, `getBudget(month)`, and `excludedCategoryIds` via `useRepoData` or `useApp().revision`), avatar, and `maxWidth: 1280` main container. Ensure `Escape` and outside-click close the notification popover cleanly.

- [ ] **Step 3: Verify lint and build**
  Run: `npm run lint && npm run build`
  Expected: Clean build, zero lint errors.

---

### Task 4: Dashboard Screen (`TelaInicio.jsx`) Redesign

**Files:**
- Modify: `src/telas/TelaInicio.jsx:1-145`

**Interfaces:**
- Consumes: `computeCashflowSeries`, `computeConsolidatedBalance`, `computeMonthDeltaPercent`, `computeMonthSummary` from `src/domain/summary.js`; `goalProgress`, `savedCentsFor` from `src/domain/goals.js`; `AreaChart` from `src/ui/Charts.jsx`; `Avatar`, `Badge`, `Button`, `Card`, `EmptyState`, `Fab`, `Icone`, `LoadingState`, `MonthSwitcher`, `ProgressBar`, `Screen`, `Txt` from `src/ui/components.jsx`.
- Produces: Redesigned `TelaInicio` matching `Dashboard.tsx` structure with `#4ADE9A`/`#12A063` accent:
  1. Top page toolbar: subtitle/context + `MonthSwitcher` + quick `+ Novo lançamento` button on desktop.
  2. `.finanze-kpi-grid` with 4 cards:
     - `Saldo consolidado` (wallet icon, value or effective-date hint)
     - `Resultado do mês` (analytics icon, balance + transaction count hint)
     - `Receitas` (arrow-up icon in `p.income`, value + delta vs mês anterior)
     - `Despesas` (arrow-down icon in `p.expense`, value + delta vs mês anterior)
  3. Wide `Card` (`Fluxo de caixa` — últimos 6 meses): `AreaChart` with `Receitas` (`color: p.accent`, `fillGradient: true`) and `Despesas` (`color: p.expense`, `dashed: true`).
  4. `.finanze-two-col`:
     - Left `Card` (`Orçamento e metas`): general monthly budget progress bar + `Badge` (`Dentro` / `Acima` / `Sem limite`), category limits list with `ProgressBar` + `Badge`, active goals (`metas.filter(m => !m.isArchived)`) with `ProgressBar` + `Badge` (`Atingida` / `%`), and buttons (`Ajustar orçamento` / `Nova meta` if needed).
     - Right `Card` (`Atividade recente e despesas`): latest 6 transactions of the selected month (sorted by `date` / `occurredAt` desc, clickable to edit `abrirTela('transaction', { id })`) + section `Despesas por categoria` with `ProgressBar` per category.

- [ ] **Step 1: Refactor `src/telas/TelaInicio.jsx`**
  Load `transacoesMes`, `todasTransacoes`, `orcamento`, `saldoInicial`, `metas`, `aportes` in `useRepoData(..., [month])` alongside `previousMonth` summary (`addMonths(month, -1)`). Build the 4 KPI cards, `AreaChart` card, and 2-column bottom cards using `ProgressBar` and `Badge`. Handle empty month gracefully (`EmptyState` when `todasTransacoes.length === 0 && saldoConsolidado === null`, or still show 6-month chart / empty hints cleanly if other months have data).

- [ ] **Step 2: Verify lint & build**
  Run: `npm run lint && npm run build`
  Expected: PASS.

---

### Task 5: Statement Screen (`TelaExtrato.jsx`) Redesign

**Files:**
- Modify: `src/telas/TelaExtrato.jsx:1-226`

**Interfaces:**
- Consumes: `useApp()` (`searchFocusTick`), `Badge`, `Button`, `Card`, `Chip`, `ConfirmDialog`, `EmptyState`, `Fab`, `Icone`, `LoadingState`, `MonthSwitcher`, `Pill`, `Screen`, `Txt`.
- Produces: Wider desktop-friendly `TelaExtrato` with:
  - Top bar with title `Extrato` + `MonthSwitcher` + quick `+ Novo lançamento` button.
  - `.finanze-three-col` summary strip (Total filtrado: Receitas, Despesas, Saldo do filtro + contagem).
  - Filter `Card` containing search input (`ref` auto-focused when `searchFocusTick > 0`), type chips (`Todos`, `Receitas`, `Despesas`), category chips, and account chips.
  - Daily grouped transactions wrapped in clean `Card` containers with hover highlight and preserved modal (`Editar` / `Repetir` / `Excluir` + undo toast).

- [ ] **Step 1: Update `src/telas/TelaExtrato.jsx`**
  Integrate `searchInputRef` with `useEffect` on `searchFocusTick`, add filter summary strip using `computeMonthSummary` or clean reduce over filtered items, and wrap day sections in crisp `Card`s within the widened container.

- [ ] **Step 2: Verify lint & build**
  Run: `npm run lint && npm run build`
  Expected: PASS.

---

### Task 6: Investments (`TelaInvestimentos.jsx`, `PortfolioTab.jsx`, `GoalsTab.jsx`) Redesign

**Files:**
- Modify: `src/telas/TelaInvestimentos.jsx:1-35`
- Modify: `src/ui/investments/PortfolioTab.jsx:1-135`
- Modify: `src/ui/investments/GoalsTab.jsx:1-89`

**Interfaces:**
- Consumes: `AreaChart` from `src/ui/Charts.jsx`; `Badge`, `Button`, `Card`, `Chip`, `EmptyState`, `Fab`, `Icone`, `LoadingState`, `ProgressBar`, `Screen`, `Txt` from `src/ui/components.jsx`.
- Produces:
  - `TelaInvestimentos`: aligned header row with title, sub-tab chips (`Carteira`, `Metas`), and secondary action (`Simulador` + `+ Novo ativo`/`+ Nova meta`).
  - `PortfolioTab`: `.finanze-kpi-grid` (4 cards: `Patrimônio registrado`, `Total aplicado`, `Rendimento`, `Ativos ativos`), wide `AreaChart` (`Evolução do patrimônio` with `p.accent` gradient fill when `historico.length >= 2`), and `.finanze-list-grid` (2-col asset cards on desktop).
  - `GoalsTab`: `.finanze-two-col` grid of goal cards using `ProgressBar` and `Badge` (`Atingida` in accent/income or `%` badge), plus archived goals section.

- [ ] **Step 1: Update `TelaInvestimentos.jsx`, `PortfolioTab.jsx`, and `GoalsTab.jsx`**
  Apply KPI grid, `AreaChart` evolution chart, and 2-column desktop card grids while keeping all existing accessibility labels and click-to-edit actions.

- [ ] **Step 2: Verify lint & build**
  Run: `npm run lint && npm run build`
  Expected: PASS.

---

### Task 7: Settings Screen (`TelaConfiguracoes.jsx`) Redesign

**Files:**
- Modify: `src/telas/TelaConfiguracoes.jsx:191-360`

**Interfaces:**
- Consumes: `.finanze-two-col` from `src/index.css`, `Avatar`, `Badge`, `Card`, `Chip`, `Button`, `Field`, `MoneyInput`, `SwitchToggle`, `Txt`.
- Produces: `TelaConfiguracoes` organized in a responsive 2-column desktop grid (`Tema` & `Cadastros`, `Saldo inicial consolidado`, `Conta e Segurança` with `Avatar`, `Backup e dados`, `Conexão MySQL (API)` with status `Badge`, `Privacidade`), preserving all existing modals (`ChangePinModal`, password change, import/clear confirmation flows).

- [ ] **Step 1: Update `src/telas/TelaConfiguracoes.jsx`**
  Arrange top title + 2-column `.finanze-two-col` card grid while leaving every state handler and modal intact.

- [ ] **Step 2: Verify lint & build**
  Run: `npm run lint && npm run build`
  Expected: PASS.

---

### Task 8: Full Regression Suite & Playwright E2E Validation

**Files:**
- Run existing Vitest suite (`tests/*.test.js`), ESLint, Vite build
- Create temporary or permanent Playwright E2E test script `tests/e2e-dashboard.mjs` (executed against live `server/server.js` + `vite preview` or `vite`)

**Verification Scope:**
1. `npm test` — all Vitest suites pass (including new `summary.test.js` and `charts.test.js` tests).
2. `npm run lint` — 0 errors.
3. `npm run build` — succeeds cleanly.
4. Playwright automated verification on live app (`http://localhost:5173` + API `http://localhost:3001`):
   - Register a unique test user through `Onboarding` (Nome, Email, Senha, PIN `135790` + confirm) -> lands on redesigned `TelaInicio`.
   - Create an income and an expense transaction via `+ Novo lançamento`, create a goal via `Investimentos -> Metas`, and verify on `TelaInicio`:
     - 4 KPI cards visible and aligned in desktop row (`1440x900`).
     - `AreaChart` SVG rendered with real values and interactive tooltip on hover.
     - 2-column bottom cards (`Orçamento e metas` + `Atividade recente e despesas`) visible side-by-side.
     - Accent color `#4ADE9A` (`rgb(74, 222, 154)`) in dark mode and `#12A063` (`rgb(18, 160, 99)`) after switching to light mode in `Configurações`.
     - Sidebar collapse toggle works (`256px` -> `76px` -> `256px`).
     - Header notifications popover opens/closes; header search button navigates to `Extrato` and focuses search input.
     - `TelaExtrato`, `TelaInvestimentos` (Carteira + Metas), and `TelaConfiguracoes` render cleanly without horizontal overflow (`scrollWidth <= innerWidth`).
     - Mobile viewport (`390x844`) shows bottom nav, single-column stacked cards, and zero horizontal overflow.
     - Zero uncaught `pageerror` or `console.error` events.
   - Clean up the test user from MySQL after verification so the database remains tidy.

- [ ] **Step 1: Run `npm test && npm run lint && npm run build`**
- [ ] **Step 2: Run Playwright E2E verification script against live server + frontend and fix any issues found**
- [ ] **Step 3: Clean up temporary test artifacts/user and re-run final verification**
