import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({ source: 'Méliuz', origin: 'https://www.meliuz.com.br', storesPath: '/' });
export const getMeliuzCashback = source.getCashback;
export const handleMeliuzCashbackRequest = source.handleRequest;
