import { createPublicCashbackSource } from './publicCashbackSource.js';

const source = createPublicCashbackSource({
  source: 'Nubank',
  load: async () => ({
    sourceUrl: 'https://nu.com/pt/sala-de-imprensa/consumidores/nubank-lanca-vantagens-nu-com-ofertas-exclusivas-no-app-e-descontos-em-parceria-com-a-shopee-para-o-5-5',
    totalCount: 0,
    partial: true,
    stores: [],
    note: 'O Nubank divulga o Shopping e as Vantagens Nu como ofertas dentro do aplicativo. Não há uma tabela pública atual e estável de lojas e taxas para importar; consulte o app para valores vigentes.',
    programOffers: [{
      name: 'Shopping do Nu / Vantagens Nu',
      cashbackDisplay: 'Consultar no app',
      conditions: 'Ofertas, parceiros e taxas podem variar por campanha e elegibilidade do cliente; confirme no app Nubank.',
      sourceUrl: 'https://nu.com/pt/sala-de-imprensa/consumidores/nubank-lanca-vantagens-nu-com-ofertas-exclusivas-no-app-e-descontos-em-parceria-com-a-shopee-para-o-5-5',
    }],
  }),
});

export const getNubankCashback = source.getCashback;
export const handleNubankCashbackRequest = source.handleRequest;
