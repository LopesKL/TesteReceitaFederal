import { createPublicCashbackSource, fetchPublicHtml, htmlText } from './publicCashbackSource.js';

const sourceUrl = 'https://especiais.magazineluiza.com.br/dinheiro-de-volta/';
const storeUrl = 'https://www.magazineluiza.com.br/';

async function loadMagaluPayCashback() {
  const text = htmlText(await fetchPublicHtml(sourceUrl, 'MagaluPay'));
  const cardIndex = text.toLowerCase().indexOf('com o cartão magalu, sim');
  const cardExcerpt = cardIndex >= 0 ? text.slice(cardIndex, cardIndex + 300) : text;
  const amountMatch = cardExcerpt.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?(?:dinheiro de volta|cashback)/i);
  const hasCardCondition = cardIndex >= 0 && Boolean(amountMatch);
  const rate = amountMatch ? Number(amountMatch[1].replace(',', '.')) : null;
  const formattedRate = Number.isFinite(rate)
    ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(rate)
    : null;
  const stores = rate && hasCardCondition
    ? [{
      id: 'magalu',
      name: 'Magazine Luiza',
      cashbackRate: rate,
      cashbackDisplay: `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(rate)}%`,
      rateQualifier: 'fixed',
      conditional: true,
      cashbackContext: 'com Cartão Magalu',
      verified: true,
      storeUrl,
      conditions: `${formattedRate}% de volta nas compras no Magalu pagas com o Cartão Magalu. Em outros meios de pagamento, somente produtos identificados com selo Dinheiro de Volta participam; a taxa varia por produto.`,
    }]
    : [];

  if (!stores.length) throw new Error('A página pública do MagaluPay não confirmou a taxa e a condição do Cartão Magalu em formato reconhecível.');
  return {
    sourceUrl,
    stores,
    totalCount: stores.length,
    partial: true,
    note: `A taxa de ${formattedRate}% depende do Cartão Magalu. Ofertas Dinheiro de Volta pagas por outros meios variam por produto e são identificadas no app.`,
    programOffers: [{
      name: 'Produtos com selo Dinheiro de Volta',
      cashbackDisplay: 'Taxa variável por produto',
      conditions: 'A oferta e o valor aparecem no produto elegível no app Magalu.',
      sourceUrl: 'https://especiais.magazineluiza.com.br/dinheiro-de-volta/',
    }],
  };
}

const source = createPublicCashbackSource({ source: 'MagaluPay', load: loadMagaluPayCashback });
export const getMagaluPayCashback = source.getCashback;
export const handleMagaluPayCashbackRequest = source.handleRequest;
