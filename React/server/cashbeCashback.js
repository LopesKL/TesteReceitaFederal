import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({
  source: 'Cashbe',
  origin: 'https://cashbe.com.br',
  storesPath: '/cashback/',
  anchorClass: 'stores__popular-card',
});
export const getCashbeCashback = source.getCashback;
export const handleCashbeCashbackRequest = source.handleRequest;
