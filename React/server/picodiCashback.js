import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({
  source: 'Picodi',
  origin: 'https://www.picodi.com',
  storesPath: '/br/',
  anchorClass: 'brandbar__link',
  allowBarePercent: true,
});
export const getPicodiCashback = source.getCashback;
export const handlePicodiCashbackRequest = source.handleRequest;
