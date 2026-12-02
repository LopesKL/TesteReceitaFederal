// Atualizações são habilitadas apenas em compilações de distribuição assinadas.
function iniciar({ app, dialog, janela, encerrar }) {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  let perguntando = false;
  autoUpdater.on('error', erro => console.error('Atualização indisponível:', erro.message));
  autoUpdater.on('update-available', async info => {
    if (perguntando || janela.isDestroyed()) return;
    perguntando = true;
    try {
      const resposta = await dialog.showMessageBox(janela, {
        type: 'info', title: 'Atualização disponível',
        message: `A versão ${info.version} está disponível.`,
        detail: 'Deseja baixar a atualização agora?', buttons: ['Baixar', 'Mais tarde'], defaultId: 0, cancelId: 1
      });
      if (resposta.response === 0) await autoUpdater.downloadUpdate();
    } catch (erro) {
      console.error('Falha ao baixar atualização:', erro.message);
      if (!janela.isDestroyed()) await dialog.showMessageBox(janela, { type: 'error', message: 'Não foi possível baixar a atualização.', detail: 'Tente novamente mais tarde.' });
    } finally { perguntando = false; }
  });
  autoUpdater.on('update-downloaded', async () => {
    if (janela.isDestroyed()) return;
    const resposta = await dialog.showMessageBox(janela, {
      type: 'info', title: 'Atualização pronta', message: 'A atualização foi baixada.',
      detail: 'O aplicativo será fechado para instalar a nova versão. Salve qualquer trabalho antes de continuar.',
      buttons: ['Instalar agora', 'Mais tarde'], defaultId: 1, cancelId: 1
    });
    if (resposta.response === 0) { encerrar(); autoUpdater.quitAndInstall(); }
  });
  const verificar = () => autoUpdater.checkForUpdates().catch(erro => console.error('Falha ao verificar atualização:', erro.message));
  const timerInicial = setTimeout(verificar, 15000);
  const timer = setInterval(verificar, 6 * 60 * 60 * 1000);
  app.once('before-quit', () => { clearTimeout(timerInicial); clearInterval(timer); });
}
module.exports = { iniciar };
