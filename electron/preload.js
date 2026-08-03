const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  settings: {
    load: () => ipcRenderer.invoke('settings:load'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
    pickKeyFile: () => ipcRenderer.invoke('settings:pickKeyFile'),
  },
  vertex: {
    testAuth: () => ipcRenderer.invoke('vertex:testAuth'),
    generate: (params) => ipcRenderer.invoke('vertex:generate', params),
    edit: (params) => ipcRenderer.invoke('vertex:edit', params),
  },
  file: {
    exportPng: (payload) => ipcRenderer.invoke('file:exportPng', payload),
    importImage: () => ipcRenderer.invoke('file:importImage'),
  },
  project: {
    save: (payload) => ipcRenderer.invoke('project:save', payload),
    open: () => ipcRenderer.invoke('project:open'),
  },
});
