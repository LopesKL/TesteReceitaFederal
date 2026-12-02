import { createPublicCashbackSource, fetchPublicHtml, htmlText } from './publicCashbackSource.js';

const sourceUrl = 'https://recargapay.com.br/cartao-de-credito';
const cards = [
  { name: 'Cartão RecargaPay Titan', condition: 'Todas as compras elegíveis no Cartão Titan; sujeito à aprovação, aos requisitos do cartão e às condições vigentes.' },
  { name: 'Cartão RecargaPay Black', condition: 'Todas as compras elegíveis no Cartão Black; sujeito à disponibilidade e às condições vigentes no app.' },
  { name: 'Cartão RecargaPay Platinum', condition: 'Todas as compras elegíveis no Cartão Platinum; sujeito à disponibilidade e às condições vigentes no app.' },
];

async function loadRecargaPayCashback() {
  const text = htmlText(await fetchPublicHtml(sourceUrl, 'RecargaPay'));
  const programOffers = cards.flatMap((card) => {
    const index = text.toLowerCase().indexOf(card.name.toLowerCase());
    if (index < 0) return [];
    const excerpt = text.slice(index, index + 320);
    const match = excerpt.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?cashback/i);
    if (!match) return [];
    const rate = Number(match[1].replace(',', '.'));
    return [{
      name: card.name,
      cashbackRate: rate,
      cashbackDisplay: `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(rate)}%`,
      scope: 'Todas as compras com o cartão',
      conditions: card.condition,
      sourceUrl,
    }];
  });

  if (!programOffers.length) throw new Error('A página pública do RecargaPay não apresentou as taxas dos cartões em formato reconhecível.');
  return {
    sourceUrl,
    totalCount: 0,
    stores: [],
    programOffers,
    note: 'Cashback geral de cartões, não uma taxa de loja parceira. Confira a elegibilidade e as condições atuais do cartão antes de usar.',
  };
}

const source = createPublicCashbackSource({ source: 'RecargaPay', load: loadRecargaPayCashback });
export const getRecargaPayCashback = source.getCashback;
export const handleRecargaPayCashbackRequest = source.handleRequest;
