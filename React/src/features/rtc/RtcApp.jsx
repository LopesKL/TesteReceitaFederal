import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppstoreOutlined, CalculatorOutlined, DatabaseOutlined, FileTextOutlined, SearchOutlined, ApiOutlined, SafetyCertificateOutlined, ArrowRightOutlined, ReloadOutlined, MenuOutlined, CloseOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons';
import { lerJsonExato, escreverJsonExato, NumeroJson, textoValor } from './jsonExato';
import './rtc.css';

const base = (import.meta.env.VITE_RTC_API_URL || '').replace(/\/$/, '');
const nav = [
  ['inicio', 'Visão geral', AppstoreOutlined], ['regular', 'Regime regular', CalculatorOutlined],
  ['simples', 'Simples Nacional', CalculatorOutlined], ['bases', 'Bases de cálculo', DatabaseOutlined],
  ['catalogos', 'Consultas e tabelas', SearchOutlined], ['xml', 'Documentos XML', FileTextOutlined],
  ['diagnostico', 'Diagnóstico', SafetyCertificateOutlined], ['operacoes', 'Todas as operações', ApiOutlined],
];
const telas = {
  regular: { titulo: 'Regime regular', texto: 'Calcule CBS, IBS e Imposto Seletivo com os dados da operação.', filtro: p => p.startsWith('/api/v1/calculos/regime-regular') },
  simples: { titulo: 'Simples Nacional', texto: 'Consulte o cálculo aplicável ao Simples Nacional e seus detalhes por item.', filtro: p => p.startsWith('/api/v1/calculos/simples-nacional') },
  bases: { titulo: 'Bases de cálculo', texto: 'Calcule as bases disponíveis para documentos fiscais e mercadorias.', filtro: p => p.startsWith('/api/v1/bases/') },
  catalogos: { titulo: 'Consultas e tabelas', texto: 'Consulte classificações, alíquotas, localidades e atividades disponíveis.', filtro: p => p.startsWith('/api/v1/catalogos/') || p.startsWith('/api/v1/simples/atividades') || p.startsWith('/api/v1/nfse/') },
  xml: { titulo: 'Documentos XML', texto: 'Gere ou valide os grupos de XML suportados pelo motor.', filtro: p => p.startsWith('/api/v1/documentos/xml/') },
  diagnostico: { titulo: 'Diagnóstico', texto: 'Consulte versões, disponibilidade, capacidades e descrições de erros.', filtro: p => p.startsWith('/api/v1/meta/') || p.startsWith('/api/v1/erros/') || p === '/api/v1/health' },
  operacoes: { titulo: 'Todas as operações', texto: 'Acesse todas as operações publicadas no contrato da API.', filtro: () => true },
};
const prioridade = {
  '/api/v1/calculos/regime-regular/observabilidade': 0, '/api/v1/calculos/regime-regular': 1,
  '/api/v1/calculos/simples-nacional/nao-assistido': 0, '/api/v1/calculos/simples-nacional': 1,
  '/api/v1/bases/nfe-nfce': 0, '/api/v1/bases/nfse': 1,
  '/api/v1/catalogos/cst': 0, '/api/v1/documentos/xml/gerar': 0, '/api/v1/meta/versoes': 0,
};
const titulos = {
  '/api/v1/calculos/regime-regular/observabilidade': 'Cálculo por item', '/api/v1/calculos/regime-regular': 'Cálculo integral',
  '/api/v1/calculos/simples-nacional/nao-assistido': 'Cálculo não assistido', '/api/v1/calculos/simples-nacional': 'Cálculo clássico',
  '/api/v1/bases/nfe-nfce': 'Base NF-e / NFC-e', '/api/v1/bases/nfse': 'Base NFS-e',
  '/api/v1/bases/is-mercadorias': 'Base IS de mercadorias', '/api/v1/bases/cbs-ibs-mercadorias': 'Base CBS / IBS de mercadorias',
  '/api/v1/catalogos/cst': 'Situações tributárias CBS / IBS', '/api/v1/simples/atividades': 'Atividades do Simples',
  '/api/v1/documentos/xml/gerar': 'Gerar XML', '/api/v1/documentos/xml/validar': 'Validar XML',
  '/api/v1/meta/versoes': 'Versões e disponibilidade', '/api/v1/meta/capacidades': 'Capacidades',
};
const campos = { id: 'Identificador', versao: 'Versão da operação', dhFatoGerador: 'Data e hora do fato gerador', dataHoraEmissao: 'Data e hora de emissão', data: 'Data', municipio: 'Código do município', uf: 'UF', tpDoc: 'Tipo de documento', crt: 'CRT', CRT: 'CRT', numero: 'Número', ncm: 'NCM', nbs: 'NBS', quantidade: 'Quantidade', unidade: 'Unidade', cst: 'CST', cClassTrib: 'Classificação tributária', baseCalculo: 'Base de cálculo', cAtivSN: 'Atividade do Simples', anoFatoGerador: 'Ano do fato gerador', tipoDocumento: 'Tipo de documento', natureza: 'Natureza', vProd: 'Valor do produto', vFrete: 'Frete', vSeg: 'Seguro', vOutro: 'Outras despesas', vDesc: 'Desconto', vIS: 'Imposto Seletivo', vPIS: 'PIS', vCOFINS: 'COFINS', vICMS: 'ICMS', vFCP: 'FCP', aliquotasEfetivas: 'Alíquotas efetivas', aliquotasNominais: 'Alíquotas nominais' };
const ordemCampos = ['id', 'versao', 'dhFatoGerador', 'dataHoraEmissao', 'data', 'municipio', 'uf', 'tpDoc', 'CRT', 'crt'];
const ordemItem = ['numero', 'ncm', 'nbs', 'quantidade', 'unidade', 'cst', 'cClassTrib', 'baseCalculo', 'cAtivSN'];
const nomesEstados = { CALCULADO: 'Calculado', CALCULO_SIMULADO: 'Cálculo simulado', INCONSISTENCIA_ENTRADA: 'Dados inconsistentes', NAO_IMPLEMENTADO: 'Ainda não implementado', NAO_CALCULADO: 'Não calculado', FALHA_TECNICA: 'Falha técnica' };
const explicacoes = {
  '/api/v1/calculos/regime-regular/observabilidade': 'Analisa cada item separadamente. Se houver um erro, você ainda poderá conferir os demais.',
  '/api/v1/calculos/regime-regular': 'Calcula a operação inteira. Caso existam erros impeditivos, a operação será rejeitada.',
  '/api/v1/calculos/simples-nacional/nao-assistido': 'Informe as alíquotas efetivas e os dados dos itens para obter o cálculo.',
  '/api/v1/calculos/simples-nacional': 'Modalidade anterior, mantida pelo motor para compatibilidade.'
};

function nomeOperacao(o) { return titulos[o.path] || `${o.summary || o.path.split('/').pop()} — ${o.path.split('/').slice(-2).join('/')}`; }
function extrairOperacoes(doc) {
  return Object.entries(doc?.paths || {}).flatMap(([path, metodos]) => Object.entries(metodos)
    .filter(([method]) => ['get', 'post', 'put', 'delete', 'patch'].includes(method))
    .map(([method, op]) => ({ path, method, ...op })));
}
function exemplos(op) {
  const tipos = op?.requestBody?.content || {};
  const tipo = Object.keys(tipos)[0];
  const media = tipos[tipo];
  if (!media) return [];
  const valores = media.examples ? Object.entries(media.examples).filter(([, x]) => x.value !== undefined).map(([nome, x]) => ({ nome, valor: x.value })) : [];
  if (media.example !== undefined) valores.unshift({ nome: 'Exemplo da API', valor: media.example });
  return valores.sort((a, b) => Number(b.nome === 'Exemplo API' || b.nome === 'Exemplo da API') - Number(a.nome === 'Exemplo API' || a.nome === 'Exemplo da API'));
}
function exemploTexto(valor) { return typeof valor === 'string' ? valor : JSON.stringify(valor ?? {}, null, 2); }
function formatarResposta(texto, tipo) {
  if (!tipo?.includes('json')) return texto;
  try { return escreverJsonExato(lerJsonExato(texto)); } catch { return texto; }
}
function valorDoCampo(original, texto, numerico) {
  if (numerico || original instanceof NumeroJson) return texto === '' ? null : /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(texto) ? new NumeroJson(texto) : texto;
  return texto;
}

function Marca() { return <div className="rtc-brand"><span className="brand-symbol">R<span>•</span></span><span><strong>RTC</strong><small>Calculadora tributária</small></span></div>; }
function Status({ estado }) {
  const dados = estado.dados;
  const ok = dados?.regular?.disponivel && dados?.simples?.disponivel;
  return <div className={`connection ${ok ? 'connected' : ''}`}><span className="status-dot" />{estado.carregando ? 'Verificando conexão' : ok ? 'Motores disponíveis' : dados ? 'Conexão parcial' : 'API indisponível'}</div>;
}
function Inicio({ navegar, estado, recarregar }) {
  const acessos = [
    ['regular', 'Regime regular', 'Calcule a operação ou examine o resultado de cada item.', CalculatorOutlined],
    ['simples', 'Simples Nacional', 'Consulte o cálculo não assistido e os estados por item.', CalculatorOutlined],
    ['catalogos', 'Consultas e tabelas', 'Encontre classificações, alíquotas, atividades e mais.', SearchOutlined],
    ['xml', 'Documentos XML', 'Gere ou valide grupos de documentos suportados.', FileTextOutlined],
  ];
  return <>
    <div className="page-heading"><div><span className="section-kicker">Área de trabalho</span><h1>Calculadora tributária</h1><p>Um lugar para consultar e simular as regras da Reforma Tributária do Consumo.</p></div><button className="button button-light" onClick={recarregar}><ReloadOutlined /> Atualizar conexão</button></div>
    <section className="intro-panel"><div><span className="intro-chip"><span className="status-dot" /> Consulta e simulação</span><h2>Calcule e consulte<br />os tributos da sua operação.</h2><p>Escolha o regime e informe os dados. A calculadora usa os motores da Receita Federal para apresentar os resultados.</p><button className="button button-white" onClick={() => navegar('regular')}>Iniciar cálculo <ArrowRightOutlined /></button></div><div className="intro-art" aria-hidden="true"><span className="art-circle circle-one"/><span className="art-circle circle-two"/><span className="art-box"><i>Base de cálculo</i><b>IBS <em>+</em> CBS</b><small>Reforma Tributária do Consumo</small></span></div></section>
    <div className="section-head"><div><h2>Acesso rápido</h2><p>Escolha por onde começar.</p></div></div>
    <div className="quick-grid">{acessos.map(([id, titulo, texto, Icon]) => <button className="quick-card" key={id} onClick={() => navegar(id)}><span className="quick-icon"><Icon /></span><span><strong>{titulo}</strong><small>{texto}</small></span><ArrowRightOutlined className="quick-arrow" /></button>)}</div>
    <section className="about-calculator" aria-labelledby="sobre-calculadora">
      <div><h2 id="sobre-calculadora">O que você pode fazer aqui</h2><p>Calcule tributos no regime regular ou no Simples Nacional, consulte tabelas e atividades, e confira os valores, avisos e a memória de cálculo disponíveis em cada resultado.</p><p>Também é possível calcular bases de NF-e, NFC-e e NFS-e, além de gerar e validar os grupos de XML suportados.</p></div>
      <div className="about-boundary"><SafetyCertificateOutlined aria-hidden="true" /><div><strong>Os cálculos são locais</strong><p>Nesta instalação, os cálculos usam os motores no seu computador. O sistema não envia os dados da operação ou notas à Receita, nem autoriza notas fiscais. O XML gerado precisa ser usado em um emissor para a emissão da nota.</p></div></div>
      <p className="about-limit">A calculadora não faz a apuração oficial nem calcula a alíquota efetiva do Simples a partir do RBT12. Confira sempre os avisos: alguns resultados podem ser simulados ou conter itens não calculados.</p>
    </section>
    <div className="bottom-row"><div><strong>Antes de começar</strong><p>Um cálculo pode conter itens não calculados ou valores simulados. Confira os avisos e estados de cada item no resultado.</p></div><div className="health-box"><span>Conexão com os motores</span><Status estado={estado}/><button onClick={() => navegar('diagnostico')}>Ver diagnóstico <ArrowRightOutlined /></button></div></div>
  </>;
}

function CamposGuiados({ texto, alterar, mostrarExtras }) {
  const tiposNumericos = useRef(new Set());
  let dados;
  try { dados = lerJsonExato(texto); } catch { return null; }
  if (!dados || Array.isArray(dados) || typeof dados !== 'object') return null;
  const presentes = ordemCampos.filter(k => Object.hasOwn(dados, k));
  const itens = Array.isArray(dados.itens) ? dados.itens : [];
  if (!presentes.length && !itens.length && !mostrarExtras) return null;
  function atualizar(chave, valor, indice) {
    const copia = lerJsonExato(texto);
    const alvo = indice === undefined ? copia : copia.itens[indice];
    if (alvo[chave] instanceof NumeroJson) tiposNumericos.current.add(`${indice ?? 'operacao'}:${chave}`);
    alvo[chave] = valorDoCampo(alvo[chave], valor, tiposNumericos.current.has(`${indice ?? 'operacao'}:${chave}`));
    alterar(escreverJsonExato(copia));
  }
  function adicionarItem() {
    const copia = lerJsonExato(texto);
    const ultimo = copia.itens.at(-1);
    const item = ultimo && typeof ultimo === 'object' ? lerJsonExato(escreverJsonExato(ultimo)) : {};
    const numeros = copia.itens.map(x => Number(textoValor(x?.numero))).filter(Number.isSafeInteger);
    item.numero = new NumeroJson(String((numeros.length ? Math.max(...numeros) : 0) + 1));
    copia.itens.push(item);
    alterar(escreverJsonExato(copia));
  }
  function removerItem(indice) {
    const copia = lerJsonExato(texto);
    copia.itens.splice(indice, 1);
    alterar(escreverJsonExato(copia));
  }
  function alterarExtra(caminho, valor) {
    const copia = lerJsonExato(texto);
    const alvo = caminho.slice(0, -1).reduce((obj, chave) => obj[chave], copia);
    const chave = caminho.at(-1);
    const id = caminho.join('.');
    if (alvo[chave] instanceof NumeroJson) tiposNumericos.current.add(id);
    alvo[chave] = typeof alvo[chave] === 'boolean' ? valor : valorDoCampo(alvo[chave], valor, tiposNumericos.current.has(id));
    alterar(escreverJsonExato(copia));
  }
  function extras(objeto, caminho = [], nivel = 0) {
    if (!objeto || typeof objeto !== 'object' || objeto instanceof NumeroJson || nivel > 7) return null;
    const entradas = Object.entries(objeto).filter(([k]) => caminho.length === 0 ? !ordemCampos.includes(k) && k !== 'itens' : caminho.length === 2 && caminho[0] === 'itens' ? !ordemItem.includes(k) : true);
    const simples = entradas.filter(([, v]) => v === null || typeof v !== 'object' || v instanceof NumeroJson);
    const grupos = entradas.filter(([, v]) => v !== null && typeof v === 'object' && !(v instanceof NumeroJson));
    return <><div className="form-grid">{simples.map(([k, valor]) => <label className="field" key={k}><span>{campos[k] || k}</span>{typeof valor === 'boolean' ? <select value={String(valor)} onChange={e => alterarExtra([...caminho, k], e.target.value === 'true')}><option value="true">Sim</option><option value="false">Não</option></select> : <input value={textoValor(valor)} onChange={e => alterarExtra([...caminho, k], e.target.value)} />}</label>)}</div>{grupos.map(([k, grupo]) => <details className="extra-group" key={k}><summary>{campos[k] || k}</summary>{extras(grupo, [...caminho, k], nivel + 1)}</details>)}</>;
  }
  function campo(chave, valor, indice) {
    if (valor !== null && typeof valor === 'object' && !(valor instanceof NumeroJson)) return null;
    return <label className="field" key={chave}><span>{campos[chave] || chave}</span><input value={textoValor(valor)} onChange={e => atualizar(chave, e.target.value, indice)} /></label>;
  }
  return <div className="guided"><div className="form-heading"><div><h3>Dados da operação</h3><p>Edite os campos principais. Os demais dados estão no corpo completo abaixo.</p></div></div><div className="form-grid">{presentes.map(k => campo(k, dados[k]))}</div>{mostrarExtras && extras(dados)}{itens.map((item, i) => item && typeof item === 'object' && <div className="item-form" key={i}><div className="item-title"><h4>Item {textoValor(item.numero) || i + 1}</h4><button type="button" onClick={() => removerItem(i)}>Remover item</button></div><div className="form-grid">{ordemItem.filter(k => Object.hasOwn(item, k)).map(k => campo(k, item[k], i))}</div><details className="extra-group"><summary>Outros dados do item</summary>{extras(item, ['itens', i])}</details></div>)}{Array.isArray(dados.itens) && <><button className="button button-light add-item" type="button" onClick={adicionarItem}>+ Adicionar item</button><p className="form-hint">O novo item copia os dados do último item; revise todos os campos.</p></>}</div>;
}

function Resultado({ resposta, carregando, usarXml }) {
  const [busca, setBusca] = useState('');
  if (carregando) return <div className="empty-result"><span className="spinner"/><strong>Consultando a API</strong><p>Aguarde o processamento da operação.</p></div>;
  if (!resposta) return <div className="empty-result"><span className="empty-icon"><FileTextOutlined /></span><strong>O resultado aparecerá aqui</strong><p>Preencha os dados e execute a operação para consultar o retorno.</p></div>;
  let dados;
  try { dados = lerJsonExato(resposta.texto); } catch { /* XML e texto permanecem intactos */ }
  const meta = dados?.metadados;
  const objetos = dados?.resultado?.objetos;
  const listaCatalogo = Array.isArray(dados) ? dados.filter(x => x && typeof x === 'object' && ('codigo' in x || 'descricao' in x || 'nome' in x)) : [];
  const listaFiltrada = listaCatalogo.filter(x => `${textoValor(x.codigo)} ${textoValor(x.descricao ?? x.nome)}`.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR')));
  const total = dados?.resultado?.total;
  const totalRegular = total?.tribCalc;
  const totais = [
    ['Base CBS / IBS', totalRegular?.IBSCBSTot?.vBCIBSCBS ?? total?.vBC],
    ['CBS', totalRegular?.IBSCBSTot?.gCBS?.vCBS ?? total?.vCBSSNtot],
    ['IBS', totalRegular?.IBSCBSTot?.gIBS?.vIBS ?? total?.vIBSSNtot],
    ['Imposto Seletivo', totalRegular?.ISTot?.vIS ?? total?.totalIs],
    ['Total de tributos', total?.totalTributos],
  ].filter(([, valor]) => valor !== undefined && valor !== null);
  return <div className="result-content"><div className="result-top"><span className={`http-status ${resposta.ok ? 'ok' : 'error'}`}>{resposta.ok ? 'Consulta concluída' : 'Não foi possível concluir'}</span><span>HTTP {resposta.status}</span></div>
    {resposta.erro && <div className="notice notice-error">{resposta.erro}</div>}
    {!resposta.ok && !resposta.erro && <div className="notice notice-error">{dados?.detail || dados?.mensagem || dados?.message || 'Confira os dados informados e tente novamente. Os detalhes estão na resposta completa.'}</div>}
    {meta && <div className="result-meta"><span>{meta.regime === 'REGULAR' ? 'Regime regular' : 'Simples Nacional'}</span><span>{meta.modalidade}</span>{meta.simulado && <span className="badge warning">Contém simulação</span>}{meta.contemItensNaoCalculados && <span className="badge warning">Há itens não calculados</span>}</div>}
    {meta?.avisoDadosSimulados && <div className="notice">Aviso de dados simulados: {meta.avisoDadosSimulados}</div>}
    {listaCatalogo.length > 0 && <div className="catalog-list"><h3>Resultados da consulta</h3><label className="field"><span>Filtrar resultados carregados</span><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Código ou descrição" /></label><p>{listaFiltrada.length} de {listaCatalogo.length} resultados</p>{listaFiltrada.slice(0, 100).map((item, i) => <div key={i}><strong>{textoValor(item.codigo)}</strong><span>{textoValor(item.descricao ?? item.nome)}</span></div>)}{listaFiltrada.length > 100 && <p>Mostrando os primeiros 100. Refine o filtro para ver os demais.</p>}</div>}
    {totais.length > 0 && <div className="totais"><h3>Totais retornados</h3><p>Os totais podem incluir apenas itens calculados.</p><div>{totais.map(([nome, valor]) => <div key={nome}><span>{nome}</span><strong>{textoValor(valor)}</strong></div>)}</div></div>}
    {Array.isArray(objetos) && <div className="item-results"><h3>Resultado por item</h3>{objetos.map((item, i) => <div className="item-result" key={i}><div><strong>Item {textoValor(item.nObj ?? item.numero ?? item.item ?? i + 1)}</strong><span className={`badge ${item.estadoItem === 'CALCULADO' || (item.calculoSimulado === false && !item.estadoItem) ? 'success' : 'warning'}`}>{nomesEstados[item.estadoItem] || (item.calculoSimulado ? 'Cálculo simulado' : item.estadoItem || 'Resultado')}</span></div>{item.erros?.map((erro, j) => <p key={j}><strong>{erro.code || erro.codigo}</strong> {erro.detail || erro.mensagem || erro.title}</p>)}</div>)}</div>}
    {usarXml && resposta.ok && dados?.resultado && <button className="button button-light" type="button" onClick={() => usarXml(escreverJsonExato(dados.resultado))}>Usar este resultado para gerar XML <ArrowRightOutlined /></button>}
    <div className="raw-heading"><strong>Resposta completa</strong><button onClick={() => navigator.clipboard?.writeText(resposta.texto)}>Copiar</button></div><pre className="response-code">{formatarResposta(resposta.texto, resposta.tipo)}</pre></div>;
}

function Trabalho({ tela, operacoes, documento, solicitar, resposta, carregando, limparResposta, xmlInicial, usarXml }) {
  const config = telas[tela];
  const lista = useMemo(() => operacoes.filter(o => config.filtro(o.path)).sort((a, b) => (prioridade[a.path] ?? 99) - (prioridade[b.path] ?? 99) || a.path.localeCompare(b.path)), [operacoes, config]);
  const primeira = lista[0];
  const amostraInicial = exemplos(primeira)[0];
  const tipoInicial = Object.keys(primeira?.requestBody?.content || {})[0];
  const [chave, setChave] = useState('');
  const [parametros, setParametros] = useState({});
  const [corpo, setCorpo] = useState(() => tela === 'xml' && xmlInicial ? xmlInicial : amostraInicial ? exemploTexto(amostraInicial.valor) : tipoInicial?.includes('json') ? '{}' : '');
  const [exemplo, setExemplo] = useState(() => tela === 'xml' && xmlInicial ? '' : amostraInicial?.nome || '');
  const op = lista.find(o => `${o.method} ${o.path}` === chave) || lista[0];
  const amostras = exemplos(op);
  const tipo = Object.keys(op?.requestBody?.content || {})[0];
  function alterarCorpo(valor) { setCorpo(valor); limparResposta(); }
  function trocarOperacao(valor) {
    const selecionada = lista.find(o => `${o.method} ${o.path}` === valor);
    const amostra = exemplos(selecionada)[0];
    const media = Object.keys(selecionada?.requestBody?.content || {})[0];
    setChave(valor); setParametros({}); setExemplo(amostra?.nome || '');
    setCorpo(amostra ? exemploTexto(amostra.valor) : media?.includes('json') ? '{}' : '');
    limparResposta();
  }
  const params = (op?.parameters || []).filter(p => p.in === 'path' || p.in === 'query');
  function executar(e) {
    e.preventDefault();
    let caminho = op.path;
    const query = new URLSearchParams();
    for (const p of params) {
      const valor = parametros[`${p.in}:${p.name}`] ?? '';
      if (p.required && !valor.trim()) return;
      if (!valor.trim()) continue;
      if (p.in === 'path') caminho = caminho.replace(`{${p.name}}`, encodeURIComponent(valor));
      else query.set(p.name, valor);
    }
    solicitar({ caminho: caminho + (query.size ? `?${query}` : ''), metodo: op.method.toUpperCase(), tipo, corpo: tipo ? corpo : undefined });
  }
  return <><div className="page-heading"><div><span className="section-kicker">Área de trabalho</span><h1>{config.titulo}</h1><p>{config.texto}</p></div></div>
    {tela === 'xml' && <div className="notice">O XML gerado é um grupo fiscal, não uma nota autorizada. Para gerar, use o campo <strong>resultado</strong> do cálculo integral.</div>}
    {tela === 'simples' && <div className="notice">Informe as alíquotas efetivas aplicáveis. A calculadora não deriva essas alíquotas do RBT12.</div>}
    {!documento ? <div className="notice notice-error">Não foi possível carregar o contrato da API. Verifique a conexão e atualize a página.</div> : !op ? <div className="notice">Nenhuma operação disponível nesta seção.</div> : <div className="workspace"><form className="work-panel" onSubmit={executar}><div className="panel-heading"><div><span className="panel-number">1</span><div><h2>Preparar consulta</h2><p>Escolha a operação e informe os dados.</p></div></div></div>
      <label className="field operation-select"><span>Operação</span><select value={`${op.method} ${op.path}`} onChange={e => trocarOperacao(e.target.value)}>{lista.map(o => <option key={`${o.method} ${o.path}`} value={`${o.method} ${o.path}`}>{nomeOperacao(o)}</option>)}</select></label>
      {explicacoes[op.path] && <p className="operation-help">{explicacoes[op.path]}</p>}
      <details className="technical-path"><summary>Detalhes da operação</summary><div className="endpoint-line"><span>{op.method.toUpperCase()}</span><code>{op.path}</code></div></details>
      {params.length > 0 && <div className="parameter-group"><h3>Parâmetros</h3><div className="form-grid">{params.map(p => <label className="field" key={`${p.in}:${p.name}`}><span>{p.name}{p.required ? ' *' : ''}</span><input required={p.required} placeholder={p.schema?.example === undefined ? (p.in === 'path' ? 'Obrigatório' : 'Opcional') : String(p.schema.example)} value={parametros[`${p.in}:${p.name}`] || ''} onChange={e => { setParametros({ ...parametros, [`${p.in}:${p.name}`]: e.target.value }); limparResposta(); }}/></label>)}</div></div>}
      {tipo && <><div className="example-line"><div><strong>Dados da requisição</strong><small>{tipo}</small></div>{amostras.length > 0 && <label>Exemplo <select value={exemplo} onChange={e => { setExemplo(e.target.value); alterarCorpo(exemploTexto(amostras.find(a => a.nome === e.target.value)?.valor)); }}><option value="" disabled>Selecione</option>{amostras.map(a => <option key={a.nome}>{a.nome}</option>)}</select></label>}</div>
        {tipo.includes('json') && <CamposGuiados key={`${op.path}-${exemplo}`} texto={corpo} alterar={alterarCorpo} mostrarExtras={op.path.startsWith('/api/v1/bases/') || op.path.startsWith('/api/v1/calculos/')}/>}
        <details className="advanced-input" open={!tipo.includes('json') || !(op.path.startsWith('/api/v1/bases/') || op.path.startsWith('/api/v1/calculos/')) || !amostras.length}><summary>Editar dados completos ({tipo.includes('json') ? 'JSON' : 'XML'})</summary><label className="field code-field"><span>Dados completos</span><textarea spellCheck="false" value={corpo} onChange={e => alterarCorpo(e.target.value)} rows={14} /></label><p className="form-hint">Os dados são enviados como informados. Valores decimais não são recalculados no navegador.</p></details></>}
      <button className="button button-primary execute" type="submit" disabled={carregando}>{carregando ? 'Consultando…' : op.method === 'get' ? 'Consultar' : op.path.endsWith('/gerar') ? 'Gerar XML' : op.path.endsWith('/validar') ? 'Validar XML' : op.path.startsWith('/api/v1/calculos/') || op.path.startsWith('/api/v1/bases/') ? 'Calcular' : 'Executar operação'} <ArrowRightOutlined /></button>
    </form><section className="result-panel"><div className="panel-heading"><div><span className="panel-number">2</span><div><h2>Resultado</h2><p>Confira os dados e avisos retornados.</p></div></div></div><Resultado resposta={resposta} carregando={carregando} usarXml={op.path === '/api/v1/calculos/regime-regular' ? usarXml : null}/></section></div>}
  </>;
}

export default function RtcApp() {
  const [tema, setTema] = useState(() => { try { return localStorage.getItem('rtc-tema') === 'escuro' ? 'escuro' : 'claro'; } catch { return 'claro'; } });
  const [pagina, setPagina] = useState('inicio');
  const [menuAberto, setMenuAberto] = useState(false);
  const [documento, setDocumento] = useState(null);
  const [estado, setEstado] = useState({ carregando: true });
  const [resposta, setResposta] = useState(null);
  const [xmlInicial, setXmlInicial] = useState('');
  const [carregando, setCarregando] = useState(false);
  const sequencia = useRef(0);
  const operacoes = useMemo(() => extrairOperacoes(documento), [documento]);
  const atualizar = useCallback(async () => {
    const [doc, versoes] = await Promise.allSettled([
      fetch(`${base}/openapi.json`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch(`${base}/api/v1/meta/versoes`).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
    ]);
    setDocumento(doc.status === 'fulfilled' ? doc.value : null);
    setEstado({ carregando: false, dados: versoes.status === 'fulfilled' ? versoes.value : null });
  }, []);
  useEffect(() => { Promise.resolve().then(atualizar); }, [atualizar]);
  useEffect(() => { window.rtcPreferencias?.lerTema().then(valor => { if (valor === 'claro' || valor === 'escuro') setTema(valor); }).catch(() => {}); }, []);
  function alternarTema() {
    const proximo = tema === 'escuro' ? 'claro' : 'escuro';
    setTema(proximo);
    try { localStorage.setItem('rtc-tema', proximo); } catch { /* A preferência só valerá durante a sessão. */ }
    window.rtcPreferencias?.salvarTema(proximo).catch(() => {});
  }
  function limparResposta() { sequencia.current++; setResposta(null); setCarregando(false); }
  function navegar(id) { limparResposta(); setPagina(id); setMenuAberto(false); window.scrollTo(0, 0); }
  async function solicitar({ caminho, metodo, tipo, corpo }) {
    const atual = ++sequencia.current;
    setCarregando(true); setResposta(null);
    try {
      const r = await fetch(base + caminho, { method: metodo, headers: tipo ? { 'Content-Type': tipo } : {}, body: corpo });
      const texto = await r.text();
      if (atual === sequencia.current) setResposta({ status: r.status, ok: r.ok, tipo: r.headers.get('content-type'), texto });
    } catch { if (atual === sequencia.current) setResposta({ status: '—', ok: false, texto: '', erro: 'Não foi possível conectar à API. Verifique se ela está em execução e tente novamente.' }); }
    finally { if (atual === sequencia.current) setCarregando(false); }
  }
  return <div className="rtc-shell" data-theme={tema}><aside className={`sidebar ${menuAberto ? 'sidebar-open' : ''}`}><Marca/><div className="sidebar-label">Menu principal</div><nav aria-label="Navegação principal">{nav.map(([id, nome, Icon]) => <button key={id} className={pagina === id ? 'active' : ''} onClick={() => navegar(id)}><Icon /><span>{nome}</span>{pagina === id && <span className="active-mark"/>}</button>)}</nav><div className="sidebar-bottom"><div className="sidebar-note"><span>i</span><p>Consulta e simulação tributária.<br/>Confira os avisos do resultado.</p></div><Status estado={estado}/></div></aside>
    {menuAberto && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMenuAberto(false)}/>}
    <div className="rtc-main"><header className="topbar"><button className="mobile-menu" onClick={() => setMenuAberto(!menuAberto)} aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}>{menuAberto ? <CloseOutlined/> : <MenuOutlined/>}</button><div className="breadcrumbs">Calculadora RTC <span>/</span> <strong>{nav.find(n => n[0] === pagina)?.[1]}</strong></div><div className="topbar-right"><Status estado={estado}/><button className="theme-toggle" onClick={alternarTema} aria-pressed={tema === 'escuro'} aria-label={tema === 'escuro' ? 'Ativar modo claro' : 'Ativar modo escuro'}>{tema === 'escuro' ? <SunOutlined/> : <MoonOutlined/>}<span>{tema === 'escuro' ? 'Modo claro' : 'Modo escuro'}</span></button></div></header><main className="page-content">{pagina === 'inicio' ? <Inicio navegar={navegar} estado={estado} recarregar={() => { setEstado(s => ({ ...s, carregando: true })); atualizar(); }}/> : <Trabalho key={`${pagina}-${Boolean(documento)}`} tela={pagina} operacoes={operacoes} documento={documento} solicitar={solicitar} resposta={resposta} carregando={carregando} limparResposta={limparResposta} xmlInicial={xmlInicial} usarXml={valor => { setXmlInicial(valor); navegar('xml'); }}/>}<footer>Calculadora RTC <span>•</span> Consulta e simulação</footer></main></div></div>;
}
