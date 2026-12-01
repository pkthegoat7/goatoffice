'use strict';

// O painel é uma página web comum servida pelo servidor local (src/servidor.js) e
// conversa com o backend por fetch('/api/...'). Este preload existe para o caso de
// o painel precisar de algo que só o Electron faz (abrir pasta, diálogo de arquivo):
// exponha aqui funções pequenas e específicas, nunca o ipcRenderer inteiro.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('appdesktop', {
	ehDesktop: true
});
