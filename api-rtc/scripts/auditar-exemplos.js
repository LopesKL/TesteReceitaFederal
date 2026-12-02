// Auditoria dos exemplos embutidos, inclusive os herdados dos motores.
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const documento = require('../gateway/web-api/src/main/resources/static/openapi.json');
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema({ $id: 'urn:api-rtc:componentes', components: documento.components });
const falhas = [];
let total = 0;
for (const [rota, metodos] of Object.entries(documento.paths)) for (const [metodo, operacao] of Object.entries(metodos)) {
  for (const [status, resposta] of Object.entries(operacao.responses || {})) for (const [tipo, media] of Object.entries(resposta.content || {})) {
    if (!media.schema) continue;
    const schema = JSON.parse(JSON.stringify(media.schema).replaceAll('#/components/', 'urn:api-rtc:componentes#/components/'));
    const validar = ajv.compile(schema);
    const exemplos = { ...(media.examples || {}), ...(media.example === undefined ? {} : { exemplo: { value: media.example } }) };
    for (const [nome, exemplo] of Object.entries(exemplos)) {
      if (exemplo.value === undefined) continue;
      total++;
      if (!validar(exemplo.value)) falhas.push(`${metodo.toUpperCase()} ${rota} ${status} ${tipo} ${nome}: ${ajv.errorsText(validar.errors)}`);
    }
  }
}
console.log(`${total} exemplos de resposta examinados; ${falhas.length} divergências.`);
for (const falha of falhas) console.log(falha);
if (falhas.length) process.exitCode = 1;
