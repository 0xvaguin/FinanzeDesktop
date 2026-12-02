# Finanze Desktop (Web & Mobile Responsivo)

Versão Desktop Web / Mobile Responsiva do **Finanze** (React 19 + TypeScript + Vite, BRL, pt-BR).
Mantém 100% da identidade visual, regras de negócio e banco de dados SQLite local do aplicativo nativo mobile.

## Como rodar

```bash
npm install
npm run dev         # inicia o servidor de desenvolvimento (Vite)
npm run typecheck   # verifica tipos TypeScript
npm test            # executa as 14 suítes (246 testes automatizados)
npm run build       # gera o pacote de produção em dist/
```

## Arquitetura e Estrutura

- `src/domain/` — regras puras em centavos inteiros, datas locais, resumo mensal, saldo consolidado, carteira, metas, simulador, CSV e backup (v1–v4).
- `src/data/` — contrato `FinanceRepository`, `SqlFinanceRepository`, migrações SQLite (v1–v6) e `webSqljsDriver.ts` (SQLite via WebAssembly com persistência automática em IndexedDB).
- `src/services/` — busca de cotações da B3 (`brapi.dev`), exportação/importação de backup JSON e CSV pelo navegador e autenticação local por PIN (SHA-256 via WebCrypto + `localStorage`).
- `src/state/` — `AppProvider`, `AuthProvider` e store Zustand *write-through*.
- `src/ui/` — paleta original (`#0B0F14` escuro / `#F5F7FA` claro, acento `#4ADE9A`), componentes base, gráficos SVG e tela de bloqueio/onboarding por PIN.
- `src/telas/` — telas do aplicativo com variáveis e código simples em português brasileiro (`TelaInicio`, `TelaExtrato`, `TelaInvestimentos`, `TelaConfiguracoes`, `TelaLancamento`, `TelaAtivo`, `TelaMeta`, `TelaOrcamento`, `TelaCategorias`, `TelaSimulador`).
- `tests/` — 246 testes automatizados rodando via Vitest + `sql.js`.
