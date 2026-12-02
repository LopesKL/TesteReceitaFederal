// Corrige inconsistências comprovadas nos contratos gerados pelos motores 1.7.3/1.0.2.
// Mantido separado para ser aplicado também ao regenerar o OpenAPI.
const fs = require('node:fs');
const path = require('node:path');

function corrigir(documento) {
  // Os atalhos do controlador aceitam os mesmos filtros dos dados abertos.
  const atalhos = {
    cst: 'situacoes-tributarias/cbs-ibs', 'cst-is': 'situacoes-tributarias/imposto-seletivo',
    classificacoes: 'classificacoes-tributarias/cbs-ibs', ncm: 'ncm', nbs: 'nbs',
    fundamentacoes: 'fundamentacoes-legais', 'aliquota-uniao': 'aliquota-uniao',
    'aliquota-uf': 'aliquota-uf', 'aliquota-municipio': 'aliquota-municipio', ufs: 'ufs'
  };
  function visitar(no) {
    if (!no || typeof no !== 'object') return;
    if (no.$ref && no.type === 'null') {
      const ref = no.$ref;
      delete no.$ref;
      delete no.type;
      no.anyOf = [{ $ref: ref }, { type: 'null' }];
    }
    for (const valor of Object.values(no)) visitar(valor);
  }
  visitar(documento.components?.schemas);
  const schemas = documento.components.schemas;
  // A observabilidade encaminha itens com dados fiscais inválidos ao motor,
  // que devolve os erros por item. Não aplicar no contrato dessa rota as
  // restrições de negócio do cálculo integral antes do diagnóstico.
  const prefixoRef = '#/components/schemas/';
  function esquemaItemObservavel(nome) {
    const novoNome = `ApiObservabilidade_${nome}`;
    if (schemas[novoNome]) return novoNome;
    const copia = structuredClone(schemas[nome]);
    if (!copia) throw new Error(`Esquema de item não encontrado: ${nome}`);
    schemas[novoNome] = copia;
    function flexibilizar(no) {
      if (!no || typeof no !== 'object') return;
      for (const chave of ['required', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems']) delete no[chave];
      if (no.$ref?.startsWith(prefixoRef)) no.$ref = prefixoRef + esquemaItemObservavel(no.$ref.slice(prefixoRef.length));
      if (no.properties) for (const [chave, campo] of Object.entries(no.properties)) {
        if (campo.$ref) no.properties[chave] = { anyOf: [{ $ref: campo.$ref }, { type: 'null' }] };
        else if (typeof campo.type === 'string') campo.type = [campo.type, 'null'];
      }
      for (const valor of Object.values(no)) flexibilizar(valor);
    }
    flexibilizar(copia);
    return novoNome;
  }
  // Recriar as cópias também ao aplicar o corretor mais de uma vez.
  for (const nome of Object.keys(schemas)) if (nome.startsWith('ApiObservabilidade_') || nome === 'ApiOperacaoRegularObservabilidade') delete schemas[nome];
  const operacaoObservavel = structuredClone(schemas.Regular_OperacaoInput);
  operacaoObservavel.properties.itens.items.$ref = prefixoRef + esquemaItemObservavel('Regular_ItemOperacaoInput');
  operacaoObservavel.description = 'Itens podem conter valores fiscalmente inválidos; o motor informa os diagnósticos individuais. Tipos JSON incompatíveis ainda podem impedir a leitura da operação.';
  schemas.ApiOperacaoRegularObservabilidade = operacaoObservavel;
  documento.paths['/api/v1/calculos/regime-regular/observabilidade'].post.requestBody.content['application/json'].schema = { $ref: '#/components/schemas/ApiOperacaoRegularObservabilidade' };
  // RFC 9457 permite URI de referência relativa em `instance`; os motores
  // efetivamente retornam caminhos como /api/calculadora/....
  for (const nome of ['Regular_ProblemDetail', 'Simples_ProblemDetail']) {
    const instance = schemas[nome]?.properties?.instance;
    if (instance) instance.format = 'uri-reference';
  }
  // Esquemas versionados da própria API para diagnósticos e falhas de conexão.
  schemas.ApiErro = { type: 'object', required: ['codigo', 'mensagem'], properties: {
    codigo: { type: 'string', example: 'MOTOR_INDISPONIVEL' }, mensagem: { type: 'string' }
  } };
  schemas.ApiSaude = { type: 'object', required: ['status', 'escopo'], properties: {
    status: { type: 'string', example: 'UP' }, escopo: { type: 'string', example: 'api; motores não verificados' }
  } };
  schemas.ApiVersaoMotor = { type: 'object', required: ['disponivel'], properties: {
    disponivel: { type: 'boolean' }, statusHttp: { type: 'integer' },
    dados: { anyOf: [{ $ref: '#/components/schemas/Regular_VersaoOutput' }, { $ref: '#/components/schemas/Simples_VersaoDomain' }] },
    erro: { type: 'string' }
  } };
  schemas.ApiVersoes = { type: 'object', required: ['api', 'regular', 'simples'], properties: {
    api: { type: 'string' }, regular: { $ref: '#/components/schemas/ApiVersaoMotor' }, simples: { $ref: '#/components/schemas/ApiVersaoMotor' }
  } };
  schemas.ApiCapacidade = { type: 'object', required: ['codigo', 'status', 'motores', 'rotas', 'descricao'], properties: {
    codigo: { type: 'string' }, status: { type: 'string', enum: ['DISPONIVEL', 'FORA_ESCOPO', 'PLANEJADO'], description: 'Estado da implementação; não é verificação de conectividade.' },
    motores: { type: 'array', items: { type: 'string' } }, rotas: { type: 'array', items: { type: 'string' } }, descricao: { type: 'string' }
  } };
  schemas.ApiCapacidades = { type: 'object', required: ['versaoApi', 'integracao', 'motores', 'funcionalidades', 'limitacoes', 'disponibilidadeMotoresVerificada', 'detalhes'], properties: {
    versaoApi: { type: 'string' }, integracao: { type: 'string' },
    motores: { type: 'array', items: { type: 'string' } }, funcionalidades: { type: 'array', items: { type: 'string' } },
    limitacoes: { type: 'array', items: { type: 'string' } },
    disponibilidadeMotoresVerificada: { type: 'boolean', const: false, description: 'Este catálogo não consulta os motores; use /api/v1/meta/versoes para verificar a disponibilidade.' },
    detalhes: { type: 'array', items: { $ref: '#/components/schemas/ApiCapacidade' } }
  } };
  for (const [rota, nome] of [['/api/v1/health', 'ApiSaude'], ['/api/v1/meta/versoes', 'ApiVersoes'], ['/api/v1/meta/capacidades', 'ApiCapacidades']]) {
    const resposta = documento.paths?.[rota]?.get?.responses?.['200'];
    if (resposta) resposta.content = { 'application/json': { schema: { $ref: `#/components/schemas/${nome}` } } };
  }
  for (const item of Object.values(documento.paths || {})) for (const operacao of Object.values(item)) {
    const resposta = operacao?.responses?.['503'];
    if (resposta?.content?.['application/json']) resposta.content['application/json'].schema = { $ref: '#/components/schemas/ApiErro' };
  }
  // Os controladores oficiais retornam List<T>, mas várias anotações OpenAPI
  // descrevem apenas T. Estas rotas foram conferidas no código e via HTTP.
  const respostasLista = [
    'ufs', 'ufs/municipios', 'situacoes-tributarias/cbs-ibs', 'situacoes-tributarias/is',
    'situacoes-tributarias/imposto-seletivo', 'classificacoes-tributarias/{idSituacaoTributaria}',
    'classificacoes-tributarias/imposto-seletivo/{cst}', 'classificacoes-tributarias/cbs-ibs/{cst}',
    'classificacoes-tributarias/cbs-ibs', 'classificacoes-tributarias/cbs-ibs/por-atores',
    'classificacoes-tributarias/imposto-seletivo', 'classificacoes-tributarias/nbs', 'ncm/vigentes',
    'nbs/lista', 'nbs-aplicaveis', 'fundamentacoes-legais', 'dfe/grupos',
    'redutores-compra-governamental', 'transferencias-cbs', 'transferencias-ibs', 'ator/grupos'
  ];
  for (const recurso of respostasLista) {
    const media = documento.paths?.[`/api/v1/catalogos/dados-abertos/${recurso}`]?.get?.responses?.['200']?.content?.['application/json'];
    if (!media?.schema) throw new Error(`Esquema da lista não encontrado: ${recurso}`);
    if (media.schema.type !== 'array') media.schema = { type: 'array', items: media.schema };
  }
  for (const rota of ['/api/v1/documentos/xml/tipos/gerar', '/api/v1/documentos/xml/tipos/validar',
    '/api/v1/nfse/situacoes-classificacoes-tributarias', '/api/v1/nfse/indicador-operacao',
    '/api/v1/nfse/locais-fornecimento', '/api/v1/nfse/locais-incidencia']) {
    const media = documento.paths?.[rota]?.get?.responses?.['200']?.content?.['application/json'];
    if (!media?.schema) throw new Error(`Esquema da lista não encontrado: ${rota}`);
    if (media.schema.type !== 'array') media.schema = { type: 'array', items: media.schema };
  }
  // BaseCalculoNatureza.fromString aceita maiúsculas/minúsculas e acentos.
  const natureza = schemas.Regular_BaseCalculoUnificadaInput.properties.natureza;
  delete natureza.enum;
  natureza.pattern = '^([bB][eEéÉêÊ][mM]|[sS][eEéÉêÊ][rR][vV][iIíÍ][cCçÇ][oOóÓôÔõÕ])$';
  // Os enum Java são desserializados por código inteiro; o Jackson também
  // aceita texto numérico. As anotações originais combinavam um $ref numérico
  // com um enum de strings, uma interseção impossível de satisfazer.
  const nfse = schemas.Regular_BaseCalculoUnificadaNfseInput.properties;
  for (const [nome, codigos, opcional] of [['opSimpNac', [1, 2, 3, 4], false], ['regApIBSCBSSN', [1, 2, 3], true]]) {
    const atual = nfse[nome];
    delete atual.$ref;
    delete atual.type;
    delete atual.enum;
    atual.anyOf = [{ type: 'integer', enum: codigos }, { type: 'string', enum: codigos.map(String) }];
    if (opcional) atual.anyOf.push({ type: 'null' });
  }
  const exemploNfse = documento.paths?.['/api/v1/bases/nfse']?.post?.requestBody?.content?.['application/json']?.example;
  if (exemploNfse) for (const nome of ['vServ', 'vDescIncond', 'vISSQN', 'vPIS', 'vCOFINS']) exemploNfse[nome] = Number(exemploNfse[nome]);
  // O OpenAPI permite `example` ou `examples`, mas não os dois no mesmo media type.
  for (const item of Object.values(documento.paths || {})) for (const op of Object.values(item)) {
    for (const media of Object.values(op?.requestBody?.content || {})) {
      if (media.example !== undefined && media.examples) {
        media.examples['Exemplo API'] = { summary: 'Exemplo validado pela API', value: media.example };
        delete media.example;
      }
    }
  }
  const caminhoExemplos = path.join(__dirname, '../docs/exemplos-respostas.json');
  if (fs.existsSync(caminhoExemplos)) {
    const ex = JSON.parse(fs.readFileSync(caminhoExemplos, 'utf8'));
    function entrada(rota, nome, valor) {
      const media = documento.paths?.[rota]?.post?.requestBody?.content?.['application/json'];
      if (!media || !valor) throw new Error(`Exemplo de entrada não encontrado: ${rota}`);
      media.examples ||= {};
      if (media.example !== undefined) {
        media.examples['Exemplo API'] = { summary: 'Exemplo validado pela API', value: media.example };
        delete media.example;
      }
      media.examples[nome] = { summary: nome, value: valor };
    }
    entrada('/api/v1/calculos/regime-regular/observabilidade', 'Tratamento não implementado', ex.regularNaoImplementadoEntrada);
    if (ex.regularParcialInvalidoEntrada) entrada('/api/v1/calculos/regime-regular/observabilidade', 'Itens com erros de validação', ex.regularParcialInvalidoEntrada);
    entrada('/api/v1/calculos/simples-nacional', 'Tratamento não implementado', ex.simplesNaoImplementadoEntrada);
    function resposta(rota, metodo, midia, exemplos) {
      const conteudo = documento.paths?.[rota]?.[metodo]?.responses?.['200']?.content?.[midia];
      if (!conteudo) throw new Error(`Resposta não encontrada: ${metodo} ${rota} ${midia}`);
      delete conteudo.example;
      conteudo.examples = { ...(conteudo.examples || {}), ...exemplos };
    }
    resposta('/api/v1/calculos/regime-regular', 'post', 'application/json', { 'Simulado': { value: ex.regularSimulado } });
    resposta('/api/v1/calculos/regime-regular/observabilidade', 'post', 'application/json', { 'Parcial e simulado': { value: ex.regularParcial }, 'Tratamento não implementado': { value: ex.regularNaoImplementado } });
    if (ex.regularParcialInvalido) resposta('/api/v1/calculos/regime-regular/observabilidade', 'post', 'application/json', { 'Itens com erros de validação': { value: ex.regularParcialInvalido } });
    resposta('/api/v1/calculos/simples-nacional', 'post', 'application/json', { 'Tratamento não implementado': { value: ex.simplesNaoImplementado } });
    resposta('/api/v1/calculos/simples-nacional/nao-assistido', 'post', 'application/json', { 'Calculado': { value: ex.simples }, 'Parcial': { value: ex.simplesParcial } });
    resposta('/api/v1/bases/nfe-nfce', 'post', 'application/json', { 'Base NF-e': { value: ex.baseNfe } });
    resposta('/api/v1/bases/nfse', 'post', 'application/json', { 'Base NFS-e': { value: ex.baseNfse } });
    resposta('/api/v1/catalogos/dados-abertos/ncm', 'get', 'application/json', { 'Consulta local': { value: ex.ncm } });
    resposta('/api/v1/documentos/xml/gerar', 'post', 'application/xml', { 'Grupo NF-e': { value: ex.xmlNfe } });
    resposta('/api/v1/documentos/xml/validar', 'post', 'application/json', { 'XML válido': { value: ex.xmlValido } });
    documento.paths['/api/v1/documentos/xml/gerar'].post.requestBody.content['application/json'].example = ex.regularSimulado;
    documento.paths['/api/v1/documentos/xml/validar'].post.requestBody.content['application/xml'].example = ex.xmlNfe;
    // Alguns BigDecimal do ROC são serializados como texto pelos motores, mas
    // o OpenAPI de origem os declara apenas como number. Limita a correção às
    // propriedades observadas nos exemplos reais; mantém a aceitação numérica.
    function aceitarDecimaisObservados(esquema, valor) {
      if (!esquema || valor === undefined || typeof esquema !== 'object') return;
      if (valor === null) {
        if (Array.isArray(esquema.enum) && !esquema.enum.includes(null)) esquema.enum.push(null);
        if (esquema.$ref) {
          const ref = esquema.$ref;
          delete esquema.$ref;
          esquema.anyOf = [{ $ref: ref }, { type: 'null' }];
        } else if (typeof esquema.type === 'string' && esquema.type !== 'null') {
          esquema.type = [esquema.type, 'null'];
        } else if (Array.isArray(esquema.type) && !esquema.type.includes('null')) {
          esquema.type.push('null');
        }
        return;
      }
      if (esquema.$ref?.startsWith('#/components/schemas/')) {
        aceitarDecimaisObservados(schemas[esquema.$ref.slice('#/components/schemas/'.length)], valor);
      }
      for (const combinador of ['allOf', 'anyOf', 'oneOf']) {
        for (const alternativa of esquema[combinador] || []) aceitarDecimaisObservados(alternativa, valor);
      }
      if (esquema.type === 'number' && typeof valor === 'string' && /^-?\d+(?:\.\d+)?$/.test(valor)) {
        esquema.type = ['number', 'string'];
        esquema.pattern = '^-?\\d+(?:\\.\\d+)?$';
        esquema.description = `${esquema.description || ''} O valor também pode ser representado como texto decimal.`.trim();
      }
      if (Array.isArray(valor) && esquema.items) for (const item of valor) aceitarDecimaisObservados(esquema.items, item);
      if (typeof valor === 'object' && !Array.isArray(valor)) {
        for (const [nome, campo] of Object.entries(valor)) aceitarDecimaisObservados(esquema.properties?.[nome], campo);
      }
    }
    for (const [rota, metodo, media, valor] of [
      ['/api/v1/calculos/regime-regular', 'post', 'application/json', ex.regularSimulado],
      ['/api/v1/calculos/regime-regular/observabilidade', 'post', 'application/json', ex.regularParcial],
      ['/api/v1/calculos/regime-regular/observabilidade', 'post', 'application/json', ex.regularNaoImplementado],
      ['/api/v1/calculos/simples-nacional', 'post', 'application/json', ex.simplesNaoImplementado],
      ['/api/v1/calculos/simples-nacional/nao-assistido', 'post', 'application/json', ex.simples],
      ['/api/v1/calculos/simples-nacional/nao-assistido', 'post', 'application/json', ex.simplesParcial],
      ['/api/v1/bases/nfe-nfce', 'post', 'application/json', ex.baseNfe],
      ['/api/v1/bases/nfse', 'post', 'application/json', ex.baseNfse],
      ['/api/v1/catalogos/dados-abertos/ncm', 'get', 'application/json', ex.ncm]
    ]) aceitarDecimaisObservados(documento.paths[rota][metodo].responses['200'].content[media].schema, valor);
  }
  // Contratos v1 próprios para os dois regimes. O conteúdo fiscal original
  // segue integralmente em resultado; erros HTTP do motor não são envelopados.
  schemas.ApiMetadadosCalculo = { type: 'object', required: ['regime', 'modalidade', 'simulado', 'contemItensNaoCalculados'], properties: {
    id: { type: 'string', description: 'Identificador informado na operação.' }, dataFatoGerador: { type: 'string' },
    regime: { type: 'string', enum: ['REGULAR', 'SIMPLES'] }, modalidade: { type: 'string', enum: ['INTEGRAL', 'OBSERVABILIDADE', 'CLASSICO', 'NAO_ASSISTIDO'] },
    simulado: { type: 'boolean', description: 'Indicado por cálculoSimulado ou estado CALCULO_SIMULADO em algum item.' },
    contemItensNaoCalculados: { type: 'boolean', description: 'Ao menos um item tem estado NAO_CALCULADO, NAO_IMPLEMENTADO, INCONSISTENCIA_ENTRADA ou FALHA_TECNICA.' },
    avisoDadosSimulados: { type: 'string' }, versaoMotor: { type: 'string' }, versaoBase: { type: 'string' }
  } };
  for (const [nome, original] of [['ApiResultadoRegularIntegral', 'Regular_ROCDomain'], ['ApiResultadoRegularObservabilidade', 'Regular_ObservabilidadeROCDomain'], ['ApiResultadoSimples', 'Simples_ObservabilidadeSimplesDomain']]) {
    schemas[nome] = { type: 'object', required: ['metadados', 'resultado'], properties: {
      metadados: { $ref: '#/components/schemas/ApiMetadadosCalculo' }, resultado: { $ref: `#/components/schemas/${original}` }
    } };
  }
  const naoCalculados = new Set(['NAO_CALCULADO', 'NAO_IMPLEMENTADO', 'INCONSISTENCIA_ENTRADA', 'FALHA_TECNICA']);
  for (const [rota, nome, regime, modalidade] of [
    ['/api/v1/calculos/regime-regular', 'ApiResultadoRegularIntegral', 'REGULAR', 'INTEGRAL'],
    ['/api/v1/calculos/regime-regular/observabilidade', 'ApiResultadoRegularObservabilidade', 'REGULAR', 'OBSERVABILIDADE'],
    ['/api/v1/calculos/simples-nacional', 'ApiResultadoSimples', 'SIMPLES', 'CLASSICO'],
    ['/api/v1/calculos/simples-nacional/nao-assistido', 'ApiResultadoSimples', 'SIMPLES', 'NAO_ASSISTIDO']
  ]) {
    const op = documento.paths[rota].post;
    const media = op.responses['200'].content['application/json'];
    media.schema = { $ref: `#/components/schemas/${nome}` };
    op.description = `${(op.description || '').replace(/ O resultado fiscal original está no campo resultado\.$/, '')} O resultado fiscal original está no campo resultado.`;
    const req = op.requestBody.content['application/json'];
    for (const [chave, exemplo] of Object.entries(media.examples || {})) {
      const valor = exemplo.value;
      if (!valor || valor.metadados) continue;
      const entrada = req.examples?.[chave]?.value ?? (req.example ?? req.examples?.['Exemplo API']?.value);
      const itens = valor.objetos || [];
      exemplo.value = { metadados: {
        ...(entrada?.id == null ? {} : { id: entrada.id }),
        ...((entrada?.dhFatoGerador ?? entrada?.dataHoraEmissao ?? entrada?.data) == null ? {} : { dataFatoGerador: entrada.dhFatoGerador ?? entrada.dataHoraEmissao ?? entrada.data }),
        regime, modalidade,
        simulado: itens.some(item => item.estadoItem === 'CALCULO_SIMULADO' || item.calculoSimulado === true),
        contemItensNaoCalculados: itens.some(item => naoCalculados.has(item.estadoItem))
      }, resultado: valor };
    }
  }
  const gerarXml = documento.paths['/api/v1/documentos/xml/gerar'].post;
  gerarXml.description = `${(gerarXml.description || '').replace(/ Envie o campo resultado da resposta do cálculo integral\.$/, '')} Envie o campo resultado da resposta do cálculo integral.`;
  // Replicar ao final para que os atalhos incluam as correções dos esquemas.
  for (const [atalho, recurso] of Object.entries(atalhos)) {
    const origem = documento.paths?.[`/api/v1/catalogos/dados-abertos/${recurso}`]?.get;
    if (!origem) throw new Error(`OpenAPI sem rota de origem para o atalho ${atalho}`);
    const copia = structuredClone(origem);
    copia.operationId = `catalogo_atalho_${atalho.replaceAll('-', '_')}`;
    copia.description = `${copia.description || ''} Atalho para /api/v1/catalogos/dados-abertos/${recurso}.`.trim();
    documento.paths[`/api/v1/catalogos/${atalho}`] = { get: copia };
  }
  // A correlação identifica a chamada HTTP e é independente do id fiscal.
  for (const item of Object.values(documento.paths || {})) for (const [metodo, op] of Object.entries(item)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(metodo)) continue;
    op.parameters ||= [];
    if (!op.parameters.some(p => p.in === 'header' && p.name?.toLowerCase() === 'x-correlation-id')) {
      op.parameters.push({ name: 'X-Correlation-ID', in: 'header', required: false,
        description: 'Identificador da chamada HTTP; até 128 caracteres ASCII (letras, números, ponto, sublinhado, dois-pontos ou hífen). Se ausente ou inválido, a API gera um UUID. Independente do id fiscal.',
        schema: { type: 'string', minLength: 1, maxLength: 128, pattern: '^[A-Za-z0-9._:-]+$' } });
    }
    for (const resposta of Object.values(op.responses || {})) {
      resposta.headers ||= {};
      resposta.headers['X-Correlation-ID'] = { description: 'Identificador da chamada HTTP, gerado ou aceito pela API.', schema: { type: 'string' } };
    }
  }
  return documento;
}

if (require.main === module) {
  const arquivo = path.join(__dirname, '../gateway/web-api/src/main/resources/static/openapi.json');
  fs.writeFileSync(arquivo, JSON.stringify(corrigir(JSON.parse(fs.readFileSync(arquivo, 'utf8'))), null, 2) + '\n');
}
module.exports = corrigir;
