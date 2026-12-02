const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

export function decodeEntities(value) {
  return String(value || '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

export function plainText(html) {
  return decodeEntities(String(html || '')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?\s*>|<\/(?:p|div|li|h[1-6])\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[\u200b-\u200f\u2060-\u206f\ufeff]/g, '')
    .replace(/[\u00a0\s]+/g, ' ')
    .trim();
}

function getAttribute(attributes, name) {
  const match = attributes.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match ? decodeEntities(match[1] ?? match[2] ?? match[3] ?? '') : '';
}

export function parseCashback(text, { allowBarePercent = false } = {}) {
  const noCashback = /sem\s+cashback|cashback\s+indispon[ií]vel/i.test(text);
  if (noCashback) {
    return { cashbackRate: 0, cashbackAmount: null, cashbackCurrency: null, cashbackDisplay: 'Sem cashback', rateQualifier: 'fixed' };
  }
  const percent = text.match(/(?:\b(at[eé]\*?|up\s*to)\s*)?(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?(?:cashback|de\s*volta)/i)
    || text.match(/cashback\s*(?:de\s*)?(?:\b(at[eé]\*?|up\s*to)\s*)?(\d+(?:[.,]\d+)?)\s*%/i)
    || (allowBarePercent && text.match(/(?:\b(at[eé]\*?|up\s*to)\s*)?(\d+(?:[.,]\d+)?)\s*%/i));
  if (percent) {
    const valueText = percent[2] ?? percent[1];
    const qualifier = /at[eé]|up\s*to/i.test(percent[1] || text.slice(Math.max(0, percent.index - 8), percent.index));
    return {
      cashbackRate: Number(valueText.replace(',', '.')),
      cashbackAmount: null,
      cashbackCurrency: null,
      cashbackDisplay: `${qualifier ? 'Até ' : ''}${valueText.replace('.', ',')}%`,
      rateQualifier: qualifier ? 'upTo' : 'fixed',
    };
  }

  const foreignAmount = text.match(/(?:\b(at[eé]|up\s*to)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(BRL|USD|EUR)\s*(?:de\s*)?cashback/i)
    || text.match(/cashback\s*(?:de\s*)?(?:\b(at[eé]|up\s*to)\s*)?(\d+(?:[.,]\d{1,2})?)\s*(BRL|USD|EUR)/i);
  if (foreignAmount) {
    const valueText = foreignAmount[2];
    const currency = foreignAmount[3].toUpperCase();
    const qualifier = /at[eé]|up\s*to/i.test(foreignAmount[1] || '');
    const symbol = currency === 'BRL' ? 'R$' : currency === 'USD' ? 'US$' : '€';
    return {
      cashbackRate: null,
      cashbackAmount: Number(valueText.replace(',', '.')),
      cashbackCurrency: currency,
      cashbackDisplay: `${qualifier ? 'Até ' : ''}${symbol} ${valueText.replace('.', ',')}`,
      rateQualifier: qualifier ? 'upTo' : 'fixed',
    };
  }

  const amount = text.match(/(?:\b(at[eé]|up\s*to)\s*)?R\$\s*(\d+(?:[.,]\d{1,2})?)\s*(?:de\s*)?cashback/i)
    || text.match(/cashback\s*(?:de\s*)?(?:\b(at[eé]|up\s*to)\s*)?R\$\s*(\d+(?:[.,]\d{1,2})?)/i);
  if (amount) {
    const valueText = amount[2] ?? amount[1];
    const qualifier = /at[eé]|up\s*to/i.test(amount[1] || '');
    return {
      cashbackRate: null,
      cashbackAmount: Number(valueText.replace(',', '.')),
      cashbackCurrency: 'BRL',
      cashbackDisplay: `${qualifier ? 'Até ' : ''}R$ ${valueText.replace('.', ',')}`,
      rateQualifier: qualifier ? 'upTo' : 'fixed',
    };
  }

  return null;
}

function cleanStoreName(value, offer) {
  let name = plainText(value)
    .replace(/^ir\s+para\s+a\s+p[aá]gina\s+de\s+cupons?\s+de\s+desconto\s+/i, '')
    .replace(/^cupom\s+e\s+cashback\s+/i, '')
    .replace(/^cupom(?:\s+de\s+desconto)?\s+/i, '')
    .replace(/(?:at[eé]|up\s*to)\s*$/i, '')
    .replace(/[|–—:;,.-]+\s*$/g, '')
    .trim();
  if (!name) return '';

  name = name.replace(/^sem\s+cashback\s+(?:no|na|em)\s+/i, '')
    .replace(/^cashback\s+indispon[ií]vel\s*[:-]?\s*/i, '');

  const cashbackPosition = name.search(/cashback|de\s+volta/i);
  if (cashbackPosition >= 0) name = name.slice(0, cashbackPosition).trim();
  const percentPosition = name.search(/(?:at[eé]\s*)?\d+(?:[.,]\d+)?\s*%/i);
  if (percentPosition >= 0) {
    const beforePercent = name.slice(0, percentPosition).trim();
    const marker = name.match(/cashback|de\s+volta/i);
    const afterCashback = marker ? name.slice(marker.index + marker[0].length).trim() : '';
    name = beforePercent || afterCashback;
  }
  name = name.replace(/^(?:até\s+)?R\$\s*\d+(?:[.,]\d{1,2})?\s*/i, '').trim();
  name = name.replace(/^(?:até\s+)?\d+(?:[.,]\d{1,2})?\s*(?:BRL|USD|EUR)\s*/i, '').trim();
  name = name.replace(/^(?:cashback\s*(?:de\s*)?|dinheiro de volta\s*)/i, '').trim();
  name = name.replace(/[|–—:;,.-]+\s*$/g, '').trim();

  if (!name || /^(?:cashback|de volta|dinheiro|oferta|comprar|ativar|super)$/i.test(name)) return '';
  if (offer && name.length > 80) name = name.slice(0, 80).trim();
  return name;
}

export function extractAnchorStores(html, { anchorClass, allowBarePercent = false } = {}) {
  const storesByName = new Map();
  const htmlWithoutExecutableMarkup = String(html || '')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;

  for (const match of htmlWithoutExecutableMarkup.matchAll(anchorPattern)) {
    const attributes = match[1];
    const content = match[2];
    if (anchorClass) {
      const classes = getAttribute(attributes, 'class').split(/\s+/).filter(Boolean);
      if (!anchorClass.split(/\s+/).every((className) => classes.includes(className))) continue;
    }
    const images = [...content.matchAll(/<img\b([^>]*)>/gi)].map((image) => ({
      alt: getAttribute(image[1], 'alt'),
      source: getAttribute(image[1], 'data-src')
        || getAttribute(image[1], 'data-lazy-src')
        || getAttribute(image[1], 'data-original')
        || getAttribute(image[1], 'srcset').split(',').at(-1)?.trim().split(/\s+/)[0]
        || getAttribute(image[1], 'src')
        || '',
    }));
    const imageNames = images.map(({ alt }) => alt).filter(Boolean);
    const snippets = [
      getAttribute(attributes, 'aria-label'),
      getAttribute(attributes, 'title'),
      getAttribute(attributes, 'data-store-name'),
      ...imageNames,
      plainText(content),
    ].filter(Boolean);
    const offer = snippets.map((snippet) => parseCashback(snippet, { allowBarePercent })).find(Boolean);
    if (!offer) continue;

    const nameCandidates = [
      ...imageNames,
      ...snippets.filter((snippet) => parseCashback(snippet, { allowBarePercent })),
    ];
    let name = nameCandidates
      .map((snippet) => cleanStoreName(snippet, offer))
      .find((candidate) => candidate && !/^(?:logo|imagem|ícone|icone)\b/i.test(candidate));
    const href = getAttribute(attributes, 'href');
    if (!name && href) {
      const slug = href.match(/\/desconto\/([^/?#]+)/i)?.[1]
        || href.match(/\/br\/([^/?#]+)/i)?.[1];
      if (slug) name = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    }
    if (!name) continue;

    const store = {
      id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      logoUrl: images.find(({ alt, source }) => source && alt && !/^(?:logo|imagem|ícone|icone)\b/i.test(alt))?.source
        || images.find(({ source }) => source)?.source
        || null,
      cashbackRate: offer.cashbackRate,
      cashbackAmount: offer.cashbackAmount,
      cashbackCurrency: offer.cashbackCurrency,
      cashbackDisplay: offer.cashbackDisplay,
      rateQualifier: offer.rateQualifier,
      storeUrl: href || null,
      leadUrl: null,
    };
    const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const previous = storesByName.get(key);
    if (!previous) {
      storesByName.set(key, store);
      continue;
    }

    const offers = [previous, ...(previous.cashbackAlternatives || []), store];
    const uniqueOffers = offers.filter((offer, index, all) => all.findIndex((candidate) => (
      candidate.cashbackRate === offer.cashbackRate
      && candidate.cashbackAmount === offer.cashbackAmount
      && candidate.cashbackCurrency === offer.cashbackCurrency
      && candidate.cashbackDisplay === offer.cashbackDisplay
    )) === index);
    const sameUnitOffers = uniqueOffers.filter((offer) => (
      (Number.isFinite(offer.cashbackRate) && Number.isFinite(previous.cashbackRate))
      || (Number.isFinite(offer.cashbackAmount)
        && Number.isFinite(previous.cashbackAmount)
        && offer.cashbackCurrency === previous.cashbackCurrency)
    ));
    const primary = sameUnitOffers.reduce((best, offer) => {
      const amount = Number.isFinite(offer.cashbackRate) ? offer.cashbackRate : offer.cashbackAmount;
      const bestAmount = Number.isFinite(best.cashbackRate) ? best.cashbackRate : best.cashbackAmount;
      return amount > bestAmount ? offer : best;
    }, previous);
    storesByName.set(key, {
      ...primary,
      logoUrl: primary.logoUrl || previous.logoUrl || store.logoUrl || null,
      cashbackAlternatives: uniqueOffers.filter((offer) => offer !== primary),
    });
  }

  return [...storesByName.values()];
}

export function createHtmlCashbackSource({ source, origin, storesPath, anchorClass, allowBarePercent = false }) {
  let cachedResponse;
  let cacheExpiresAt = 0;
  let pendingRequest;
  let lastForcedRefreshAt = 0;
  let lastRefreshError = null;

  async function loadCashback() {
    const url = new URL(storesPath, origin);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let html;
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': 'Mozilla/5.0 (compatible; CashbackRadar/1.0; +https://localhost)',
        },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`${source} respondeu com HTTP ${response.status}.`);
      html = await response.text();
    } finally {
      clearTimeout(timeout);
    }

    const stores = extractAnchorStores(html, { anchorClass, allowBarePercent }).map((store) => ({
      ...store,
      storeUrl: safeStoreUrl(store.storeUrl, origin),
      logoUrl: safeLogoUrl(store.logoUrl, origin),
    }));
    if (!stores.length) throw new Error(`A página pública do ${source} não retornou lojas com cashback reconhecível.`);

    return {
      source,
      sourceUrl: url.toString(),
      fetchedAt: new Date().toISOString(),
      totalCount: null,
      partial: true,
      stores,
    };
  }

  function safeStoreUrl(value, siteOrigin) {
    if (!value) return null;
    try {
      const url = new URL(value, siteOrigin);
      return url.protocol === 'https:' && url.hostname === new URL(siteOrigin).hostname ? url.toString() : null;
    } catch {
      return null;
    }
  }

  function safeLogoUrl(value, siteOrigin) {
    if (!value) return null;
    try {
      const url = new URL(value, siteOrigin);
      return url.protocol === 'https:' ? url.toString() : null;
    } catch {
      return null;
    }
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
      const message = ['ENOTFOUND', 'EAI_AGAIN'].includes(error.cause?.code)
        ? `Não foi possível acessar ${source}: o domínio do site não foi resolvido (${error.cause.code}).`
        : error.message || `Não foi possível consultar ${source}.`;
      response.end(JSON.stringify({ message }));
    }
  }

  return { getCashback, handleRequest };
}
