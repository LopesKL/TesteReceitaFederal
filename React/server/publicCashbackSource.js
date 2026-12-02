const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

export function htmlText(html, { preserveLines = false } = {}) {
  const blockTags = preserveLines
    ? /<br\s*\/?\s*>|<\/(?:p|div|li|h[1-6]|section|article|tr)\s*>/gi
    : /<br\s*\/?\s*>|<\/(?:p|div|li|h[1-6]|section|article|tr)\s*>/gi;
  return String(html || '')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(blockTags, preserveLines ? '\n' : ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u200b-\u200f\u2060-\u206f\ufeff]/g, '')
    .replace(/\u00a0|&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(preserveLines ? /[\t\r ]+/g : /[\u00a0\s]+/g, preserveLines ? ' ' : ' ')
    .replace(preserveLines ? / *\n+ */g : /$^/, preserveLines ? '\n' : '')
    .trim();
}

export function normalizeCashbackName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export async function fetchPublicHtml(url, source) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Mozilla/5.0 (compatible; CashbackRadar/1.0; +https://localhost)',
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${source} respondeu com HTTP ${response.status}.`);
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchPublicJson(url, source) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; CashbackRadar/1.0; +https://localhost)',
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${source} respondeu com HTTP ${response.status}.`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export function createPublicCashbackSource({ source, load }) {
  let cachedResponse;
  let cacheExpiresAt = 0;
  let pendingRequest;
  let lastForcedRefreshAt = 0;
  let lastRefreshError = null;

  async function getCashback({ forceRefresh = false } = {}) {
    if (!forceRefresh && cachedResponse && Date.now() < cacheExpiresAt) return cachedResponse;
    if (pendingRequest) return pendingRequest;
    const now = Date.now();
    if (forceRefresh && now - lastForcedRefreshAt < 30000) {
      if (cachedResponse) return lastRefreshError
        ? { ...cachedResponse, stale: true, staleReason: lastRefreshError }
        : cachedResponse;
      throw new Error('Aguarde alguns segundos antes de atualizar esta fonte novamente.');
    }
    if (forceRefresh) lastForcedRefreshAt = now;
    pendingRequest = Promise.resolve()
      .then(load)
      .then((data) => {
        lastRefreshError = null;
        cachedResponse = { source, fetchedAt: new Date().toISOString(), ...data, stale: false };
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return cachedResponse;
      })
      .catch((error) => {
        lastRefreshError = error.message || 'A fonte está indisponível.';
        if (cachedResponse) {
          console.warn(JSON.stringify({ event: 'cashback_source_stale_fallback', source, error: lastRefreshError }));
          return { ...cachedResponse, stale: true, staleReason: error.message || 'A fonte está indisponível.' };
        }
        throw error;
      })
      .finally(() => { pendingRequest = null; });
    return pendingRequest;
  }

  async function handleRequest(request, response) {
    if (request.method !== 'GET') {
      response.statusCode = 405;
      response.setHeader('Allow', 'GET');
      response.end(JSON.stringify({ message: 'Use GET para consultar o cashback.' }));
      return;
    }

    const requestStartedAt = Date.now();
    try {
      const requestUrl = new URL(request.url || '/', 'http://localhost');
      const data = await getCashback({ forceRefresh: requestUrl.searchParams.get('refresh') === '1' });
      response.statusCode = 200;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', requestUrl.searchParams.get('refresh') === '1' ? 'no-store' : 'public, max-age=60');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.end(JSON.stringify(data));
    } catch (error) {
      response.statusCode = error.message?.startsWith('Aguarde alguns segundos') ? 429 : 502;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      console.warn(JSON.stringify({
        event: 'cashback_source_failed',
        source,
        status: response.statusCode,
        durationMs: Date.now() - requestStartedAt,
        error: error?.message || 'Unknown error',
      }));
      response.end(JSON.stringify({ message: error.message || `Não foi possível consultar ${source}.` }));
    }
  }

  return { getCashback, handleRequest };
}
