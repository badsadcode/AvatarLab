const { contextBridge: b, ipcRenderer: r } = require('electron');
b.exposeInMainWorld('avatarlab', {
  open: (f, m) => r.invoke('open', f, m), save: (p, n, d, f) => r.invoke('save', p, n, d, f), folder: () => r.invoke('folder'), write: (d, f) => r.invoke('write', d, f),
  get: k => r.invoke('get', k), set: (k, v) => r.invoke('set', k, v), reveal: p => r.send('reveal', p), title: (t, d) => r.send('title', t, d), close: () => r.send('close'),
  onMenu: f => r.on('menu', (_e, c) => f(c)), onClose: f => r.on('closing', (_e, save) => f(save)), startFile: () => r.invoke('startFile'), onFile: f => r.on('file', (_e, x) => f(x)),
});
