import { garantirSchemaMySQL, pool } from '../server/db.js';
import { createMysqlAuthService } from '../server/authController.js';
import { MysqlFinanceRepository } from '../server/mysqlRepository.js';
import { validateEmail, validatePassword } from '../src/domain/pin.js';

beforeAll(async () => {
  await garantirSchemaMySQL();
});

afterAll(async () => {
  await pool.query("DELETE FROM users WHERE email LIKE '%@test.finanze.local'");
  await pool.end();
});

describe('Validação de Email e Senha (domain/pin)', () => {
  test('validateEmail aceita emails válidos e normaliza minúsculas', () => {
    expect(validateEmail('  Carlos.Silva@Test.Finanze.Local ')).toEqual({
      ok: true,
      value: 'carlos.silva@test.finanze.local',
    });
    expect(validateEmail('').ok).toBe(false);
    expect(validateEmail('invalido-sem-arroba').ok).toBe(false);
  });

  test('validatePassword exige pelo menos 6 caracteres', () => {
    expect(validatePassword('12345').ok).toBe(false);
    expect(validatePassword('senhaSegura123').ok).toBe(true);
  });
});

describe('Autenticação Real no MySQL (Email + Senha + PIN + Isolamento)', () => {
  test('cadastra usuário com email/senha/PIN, impede email duplicado e autentica login + token', async () => {
    let now = 1_000_000;
    const auth = createMysqlAuthService(pool, { now: () => now, secret: 'test-secret-key' });
    const email = `user_${Date.now()}@test.finanze.local`;

    const reg = await auth.register({
      name: '  Ana Clara ',
      email: `  ${email.toUpperCase()} `,
      password: 'minhaSenhaForte',
      pin: '482915',
      biometricEnabled: false,
    });

    expect(reg.ok).toBe(true);
    expect(reg.profile).toMatchObject({
      name: 'Ana Clara',
      email,
      biometricEnabled: false,
    });
    expect(typeof reg.token).toBe('string');
    expect(auth.verifyToken(reg.token)).toBe(reg.profile.id);
    expect(auth.verifyToken(`${reg.token}x`)).toBeNull();

    // Email duplicado deve ser recusado
    const dup = await auth.register({
      name: 'Outra Ana',
      email,
      password: 'outraSenha123',
      pin: '482915',
      biometricEnabled: false,
    });
    expect(dup.ok).toBe(false);
    expect(dup.message).toMatch(/e-mail já está cadastrado/i);

    // Login com senha errada falha; com senha certa retorna token do mesmo usuário
    expect((await auth.login({ email, password: 'senhaErrada' })).ok).toBe(false);
    const loginOk = await auth.login({ email: email.toUpperCase(), password: 'minhaSenhaForte' });
    expect(loginOk.ok).toBe(true);
    expect(loginOk.profile.id).toBe(reg.profile.id);
  });

  test('bloqueio por PIN no MySQL e redefinição de PIN usando a senha da conta sem perder dados', async () => {
    let now = 2_000_000;
    const auth = createMysqlAuthService(pool, { now: () => now, secret: 'test-secret-key' });
    const email = `pin_${Date.now()}@test.finanze.local`;

    const reg = await auth.register({
      name: 'Bruno',
      email,
      password: 'senhaBruno123',
      pin: '482915',
      biometricEnabled: false,
    });
    const userId = reg.profile.id;

    // Cria um lançamento financeiro na conta do Bruno
    const repo = await MysqlFinanceRepository.create(pool, userId);
    await repo.createTransaction({
      type: 'expense',
      amountCents: 9900,
      date: '2026-09-15',
      categoryId: 'alimentacao',
      account: 'Nubank',
      description: 'Jantar',
    });

    // 5 erros de PIN bloqueiam no MySQL
    for (let i = 0; i < 5; i++) {
      await auth.verifyPin(userId, '000001');
    }
    expect(await auth.verifyPin(userId, '482915')).toMatchObject({ ok: false, reason: 'locked' });

    // Redefinir PIN com senha errada falha
    expect((await auth.resetPinWithPassword(userId, 'errada', '739104')).ok).toBe(false);

    // Redefinir PIN com a senha correta limpa o bloqueio, atualiza o PIN e preserva os dados!
    const resetRes = await auth.resetPinWithPassword(userId, 'senhaBruno123', '739104');
    expect(resetRes).toEqual({ ok: true });
    expect(await auth.verifyPin(userId, '739104')).toEqual({ ok: true });
    expect(await repo.listAllTransactions()).toHaveLength(1);

    // Troca de senha da conta
    expect((await auth.changePassword(userId, 'errada', 'novaSenha456')).ok).toBe(false);
    expect(await auth.changePassword(userId, 'senhaBruno123', 'novaSenha456')).toEqual({ ok: true });
    expect((await auth.login({ email, password: 'novaSenha456' })).ok).toBe(true);
  });
});
