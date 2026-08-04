const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  settings: {
    load: () => ipcRenderer.invoke('settings:load'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
  },
  vertex: {
    testAuth: () => ipcRenderer.invoke('vertex:testAuth'),
    generate: (params) => ipcRenderer.invoke('vertex:generate', params),
    edit: (params) => ipcRenderer.invoke('vertex:edit', params),
  },
});
