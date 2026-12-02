/** UUID v4. Usa crypto.randomUUID quando existir; senao, fallback (ids nao sao segredos). */
export function generateId() {
    const c = globalThis.crypto;
    if (c?.randomUUID)
        return c.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0;
        return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}
