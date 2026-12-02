const CHAVE_URL_API = 'finanze_api_url';
export const URL_PADRAO_API =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'http://localhost:3001';

export function obterUrlApi() {
  try {
    return (typeof localStorage !== 'undefined' && localStorage.getItem(CHAVE_URL_API)) || URL_PADRAO_API;
  } catch {
    return URL_PADRAO_API;
  }
}

export function salvarUrlApi(url) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CHAVE_URL_API, url.trim().replace(/\/+$/, ''));
    }
  } catch {
    // ignora
  }
}

export function rotuloProvedorBanco(statusOuProvider) {
  const provider =
    typeof statusOuProvider === 'string' ? statusOuProvider : statusOuProvider?.provider;
  if (provider === 'postgres') return 'PostgreSQL (Supabase)';
  if (provider === 'mysql') return 'MySQL';
  return 'Servidor API';
}

export async function testarConexaoApi(urlBase = obterUrlApi()) {
  const urlFinal = `${urlBase.replace(/\/+$/, '')}/api/status`;
  const resposta = await fetch(urlFinal, { signal: AbortSignal.timeout(6000) });
  if (!resposta.ok) {
    throw new Error(`Servidor respondeu com status ${resposta.status}`);
  }
  return await resposta.json();
}
