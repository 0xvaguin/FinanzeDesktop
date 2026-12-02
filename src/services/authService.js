import { LOCK_AFTER_FAILURES, constantTimeEqual, hashPin, isLocked, lockoutSeconds, validateName, validatePin, } from '../domain/pin';
export function createAuthService(deps) {
    const read = async () => {
        const raw = await deps.storage.get();
        if (!raw)
            return null;
        try {
            const p = JSON.parse(raw);
            return typeof p.name === 'string' && typeof p.pinHash === 'string' && typeof p.salt === 'string' ? p : null;
        }
        catch {
            return null;
        }
    };
    const write = (p) => deps.storage.set(JSON.stringify(p));
    async function verifyPin(pin) {
        const p = await read();
        if (!p)
            return { ok: false, reason: 'no_profile' };
        const now = deps.now();
        if (isLocked(p.lockedUntil, now))
            return { ok: false, reason: 'locked', lockedUntil: p.lockedUntil };
        const matches = constantTimeEqual(await hashPin(pin, p.salt, deps.digest), p.pinHash);
        if (matches) {
            if (p.failedAttempts !== 0 || p.lockedUntil !== null)
                await write({ ...p, failedAttempts: 0, lockedUntil: null });
            return { ok: true };
        }
        const failed = p.failedAttempts + 1;
        const secs = lockoutSeconds(failed);
        const lockedUntil = secs > 0 ? now + secs * 1000 : null;
        await write({ ...p, failedAttempts: failed, lockedUntil });
        return { ok: false, reason: 'wrong', attemptsBeforeLock: Math.max(0, LOCK_AFTER_FAILURES - failed), lockedUntil };
    }
    return {
        getProfile: read,
        async createProfile(input) {
            const n = validateName(input.name);
            if (!n.ok)
                return n;
            const v = validatePin(input.pin);
            if (!v.ok)
                return v;
            const salt = await deps.randomSalt();
            await write({
                name: input.name.trim().replace(/\s+/g, ' '),
                salt,
                pinHash: await hashPin(input.pin, salt, deps.digest),
                biometricEnabled: input.biometricEnabled,
                failedAttempts: 0,
                lockedUntil: null,
                createdAt: new Date(deps.now()).toISOString(),
            });
            return { ok: true };
        },
        verifyPin,
        /** Exige o PIN atual (que tambem conta tentativas e respeita o bloqueio). */
        async changePin(currentPin, newPin) {
            const v = validatePin(newPin);
            if (!v.ok)
                return v;
            const check = await verifyPin(currentPin);
            if (!check.ok)
                return check;
            const p = (await read());
            const salt = await deps.randomSalt();
            await write({ ...p, salt, pinHash: await hashPin(newPin, salt, deps.digest) });
            return { ok: true };
        },
        async setBiometricEnabled(enabled) {
            const p = await read();
            if (p)
                await write({ ...p, biometricEnabled: enabled });
        },
        /** Apaga o perfil (usado em "Esqueci meu PIN", junto com a limpeza dos dados). */
        reset: () => deps.storage.remove(),
    };
}
