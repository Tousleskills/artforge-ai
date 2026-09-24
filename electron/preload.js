const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  vertex: {
    rewritePrompt: (prompt) => ipcRenderer.invoke('vertex:rewritePrompt', { prompt }),
    rewriteConceptPrompt: (prompt) => ipcRenderer.invoke('vertex:rewriteConceptPrompt', { prompt }),
    rewriteEditPrompt: (prompt) => ipcRenderer.invoke('vertex:rewriteEditPrompt', { prompt }),
    generate: (params) => ipcRenderer.invoke('vertex:generate', params),
    edit: (params) => ipcRenderer.invoke('vertex:edit', params),
  },
  file: {
    exportPng: (payload) => ipcRenderer.invoke('file:exportPng', payload),
  },
  image: {
    saveLast: (slot, dataUrl) => ipcRenderer.invoke('image:saveLast', { slot, dataUrl }),
    loadLast: (slot) => ipcRenderer.invoke('image:loadLast', { slot }),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:load'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
  },
});
