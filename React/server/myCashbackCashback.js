import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({ source: 'MyCashback', origin: 'https://www.mycashback.com.br', storesPath: '/all-shops' });
export const getMyCashback = source.getCashback;
export const handleMyCashbackRequest = source.handleRequest;
