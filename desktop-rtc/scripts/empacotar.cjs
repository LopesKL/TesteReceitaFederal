const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { packager } = require('@electron/packager');

const desktop = path.resolve(__dirname, '..');
const projeto = path.resolve(desktop, '..');
const temporario = path.join(desktop, 'build');
const rtc = path.join(temporario, 'rtc');
const destino = path.join(projeto, 'entrega-windows', 'atualizacao-tema');
const origens = {
  java: path.join(projeto, '.tools/jdk/jdk-25.0.5.1+2'),
  regular: path.join(projeto, 'calculadora-rtc-regime-regular-main'),
  simples: path.join(projeto, 'calculadora-rtc-simples-nacional-main'),
  api: path.join(projeto, 'api-rtc'),
  frontend: path.join(projeto, 'React')
};
function copiar(origem, alvo) {
  if (!fs.existsSync(origem)) throw new Error(`Arquivo necessário não encontrado: ${origem}`);
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  fs.cpSync(origem, alvo, { recursive: true, force: true });
}
async function main() {
  fs.mkdirSync(rtc, { recursive: true });
  const ambiente = { ...process.env, VITE_RTC_API_URL: '' };
  execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd run build'], { cwd: origens.frontend, env: ambiente, stdio: 'inherit' });
  for (const pasta of ['bin', 'conf', 'legal', 'lib', 'release', 'NOTICE']) copiar(path.join(origens.java, pasta), path.join(rtc, 'java', pasta));
  copiar(path.join(origens.regular, 'target/api-regime-geral.jar'), path.join(rtc, 'regular/motor.jar'));
  copiar(path.join(origens.regular, 'calculadora/db/calculadora-pro.db'), path.join(rtc, 'regular/calculadora/db/calculadora-pro.db'));
  copiar(path.join(origens.simples, 'target/api-simples-nacional.jar'), path.join(rtc, 'simples/motor.jar'));
  copiar(path.join(origens.simples, 'calculadora/db/calculadora-pro.db'), path.join(rtc, 'simples/calculadora/db/calculadora-pro.db'));
  copiar(path.join(origens.api, 'gateway/web-api/target/web-api-0.1.0-SNAPSHOT.jar'), path.join(rtc, 'api/api.jar'));
  copiar(path.join(origens.frontend, 'dist'), path.join(rtc, 'frontend'));
  if (process.argv.includes('--preparar')) return;
  const saidas = await packager({
    dir: desktop, name: 'Calculadora RTC', executableName: 'Calculadora RTC', platform: 'win32', arch: 'x64',
    electronVersion: require('electron/package.json').version, out: destino, overwrite: true, asar: true,
    ignore: [/^\/build(\/|$)/, /^\/node_modules(\/|$)/, /^\/scripts(\/|$)/], extraResource: rtc,
    appVersion: '1.0.0', appCopyright: 'Calculadora RTC'
  });
  const appDir = saidas[0];
  copiar(path.join(origens.regular, 'LICENSE'), path.join(appDir, 'licencas', 'motor-regular.txt'));
  copiar(path.join(origens.simples, 'LICENSE'), path.join(appDir, 'licencas', 'motor-simples.txt'));
  fs.writeFileSync(path.join(appDir, 'LEIA-ME.txt'), [
    'CALCULADORA RTC — WINDOWS 64 BITS', '',
    'Extraia todos os arquivos para uma pasta e abra "Calculadora RTC.exe".',
    'Mantenha o executável junto à pasta resources e aos demais arquivos.',
    'A primeira abertura pode demorar enquanto os serviços são iniciados.',
    'Não é necessário instalar Java, Node.js ou MySQL.',
    'Ao fechar a janela, o aplicativo encerra os serviços locais iniciados por ele.',
    'Os resultados dependem das versões das bases e motores incluídos; confira avisos e simulações.',
    'O XML gerado não é uma nota fiscal autorizada.',
    'Este aplicativo não salva histórico de cálculos.', '',
    'Licenças: consulte a pasta licencas, os arquivos LICENSE do Electron e resources/rtc/java/legal.'
  ].join('\r\n') + '\r\n');
  console.log(`Aplicativo gerado em: ${saidas[0]}`);
}
main().catch(erro => { console.error(erro); process.exitCode = 1; });
