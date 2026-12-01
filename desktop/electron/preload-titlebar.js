'use strict';

// Ponte segura entre a barra de título (titlebar.html) e o processo principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appbar', {
	// 'close' | 'min' | 'max'
	win: (acao) => ipcRenderer.send('win-action', acao),
	// Menu nativo do app (desenha por cima da vista do painel)
	menu: () => ipcRenderer.send('app-menu')
});
