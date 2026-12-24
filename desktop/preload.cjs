const { contextBridge, ipcRenderer: ipc } = require('electron');
const call = (name) => (...a) => ipc.invoke(name, ...a);
const info = ipc.sendSync('info');
const api = { ...info, onShortcut: (f) => ipc.on('shortcut', () => f()) };
for (const k of ['storeGet', 'storeSet', 'secretGet', 'secretSet', 'http', 'clipRead', 'clipClear', 'oauthPrepare', 'oauthWait', 'oauthCancel', 'openApp', 'openUrl', 'webLoad', 'webRun', 'webLoading', 'webBack', 'webShow', 'webHide', 'log', 'micPermission', 'sttStart', 'sttFeed', 'localOk', 'localChat', 'localStop']) api[k] = call(k);
if (info.testing) Object.assign(api, { trace: (k, v) => ipc.send('trace', k, v), testListen: call('testListen'), testRoute: call('testRoute'), onTestRoute: (f) => ipc.on('testRoute', (_, r) => f(r)) });
contextBridge.exposeInMainWorld('malloNative', api);
