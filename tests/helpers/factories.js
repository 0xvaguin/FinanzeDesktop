let seq = 0;
export function tx(overrides = {}) {
    seq++;
    const date = overrides.date ?? '2026-09-10';
    return {
        id: `t${seq}`,
        type: 'expense',
        amountCents: 1000,
        date,
        occurredAt: `${date}T15:00:${String(seq % 60).padStart(2, '0')}.000Z`,
        categoryId: 'alimentacao',
        accountId: 'acc-nubank',
        account: 'Nubank',
        description: 'Almoço',
        createdAt: `2026-09-10T12:00:${String(seq % 60).padStart(2, '0')}.000Z`,
        ...overrides,
    };
}
export function txInput(overrides = {}) {
    return {
        type: 'expense',
        amountCents: 1500,
        date: '2026-09-10',
        categoryId: 'alimentacao',
        account: 'Nubank',
        description: 'Almoço',
        ...overrides,
    };
}
