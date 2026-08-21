const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  vertex: {
    rewritePrompt: (prompt) => ipcRenderer.invoke('vertex:rewritePrompt', { prompt }),
    rewriteConceptPrompt: (prompt) => ipcRenderer.invoke('vertex:rewriteConceptPrompt', { prompt }),
    generate: (params) => ipcRenderer.invoke('vertex:generate', params),
    edit: (params) => ipcRenderer.invoke('vertex:edit', params),
  },
  file: {
    exportPng: (payload) => ipcRenderer.invoke('file:exportPng', payload),
  },
  image: {
    saveLast: (dataUrl) => ipcRenderer.invoke('image:saveLast', { dataUrl }),
    loadLast: () => ipcRenderer.invoke('image:loadLast'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:load'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
  },
});
