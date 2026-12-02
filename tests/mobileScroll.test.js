import { describe, expect, it } from 'vitest';
import { criarOpcoesLenis, deveIgnorarLenis } from '../src/ui/motion';

describe('Lenis SmoothScroll', () => {
    it('mantém toque nativo e habilita smoothWheel com autoRaf e scroll aninhado', () => {
        const wrapper = { id: 'wrapper' };
        const content = { id: 'content' };
        const opcoes = criarOpcoesLenis(wrapper, content);

        expect(opcoes.wrapper).toBe(wrapper);
        expect(opcoes.content).toBe(content);
        expect(opcoes.eventsTarget).toBe(wrapper);
        expect(opcoes.autoRaf).toBe(true);
        expect(opcoes.smoothWheel).toBe(true);
        expect(opcoes.syncTouch).toBe(false);
        expect(opcoes.allowNestedScroll).toBe(true);
        expect(opcoes.prevent).toBe(deveIgnorarLenis);
    });

    it('ignora rolagem dentro de diálogos e elementos com data-lenis-prevent', () => {
        const dentroDialog = { closest: (sel) => (sel.includes('[role="dialog"]') ? {} : null) };
        const normal = { closest: () => null };

        expect(deveIgnorarLenis(dentroDialog)).toBe(true);
        expect(deveIgnorarLenis(normal)).toBe(false);
        expect(deveIgnorarLenis(null)).toBe(false);
    });
});
