import { describe, expect, it } from 'vitest';
import { deveInterceptarOverscrollRoda, rubberband } from '../src/ui/motion';

describe('deveInterceptarOverscrollRoda', () => {
    it('nunca intercepta quando desativado (mobile)', () => {
        expect(deveInterceptarOverscrollRoda({
            disabled: true,
            scrollTop: 0,
            clientHeight: 800,
            scrollHeight: 1600,
            deltaY: -40,
        })).toBe(false);
    });

    it('nunca intercepta containers sem rolagem (scrollHeight <= clientHeight)', () => {
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 0,
            clientHeight: 1200,
            scrollHeight: 1200,
            deltaY: 50,
        })).toBe(false);
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 0,
            clientHeight: 1200,
            scrollHeight: 1200,
            deltaY: -50,
        })).toBe(false);
    });

    it('permite rolagem normal no meio da página e rolagem horizontal', () => {
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 200,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: 40,
        })).toBe(false);
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 0,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaX: 60,
            deltaY: -20,
        })).toBe(false);
    });

    it('intercepta apenas nas bordas na direção de overscroll no desktop', () => {
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 0,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: -30,
        })).toBe(true);
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 0,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: 30,
        })).toBe(false);
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 800,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: 30,
        })).toBe(true);
        expect(deveInterceptarOverscrollRoda({
            scrollTop: 800,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: -30,
        })).toBe(false);
    });

    it('respeita preferência de movimento reduzido e zoom com ctrl', () => {
        expect(deveInterceptarOverscrollRoda({
            prefereReduzido: true,
            scrollTop: 0,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: -30,
        })).toBe(false);
        expect(deveInterceptarOverscrollRoda({
            ctrlKey: true,
            scrollTop: 0,
            clientHeight: 600,
            scrollHeight: 1400,
            deltaY: -30,
        })).toBe(false);
    });

    it('calcula rubberband assintoticamente sem NaN', () => {
        expect(rubberband(0, 600)).toBe(0);
        expect(rubberband(100, 0)).toBe(0);
        expect(rubberband(100, 600)).toBeGreaterThan(0);
        expect(rubberband(100, 600)).toBeLessThan(100);
    });
});
