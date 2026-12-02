import { garantirSchemaMySQL, pool } from '../server/db.js';
import { criarApp } from '../server/server.js';
import { createApiRepository } from '../src/data/apiRepository.js';
import { RepositoryError } from '../src/data/repository.js';
import { createApiAuthClient } from '../src/services/authRuntime.js';

let server;
let baseUrl;

beforeAll(async () => {
  await garantirSchemaMySQL();
  const app = criarApp(pool, { secret: 'e2e-test-secret' });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.query("DELETE FROM users WHERE email LIKE '%@e2e.finanze.local'");
  await pool.end();
});

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('Cliente Frontend Online-First (createApiRepository + createApiAuthClient -> Express -> MySQL)', () => {
  test('fluxo completo E2E: cadastro, login, bloqueio/PIN, lançamentos no MySQL e isolamento entre contas', async () => {
    const storeA = memStorage();
    const authA = createApiAuthClient({ getBaseUrl: () => baseUrl, storage: storeA });

    const emailA = `ana_${Date.now()}@e2e.finanze.local`;
    const regA = await authA.register({
      name: 'Ana E2E',
      email: emailA,
      password: 'senhaAna123',
      pin: '482915',
      biometricEnabled: false,
    });
    expect(regA.ok).toBe(true);
    expect(authA.getToken()).toBeTruthy();

    const repoA = createApiRepository({
      getBaseUrl: () => baseUrl,
      getToken: () => authA.getToken(),
    });

    const inicial = await repoA.exportAll();
    expect(inicial.categories.length).toBeGreaterThan(0);

    const tx = await repoA.createTransaction({
      type: 'expense',
      amountCents: 12500,
      date: '2026-10-05',
      categoryId: 'alimentacao',
      account: 'Inter',
      description: 'Supermercado',
    });
    expect(tx.id).toBeTruthy();
    expect(await repoA.listTransactions('2026-10')).toHaveLength(1);

    // Erro de validação vindo da API é reconstruído como RepositoryError com fieldErrors
    await expect(
      repoA.createTransaction({
        type: 'expense',
        amountCents: 0,
        date: 'data-invalida',
        categoryId: 'inexistente',
        account: '',
        description: '',
      }),
    ).rejects.toBeInstanceOf(RepositoryError);

    // Segunda conta (Usuário B) não vê nada da Conta A
    const storeB = memStorage();
    const authB = createApiAuthClient({ getBaseUrl: () => baseUrl, storage: storeB });
    const emailB = `beto_${Date.now()}@e2e.finanze.local`;
    await authB.register({
      name: 'Beto E2E',
      email: emailB,
      password: 'senhaBeto123',
      pin: '739104',
      biometricEnabled: false,
    });
    const repoB = createApiRepository({
      getBaseUrl: () => baseUrl,
      getToken: () => authB.getToken(),
    });
    expect(await repoB.listAllTransactions()).toHaveLength(0);

    // Verificar PIN, redefinir PIN com senha e trocar senha via HTTP
    expect(await authA.verifyPin('482915')).toEqual({ ok: true });
    expect(await authA.resetPinWithPassword('senhaAna123', '908172')).toEqual({ ok: true });
    expect(await authA.verifyPin('908172')).toEqual({ ok: true });
    expect(await authA.changePassword('senhaAna123', 'novaSenhaAna99')).toEqual({ ok: true });

    // Logout limpa token e impede acesso
    await authA.logout();
    expect(authA.getToken()).toBeNull();
    await expect(repoA.listAllTransactions()).rejects.toBeInstanceOf(RepositoryError);
  });
});
