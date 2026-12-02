import { RepositoryError } from './repository';
import { obterUrlApi } from '../services/apiService';
import { authService } from '../services/authRuntime';

export function createApiRepository(deps = {}) {
  const getBaseUrl = deps.getBaseUrl ?? obterUrlApi;
  const getToken = deps.getToken ?? (() => authService.getToken());

  async function callMethod(method, args) {
    const token = getToken();
    if (!token) {
      throw new RepositoryError('unauthorized', 'Faça login para acessar seus dados no MySQL.');
    }
    const base = String(getBaseUrl()).replace(/\/+$/, '');
    let resposta;
    try {
      resposta = await fetch(`${base}/api/repo/${method}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ args }),
      });
    } catch {
      throw new RepositoryError(
        'storage',
        'Não foi possível conectar ao servidor MySQL. Verifique se o backend está rodando.',
      );
    }

    let body = null;
    try {
      body = await resposta.json();
    } catch {
      // ignora erro de parse
    }

    if (!resposta.ok || !body?.ok) {
      throw new RepositoryError(
        body?.code || 'storage',
        body?.message || body?.mensagem || 'Não foi possível salvar ou ler seus dados no MySQL.',
        body?.fieldErrors,
      );
    }

    return body.result;
  }

  return new Proxy(
    {},
    {
      get(_target, property) {
        if (typeof property !== 'string' || property === 'then') return undefined;
        return (...args) => callMethod(property, args);
      },
    },
  );
}
