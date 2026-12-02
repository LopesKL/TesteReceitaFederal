import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({ source: 'Cuponomia', origin: 'https://www.cuponomia.com.br', storesPath: '/' });
export const getCuponomiaCashback = source.getCashback;
export const handleCuponomiaCashbackRequest = source.handleRequest;
