// Valida exemplos de requisição publicados no OpenAPI 3.1 com JSON Schema 2020-12.
const assert = require('node:assert/strict');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const documento = require('../../gateway/web-api/src/main/resources/static/openapi.json');

const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: true });
addFormats(ajv);
ajv.addSchema({ $id: 'urn:api-rtc:componentes', components: documento.components });
for (const nome of Object.keys(documento.components.schemas)) {
  try {
    ajv.compile({ $ref: `urn:api-rtc:componentes#/components/schemas/${nome}` });
  } catch (erro) {
    throw new Error(`Esquema ${nome} não pode ser compilado: ${erro.message}`, { cause: erro });
  }
}
let exemplos = 0;
let respostas = 0;
const exemplosGerados = new Set(['Simulado', 'Parcial e simulado', 'Tratamento não implementado', 'Itens com erros de validação', 'Calculado', 'Parcial', 'Base NF-e', 'Base NFS-e', 'Consulta local', 'Grupo NF-e', 'XML válido']);
for (const [caminho, metodos] of Object.entries(documento.paths)) {
  for (const [metodo, operacao] of Object.entries(metodos)) {
    const conteudo = operacao?.requestBody?.content?.['application/json'];
    if (conteudo) {
      assert(!(conteudo.example !== undefined && conteudo.examples), `${caminho}: example e examples são mutuamente exclusivos`);
      const valores = [...(conteudo.example === undefined ? [] : [conteudo.example]), ...Object.values(conteudo.examples || {}).map(x => x.value).filter(x => x !== undefined)];
      for (const valor of valores) {
        assert(conteudo.schema, `${metodo.toUpperCase()} ${caminho}: esquema ausente`);
        const esquema = JSON.parse(JSON.stringify(conteudo.schema).replaceAll('#/components/', 'urn:api-rtc:componentes#/components/'));
        const validar = ajv.compile(esquema);
        assert(validar(valor), `${metodo.toUpperCase()} ${caminho}: ${ajv.errorsText(validar.errors, { separator: '; ' })}`);
        exemplos++;
      }
    }
    for (const resposta of Object.values(operacao?.responses || {})) for (const media of Object.values(resposta.content || {})) {
      for (const [nome, exemplo] of Object.entries(media.examples || {})) {
        if (!exemplosGerados.has(nome)) continue;
        const esquema = JSON.parse(JSON.stringify(media.schema).replaceAll('#/components/', 'urn:api-rtc:componentes#/components/'));
        const validar = ajv.compile(esquema);
        assert(validar(exemplo.value), `${metodo.toUpperCase()} ${caminho} resposta ${nome}: ${ajv.errorsText(validar.errors, { separator: '; ' })}`);
        respostas++;
      }
    }
  }
}
assert(exemplos >= 5, `Esperados pelo menos cinco exemplos, encontrados ${exemplos}`);
assert(respostas >= 11, `Esperados pelo menos onze exemplos de resposta, encontrados ${respostas}`);
// O caso que detectou a incompatibilidade: objeto de alíquotas e anexos.
const simples = documento.paths['/api/v1/calculos/simples-nacional/nao-assistido'].post.requestBody.content['application/json'];
const exemploSimples = simples.example ?? simples.examples['Exemplo API'].value;
assert.equal(typeof exemploSimples.aliquotasEfetivas.anexoI, 'object');
const validarSimples = ajv.compile({ $ref: 'urn:api-rtc:componentes#/components/schemas/Simples_OperacaoSimplesNaoAssistidaInput' });
const comAnexoNulo = structuredClone(exemploSimples);
comAnexoNulo.aliquotasEfetivas.anexoI = null;
assert(validarSimples(comAnexoNulo), ajv.errorsText(validarSimples.errors));
comAnexoNulo.aliquotasEfetivas.anexoI = 'não é objeto';
assert(!validarSimples(comAnexoNulo), 'Anexo inválido deve ser rejeitado pelo esquema');
const validarNfse = ajv.compile({ $ref: 'urn:api-rtc:componentes#/components/schemas/Regular_BaseCalculoUnificadaNfseInput' });
const parcial = documento.paths['/api/v1/calculos/regime-regular/observabilidade'].post.requestBody.content['application/json'];
const entradaInvalida = parcial.examples['Itens com erros de validação'].value;
const validarParcial = ajv.compile({ $ref: 'urn:api-rtc:componentes#/components/schemas/ApiOperacaoRegularObservabilidade' });
assert(validarParcial(entradaInvalida), ajv.errorsText(validarParcial.errors));
const validarIntegral = ajv.compile({ $ref: 'urn:api-rtc:componentes#/components/schemas/Regular_OperacaoInput' });
assert(!validarIntegral(entradaInvalida), 'Itens inválidos não devem satisfazer o esquema integral');
for (const codigo of [1, '1']) {
  const exemplo = { anoFatoGerador: 2026, opSimpNac: codigo, situacao: 'comum', regApIBSCBSSN: codigo };
  assert(validarNfse(exemplo), ajv.errorsText(validarNfse.errors));
}
console.log(`${Object.keys(documento.components.schemas).length} esquemas compilados; ${exemplos} exemplos de requisição e ${respostas} de resposta validados.`);
