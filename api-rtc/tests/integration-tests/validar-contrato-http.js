// Compara respostas HTTP reais com os esquemas de resposta do OpenAPI publicado.
const assert = require('node:assert/strict');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const raiz = process.env.RTC_API_ROOT || 'http://127.0.0.1:8090';

(async () => {
  const documento = await (await fetch(`${raiz}/openapi.json`)).json();
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  ajv.addSchema({ $id: 'urn:api-rtc:componentes', components: documento.components });
  const falhas = [];
  let verificadas = 0;
  async function conferir(rota, caminhoOpenapi = rota.split('?')[0], metodo = 'get', corpo) {
    const op = documento.paths[caminhoOpenapi]?.[metodo];
    assert(op, `Rota ${metodo.toUpperCase()} ${caminhoOpenapi} ausente no OpenAPI`);
    const options = corpo === undefined ? {} : { method: metodo.toUpperCase(), headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) };
    const resposta = await fetch(`${raiz}${rota}`, options);
    assert.equal(resposta.status, 200, `${metodo.toUpperCase()} ${rota}`);
    const media = op.responses?.['200']?.content?.['application/json'];
    assert(media?.schema, `Esquema de resposta ausente: ${caminhoOpenapi}`);
    const esquema = JSON.parse(JSON.stringify(media.schema).replaceAll('#/components/', 'urn:api-rtc:componentes#/components/'));
    const validar = ajv.compile(esquema);
    const valor = await resposta.json();
    if (!validar(valor)) falhas.push(`${rota}: ${ajv.errorsText(validar.errors, { separator: '; ' })}`);
    verificadas++;
  }
  const catalogos = [
    'ufs', 'ufs/municipios?siglaUf=AC', 'situacoes-tributarias/cbs-ibs?data=2027-01-01&siglaDfe=NFE',
    'situacoes-tributarias/is?data=2027-01-01', 'situacoes-tributarias/imposto-seletivo?data=2027-01-01',
    'classificacoes-tributarias/cbs-ibs?data=2027-01-01', 'classificacoes-tributarias/imposto-seletivo?data=2027-01-01',
    'classificacoes-tributarias/nbs?nbs=102020000&data=2027-01-01', 'ncm?ncm=22030000&data=2027-01-01',
    'ncm/vigentes?data=2027-01-01', 'nbs?nbs=102020000&data=2027-01-01', 'nbs/lista?data=2027-01-01',
    'nbs-aplicaveis?cClassTrib=000001&data=2027-01-01', 'fundamentacoes-legais?data=2027-01-01',
    'aliquota-uniao?data=2026-01-01', 'aliquota-uf?codigoUf=12&data=2026-01-01',
    'aliquota-municipio?codigoMunicipio=1200013&data=2026-01-01', 'redutores-compra-governamental',
    'transferencias-cbs', 'transferencias-ibs', 'ator/grupos?data=2027-01-01', 'versao', 'dfe/grupos?data=2027-01-01',
    'classificacoes-tributarias/cbs-ibs/por-atores?data=2027-01-01',
    'classificacoes-tributarias/ncm-aplicavel?cClassTrib=000001&ncm=09024000&dataOcorrenciaFatoGerador=2027-01-01',
    'classificacoes-tributarias/nbs-aplicavel?cClassTrib=000001&nbs=102020000&dataOcorrenciaFatoGerador=2027-01-01'
  ];
  for (const consulta of catalogos) await conferir(`/api/v1/catalogos/dados-abertos/${consulta}`);
  for (const consulta of ['ncm?ncm=22030000&data=2027-01-01', 'ufs', 'cst?data=2027-01-01']) await conferir(`/api/v1/catalogos/${consulta}`);
  await conferir('/api/v1/simples/atividades?data=2027-03-15');
  await conferir('/api/v1/simples/atividades/01?data=2027-03-15', '/api/v1/simples/atividades/{codigo}');
  for (const consulta of ['locais-incidencia', 'locais-fornecimento', 'indicador-operacao?dataOcorrenciaFatoGerador=2026-01-01', 'situacoes-classificacoes-tributarias?nbs=115021000&data=2026-01-01']) await conferir(`/api/v1/nfse/${consulta}`);
  for (const tipo of ['gerar', 'validar']) await conferir(`/api/v1/documentos/xml/tipos/${tipo}`);
  for (const [rota, modelo] of [
    ['classificacoes-tributarias/1?data=2027-01-01', 'classificacoes-tributarias/{idSituacaoTributaria}'],
    ['classificacoes-tributarias/imposto-seletivo/000?data=2027-01-01', 'classificacoes-tributarias/imposto-seletivo/{cst}'],
    ['classificacoes-tributarias/cbs-ibs/000?data=2027-01-01', 'classificacoes-tributarias/cbs-ibs/{cst}'],
    ['classificacoes-tributarias/is/class-trib/000001?data=2027-01-01', 'classificacoes-tributarias/is/class-trib/{cClassTrib}'],
    ['classificacoes-tributarias/cbs-ibs/NFE/000001?data=2027-01-01', 'classificacoes-tributarias/cbs-ibs/{siglaDfe}/{cClassTrib}'],
    ['nomenclatura/NFE/000001?data=2027-01-01', 'nomenclatura/{siglaDfe}/{cClassTrib}']
  ]) await conferir(`/api/v1/catalogos/dados-abertos/${rota}`, `/api/v1/catalogos/dados-abertos/${modelo}`);
  for (const caminho of ['/api/v1/calculos/regime-regular', '/api/v1/calculos/regime-regular/observabilidade', '/api/v1/calculos/simples-nacional/nao-assistido', '/api/v1/bases/nfe-nfce', '/api/v1/bases/nfse']) {
    const media = documento.paths[caminho].post.requestBody.content['application/json'];
    const exemplo = media.example ?? media.examples?.['Exemplo API']?.value;
    assert(exemplo, `Exemplo de entrada ausente para ${caminho}`);
    await conferir(caminho, caminho, 'post', exemplo);
  }
  if (falhas.length) throw new Error(`${falhas.length} respostas incompatíveis com o OpenAPI:\n${falhas.join('\n')}`);
  console.log(`${verificadas} respostas HTTP validadas contra os esquemas publicados.`);
})().catch(erro => { console.error(erro); process.exitCode = 1; });
