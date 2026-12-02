import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleBerubyCashbackRequest } from './berubyCashback.js';
import { handleBuscapeCashbackRequest } from './buscapeCashback.js';
import { handleCashbeCashbackRequest } from './cashbeCashback.js';
import { handleCuponomiaCashbackRequest } from './cuponomiaCashback.js';
import { handleGanheDeVoltaCashbackRequest } from './ganheDeVoltaCashback.js';
import { handleMeliuzCashbackRequest } from './meliuzCashback.js';
import { handleInterCashbackRequest } from './interCashback.js';
import { handlePicPayCashbackRequest } from './picpayCashback.js';
import { handleRecargaPayCashbackRequest } from './recargaPayCashback.js';
import { handleNubankCashbackRequest } from './nubankCashback.js';
import { handleMagaluPayCashbackRequest } from './magaluPayCashback.js';
import { handleMyCashbackRequest } from './myCashbackCashback.js';
import { handlePicodiCashbackRequest } from './picodiCashback.js';
import { handleZoomCashbackRequest } from './zoomCashback.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDirectory = path.resolve(__dirname, '..', 'dist');
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};
const cashbackHandlers = new Map([
  ['/api/meliuz/stores', handleMeliuzCashbackRequest],
  ['/api/cuponomia/stores', handleCuponomiaCashbackRequest],
  ['/api/mycashback/stores', handleMyCashbackRequest],
  ['/api/zoom/stores', handleZoomCashbackRequest],
  ['/api/buscape/stores', handleBuscapeCashbackRequest],
  ['/api/picodi/stores', handlePicodiCashbackRequest],
  ['/api/cashbe/stores', handleCashbeCashbackRequest],
  ['/api/ganhedevolta/stores', handleGanheDeVoltaCashbackRequest],
  ['/api/beruby/stores', handleBerubyCashbackRequest],
  ['/api/inter/stores', handleInterCashbackRequest],
  ['/api/picpay/stores', handlePicPayCashbackRequest],
  ['/api/recargapay/stores', handleRecargaPayCashbackRequest],
  ['/api/nubank/stores', handleNubankCashbackRequest],
  ['/api/magalupay/stores', handleMagaluPayCashbackRequest],
]);

const server = createServer(async (request, response) => {
  let requestUrl;
  try {
    requestUrl = new URL(request.url || '/', 'http://localhost');
  } catch {
    response.statusCode = 400;
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.end('Bad request');
    return;
  }

  try {

  const cashbackHandler = cashbackHandlers.get(requestUrl.pathname);
  if (cashbackHandler) {
    await cashbackHandler(request, response);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.statusCode = 405;
    response.setHeader('Allow', 'GET, HEAD');
    response.end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch {
    response.statusCode = 400;
    response.end('Bad request');
    return;
  }

  const requestedFile = path.resolve(distDirectory, `.${pathname}`);
  if (requestedFile !== distDirectory && !requestedFile.startsWith(`${distDirectory}${path.sep}`)) {
    response.statusCode = 403;
    response.end('Forbidden');
    return;
  }

  let filePath = requestedFile;
  try {
    const fileInfo = await stat(filePath);
    if (fileInfo.isDirectory()) filePath = path.join(filePath, 'index.html');
    await stat(filePath);
  } catch {
    filePath = path.join(distDirectory, 'index.html');
    try {
      await stat(filePath);
    } catch {
      response.statusCode = 503;
      response.end('Build the app first with npm run build.');
      return;
    }
  }

  response.statusCode = 200;
  response.setHeader('Content-Type', mimeTypes[path.extname(filePath)] || 'application/octet-stream');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600');
  if (request.method === 'HEAD') {
    response.end();
    return;
  }

    createReadStream(filePath)
      .on('error', () => {
        if (!response.headersSent) response.statusCode = 500;
        response.end();
      })
      .pipe(response);
  } catch (error) {
    console.error(JSON.stringify({
      event: 'http_request_failed',
      method: request.method,
      path: requestUrl.pathname,
      error: error?.message || 'Unknown error',
    }));
    if (response.writableEnded) return;
    if (!response.headersSent) {
      response.statusCode = 500;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    response.end(JSON.stringify({ message: 'Não foi possível concluir a solicitação.' }));
  }
});

const port = Number(process.env.PORT) || 4173;
server.listen(port, '0.0.0.0', () => {
  console.log(`Cashback Radar disponível na porta ${port}.`);
});
