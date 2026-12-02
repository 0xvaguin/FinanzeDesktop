import { withWriteThrough, useFinanceStore } from '../src/state/financeStore';
import { tx } from './helpers/factories';
import { txInput } from './helpers/factories';
const reset = () => useFinanceStore.setState({
    transactions: [], deletedTransactions: {}, categories: [], investments: [], investmentValueEntries: [],
    goals: [], goalContributions: [], settings: null, openingBalance: null, defaultBudget: null, monthlyBudgets: {},
});
describe('Zustand write-through', () => {
    beforeEach(reset);
    test('atualiza o estado em memória depois que SQLite confirma a gravação', async () => {
        const created = tx({ id: 'created-1', account: 'Nubank' });
        const raw = { createTransaction: jest.fn(async () => created) };
        const result = await withWriteThrough(raw).createTransaction(txInput());
        expect(result).toEqual(created);
        expect(useFinanceStore.getState().transactions).toEqual([created]);
        expect(raw.createTransaction).toHaveBeenCalledTimes(1);
    });
    test('não publica alterações em memória quando SQLite rejeita a gravação', async () => {
        const raw = { createTransaction: jest.fn(async () => { throw new Error('sqlite failure'); }) };
        await expect(withWriteThrough(raw).createTransaction(txInput())).rejects.toThrow('sqlite failure');
        expect(useFinanceStore.getState().transactions).toEqual([]);
    });
});
