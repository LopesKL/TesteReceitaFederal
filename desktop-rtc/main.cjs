const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const preferencias = require('./preferencias.cjs');

// Os testes usam um perfil isolado para não interferir na sessão do usuário.
if (process.env.RTC_TEST_USER_DATA) {
  const pastaTeste = path.resolve(process.env.RTC_TEST_USER_DATA);
  fs.mkdirSync(pastaTeste, { recursive: true });
  app.setPath('userData', pastaTeste);
}
const recursos = app.isPackaged ? path.join(process.resourcesPath, 'rtc') : path.join(__dirname, 'build', 'rtc');
const processos = [];
let servidor;
let encerrando = false;
let janela;

function encerrar() {
  encerrando = true;
  servidor?.close();
  for (const processo of processos) {
    try { if (processo.exitCode === null) processo.kill(); } catch { /* Já encerrado. */ }
  }
}

function portaLivre() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const porta = s.address().port;
      s.close(erro => erro ? reject(erro) : resolve(porta));
    });
  });
}

function iniciarJava(nome, diretorio, argumentos, variaveis = {}) {
  const java = path.join(recursos, 'java', 'bin', 'java.exe');
  const env = { ...process.env, ...variaveis };
  delete env.JAVA_TOOL_OPTIONS;
  delete env.JDK_JAVA_OPTIONS;
  const processo = spawn(java, argumentos, { cwd: diretorio, env, windowsHide: true, stdio: 'ignore' });
  processo.on('error', () => {
    if (!encerrando) falhar(`Não foi possível iniciar ${nome}. Confira se todos os arquivos do aplicativo foram extraídos.`);
  });
  processo.on('exit', codigo => {
    if (!encerrando) falhar(`${nome} foi encerrado inesperadamente (código ${codigo}). Feche e abra o aplicativo novamente.`);
  });
  processos.push(processo);
  return processo;
}

async function aguardar(url, nome, tempo = 120000) {
  const limite = Date.now() + tempo;
  while (!encerrando && Date.now() < limite) {
    try {
      const resposta = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (resposta.ok) return;
    } catch { /* O serviço ainda está iniciando. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!encerrando) throw new Error(`${nome} não respondeu durante a inicialização.`);
}

function iniciarServidor(api) {
  const frontend = path.join(recursos, 'frontend');
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
  servidor = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/openapi.json' || url.pathname.startsWith('/api/')) {
      const proxy = http.request({ hostname: '127.0.0.1', port: api, path: url.pathname + url.search, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${api}` } }, resposta => {
        res.writeHead(resposta.statusCode, resposta.headers);
        resposta.pipe(res);
      });
      proxy.on('error', () => { if (!res.headersSent) res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"codigo":"API_INDISPONIVEL"}'); });
      req.pipe(proxy);
      return;
    }
    let rota;
    try { rota = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
    const arquivo = path.resolve(frontend, '.' + (rota === '/' ? '/index.html' : rota));
    if (!arquivo.startsWith(frontend + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(arquivo, (erro, conteudo) => {
      if (erro) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': mime[path.extname(arquivo)] || 'application/octet-stream', 'x-content-type-options': 'nosniff' });
      res.end(conteudo);
    });
  });
  return new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', () => resolve(servidor.address().port));
  });
}

function falhar(mensagem) {
  if (encerrando) return;
  encerrar();
  if (process.env.RTC_SMOKE_OUTPUT) {
    fs.writeFileSync(process.env.RTC_SMOKE_OUTPUT, JSON.stringify({ sucesso: false, mensagem }));
    app.exit(1);
    return;
  }
  dialog.showErrorBox('Calculadora RTC', mensagem);
  app.quit();
}

async function iniciar() {
  janela = new BrowserWindow({ width: 1440, height: 900, minWidth: 360, minHeight: 560, title: 'Calculadora RTC', backgroundColor: '#f5f7fb', show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.cjs') } });
  janela.setMenuBarVisibility(false);
  if (!process.env.RTC_SMOKE_OUTPUT) janela.once('ready-to-show', () => janela.show());
  await janela.loadFile(path.join(__dirname, 'iniciando.html'));
  const portas = new Set();
  while (portas.size < 3) portas.add(await portaLivre());
  const [regular, simples, api] = portas;
  const padrao = ['-Dspring.profiles.active=offline', '-jar'];
  const opcoes = porta => [`--server.port=${porta}`, '--server.address=127.0.0.1', '--management.server.port=-1'];
  const versoesOffline = { VERSAO_OFFLINE_URL: 'http://127.0.0.1:1/versao', VERSAO_URL: 'http://127.0.0.1:1/versao' };
  iniciarJava('O motor regular', path.join(recursos, 'regular'), [...padrao, 'motor.jar', ...opcoes(regular)], versoesOffline);
  iniciarJava('O motor do Simples', path.join(recursos, 'simples'), [...padrao, 'motor.jar', ...opcoes(simples)], versoesOffline);
  iniciarJava('A API', path.join(recursos, 'api'), ['-jar', 'api.jar', ...opcoes(api)], { RTC_REGULAR_URL: `http://127.0.0.1:${regular}/api`, RTC_SIMPLES_URL: `http://127.0.0.1:${simples}/api` });
  await Promise.all([
    aguardar(`http://127.0.0.1:${regular}/api/calculadora/dados-abertos/versao`, 'O motor regular'),
    aguardar(`http://127.0.0.1:${simples}/api/versao`, 'O motor do Simples'),
    aguardar(`http://127.0.0.1:${api}/api/v1/health`, 'A API')
  ]);
  if (encerrando) return;
  const porta = await iniciarServidor(api);
  if (encerrando) return;
  const origem = `http://127.0.0.1:${porta}`;
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (evento, destino) => { if (!destino.startsWith(origem + '/')) evento.preventDefault(); });
  await janela.loadURL(origem);
  if (!process.env.RTC_SMOKE_OUTPUT && app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) {
    require('./atualizacoes.cjs').iniciar({ app, dialog, janela, encerrar });
  }
  if (process.env.RTC_SMOKE_OUTPUT) {
    const contrato = await fetch(`${origem}/openapi.json`).then(r => r.json());
    const verificar = async (rota, entrada) => {
      const r = await fetch(origem + rota, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(entrada) });
      if (!r.ok) throw new Error(`Teste ${rota}: HTTP ${r.status}`);
      const corpo = await r.json();
      if (!corpo.metadados || !corpo.resultado) throw new Error(`Resposta inesperada em ${rota}`);
    };
    const exemploRegular = contrato.paths['/api/v1/calculos/regime-regular'].post.requestBody.content['application/json'].example;
    const exemploSimples = contrato.paths['/api/v1/calculos/simples-nacional/nao-assistido'].post.requestBody.content['application/json'].examples['Exemplo API'].value;
    await verificar('/api/v1/calculos/regime-regular', exemploRegular);
    await verificar('/api/v1/calculos/simples-nacional/nao-assistido', exemploSimples);
    fs.writeFileSync(process.env.RTC_SMOKE_OUTPUT, JSON.stringify({ sucesso: true, regular: true, simples: true, frontend: true }));
    app.quit();
  }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  ipcMain.handle('rtc:ler-tema', evento => {
    if (evento.sender !== janela?.webContents) return null;
    return preferencias.lerTema(app.getPath('userData'));
  });
  ipcMain.handle('rtc:salvar-tema', (evento, tema) => {
    if (evento.sender !== janela?.webContents || !['claro', 'escuro'].includes(tema)) return false;
    return preferencias.salvarTema(app.getPath('userData'), tema);
  });
  app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(iniciar).catch(erro => falhar(erro.message));
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', encerrar);
}
