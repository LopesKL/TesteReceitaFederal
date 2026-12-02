// Verifica os DTOs de diagnóstico contra o OpenAPI servido pela própria API.
const assert = require('node:assert/strict');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const raiz = process.env.RTC_API_ROOT || 'http://127.0.0.1:8090';
const indisponivel = process.argv.includes('--simples-indisponivel');

(async () => {
  const documento = await (await fetch(`${raiz}/openapi.json`)).json();
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  ajv.addSchema({ $id: 'urn:api-rtc:componentes', components: documento.components });
  async function conferir(rota, nome, options) {
    const resposta = await fetch(`${raiz}${rota}`, options);
    const corpo = await resposta.json();
    const validar = ajv.compile({ $ref: `urn:api-rtc:componentes#/components/schemas/${nome}` });
    assert(validar(corpo), `${rota}: ${ajv.errorsText(validar.errors)}`);
    return { status: resposta.status, corpo, headers: resposta.headers };
  }
  const correlacao = 'teste-rtc:001';
  const comId = await fetch(`${raiz}/api/v1/health`, { headers: { 'X-Correlation-ID': correlacao } });
  assert.equal(comId.headers.get('X-Correlation-ID'), correlacao);
  const semId = await fetch(`${raiz}/api/v1/health`);
  assert.match(semId.headers.get('X-Correlation-ID'), /^[0-9a-f-]{36}$/i);
  const invalido = await fetch(`${raiz}/api/v1/health`, { headers: { 'X-Correlation-ID': 'invalido com espaco' } });
  assert.match(invalido.headers.get('X-Correlation-ID'), /^[0-9a-f-]{36}$/i);
  const origem = 'http://127.0.0.1:5173';
  const preflight = await fetch(`${raiz}/api/v1/calculos/regime-regular`, { method: 'OPTIONS', headers: {
    Origin: origem, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-correlation-id'
  } });
  assert.equal(preflight.status, 200);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origem);
  const cors = await fetch(`${raiz}/api/v1/health`, { headers: { Origin: origem } });
  assert.equal(cors.headers.get('Access-Control-Allow-Origin'), origem);
  assert.match(cors.headers.get('Access-Control-Expose-Headers'), /x-correlation-id/i);
  const rejeitada = await fetch(`${raiz}/api/v1/health`, { headers: { Origin: 'http://127.0.0.1:5999' } });
  assert.notEqual(rejeitada.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:5999');
  assert.equal((await conferir('/api/v1/health', 'ApiSaude')).corpo.status, 'UP');
  const capacidades = await conferir('/api/v1/meta/capacidades', 'ApiCapacidades');
  assert.equal(capacidades.status, 200);
  assert.equal(capacidades.corpo.disponibilidadeMotoresVerificada, false);
  const detalhes = new Map(capacidades.corpo.detalhes.map(x => [x.codigo, x]));
  assert.equal(detalhes.get('CALCULO_REGULAR').status, 'DISPONIVEL');
  assert.equal(detalhes.get('CALCULO_SIMPLES').status, 'DISPONIVEL');
  assert.equal(detalhes.get('ALIQUOTA_EFETIVA_RBT12').status, 'FORA_ESCOPO');
  assert.equal(detalhes.get('INTEGRACAO_PGDAS_D').status, 'PLANEJADO');
  assert.equal(detalhes.get('AUTORIZACAO_DFE').status, 'FORA_ESCOPO');
  assert.equal(detalhes.get('PDF_DANFSE').status, 'FORA_ESCOPO');
  const versoes = await conferir('/api/v1/meta/versoes', 'ApiVersoes');
  assert.equal(versoes.corpo.regular.disponivel, true);
  assert.equal(versoes.corpo.simples.disponivel, !indisponivel);
  if (indisponivel) {
    const erro = await conferir('/api/v1/calculos/simples-nacional/nao-assistido', 'ApiErro', {
      method: 'POST', headers: { 'content-type': 'application/json', 'X-Correlation-ID': correlacao }, body: '{}'
    });
    assert.equal(erro.status, 503);
    assert.equal(erro.corpo.codigo, 'MOTOR_INDISPONIVEL');
    assert.equal(erro.headers.get('X-Correlation-ID'), correlacao);
  }
  console.log(`Contratos de diagnóstico validados${indisponivel ? ', incluindo erro 503' : ''}.`);
})().catch(erro => { console.error(erro); process.exitCode = 1; });
