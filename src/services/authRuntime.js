import { obterUrlApi } from './apiService';

const CHAVE_TOKEN = 'finanze_auth_token_v1';

function padraoStorage() {
  return {
    getItem: (k) => {
      try {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
      } catch {
        // ignora
      }
    },
    removeItem: (k) => {
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
      } catch {
        // ignora
      }
    },
  };
}

export function createApiAuthClient(deps = {}) {
  const getBaseUrl = deps.getBaseUrl ?? obterUrlApi;
  const storage = deps.storage ?? padraoStorage();

  function getToken() {
    return storage.getItem(CHAVE_TOKEN);
  }

  function setToken(token) {
    if (token) storage.setItem(CHAVE_TOKEN, token);
    else storage.removeItem(CHAVE_TOKEN);
  }

  async function request(path, options = {}) {
    const base = String(getBaseUrl()).replace(/\/+$/, '');
    const token = getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    };
    try {
      const res = await fetch(`${base}${path}`, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && path === '/api/auth/me') {
        setToken(null);
      }
      return data;
    } catch {
      return { ok: false, message: 'Servidor MySQL indisponível. Verifique se a API está rodando.' };
    }
  }

  return {
    getToken,

    async getProfile() {
      const token = getToken();
      if (!token) return null;
      const res = await request('/api/auth/me', { method: 'GET' });
      return res?.ok && res.profile ? res.profile : null;
    },

    async register(input) {
      const res = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (res?.ok && res.token) {
        setToken(res.token);
      }
      return res;
    },

    async createProfile(input) {
      return this.register(input);
    },

    async login(input) {
      const res = await request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (res?.ok && res.token) {
        setToken(res.token);
      }
      return res;
    },

    async verifyPin(pin) {
      return request('/api/auth/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      });
    },

    async changePin(currentPin, newPin) {
      return request('/api/auth/change-pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin, newPin }),
      });
    },

    async resetPinWithPassword(password, newPin) {
      return request('/api/auth/reset-pin', {
        method: 'POST',
        body: JSON.stringify({ password, newPin }),
      });
    },

    async changePassword(currentPassword, newPassword) {
      return request('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },

    async setBiometricEnabled(enabled) {
      return request('/api/auth/biometric', {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      });
    },

    async logout() {
      setToken(null);
    },

    async reset() {
      setToken(null);
    },
  };
}

export const authService = createApiAuthClient();

export async function biometricAvailable() {
  return false;
}

export async function authenticateBiometric(_mensagem) {
  return false;
}
