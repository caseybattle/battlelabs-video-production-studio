const { contextBridge, ipcRenderer, webUtils } = require('electron');

// Absolute disk path or file:// URL -> mf://fs/... URL served by the main process.
const toUrl = (p) => {
  let s = String(p).replace(/^file:\/\/\/?/i, '').replace(/\\/g, '/');
  try { s = decodeURI(s); } catch {}
  return 'mf://fs/' + s.split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
};

contextBridge.exposeInMainWorld('foundryDesktop', {
  onScene: (cb) => ipcRenderer.on('scene', (_e, json, base) => cb(json, base)),
  initialScene: () => ipcRenderer.invoke('initial-scene'),
  autosave: (json) => ipcRenderer.invoke('autosave', json),
  scenePath: () => ipcRenderer.invoke('scene-path'),
  saveFile: (name, bytes) => ipcRenderer.invoke('save-file', name, bytes),
  renderJob: () => ipcRenderer.invoke('render-job'),
  progress: (f, msg) => ipcRenderer.invoke('render-progress', f, msg),
  writeFrame: (n, bytes) => ipcRenderer.invoke('write-frame', n, bytes),
  writeOut: (name, bytes) => ipcRenderer.invoke('write-out', name, bytes),
  writeBundle: (name, files) => ipcRenderer.invoke('write-bundle', name, files),
  writeItem: (i, bytes, info) => ipcRenderer.invoke('write-item', i, bytes, info),
  jobDone: (res) => ipcRenderer.invoke('job-done', res),
  filePath: (file) => webUtils.getPathForFile(file) || '',
  toUrl,
});
