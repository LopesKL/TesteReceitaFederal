import { createHtmlCashbackSource } from './htmlCashbackSource.js';

const source = createHtmlCashbackSource({
  source: 'Ganhe de Volta',
  origin: 'https://www.ganhedevolta.com.br',
  storesPath: '/',
});
export const getGanheDeVoltaCashback = source.getCashback;
export const handleGanheDeVoltaCashbackRequest = source.handleRequest;
