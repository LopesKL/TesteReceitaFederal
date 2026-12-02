const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rtcPreferencias', {
  lerTema: () => ipcRenderer.invoke('rtc:ler-tema'),
  salvarTema: tema => ipcRenderer.invoke('rtc:salvar-tema', tema)
});
