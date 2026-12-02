import { createCashbackSource } from './cashbackSource.js';

const zoomCashback = createCashbackSource({
  source: 'Zoom',
  origin: 'https://www.zoom.com.br',
});

export const getZoomCashback = zoomCashback.getCashback;
export const handleZoomCashbackRequest = zoomCashback.handleRequest;
