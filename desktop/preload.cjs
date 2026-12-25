const { contextBridge, ipcRenderer: ipc } = require('electron');
const call = (name) => (...a) => ipc.invoke(name, ...a);
const info = ipc.sendSync('info');
const api = { ...info, onShortcut: (f) => ipc.on('shortcut', () => f()), onReader: (f) => ipc.on('reader', (_, on) => f(on)), onFront: (f) => ipc.on('front', () => f()), onWebDone: (f) => ipc.on('web-done', () => f()) };
for (const k of ['storeGet', 'storeSet', 'secretGet', 'secretSet', 'http', 'readerOn', 'clipRead', 'clipClear', 'oauthPrepare', 'oauthWait', 'oauthCancel', 'openApp', 'appNames', 'appAlias', 'recent', 'openRecent', 'openSetting', 'hands', 'handsNew', 'handsReset', 'comeUp', 'goBack', 'tell', 'quiet', 'startup', 'quit', 'callKey', 'openUrl', 'webLoad', 'webRun', 'webSaid', 'webAnswer', 'webLoading', 'webDepth', 'notice', 'webBack', 'webShow', 'webHide', 'log', 'micPermission', 'sttStart', 'sttFeed', 'localOk', 'localChat', 'localStop']) api[k] = call(k);
if (info.testing) Object.assign(api, { trace: (k, v) => ipc.send('trace', k, v), testListen: call('testListen'), testRoute: call('testRoute'), onTestRoute: (f) => ipc.on('testRoute', (_, r) => f(r)) });
contextBridge.exposeInMainWorld('malloNative', api);
