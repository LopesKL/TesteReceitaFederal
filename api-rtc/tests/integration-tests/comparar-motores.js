// Execute com Node.js 20+ e os três serviços em execução. Não altera dados.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const regular = process.env.RTC_REGULAR_URL || 'http://localhost:8080/api';
const simples = process.env.RTC_SIMPLES_URL || 'http://localhost:8082/api';
const api = process.env.RTC_API_URL || 'http://localhost:8090/api/v1';
const exemplos = fs.readFileSync(path.join(__dirname, '../../../calculadora-rtc-regime-regular-main/docs/exemplos.md'), 'utf8');
const blocos = [...exemplos.matchAll(/```json\s*([\s\S]*?)```/g)].map(m => m[1]);
const operacao = JSON.parse(blocos[0]);
const base = JSON.parse(blocos[2]);
const pedagio = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../calculadora-rtc-regime-regular-main/src/test/resources/entradas/pedagio/entrada.json'), 'utf8'));
const observabilidadeOficial = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../calculadora-rtc-regime-regular-main/src/test/resources/entradas/calculoscorretos/observabilidade/entrada.json'), 'utf8'));
const linha = { fatorR: true, impedimentoSublimite: false,
  anexoI: { pCBSSN: '1.1612', pIBSSN: '0.0129' },
  anexoII: { pCBSSN: '1.1184', pIBSSN: '0.0121' },
  anexoIII: { pCBSSN: '2.2154', pIBSSN: '0.0257', semRedistribuicaoISS: { pCBSSN: '1.99', pIBSSN: '0.0231' } },
  anexoIV: { pCBSSN: '2.0119', pIBSSN: '0.022', semRedistribuicaoISS: { pCBSSN: '1.85', pIBSSN: '0.0202' } },
  anexoV: { pCBSSN: '3.2534', pIBSSN: '0.0363' } };
const simplesInput = { id: 'op-1', versao: '3.0.0', data: '2027-03-15', tpDoc: '55', CRT: '1',
  aliquotasEfetivas: linha, itens: [{ numero: 1, cAtivSN: '01', cClassTrib: '000001', baseCalculo: '1000.00', valorImpostoSeletivo: '0.00' }] };

async function requisitar(url, corpo, tipo = 'application/json') {
  const options = corpo === undefined ? {} : { method: 'POST', headers: { 'content-type': tipo }, body: tipo === 'application/json' ? JSON.stringify(corpo) : corpo };
  const response = await fetch(url, options);
  return { status: response.status, headers: response.headers, body: await response.text() };
}
async function comparar(nome, origem, destino, corpo, tipo, opcoes = {}) {
  const [direta, publica] = await Promise.all([requisitar(origem, corpo, tipo), requisitar(destino, corpo, tipo)]);
  // A API traduz os links de catálogo do Simples para sua própria rota pública.
  direta.body = direta.body.replace(/("type"\s*:\s*")https?:\/\/[^"\\\s]+\/calculadora\/observabilidade\/simples-nacional\/erros\?codigo=(VSN-[0-9]+)(")/g, '$1/api/v1/erros/simples?codigo=$2$3');
  direta.body = direta.body.replace(/("type"\s*:\s*")https?:\/\/[^"\\\s]+\/(?:api\/)?calculadora\/observabilidade\/erros\?codigo=([A-Z]+-[0-9]+)(")/g, '$1/api/v1/erros/regular?codigo=$2$3');
  assert.equal(publica.status, direta.status, `${nome}: status`);
  const calculo = /\/calculos\/(regime-regular|simples-nacional)(?:\/observabilidade|\/nao-assistido)?$/.test(new URL(destino).pathname);
  if (calculo && publica.status === 200) {
    const envelope = JSON.parse(publica.body);
    assert.equal(envelope.metadados.id, corpo.id, `${nome}: id`);
    assert.equal(envelope.metadados.regime, destino.includes('/regime-regular') ? 'REGULAR' : 'SIMPLES', `${nome}: regime`);
    const modalidade = destino.endsWith('/observabilidade') ? 'OBSERVABILIDADE' : destino.endsWith('/nao-assistido') ? 'NAO_ASSISTIDO' : destino.includes('/regime-regular') ? 'INTEGRAL' : 'CLASSICO';
    assert.equal(envelope.metadados.modalidade, modalidade, `${nome}: modalidade`);
    assert.equal(envelope.metadados.dataFatoGerador, corpo.dhFatoGerador ?? corpo.dataHoraEmissao ?? corpo.data, `${nome}: data`);
    for (const [campo, header] of [['avisoDadosSimulados', 'x-warning-dados-simulados'], ['versaoMotor', 'x-calc-app-version'], ['versaoBase', 'x-calc-db-version']]) {
      assert.equal(envelope.metadados[campo] ?? null, direta.headers.get(header), `${nome}: ${campo}`);
    }
    assert.equal(typeof envelope.metadados.simulado, 'boolean');
    assert.equal(typeof envelope.metadados.contemItensNaoCalculados, 'boolean');
    publica.envelope = envelope;
    publica.body = JSON.stringify(envelope.resultado);
  }
  if ((direta.status >= 400 || opcoes.ordemErrosNaoDeterministica || (calculo && publica.status === 200)) && direta.headers.get('content-type')?.includes('json')) {
    const a = JSON.parse(direta.body), b = JSON.parse(publica.body);
    // O timestamp é produzido independentemente a cada requisição pelo motor.
    delete a.timestamp; delete b.timestamp;
    if (opcoes.ordemErrosNaoDeterministica) {
      const ordenar = valor => {
        if (!valor || typeof valor !== 'object') return;
        if (Array.isArray(valor)) return valor.forEach(ordenar);
        for (const [chave, filho] of Object.entries(valor)) {
          if ((chave === 'erros' || chave === 'errors') && Array.isArray(filho)) filho.sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
          ordenar(filho);
        }
      };
      ordenar(a); ordenar(b);
    }
    assert.deepEqual(b, a, `${nome}: corpo`);
  } else assert.equal(publica.body, direta.body, `${nome}: corpo`);
  for (const header of ['content-type', 'cache-control', 'x-warning-dados-simulados', 'x-calc-app-version', 'x-calc-db-version']) {
    assert.equal(publica.headers.get(header), direta.headers.get(header), `${nome}: ${header}`);
  }
  console.log(`${nome}: HTTP ${publica.status}, resposta equivalente`);
  return publica;
}
(async () => {
  const obs = await comparar('Regular com observabilidade', `${regular}/calculadora/observabilidade/regime-geral`, `${api}/calculos/regime-regular/observabilidade`, operacao);
  assert.equal(obs.status, 200);
  const estados = JSON.parse(obs.body).objetos.map(x => x.estadoItem);
  assert(estados.includes('INCONSISTENCIA_ENTRADA') && estados.includes('CALCULO_SIMULADO'), `Estados inesperados: ${estados}`);
  assert.equal(obs.envelope.metadados.simulado, true);
  assert.equal(obs.envelope.metadados.contemItensNaoCalculados, true);
  const linkRegular = JSON.parse(obs.body).objetos.find(x => x.erros?.length).erros[0].type;
  assert.match(linkRegular, /^\/api\/v1\/erros\/regular\?codigo=[A-Z]+-\d+$/);
  assert.equal((await requisitar(new URL(linkRegular, api))).status, 200, 'Link de erro regular deve ser acessível');
  const regularNaoImplementado = await comparar('Regular com tratamento não implementado', `${regular}/calculadora/observabilidade/regime-geral`, `${api}/calculos/regime-regular/observabilidade`, observabilidadeOficial, undefined, { ordemErrosNaoDeterministica: true });
  assert.equal(regularNaoImplementado.status, 200);
  const estadosOficiais = JSON.parse(regularNaoImplementado.body).objetos;
  assert.deepEqual(estadosOficiais.map(x => x.estadoItem), ['INCONSISTENCIA_ENTRADA', 'NAO_IMPLEMENTADO', 'INCONSISTENCIA_ENTRADA', 'INCONSISTENCIA_ENTRADA', 'CALCULADO', 'CALCULO_SIMULADO']);
  assert(estadosOficiais[1].erros.some(x => x.code === 'CAL-007'));
  const operacaoSemTratamento = { ...observabilidadeOficial, itens: [observabilidadeOficial.itens[1], observabilidadeOficial.itens[4], observabilidadeOficial.itens[5]].map(item => Object.fromEntries(Object.entries(item).filter(([, valor]) => valor !== null))) };
  const respostaSemTratamento = await comparar('Regular não implementado com itens válidos', `${regular}/calculadora/observabilidade/regime-geral`, `${api}/calculos/regime-regular/observabilidade`, operacaoSemTratamento);
  assert.deepEqual(JSON.parse(respostaSemTratamento.body).objetos.map(x => x.estadoItem), ['NAO_IMPLEMENTADO', 'CALCULADO', 'CALCULO_SIMULADO']);
  const invalida = await comparar('Regular com rejeição integral', `${regular}/calculadora/regime-geral`, `${api}/calculos/regime-regular`, operacao);
  assert.equal(invalida.status, 422);
  const valida = { ...operacao, itens: [operacao.itens[0]] };
  const calculo = await comparar('Regular válido', `${regular}/calculadora/regime-geral`, `${api}/calculos/regime-regular`, valida);
  assert.equal(calculo.status, 200);
  const sn = await comparar('Simples não assistido', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, simplesInput);
  assert.equal(sn.status, 200);
  assert.equal(JSON.parse(sn.body).oper.regimeApuracao, 'SN_PLENO');
  assert.equal(sn.envelope.metadados.contemItensNaoCalculados, false);
  const varios = { ...simplesInput, itens: [simplesInput.itens[0], { ...simplesInput.itens[0], numero: 2, cAtivSN: '99' }, { ...simplesInput.itens[0], numero: 3, cClassTrib: null }] };
  const snParcial = await comparar('Simples com múltiplos estados', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, varios);
  assert.equal(snParcial.status, 200);
  const objetos = JSON.parse(snParcial.body).objetos;
  assert.deepEqual(objetos.map(x => x.estadoItem), ['CALCULADO', 'NAO_CALCULADO', 'INCONSISTENCIA_ENTRADA']);
  assert.match(objetos[2].erros[0].type, /^\/api\/v1\/erros\/simples\?codigo=VSN-\d+$/);
  const opcaoRegular = { id: 'op-regular', versao: '3.0.0', data: '2027-03-15', tpDoc: '55', CRT: '1', tpRegimeIBSCBS: '1', itens: [
    { numero: 1, cClassTrib: '000001', baseCalculo: '1000.00', valorImpostoSeletivo: '0.00' },
    { numero: 2, cAtivSN: '01', cClassTrib: '410001', baseCalculo: '500.00', valorImpostoSeletivo: '0.00' }
  ] };
  const snOpcao = await comparar('Simples com opção pelo regime regular', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, opcaoRegular);
  assert.equal(snOpcao.status, 200);
  assert.equal(snOpcao.envelope.metadados.contemItensNaoCalculados, true);
  assert.equal(JSON.parse(snOpcao.body).oper.regimeApuracao, 'SOMENTE_RECEITA');
  assert(JSON.parse(snOpcao.body).objetos.every(x => x.estadoItem === 'NAO_CALCULADO'));
  const snNfse = { id: 'op-nfse', versao: '3.0.0', data: '2027-03-15', tpDoc: '91', opSimpNac: '3', regApIBSCBSSN: '1', regApTribSN: '1', aliquotasEfetivas: linha, itens: [{ numero: 1, cAtivSN: '07', cClassTrib: '000001', baseCalculo: '1000.00', tribISSQN: '1', tpRetISSQN: '1' }] };
  const snServico = await comparar('Simples NFS-e', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, snNfse);
  assert.equal(snServico.status, 200);
  assert.equal(JSON.parse(snServico.body).objetos[0].estadoItem, 'CALCULADO');
  const simplesClassico = { id: '507f1f77bcf86cd799439011', versao: '2.0.0', data: '2027-03-15', tpDoc: '55', CRT: '1', itens: [{ numero: 1, cAtivSN: '01', cClassTrib: '000001', baseCalculo: '950.00', valorImpostoSeletivo: '50.00', pIBSSN: '1.25', pCBSSN: '2.75' }] };
  const classico = await comparar('Simples clássico e arredondamento', `${simples}/calculadora/observabilidade/simples-nacional`, `${api}/calculos/simples-nacional`, simplesClassico);
  assert.equal(classico.status, 200);
  assert.equal(JSON.parse(classico.body).objetos[0].tribCalc.vIBSSN, '11.88');
  assert.equal(JSON.parse(classico.body).objetos[0].tribCalc.vCBSSN, '26.12');
  const classicoSemTratamento = { ...simplesClassico, itens: [
    { numero: 1, cAtivSN: '01', cClassTrib: '620001', baseCalculo: '-10.00', valorImpostoSeletivo: '0.00' },
    { numero: 2, cAtivSN: '01', cClassTrib: '000001', baseCalculo: '1000.00', valorImpostoSeletivo: '0.00', pIBSSN: '1.25', pCBSSN: '2.75' },
    { numero: 3, cAtivSN: '99', cClassTrib: '800001', baseCalculo: '500.00', valorImpostoSeletivo: '0.00' }
  ] };
  const snNaoImplementado = await comparar('Simples com tratamento não implementado', `${simples}/calculadora/observabilidade/simples-nacional`, `${api}/calculos/simples-nacional`, classicoSemTratamento);
  assert.equal(snNaoImplementado.status, 200);
  const snNaoImplementadoJson = JSON.parse(snNaoImplementado.body);
  assert.deepEqual(snNaoImplementadoJson.objetos.map(x => x.estadoItem), ['NAO_IMPLEMENTADO', 'CALCULADO', 'NAO_IMPLEMENTADO']);
  assert.equal(snNaoImplementadoJson.objetos[0].erros[0].code, 'VSN-027');
  assert.equal(snNaoImplementadoJson.total.vRBSNtot, '1000.00');
  assert.equal(snNaoImplementadoJson.total.totalTributos, '40.00');
  const naoAssistidoSemTratamento = { ...simplesInput, itens: [{ ...simplesInput.itens[0], cClassTrib: '620001' }] };
  const snNaoAssistidoSemTratamento = await comparar('Simples não assistido não implementado', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, naoAssistidoSemTratamento);
  assert.equal(snNaoAssistidoSemTratamento.status, 200);
  assert.equal(JSON.parse(snNaoAssistidoSemTratamento.body).objetos[0].estadoItem, 'NAO_IMPLEMENTADO');
  assert.equal(JSON.parse(snNaoAssistidoSemTratamento.body).resolucaoAliquotas.itens[0].motivo, 'ITEM_NAO_IMPLEMENTADO');
  const snInvalido = await comparar('Simples com dados inválidos', `${simples}/calculadora/observabilidade/simples-nacional/nao-assistido`, `${api}/calculos/simples-nacional/nao-assistido`, { ...simplesInput, tpDoc: 'XX' });
  assert(snInvalido.status >= 400 || JSON.parse(snInvalido.body).objetos?.some(x => x.estadoItem !== 'CALCULADO'));
  const linkErro = JSON.parse(snInvalido.body).errors[0].type;
  assert.match(linkErro, /^\/api\/v1\/erros\/simples\?codigo=VSN-\d+$/);
  assert.equal((await requisitar(new URL(linkErro, api))).status, 200, 'Link de erro público deve ser acessível');
  const bc = await comparar('Base NF-e', `${regular}/calculadora/base-calculo/base-calculo-unificada`, `${api}/bases/nfe-nfce`, base);
  assert.equal(bc.status, 200);
  const nfseInput = { anoFatoGerador: 2026, opSimpNac: '1', situacao: 'comum', vServ: 100, vDescIncond: 5, vISSQN: 5, vPIS: 5, vCOFINS: 5 };
  const nfse = await comparar('Base NFS-e', `${regular}/calculadora/base-calculo/base-calculo-unificada-nfse`, `${api}/bases/nfse`, nfseInput);
  assert.equal(nfse.status, 200);
  assert.equal(JSON.parse(nfse.body).baseRG, 80);
  for (const codigo of [1, '1']) {
    const entrada = { ...nfseInput, opSimpNac: 3, regApIBSCBSSN: codigo };
    const resposta = await comparar(`Base NFS-e regime ${typeof codigo}`, `${regular}/calculadora/base-calculo/base-calculo-unificada-nfse`, `${api}/bases/nfse`, entrada);
    assert.equal(resposta.status, 200);
  }
  const mercadorias = { anoFatoGerador: 2027, valorBem: '100.00', ajusteAcrescimos: '10.00', juros: '5.00', icms: '15.00' };
  for (const tipo of ['cbs-ibs-mercadorias', 'is-mercadorias']) {
    const result = await comparar(`Base ${tipo}`, `${regular}/calculadora/base-calculo/${tipo}`, `${api}/bases/${tipo}`, mercadorias);
    assert.equal(result.status, 200);
    assert.equal(JSON.parse(result.body).baseCalculo, 100);
  }
  const nfseAux = await comparar('NFS-e auxiliar', `${regular}/calculadora/nfse/base-calculo`, `${api}/nfse/base-calculo`, { valorServico: '100.00', descontoIncondicional: '5.00', vCalcReeRepRes: '6.00', vCalcDedRedIBSCBS: '4.00', iss: '5.00', pis: '1.65', cofins: '7.60', anoFatoGerador: 2026 });
  assert.equal(nfseAux.status, 200);
  const ped = await comparar('Pedágio', `${regular}/calculadora/pedagio`, `${api}/calculos/pedagio`, pedagio);
  assert.equal(ped.status, 200);
  const ncm = await comparar('NCM', `${regular}/calculadora/dados-abertos/ncm?ncm=22030000&data=2027-01-01`, `${api}/catalogos/ncm?ncm=22030000&data=2027-01-01`);
  await comparar('Classificação tributária', `${regular}/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/200028?data=2027-01-01`, `${api}/catalogos/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/200028?data=2027-01-01`);
  await comparar('NFS-e locais de incidência', `${regular}/calculadora/nfse/locais-incidencia`, `${api}/nfse/locais-incidencia`);
  // Entradas equivalentes aos testes oficiais de DadosAbertosControllerTest.
  const dadosAbertos = [
    'ufs', 'ufs/municipios?siglaUf=AC', 'situacoes-tributarias/cbs-ibs?data=2027-01-01&siglaDfe=NFE',
    'situacoes-tributarias/is?data=2027-01-01', 'situacoes-tributarias/imposto-seletivo?data=2027-01-01',
    'classificacoes-tributarias/1?data=2027-01-01', 'classificacoes-tributarias/imposto-seletivo/000?data=2027-01-01',
    'classificacoes-tributarias/cbs-ibs/000?data=2027-01-01', 'classificacoes-tributarias/cbs-ibs?data=2027-01-01',
    'classificacoes-tributarias/imposto-seletivo?data=2027-01-01', 'classificacoes-tributarias/nbs?nbs=102020000&data=2027-01-01',
    'classificacoes-tributarias/is/class-trib/000001?data=2027-01-01', 'classificacoes-tributarias/cbs-ibs/NFE/000001?data=2027-01-01',
    'nbs?nbs=102020000&data=2027-01-01', 'nbs/lista?data=2027-01-01', 'nbs-aplicaveis?cClassTrib=000001&data=2027-01-01',
    'fundamentacoes-legais?data=2027-01-01', 'aliquota-uniao?data=2026-01-01', 'aliquota-uf?codigoUf=12&data=2026-01-01',
    'aliquota-municipio?codigoMunicipio=1200013&data=2026-01-01', 'redutores-compra-governamental', 'transferencias-cbs',
    'transferencias-ibs', 'nomenclatura/NFE/000001?data=2027-01-01', 'ator/grupos?data=2027-01-01', 'versao',
    'ncm/vigentes?data=2027-01-01', 'dfe/grupos?data=2027-01-01', 'classificacoes-tributarias/cbs-ibs/por-atores?data=2027-01-01',
    'classificacoes-tributarias/ncm-aplicavel?cClassTrib=000001&ncm=09024000&dataOcorrenciaFatoGerador=2027-01-01',
    'classificacoes-tributarias/nbs-aplicavel?cClassTrib=000001&nbs=102020000&dataOcorrenciaFatoGerador=2027-01-01'
  ];
  for (const consulta of dadosAbertos) {
    const r = await comparar(`Catálogo ${consulta}`, `${regular}/calculadora/dados-abertos/${consulta}`, `${api}/catalogos/dados-abertos/${consulta}`);
    assert.equal(r.status, 200, `Catálogo ${consulta}`);
  }
  const semAliquota = await comparar('Alíquota fora da vigência', `${regular}/calculadora/dados-abertos/aliquota-uniao?data=2027-01-01`, `${api}/catalogos/dados-abertos/aliquota-uniao?data=2027-01-01`);
  assert.equal(semAliquota.status, 404);
  const indicador = { nbs: '123456789', cClassTrib: '620001', cIndOp: '100301', cTribNac: '0101', dataOcorrenciaFatoGerador: '2026-01-01' };
  const validacaoIndicador = await comparar('Validação indicador NFS-e', `${regular}/calculadora/nfse/indicador-operacao/validate`, `${api}/nfse/validar-indicador-operacao`, indicador);
  assert.equal(validacaoIndicador.status, 200);
  for (const consulta of ['local-operacao?cIndOp=100301&dataOcorrenciaFatoGerador=2026-01-01', 'indicador-operacao?dataOcorrenciaFatoGerador=2026-01-01', 'locais-fornecimento', 'situacoes-classificacoes-tributarias?nbs=115021000&data=2026-01-01']) {
    const r = await comparar(`NFS-e ${consulta}`, `${regular}/calculadora/nfse/${consulta}`, `${api}/nfse/${consulta}`);
    assert.equal(r.status, 200);
  }
  await comparar('Atividades do Simples', `${simples}/calculadora/simples-nacional/atividades?data=2027-03-15`, `${api}/simples/atividades?data=2027-03-15`);
  const atividade = await comparar('Atividade do Simples por código', `${simples}/calculadora/simples-nacional/atividades/01?data=2027-03-15`, `${api}/simples/atividades/01?data=2027-03-15`);
  assert.equal(atividade.status, 200);
  await comparar('Versão do Simples', `${simples}/versao`, `${api}/meta/versoes/simples`);
  // Para resultados determinísticos, a suíte de inicialização aponta ambos os
  // comparadores de versão para um destino local indisponível.
  if (process.env.RTC_TESTAR_STATUS_OFFLINE === '1') {
    for (const [nome, motor] of [['regular', regular], ['simples', simples]]) {
      const versao = await comparar(`Status offline ${nome}`, `${motor}/versao/status`, `${api}/meta/versoes/${nome}/status`);
      assert.equal(versao.status, 200);
    }
  }
  await comparar('Erro regular', `${regular}/calculadora/observabilidade/erros?codigo=REG-011`, `${api}/erros/regular?codigo=REG-011`);
  await comparar('Erro Simples', `${simples}/calculadora/observabilidade/simples-nacional/erros?codigo=VSN-001`, `${api}/erros/simples?codigo=VSN-001`);
  const xml = await comparar('Geração XML', `${regular}/calculadora/xml/generate?tipo=nfe`, `${api}/documentos/xml/gerar?tipo=nfe`, JSON.parse(calculo.body));
  assert.equal(xml.status, 200);
  await comparar('Tipos XML para geração', `${regular}/calculadora/xml/generate`, `${api}/documentos/xml/tipos/gerar`);
  await comparar('Tipos XML para validação', `${regular}/calculadora/xml/validate`, `${api}/documentos/xml/tipos/validar`);
  const validacao = await comparar('Validação XML', `${regular}/calculadora/xml/validate?tipo=nfe&subtipo=grupo`, `${api}/documentos/xml/validar?tipo=nfe&subtipo=grupo`, xml.body, 'application/xml');
  assert.equal(validacao.body, 'true');
  const invalido = await comparar('XML inválido', `${regular}/calculadora/xml/validate?tipo=nfe&subtipo=grupo`, `${api}/documentos/xml/validar?tipo=nfe&subtipo=grupo`, '<xml/>', 'application/xml');
  assert.equal(invalido.status, 422);
  if (process.env.RTC_SALVAR_EXEMPLOS === '1') {
    // São dados sintéticos dos testes dos repositórios, nunca dados do usuário.
    const exemplosPublicos = { regularSimulado: JSON.parse(calculo.body), regularParcial: JSON.parse(obs.body),
      regularNaoImplementado: JSON.parse(respostaSemTratamento.body), regularNaoImplementadoEntrada: operacaoSemTratamento,
      regularParcialInvalidoEntrada: observabilidadeOficial, regularParcialInvalido: JSON.parse(regularNaoImplementado.body),
      simplesNaoImplementado: snNaoImplementadoJson, simplesNaoImplementadoEntrada: classicoSemTratamento,
      simples: JSON.parse(sn.body), simplesParcial: JSON.parse(snParcial.body), baseNfe: JSON.parse(bc.body),
      baseNfse: JSON.parse(nfse.body), ncm: JSON.parse(ncm.body), xmlNfe: xml.body, xmlValido: JSON.parse(validacao.body) };
    const arquivo = path.join(__dirname, '../../docs/exemplos-respostas.json');
    fs.writeFileSync(arquivo, JSON.stringify(exemplosPublicos, null, 2) + '\n');
    console.log(`Exemplos sintéticos salvos em ${arquivo}`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
