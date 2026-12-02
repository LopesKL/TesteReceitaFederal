const sources = {
  meliuz: 'Méliuz',
  cuponomia: 'Cuponomia',
  mycashback: 'MyCashback',
  zoom: 'Zoom',
  buscape: 'Buscapé',
  picodi: 'Picodi',
  cashbe: 'Cashbe',
  ganhedevolta: 'Ganhe de Volta',
  beruby: 'Beruby',
  inter: 'Inter Shop',
  picpay: 'PicPay',
  recargapay: 'RecargaPay',
  nubank: 'Nubank',
  magalupay: 'MagaluPay',
};

// Compartilha a consulta em andamento entre os ciclos extras do StrictMode no desenvolvimento.
const pendingRequests = new Map();

export function fetchCashbackSource(source, { refresh = false } = {}) {
  if (!Object.hasOwn(sources, source)) throw new Error('Fonte de cashback desconhecida.');

  const existingRequest = pendingRequests.get(source);
  if (existingRequest) return existingRequest;

  const request = (async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`/api/${source}/stores${refresh ? '?refresh=1' : ''}`, {
        headers: { Accept: 'application/json' },
        cache: refresh ? 'no-store' : 'default',
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(`${sources[source]} retornou uma resposta em formato inesperado.`);
      }
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.message || `Falha ao consultar ${sources[source]} (HTTP ${response.status}).`);
      }
      if (!payload || !Array.isArray(payload.stores) || typeof payload.source !== 'string') {
        throw new Error(`${sources[source]} retornou dados incompletos.`);
      }
      if (payload.fetchedAt && !Number.isFinite(new Date(payload.fetchedAt).getTime())) {
        throw new Error(`${sources[source]} retornou uma data de coleta inválida.`);
      }
      return payload;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(`A consulta de ${sources[source]} excedeu o tempo limite.`);
      }
      if (error instanceof SyntaxError) {
        throw new Error(`${sources[source]} retornou JSON inválido.`);
      }
      throw error;
    } finally {
      window.clearTimeout(timeout);
    }
  })();

  pendingRequests.set(source, request);
  request.then(
    () => { if (pendingRequests.get(source) === request) pendingRequests.delete(source); },
    () => { if (pendingRequests.get(source) === request) pendingRequests.delete(source); },
  );

  return request;
}
