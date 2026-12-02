import crypto from 'node:crypto';
import { generateId } from '../src/domain/ids.js';
import {
  LOCK_AFTER_FAILURES,
  constantTimeEqual,
  isLocked,
  lockoutSeconds,
  validateEmail,
  validateName,
  validatePassword,
  validatePin,
} from '../src/domain/pin.js';
import { obterProvedorBanco } from './db.js';
import { createFinanceRepository } from './repositoryFactory.js';

function toPgPlaceholders(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function hashWithSalt(value, salt) {
  return crypto.scryptSync(String(value), `finanze:v1:${salt}`, 64).toString('hex');
}

function randomSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function toProfile(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    biometricEnabled: Number(row.biometric_enabled) === 1,
    failedAttempts: Number(row.failed_attempts ?? 0),
    lockedUntil: row.locked_until !== null && row.locked_until !== undefined ? Number(row.locked_until) : null,
    createdAt: String(row.created_at),
  };
}

export function createMysqlAuthService(pool, deps = {}) {
  const now = deps.now ?? (() => Date.now());
  const secret = deps.secret ?? process.env.JWT_SECRET ?? 'finanze-mysql-secret-v1';
  const provider = deps.provider ?? obterProvedorBanco();

  async function queryRows(sql, params = []) {
    if (provider === 'postgres') {
      const res = await pool.query(toPgPlaceholders(sql), params);
      return res.rows;
    }
    const [rows] = await pool.query(sql, params);
    return rows;
  }

  function signToken(userId) {
    const payload = Buffer.from(JSON.stringify({ sub: userId, iat: now() })).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    if (!constantTimeEqual(sig, expected)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return typeof parsed.sub === 'string' && parsed.sub ? parsed.sub : null;
    } catch {
      return null;
    }
  }

  async function findById(userId) {
    const rows = await queryRows('SELECT * FROM users WHERE id = ?', [userId]);
    return rows[0] ?? null;
  }

  async function findByEmail(email) {
    const rows = await queryRows('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0] ?? null;
  }

  return {
    signToken,
    verifyToken,

    async getProfile(userId) {
      const row = await findById(userId);
      return row ? toProfile(row) : null;
    },

    async register(input) {
      const n = validateName(input?.name ?? '');
      if (!n.ok) return n;
      const e = validateEmail(input?.email ?? '');
      if (!e.ok) return e;
      const pw = validatePassword(input?.password ?? '');
      if (!pw.ok) return pw;
      const pv = validatePin(input?.pin ?? '');
      if (!pv.ok) return pv;

      const existing = await findByEmail(e.value);
      if (existing) {
        return { ok: false, message: 'Este e-mail já está cadastrado. Faça login na sua conta.' };
      }

      const id = `usr_${generateId()}`;
      const name = input.name.trim().replace(/\s+/g, ' ');
      const passwordSalt = randomSalt();
      const passwordHash = hashWithSalt(input.password, passwordSalt);
      const pinSalt = randomSalt();
      const pinHash = hashWithSalt(input.pin, pinSalt);
      const createdAt = new Date(now()).toISOString();
      const bio = input.biometricEnabled ? 1 : 0;

      await queryRows(
        `INSERT INTO users (id, name, email, password_hash, password_salt, pin_hash, pin_salt, biometric_enabled, failed_attempts, locked_until, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`,
        [id, name, e.value, passwordHash, passwordSalt, pinHash, pinSalt, bio, createdAt],
      );

      // Semeia categorias padrão e saldo inicial para a nova conta
      await createFinanceRepository(pool, id, { now: () => new Date(now()), provider });

      const row = await findById(id);
      return { ok: true, token: signToken(id), profile: toProfile(row) };
    },

    async login(input) {
      const e = validateEmail(input?.email ?? '');
      if (!e.ok) return e;
      const password = String(input?.password ?? '');
      if (!password) return { ok: false, message: 'Informe sua senha.' };

      const row = await findByEmail(e.value);
      if (!row || !row.password_salt || !row.password_hash) {
        return { ok: false, message: 'E-mail ou senha incorretos.' };
      }

      const candidate = hashWithSalt(password, row.password_salt);
      if (!constantTimeEqual(candidate, row.password_hash)) {
        return { ok: false, message: 'E-mail ou senha incorretos.' };
      }

      return { ok: true, token: signToken(row.id), profile: toProfile(row) };
    },

    async verifyPin(userId, pin) {
      const row = await findById(userId);
      if (!row) return { ok: false, reason: 'no_profile' };

      const nowMs = now();
      const lockedUntilCur = row.locked_until !== null ? Number(row.locked_until) : null;
      if (isLocked(lockedUntilCur, nowMs)) {
        return { ok: false, reason: 'locked', lockedUntil: lockedUntilCur };
      }

      const candidate = hashWithSalt(String(pin ?? ''), row.pin_salt);
      if (constantTimeEqual(candidate, row.pin_hash)) {
        if (Number(row.failed_attempts) !== 0 || lockedUntilCur !== null) {
          await queryRows('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [userId]);
        }
        return { ok: true };
      }

      const failed = Number(row.failed_attempts ?? 0) + 1;
      const secs = lockoutSeconds(failed);
      const lockedUntil = secs > 0 ? nowMs + secs * 1000 : null;
      await queryRows('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [
        failed,
        lockedUntil,
        userId,
      ]);
      return {
        ok: false,
        reason: 'wrong',
        attemptsBeforeLock: Math.max(0, LOCK_AFTER_FAILURES - failed),
        lockedUntil,
      };
    },

    async changePin(userId, currentPin, newPin) {
      const v = validatePin(newPin);
      if (!v.ok) return v;
      const check = await this.verifyPin(userId, currentPin);
      if (!check.ok) return check;

      const pinSalt = randomSalt();
      const pinHash = hashWithSalt(newPin, pinSalt);
      await queryRows('UPDATE users SET pin_hash = ?, pin_salt = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?', [
        pinHash,
        pinSalt,
        userId,
      ]);
      return { ok: true };
    },

    async resetPinWithPassword(userId, password, newPin) {
      const v = validatePin(newPin);
      if (!v.ok) return v;
      const row = await findById(userId);
      if (!row) return { ok: false, message: 'Conta não encontrada.' };

      const candidate = hashWithSalt(String(password ?? ''), row.password_salt);
      if (!constantTimeEqual(candidate, row.password_hash)) {
        return { ok: false, message: 'Senha da conta incorreta.' };
      }

      const pinSalt = randomSalt();
      const pinHash = hashWithSalt(newPin, pinSalt);
      await queryRows('UPDATE users SET pin_hash = ?, pin_salt = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?', [
        pinHash,
        pinSalt,
        userId,
      ]);
      return { ok: true };
    },

    async changePassword(userId, currentPassword, newPassword) {
      const v = validatePassword(newPassword);
      if (!v.ok) return v;
      const row = await findById(userId);
      if (!row) return { ok: false, message: 'Conta não encontrada.' };

      const candidate = hashWithSalt(String(currentPassword ?? ''), row.password_salt);
      if (!constantTimeEqual(candidate, row.password_hash)) {
        return { ok: false, message: 'Senha atual incorreta.' };
      }

      const passwordSalt = randomSalt();
      const passwordHash = hashWithSalt(newPassword, passwordSalt);
      await queryRows('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?', [
        passwordHash,
        passwordSalt,
        userId,
      ]);
      return { ok: true };
    },

    async setBiometricEnabled(userId, enabled) {
      await queryRows('UPDATE users SET biometric_enabled = ? WHERE id = ?', [enabled ? 1 : 0, userId]);
      return { ok: true };
    },
  };
}

export const createAuthService = createMysqlAuthService;
