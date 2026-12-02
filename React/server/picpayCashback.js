import { createPublicCashbackSource } from './publicCashbackSource.js';

const source = createPublicCashbackSource({
  source: 'PicPay',
  load: async () => ({
    sourceUrl: 'https://meajuda.picpay.com/hc/pt-br/sections/4404120209805-Compre-em-Lojas-Parceiras',
    totalCount: 0,
    partial: true,
    stores: [],
    note: 'O PicPay Shop reúne lojas parceiras, mas a página pública de ajuda não fornece um catálogo atual com percentuais. Consulte as lojas e ative a oferta no app PicPay.',
    programOffers: [{
      name: 'PicPay Shop',
      cashbackDisplay: 'Consultar no app',
      conditions: 'Lojas parceiras e valores são exibidos nas ofertas do PicPay Shop; o cashback depende da ativação e do redirecionamento pelo app.',
      sourceUrl: 'https://picpay.com/pt-br/pf/cartao-de-credito',
    }],
  }),
});

export const getPicPayCashback = source.getCashback;
export const handlePicPayCashbackRequest = source.handleRequest;
