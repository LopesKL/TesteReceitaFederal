import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({
  source: 'Beruby',
  origin: 'https://br.beruby.com',
  storesPath: '/web/what-is-beruby',
  anchorClass: 'item d-flex h-100',
  allowBarePercent: true,
});
export const getBerubyCashback = source.getCashback;
export const handleBerubyCashbackRequest = source.handleRequest;
