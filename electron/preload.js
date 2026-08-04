const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  vertex: {
    generate: (params) => ipcRenderer.invoke('vertex:generate', params),
    edit: (params) => ipcRenderer.invoke('vertex:edit', params),
  },
});
