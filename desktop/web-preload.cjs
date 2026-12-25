// 말로 인터넷 창의 쪽에 넣는 것. 사이트의 알림창과 확인창이 말없이 사라지지 않게 그 글을 말로에게 보낸다.
// 쪽에는 다리를 내주지 않는다. 세 함수만 바꾸고, 답은 main.cjs가 정한다.
const { contextBridge, ipcRenderer } = require('electron');
let ours = true; try { void window.top.location.href; } catch { ours = false; } // 다른 회사의 화면(광고)이 띄우는 창은 크롬처럼 막아 둔다
if (ours) contextBridge.executeInMainWorld({ args: [(type, text) => ipcRenderer.sendSync('web-dialog', type, text)], func: (ask) => {
  const put = (k, value) => Object.defineProperty(window, k, { value, writable: true, configurable: true, enumerable: true });
  put('alert', (m = '') => { ask('alert', String(m)); }); put('confirm', (m = '') => ask('confirm', String(m)) === true); put('prompt', (m = '') => { ask('prompt', String(m)); return null; });
} });
