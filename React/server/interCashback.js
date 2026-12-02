import { parseCashback } from './htmlCashbackSource.js';
import { createPublicCashbackSource, fetchPublicJson, normalizeCashbackName } from './publicCashbackSource.js';

const sourceUrl = 'https://shopping.inter.co/site-parceiro/lojas';
const sellersApiUrl = 'https://marketplace-api.web.bancointer.com.br/site/affiliate/inter/v1/ecommerce/sellers?lang=pt-BR';

function normalizeSeller(seller) {
  const name = String(seller?.name || '').trim();
  const advertisedOffer = String(seller?.fullCashback || '').trim();
  const parsedOffer = parseCashback(advertisedOffer);
  const cashbackRate = Number.isFinite(seller?.fullCashbackValue)
    ? seller.fullCashbackValue
    : parsedOffer?.cashbackRate;
  if (!name || !Number.isFinite(cashbackRate) || cashbackRate <= 0) return null;

  const slug = String(seller.slug || '').trim();
  return {
    id: String(seller.id || normalizeCashbackName(name)),
    name,
    cashbackRate,
    cashbackDisplay: advertisedOffer || `Até ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(cashbackRate)}%`,
    rateQualifier: /at[eé]/i.test(advertisedOffer) ? 'upTo' : parsedOffer?.rateQualifier || 'fixed',
    verified: true,
    storeUrl: slug ? `https://shopping.inter.co/site-parceiro/lojas/${encodeURIComponent(slug)}` : null,
    conditions: [
      seller.partialCashback ? `A API também informa cashback parcial: ${seller.partialCashback}.` : null,
      'A oferta pode variar por produto, categoria, perfil do cliente e regras da loja; confira a página do parceiro antes de comprar.',
    ].filter(Boolean).join(' '),
  };
}

async function loadInterCashback() {
  const payload = await fetchPublicJson(sellersApiUrl, 'Inter Shop');
  const sellers = Array.isArray(payload) ? payload : payload?.sellers;
  if (!Array.isArray(sellers)) throw new Error('A resposta pública de lojas do Inter Shop mudou de formato.');

  const stores = sellers.map(normalizeSeller).filter(Boolean);
  if (!stores.length) throw new Error('A API pública do Inter Shop não retornou lojas com cashback reconhecível.');

  const advertisedTotal = Number(payload?.totalCount ?? payload?.total ?? payload?.pagination?.total);
  return {
    sourceUrl,
    apiUrl: sellersApiUrl,
    stores,
    totalCount: Number.isFinite(advertisedTotal) && advertisedTotal > 0 ? advertisedTotal : stores.length,
    partial: Number.isFinite(advertisedTotal) && advertisedTotal > stores.length,
    note: 'Taxas carregadas do catálogo público do Inter Shop. O valor cheio informado pela fonte pode ser diferente por produto, cliente e condições da oferta.',
  };
}

const source = createPublicCashbackSource({ source: 'Inter Shop', load: loadInterCashback });
export const getInterCashback = source.getCashback;
export const handleInterCashbackRequest = source.handleRequest;
