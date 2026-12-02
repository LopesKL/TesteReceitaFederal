// Gera o contrato público a partir dos OpenAPI dos motores locais já iniciados.
// Node.js 20+: node scripts/gerar-openapi.js
const fs = require('node:fs');
const path = require('node:path');
const corrigirOpenapi = require('./corrigir-openapi');
const regularUrl = process.env.RTC_REGULAR_URL || 'http://localhost:8080/api';
const simplesUrl = process.env.RTC_SIMPLES_URL || 'http://localhost:8082/api';
const mappings = {
  '/calculadora/regime-geral': '/api/v1/calculos/regime-regular',
  '/calculadora/observabilidade/regime-geral': '/api/v1/calculos/regime-regular/observabilidade',
  '/calculadora/pedagio': '/api/v1/calculos/pedagio',
  '/calculadora/base-calculo/base-calculo-unificada': '/api/v1/bases/nfe-nfce',
  '/calculadora/base-calculo/base-calculo-unificada-nfse': '/api/v1/bases/nfse',
  '/calculadora/base-calculo/is-mercadorias': '/api/v1/bases/is-mercadorias',
  '/calculadora/base-calculo/cbs-ibs-mercadorias': '/api/v1/bases/cbs-ibs-mercadorias',
  '/calculadora/nfse/indicador-operacao/validate': '/api/v1/nfse/validar-indicador-operacao',
  '/calculadora/xml/generate': '/api/v1/documentos/xml/gerar',
  '/calculadora/xml/validate': '/api/v1/documentos/xml/validar',
};
const simplesMap = {
  '/calculadora/observabilidade/simples-nacional': '/api/v1/calculos/simples-nacional',
  '/calculadora/observabilidade/simples-nacional/nao-assistido': '/api/v1/calculos/simples-nacional/nao-assistido',
  '/calculadora/simples-nacional/atividades': '/api/v1/simples/atividades',
  '/calculadora/simples-nacional/atividades/{codigo}': '/api/v1/simples/atividades/{codigo}',
  '/calculadora/observabilidade/simples-nacional/erros': '/api/v1/erros/simples',
  '/versao': '/api/v1/meta/versoes/simples',
  '/versao/status': '/api/v1/meta/versoes/simples/status',
};
const output = { openapi: '3.1.0', info: { title: 'API RTC', version: '0.1.0', description: 'Contratos dos motores oficiais expostos pela API RTC. Os cálculos e parâmetros são fornecidos pelos motores; uma resposta 200 com observabilidade pode conter itens não calculados. XML não é autorização fiscal.' }, servers: [{ url: '/' }], paths: {}, components: { schemas: {} } };
function renomear(obj, prefix) {
  if (Array.isArray(obj)) return obj.map(x => renomear(x, prefix));
  if (obj && typeof obj === 'object') return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, renomear(v, prefix)]));
  return typeof obj === 'string' && obj.startsWith('#/components/schemas/') ? obj.replace('#/components/schemas/', `#/components/schemas/${prefix}_`) : obj;
}
function inserir(origem, destino, prefix) {
  const item = renomear(origem, prefix);
  for (const [metodo, operacao] of Object.entries(item)) {
    if (!['get', 'post'].includes(metodo)) continue;
    operacao.operationId = `${prefix}_${operacao.operationId || metodo}_${metodo}_${destino.replace(/\W/g, '_')}`;
    operacao.responses ||= {};
    operacao.responses['503'] = { description: 'Motor indisponível', content: { 'application/json': { schema: { type: 'object', properties: { codigo: { type: 'string', example: 'MOTOR_INDISPONIVEL' }, mensagem: { type: 'string' } } } } } };
  }
  output.paths[destino] = { ...(output.paths[destino] || {}), ...item };
}
async function buscar(url) { const r = await fetch(url + '/api-docs'); if (!r.ok) throw Error(`${url}: HTTP ${r.status}`); return r.json(); }
(async () => {
  const [reg, sn] = await Promise.all([buscar(regularUrl), buscar(simplesUrl)]);
  for (const [prefix, doc] of [['Regular', reg], ['Simples', sn]]) {
    for (const [name, schema] of Object.entries(doc.components?.schemas || {})) output.components.schemas[`${prefix}_${name}`] = renomear(schema, prefix);
  }
  for (const [source, item] of Object.entries(reg.paths)) {
    let target = mappings[source];
    if (source.startsWith('/calculadora/dados-abertos/')) target = source.replace('/calculadora/dados-abertos/', '/api/v1/catalogos/dados-abertos/');
    if (source.startsWith('/calculadora/nfse/') && !target) target = source.replace('/calculadora/nfse/', '/api/v1/nfse/');
    if (source === '/calculadora/observabilidade/erros') target = '/api/v1/erros/regular';
    if (source === '/versao/status') target = '/api/v1/meta/versoes/regular/status';
    if (source === '/calculadora/dados-abertos/versao') { inserir(item, '/api/v1/meta/versoes/regular', 'Regular'); }
    if (target) {
      if (source === '/calculadora/xml/generate' || source === '/calculadora/xml/validate') {
        const { get, ...rest } = item;
        inserir(rest, target, 'Regular');
        if (get) inserir({ get }, '/api/v1/documentos/xml/tipos/' + (source.endsWith('generate') ? 'gerar' : 'validar'), 'Regular');
      } else inserir(item, target, 'Regular');
    }
  }
  for (const [source, item] of Object.entries(sn.paths)) if (simplesMap[source]) inserir(item, simplesMap[source], 'Simples');
  const textoExemplos = fs.readFileSync(path.join(__dirname, '../../calculadora-rtc-regime-regular-main/docs/exemplos.md'), 'utf8');
  const blocos = [...textoExemplos.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  const exemplo = (rota, valor) => { const json = output.paths[rota]?.post?.requestBody?.content?.['application/json']; if (json) json.example = valor; };
  exemplo('/api/v1/calculos/regime-regular/observabilidade', blocos[0]);
  exemplo('/api/v1/calculos/regime-regular', { ...blocos[0], itens: [blocos[0].itens[0]] });
  exemplo('/api/v1/bases/nfe-nfce', blocos[2]);
  exemplo('/api/v1/bases/nfse', { anoFatoGerador: 2026, opSimpNac: '1', situacao: 'comum', vServ: 100, vDescIncond: 5, vISSQN: 5, vPIS: 5, vCOFINS: 5 });
  exemplo('/api/v1/calculos/simples-nacional/nao-assistido', { id: 'op-1', versao: '3.0.0', data: '2027-03-15', tpDoc: '55', CRT: '1', aliquotasEfetivas: { fatorR: true, impedimentoSublimite: false, anexoI: { pCBSSN: '1.1612', pIBSSN: '0.0129' }, anexoII: { pCBSSN: '1.1184', pIBSSN: '0.0121' }, anexoIII: { pCBSSN: '2.2154', pIBSSN: '0.0257', semRedistribuicaoISS: { pCBSSN: '1.99', pIBSSN: '0.0231' } }, anexoIV: { pCBSSN: '2.0119', pIBSSN: '0.022', semRedistribuicaoISS: { pCBSSN: '1.85', pIBSSN: '0.0202' } }, anexoV: { pCBSSN: '3.2534', pIBSSN: '0.0363' } }, itens: [{ numero: 1, cAtivSN: '01', cClassTrib: '000001', baseCalculo: '1000.00', valorImpostoSeletivo: '0.00' }] });
  output.paths['/api/v1/health'] = { get: { tags: ['Diagnóstico'], operationId: 'health', summary: 'Verifica o processo da API', description: 'Não verifica a disponibilidade dos motores.', responses: { 200: { description: 'API disponível' } } } };
  output.paths['/api/v1/meta/capacidades'] = { get: { tags: ['Diagnóstico'], operationId: 'capacidades', summary: 'Consulta as capacidades e limitações', responses: { 200: { description: 'Capacidades da integração' } } } };
  output.paths['/api/v1/meta/versoes'] = { get: { tags: ['Diagnóstico'], operationId: 'versoes', summary: 'Consulta versões e disponibilidade dos motores', description: 'Cada motor é consultado independentemente. Um motor indisponível é identificado no resultado.', responses: { 200: { description: 'Versões e disponibilidade' } } } };
  const file = path.join(__dirname, '../gateway/web-api/src/main/resources/static/openapi.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(corrigirOpenapi(output), null, 2) + '\n');
  const testados = new Set(['Regular POST /calculadora/regime-geral', 'Regular POST /calculadora/observabilidade/regime-geral', 'Regular POST /calculadora/base-calculo/base-calculo-unificada', 'Regular POST /calculadora/base-calculo/base-calculo-unificada-nfse', 'Regular POST /calculadora/base-calculo/cbs-ibs-mercadorias', 'Regular POST /calculadora/base-calculo/is-mercadorias', 'Regular POST /calculadora/nfse/base-calculo', 'Regular POST /calculadora/pedagio', 'Regular GET /calculadora/dados-abertos/ncm', 'Regular GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{cClassTrib}', 'Regular GET /calculadora/nfse/locais-incidencia', 'Regular GET /calculadora/observabilidade/erros', 'Regular POST /calculadora/xml/generate', 'Regular POST /calculadora/xml/validate', 'Regular GET /calculadora/xml/generate', 'Simples POST /calculadora/observabilidade/simples-nacional/nao-assistido', 'Simples GET /calculadora/simples-nacional/atividades', 'Simples GET /calculadora/observabilidade/simples-nacional/erros']);
  for (const rota of require('../tests/integration-tests/cobertura-catalogos.json')) testados.add(`Regular GET ${rota}`);
  testados.add('Regular POST /calculadora/nfse/indicador-operacao/validate');
  testados.add('Regular GET /calculadora/xml/validate');
  testados.add('Simples GET /versao');
  testados.add('Simples GET /calculadora/simples-nacional/atividades/{codigo}');
  testados.add('Regular GET /versao/status');
  testados.add('Simples GET /versao/status');
  const linhas = ['# Matriz de cobertura', '', 'Inventário gerado a partir do OpenAPI dos motores locais: regular 1.7.3 e Simples 1.0.2; base V0074. As pastas fornecidas não contêm metadados Git. O teste comparativo é `tests/integration-tests/comparar-motores.js`; os casos marcados com teste são apenas os exercitados, não todos os cenários possíveis.', '', '| Motor e rota oficial | Rota pública `/api/v1` | Verificação |', '| --- | --- | --- |'];
  for (const [nome, doc] of [['Regular', reg], ['Simples', sn]]) {
    for (const [source, item] of Object.entries(doc.paths)) for (const method of ['get', 'post']) {
      if (!item[method]) continue;
      let target = nome === 'Simples' ? simplesMap[source] : mappings[source];
      if (nome === 'Regular' && source.startsWith('/calculadora/dados-abertos/')) target = source.replace('/calculadora/dados-abertos/', '/api/v1/catalogos/dados-abertos/');
      if (nome === 'Regular' && source.startsWith('/calculadora/nfse/') && !target) target = source.replace('/calculadora/nfse/', '/api/v1/nfse/');
      if (nome === 'Regular' && source === '/calculadora/observabilidade/erros') target = '/api/v1/erros/regular';
      if (nome === 'Regular' && source === '/versao/status') target = '/api/v1/meta/versoes/regular/status';
      if (nome === 'Regular' && method === 'get' && source.startsWith('/calculadora/xml/')) target = '/api/v1/documentos/xml/tipos/' + (source.endsWith('generate') ? 'gerar' : 'validar');
      const key = `${nome} ${method.toUpperCase()} ${source}`;
      const testado = testados.has(key) || key === 'Simples POST /calculadora/observabilidade/simples-nacional';
      linhas.push(`| ${key} | ${target || '—'} | ${!target ? 'Pendente' : testado ? 'Comparação HTTP aprovada' : 'Encaminhada; sem comparação específica'} |`);
    }
  }
  linhas.push('', 'Além das rotas OpenAPI, o código regular possui `GET /calculadora/download/url`, oculto do OpenAPI e destinado ao download do aplicativo oficial; não é exposto pela API fiscal. Os atalhos de catálogo também existem sob `/api/v1/catalogos/{tipo}`; o teste cobre `/catalogos/ncm`. As consultas de versão individuais também são agregadas em `/api/v1/meta/versoes`. Os dois endpoints de status foram comparados no cenário de serviço online indisponível; a comparação com serviço online disponível não foi exercitada. O cálculo clássico do Simples é obsoleto no código oficial; prefira o fluxo não assistido conforme a necessidade.', '', 'Recursos não implementados pelos motores ou somente no roadmap não são inventados. Apuração, autorização fiscal, PGDAS-D e PDF DANFSe ficam fora do escopo. As bases são SQLite dos motores; MySQL está reservado para eventual persistência própria.', '');
  fs.writeFileSync(path.join(__dirname, '../docs/MATRIZ_COBERTURA.md'), linhas.join('\n'));
  console.log(`OpenAPI gerada: ${Object.keys(output.paths).length} caminhos, ${Object.keys(output.components.schemas).length} schemas`);
})().catch(e => { console.error(e); process.exitCode = 1; });
