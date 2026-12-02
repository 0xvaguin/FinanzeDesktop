# Design: Tela de PIN no Desktop sem Teclado Numérico e Menu de Engrenagem

**Data:** 2026-12-01  
**Abordagem escolhida:** A — Breakpoint responsivo (`window.innerWidth >= 820`) no `PinPad` + popover discreto de engrenagem na `LockScreen`

---

## 1. Intenção e Escopo
Simplificar a experiência de PIN no computador removendo os botões numéricos visuais quando aberto no desktop (mantendo apenas as bolinhas `PinDots` preenchidas pelo teclado físico) e preservando o teclado numérico completo no celular (`< 820px`). Na tela de bloqueio (`LockScreen`), mover as ações `"Esqueci meu PIN"` e `"Sair / Trocar de conta"` do rodapé para um menu discreto acionado por um ícone de engrenagem sem fundo no canto superior direito.

## 2. Requisitos
- **Ocultar botões numéricos no desktop (`src/ui/auth/PinPad.jsx`):**
  - Detectar `modoDesktop` via `window.innerWidth >= 820` (reativo a `resize`).
  - Quando `modoDesktop === true`, não renderizar a grade visual de botões `0–9` e backspace (mantendo `leftSlot` apenas se existir fora da grade, ou `null` quando desktop).
  - Manter o listener `window.addEventListener('keydown', ...)` ativo para `0–9` e `Backspace` no desktop e no mobile, ignorando eventos quando `disabled` for `true` ou quando o foco estiver em um `<input>` / `<textarea>` (ex.: dentro do modal de redefinir PIN).
  - Como `Onboarding.jsx`, `ChangePinModal.jsx` e `LockScreen.jsx` usam `PinPad`, todas as telas de PIN passam a ocultar os botões numéricos no desktop automaticamente.
- **Botão de engrenagem e remoção dos links (`src/ui/auth/LockScreen.jsx`):**
  - Remover os dois botões/links sublinhados (`Esqueci meu PIN` e `Sair / Trocar de conta`) abaixo do `PinPad`.
  - Adicionar no canto superior direito da `LockScreen` (`position: relative` no container externo; botão `position: absolute; top: 20px; right: 20px`) um botão discreto sem fundo (`backgroundColor: 'transparent'`, `border: 'none'`, `aria-label="Opções da tela de bloqueio"`) exibindo apenas o ícone `settings-outline`.
  - Ao clicar na engrenagem, abrir um popover com as opções `"Esqueci meu PIN"` e `"Sair / Trocar de conta"`, fechando ao clicar fora (`pointerdown`) ou pressionar `Escape` (devolvendo foco ao botão de engrenagem).
  - Passar `disabled={ocupado || estaBloqueado || esqueciPin}` ao `PinPad` para garantir que digitar no modal de redefinir PIN não acione o `PinPad`.

## 3. Não-Objetivos e Anti-Objetivos
- Não alterar `PinDots` nem a lógica de validação/bloqueio de PIN em `src/domain/pin.js` ou `server/`.
- Não adicionar fundo, borda ou caixa atrás do ícone de engrenagem.
- Não usar dados simulados ou quebrar acessibilidade (`aria-label`, `aria-expanded`, `aria-haspopup`, `Escape`).

## 4. Abordagens Consideradas
- **Abordagem A (Escolhida):** `window.innerWidth >= 820` no `PinPad` + popover na `LockScreen` — alinhada ao breakpoint desktop/mobile já usado no app e testável por viewport no Playwright.
- **Abordagem B (Descartada):** `matchMedia('(pointer: coarse)')` — diverge do critério `820px` do restante do app e pode exibir teclado em notebooks touch.

## 5. Validação
- `npx eslint src/ui/auth/PinPad.jsx src/ui/auth/LockScreen.jsx`, `npm test`, `npm run build` e suíte Playwright E2E verificando:
  - `Onboarding` (etapa PIN) e `LockScreen` no desktop (`1440×900`): botões numéricos ocultos, `PinDots` visíveis e preenchíveis via teclado físico, botão de engrenagem sem fundo no canto superior direito abrindo `"Esqueci meu PIN"` e `"Sair / Trocar de conta"`, e ausência dos links antigos no rodapé.
  - `LockScreen` no mobile (`390×844`): botões numéricos `0–9` visíveis e clicáveis normalmente, além do menu de engrenagem funcionando.
