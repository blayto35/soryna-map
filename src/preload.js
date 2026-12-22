// Pont sécurisé entre l'interface et le processus principal.
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
const on = (ch) => (fn) => {
  const h = (_e, payload) => fn(payload);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('soryna', {
  info: () => invoke('app:info'),
  getSettings: () => invoke('settings:get'),
  setSettings: (patch) => invoke('settings:set', patch),

  listScenarios: () => invoke('scenarios:list'),
  saveScenario: (sc) => invoke('scenarios:save', sc),
  deleteScenario: (id) => invoke('scenarios:delete', id),
  exportScenarios: (list) => invoke('scenarios:export', list),
  importScenarios: () => invoke('scenarios:import'),

  copyImage: (rect) => invoke('image:copy', rect),
  saveImage: (args) => invoke('image:save', args),
  pickFolder: () => invoke('image:pick-folder'),
  saveImageTo: (args) => invoke('image:save-to', args),
  openFolder: (p) => invoke('folder:open', p),

  setFullscreen: (on) => invoke('window:fullscreen', on),
  onFullscreen: on('fullscreen'),
  openDataFolder: () => invoke('data:open-folder'),
});
