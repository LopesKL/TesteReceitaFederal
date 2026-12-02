import { createCashbackSource } from './cashbackSource.js';

const buscapeCashback = createCashbackSource({
  source: 'Buscapé',
  origin: 'https://www.buscape.com.br',
});

export const getBuscapeCashback = buscapeCashback.getCashback;
export const handleBuscapeCashbackRequest = buscapeCashback.handleRequest;
