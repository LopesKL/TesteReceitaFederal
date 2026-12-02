const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { build, Platform } = require('electron-builder');
const { Arch } = require('builder-util');

const desktop = path.resolve(__dirname, '..');
const projeto = path.resolve(desktop, '..');
const url = process.env.RTC_UPDATE_URL;
const publicador = process.env.RTC_PUBLISHER_NAME;
if (!!url !== !!publicador) throw new Error('Defina RTC_UPDATE_URL e RTC_PUBLISHER_NAME juntos.');
if (url) {
  const endereco = new URL(url);
  if (endereco.protocol !== 'https:') throw new Error('RTC_UPDATE_URL deve usar HTTPS.');
}
execFileSync(process.execPath, [path.join(__dirname, 'empacotar.cjs'), '--preparar'], { cwd: desktop, stdio: 'inherit' });
const config = {
  appId: 'br.com.calculadorartc.desktop', productName: 'Calculadora RTC',
  directories: { output: path.join(projeto, 'entrega-windows', 'instalador') },
  files: ['main.cjs', 'preload.cjs', 'preferencias.cjs', 'atualizacoes.cjs', 'iniciando.html', 'package.json', 'node_modules/**/*'],
  extraResources: [
    { from: path.join(desktop, 'build', 'rtc'), to: 'rtc' },
    { from: path.join(projeto, 'calculadora-rtc-regime-regular-main', 'LICENSE'), to: 'licencas/motor-regular.txt' },
    { from: path.join(projeto, 'calculadora-rtc-simples-nacional-main', 'LICENSE'), to: 'licencas/motor-simples.txt' }
  ],
  npmRebuild: false,
  win: { target: ['nsis'], ...(publicador ? { publisherName: publicador } : {}) },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true },
  ...(url ? { publish: [{ provider: 'generic', url }], forceCodeSigning: true } : { publish: null })
};
build({ targets: Platform.WINDOWS.createTarget('nsis', Arch.x64), config, publish: 'never' })
  .then(result => console.log('Artefatos gerados:', result.join(', ')))
  .catch(erro => { console.error(erro); process.exitCode = 1; });
