# PIN Screen Desktop Simplification & Gear Menu Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ocultar os botões numéricos visuais do `PinPad` quando aberto no desktop (`window.innerWidth >= 820`, mantendo no celular `< 820px`) e mover `"Esqueci meu PIN"` e `"Sair / Trocar de conta"` da `LockScreen` para um botão discreto de engrenagem sem fundo no canto superior direito.

**Architecture:** `PinPad.jsx` controla a exibição visual dos botões por breakpoint `820px` preservando o listener de teclado físico (`0-9` e `Backspace`) em todas as telas (`LockScreen`, `Onboarding`, `ChangePinModal`). `LockScreen.jsx` substitui os links do rodapé por um botão `settings-outline` transparente no canto superior direito com popover acessível.

**Tech Stack:** React 19, Vite 8, `react-icons/io5` (`settings-outline`), Vitest, ESLint, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-pin-screen-desktop-design.md`

## Global Constraints

- Zero novas dependências de runtime.
- Preservar `useTheme()` (`#4ADE9A` / `#12A063`) e `pt-BR`.
- Botão de engrenagem sem fundo (`backgroundColor: 'transparent'`, `border: 'none'`), discreto, apenas o ícone `settings-outline`.
- Manter teclado físico (`0–9` e `Backspace`) funcional no desktop, ignorando eventos quando um `<input>`/`<textarea>` estiver focado ou `disabled` for `true`.
- Workspace não é repositório Git; não executar comandos `git`.

## Review Focus

1. **Modal "Esqueci meu PIN" aberto na `LockScreen`:** digitar dígitos no campo `"Novo PIN (6 dígitos)"` não pode acionar o `PinPad` por trás.
2. **Fechamento do popover da engrenagem:** clicar fora (`pointerdown`), pressionar `Escape` (devolvendo foco ao botão), ou clicar em `"Esqueci meu PIN"` deve fechar o popover imediatamente.
3. **Redimensionamento dinâmico (`resize`):** alternar entre `>= 820px` e `< 820px` deve ocultar/exibir os botões numéricos sem erros nem listeners vazados.

---

### Task 1: Hide Numeric Buttons on Desktop in `PinPad.jsx` (Parallel)

**Files:**
- Modify: `src/ui/auth/PinPad.jsx:1-89`

**Interfaces:**
- Consumes: `PIN_LENGTH` (`src/domain/pin.js`), `Icone` (`src/ui/components.jsx`), `space` (`src/ui/theme.js`), `useTheme` (`src/ui/ThemeProvider.jsx`).
- Produces: `PinDots`, `PinPad({ value, onChange, disabled, leftSlot })`:
  - Tracks `modoDesktop` (`window.innerWidth >= 820`, updated on `resize` with cleanup).
  - Keeps `window.addEventListener('keydown', ...)` active in both desktop and mobile, ignoring events when `disabled` is `true` or `evento.target?.tagName` is `'INPUT' | 'TEXTAREA' | 'SELECT'` (or `isContentEditable`).
  - When `modoDesktop` is `true`, returns `null` (or `leftSlot ? <div>{leftSlot}</div> : null`) so zero numeric buttons render, while `PinDots` in the parent screens remain visible and filled by typing.
  - When `modoDesktop` is `false` (`< 820px`), renders the full 0–9 + backspace keypad unchanged.

- [ ] **Step 1: Update `src/ui/auth/PinPad.jsx`**
- [ ] **Step 2: Run `npx eslint src/ui/auth/PinPad.jsx` and `npm run build`**

---

### Task 2: Replace Footer Links with Top-Right Gear Menu in `LockScreen.jsx` (Parallel)

**Files:**
- Modify: `src/ui/auth/LockScreen.jsx:1-253`

**Interfaces:**
- Consumes: `Icone`, `Txt`, `Field`, `Button` (`src/ui/components.jsx`), `PinDots`, `PinPad` (`src/ui/auth/PinPad.jsx`), `MIN_TOUCH`, `radius`, `space` (`src/ui/theme.js`).
- Produces: `LockScreen({ name, email, onUnlocked, onLogout })`:
  - Removes the bottom `<div ...>` containing `"Esqueci meu PIN"` and `"Sair / Trocar de conta"` links.
  - Outer container uses `position: 'relative'`.
  - Top-right gear menu container (`position: 'absolute', top: space.lg, right: space.lg`) with:
    - `<button type="button" ref={botaoMenuRef} aria-label="Opções da tela de bloqueio" title="Opções" aria-expanded={menuAberto} aria-haspopup="dialog"` styled with `backgroundColor: 'transparent', border: 'none', padding: 8, minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: p.muted` and `<Icone nome="settings-outline" tamanho={22} cor={p.muted} />`.
    - When `menuAberto` is `true`, renders a compact popover (`role="dialog"`, `aria-label="Opções de acesso"`) aligned right (`top: 'calc(100% + 6px)', right: 0`) with `"Esqueci meu PIN"` and (if `onLogout`) `"Sair / Trocar de conta"`.
    - Closes on `pointerdown` outside or `Escape` (restoring focus to `botaoMenuRef.current?.focus()`).
  - Passes `disabled={ocupado || estaBloqueado || esqueciPin}` to `<PinPad />`.

- [ ] **Step 1: Update `src/ui/auth/LockScreen.jsx`**
- [ ] **Step 2: Run `npx eslint src/ui/auth/LockScreen.jsx` and `npm run build`**

---

### Task 3: Full Verification & Playwright E2E (Desktop + Mobile)

- [ ] **Step 1: Run `npx eslint src/ui/auth/PinPad.jsx src/ui/auth/LockScreen.jsx`, `npm test`, `npm run build`**
- [ ] **Step 2: Run Playwright E2E validating:**
  - `Onboarding` PIN creation on desktop (`1440×900`): no numeric digit buttons visible, `PinDots` visible and filled via `page.keyboard.type('135790')`.
  - `LockScreen` on desktop (`1440×900`): no numeric digit buttons visible, no bottom `"Esqueci meu PIN"` / `"Sair / Trocar de conta"` links, gear button in top-right corner with `backgroundColor: 'rgba(0, 0, 0, 0)'` (`transparent`), clicking gear opens popover with both options, `"Esqueci meu PIN"` opens reset modal cleanly, `Escape` closes popover, typing `135790` on keyboard unlocks to dashboard.
  - `LockScreen` on mobile (`390×844`): numeric buttons `0–9` ARE visible and clickable to unlock, and gear menu works.
  - Visual screenshot verification of `LockScreen` desktop and mobile.
