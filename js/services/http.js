/**
 * fetch com tempo limite, novas tentativas e mensagens de erro em português.
 */

export class HttpError extends Error {
  constructor(message, status, url) {
    super(message);
    this.status = status;
    this.url = url;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Busca JSON. Tenta de novo em erros de rede e em 429/5xx.
 * @param {string} url
 * @param {{timeout?: number, retries?: number, headers?: object, method?: string, body?: any, signal?: AbortSignal}} opts
 */
export async function fetchJson(url, opts = {}) {
  const res = await fetchWithRetry(url, opts);
  try {
    return await res.json();
  } catch {
    throw new HttpError(`Resposta inválida (não é JSON) de ${new URL(url).host}.`, res.status, url);
  }
}

export async function fetchWithRetry(url, { timeout = 20000, retries = 2, headers, method = 'GET', body, signal } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort);
    try {
      const res = await fetch(url, { method, headers, body, signal: ctrl.signal });
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after')) || 0;
        lastErr = new HttpError(`O servidor ${new URL(url).host} respondeu ${res.status}.`, res.status, url);
        if (attempt < retries) {
          await sleep(Math.max(retryAfter * 1000, 800 * 2 ** attempt));
          continue;
        }
      }
      throw new HttpError(`O servidor ${new URL(url).host} respondeu ${res.status}.`, res.status, url);
    } catch (err) {
      if (signal?.aborted) throw new HttpError('Operação cancelada.', 0, url);
      if (err instanceof HttpError && err.status && err.status < 500 && err.status !== 429) throw err;
      lastErr = err.name === 'AbortError'
        ? new HttpError(`Tempo esgotado ao acessar ${new URL(url).host}.`, 0, url)
        : err instanceof HttpError ? err : new HttpError(`Sem conexão com ${new URL(url).host} (verifique a internet).`, 0, url);
      if (attempt < retries) await sleep(600 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }
  throw lastErr;
}

/** Executa tarefas assíncronas com no máximo `limit` ao mesmo tempo. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        results[idx] = { __error: err };
      }
    }
  });
  await Promise.all(workers);
  return results;
}
