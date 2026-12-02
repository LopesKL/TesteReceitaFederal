const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_PAGES = 8;

function parseBalancedJsonValue(source, start) {
  const opening = source[start];
  const closing = opening === '[' ? ']' : opening === '{' ? '}' : null;
  if (!closing) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }

    if (character === '"') inString = true;
    else if (character === opening) depth += 1;
    else if (character === closing) {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }

  return null;
}

function getFlightPayloads(html) {
  const payloads = [];
  const scriptPattern = /self\.__next_f\.push\(\[\s*\d+\s*,\s*("(?:\\.|[^"\\])*")\s*\]\s*\)\s*;?/g;

  for (const match of html.matchAll(scriptPattern)) {
    try {
      payloads.push(JSON.parse(match[1]));
    } catch {
      // Alguns blocos do Next só carregam referências de recursos.
    }
  }

  return payloads;
}

function getSellerRecords(source) {
  const sellers = [];
  const sellerArrayPattern = /"sellers"\s*:\s*\[/g;

  for (const match of source.matchAll(sellerArrayPattern)) {
    const arrayStart = source.indexOf('[', match.index);
    const rawArray = parseBalancedJsonValue(source, arrayStart);
    if (!rawArray) continue;

    try {
      const parsed = JSON.parse(rawArray);
      if (Array.isArray(parsed)) sellers.push(...parsed.filter((seller) => seller?.cashbackModality));
    } catch {
      // Ignora outras ocorrências de sellers que não sejam dados serializados.
    }
  }

  return sellers;
}

function collectRates(value, values = []) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    values.push(value);
    return values;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectRates(item, values));
    return values;
  }
  if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) => {
      if (/id|category|name/i.test(key)) return;
      collectRates(item, values);
    });
  }
  return values;
}

function toPercentage(value) {
  if (!Number.isFinite(value)) return null;
  const percentage = value <= 1 ? value * 100 : value;
  return Math.round(percentage * 100) / 100;
}

function safeSiteUrl(value, origin) {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    return url.protocol === 'https:' && url.hostname === new URL(origin).hostname ? url.toString() : null;
  } catch {
    return null;
  }
}

function safeLogoUrl(value, origin) {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function getSellerLogo(seller) {
  const candidates = [
    seller.logoUrl,
    seller.logo,
    seller.brandLogo,
    seller.logoImage,
    seller.paths?.logo,
    seller.imageUrl,
    seller.image,
    seller.thumbnailUrl,
  ];
  return candidates
    .map((candidate) => (typeof candidate === 'string' ? candidate : candidate?.url || candidate?.src || candidate?.path))
    .find(Boolean)
    || null;
}

function normalizeSeller(seller, origin) {
  const modality = seller.cashbackModality || {};
  const rawRates = [
    modality.allMerchant,
    modality.bestFormula,
    ...collectRates(modality.offerRates),
    ...collectRates(modality.categoryRates),
  ].filter((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0);
  const rate = rawRates.length ? toPercentage(Math.max(...rawRates)) : null;
  const hasCategoryRates = Array.isArray(modality.categoryRates)
    ? modality.categoryRates.length > 0
    : Boolean(modality.categoryRates && Object.keys(modality.categoryRates).length > 0);
  const rateQualifier = modality.offerRates != null
    || hasCategoryRates
    || (modality.allMerchant == null && modality.bestFormula != null)
    ? 'upTo'
    : 'fixed';
  const numericSellerId = Number(seller.id);
  const merchantId = modality.merchantId ?? (Number.isFinite(numericSellerId) ? numericSellerId : seller.id);

  return {
    id: String(merchantId),
    name: seller.name,
    cashbackRate: rate,
    rateQualifier,
    merchantId,
    logoUrl: safeLogoUrl(getSellerLogo(seller), origin),
    offerId: seller.leadOfferId || null,
    leadUrl: safeSiteUrl(seller.leadPath, origin),
    storeUrl: safeSiteUrl(seller.paths?.homePage, origin),
    cashbackModality: {
      affiliateId: modality.affiliateId ?? null,
      allMerchant: modality.allMerchant ?? null,
      bestFormula: modality.bestFormula ?? null,
      categoryRates: modality.categoryRates ?? null,
      offerRates: modality.offerRates ?? null,
      originId: modality.originId ?? null,
      merchantId,
    },
  };
}

function getPageCount(html) {
  const pageNumbers = [...html.matchAll(/[?&]page=(\d+)/g)].map((match) => Number(match[1]));
  return Math.min(MAX_PAGES, Math.max(1, ...pageNumbers));
}

function getTotalCount(html) {
  const match = html.match(/([\d.]+)\s+lojas\s+encontradas/i);
  return match ? Number(match[1].replace(/\./g, '')) : null;
}

export function createCashbackSource({ source, origin, storesPath = '/cupom-de-desconto/lojas' }) {
  let cachedResponse;
  let cacheExpiresAt = 0;
  let pendingRequest;
  let lastForcedRefreshAt = 0;
  let lastRefreshError = null;

  async function fetchPage(page) {
    const url = new URL(storesPath, origin);
    if (page > 1) url.searchParams.set('page', String(page));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        headers: { Accept: 'text/html,application/xhtml+xml' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`${source} respondeu com HTTP ${response.status}.`);

      const html = await response.text();
      const payloads = getFlightPayloads(html);
      const records = [html, ...payloads].flatMap(getSellerRecords);
      const uniqueRecords = [...new Map(records.map((seller) => [String(seller.id ?? seller.cashbackModality.merchantId), seller])).values()];
      return { html, records: uniqueRecords };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadCashback() {
    const firstPage = await fetchPage(1);
    const allRecords = new Map(firstPage.records.map((seller) => [String(seller.id ?? seller.cashbackModality.merchantId), seller]));
    const totalCount = getTotalCount(firstPage.html);
    const estimatedPages = totalCount && firstPage.records.length
      ? Math.ceil(totalCount / firstPage.records.length)
      : 1;
    const pageCount = Math.min(MAX_PAGES, Math.max(getPageCount(firstPage.html), estimatedPages));
    let pageRequestFailed = false;

    for (let page = 2; page <= pageCount; page += 1) {
      try {
        const result = await fetchPage(page);
        if (result.records.length === 0) break;
        result.records.forEach((seller) => allRecords.set(String(seller.id ?? seller.cashbackModality.merchantId), seller));
      } catch {
        pageRequestFailed = true;
        break;
      }
    }

    if (allRecords.size === 0) {
      throw new Error(`Não foi possível extrair a lista de lojas do ${source}.`);
    }

    const stores = [...allRecords.values()].map((seller) => normalizeSeller(seller, origin)).filter((seller) => seller.name);
    const partial = totalCount ? stores.length < totalCount : pageRequestFailed;
    return {
      source,
      sourceUrl: new URL(storesPath, origin).toString(),
      fetchedAt: new Date().toISOString(),
      pageCount,
      totalCount,
      partial,
      stores,
    };
  }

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
    pendingRequest = loadCashback()
      .then((result) => {
        lastRefreshError = null;
        cachedResponse = { ...result, stale: false };
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return cachedResponse;
      })
      .catch((error) => {
        lastRefreshError = error.message || 'A fonte está indisponível.';
        if (cachedResponse) {
          console.warn(JSON.stringify({ event: 'cashback_source_stale_fallback', source, error: lastRefreshError }));
          return { ...cachedResponse, stale: true, staleReason: lastRefreshError };
        }
        throw error;
      })
      .finally(() => {
        pendingRequest = null;
      });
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
      const forceRefresh = requestUrl.searchParams.get('refresh') === '1';
      const data = await getCashback({ forceRefresh });
      response.statusCode = 200;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', forceRefresh ? 'no-store' : 'public, max-age=60');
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
