'use strict';

// Processo principal: sobe o servidor local (server.js), abre a janela sem moldura
// (barra de título própria em titlebar.html) e mostra o escritório 3D numa
// WebContentsView logo abaixo da barra. A lógica fica em server.js, lib/ e public/,
// que a autoatualização troca sem precisar de instalador novo.

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView, Menu, ipcMain, shell, dialog } = require('electron');
const pkg = require('../package.json');

const NOME = (pkg.build && pkg.build.productName) || pkg.name;
app.setName(NOME); // repetir aqui é inofensivo (o bootstrap já fez)

if (!app.requestSingleInstanceLock()) {
	app.quit();
}

// Cena 3D: sem isto, placas na lista de bloqueio do Chromium deixam a tela preta
app.commandLine.appendSwitch('ignore-gpu-blocklist');

// DevTools desligado no app instalado; religue com APP_DEVTOOLS=1 para depurar.
const DEVTOOLS = !app.isPackaged || process.env.APP_DEVTOOLS === '1';
const ALTURA_BARRA = 36;
const COR_FUNDO = '#16161c';

let janela = null;
let vista = null;
let urlPainel = null;
let servidor = null;

// No app empacotado (e na cópia baixada) o server.js fica ao lado de electron/;
// em desenvolvimento ele fica uma pasta acima de desktop/.
function caminhoServidor() {
	if (!app.isPackaged && process.argv.includes('--stub')) return path.join(__dirname, '..', 'teste', 'stub-server.js');
	const candidatos = [path.join(__dirname, '..', 'server.js'), path.join(__dirname, '..', '..', 'server.js')];
	const achado = candidatos.find((c) => fs.existsSync(c));
	if (!achado) throw new Error('server.js não encontrado');
	return achado;
}

async function iniciarServidor() {
	const { start } = require(caminhoServidor());
	if (typeof start !== 'function') throw new Error('server.js não exporta start()');
	const s = await start({ port: 0 });
	const u = new URL(s.url);
	if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw new Error(`endereço inesperado do servidor: ${s.url}`);
	return s;
}

// Só o próprio servidor local pode ocupar a janela
function mesmaOrigem(url) {
	try {
		return new URL(url).origin === new URL(urlPainel).origin;
	} catch {
		return false;
	}
}

function ajustarVista() {
	if (!janela || !vista) return;
	const [w, h] = janela.getContentSize();
	vista.setBounds({ x: 0, y: ALTURA_BARRA, width: w, height: Math.max(0, h - ALTURA_BARRA) });
}

function criarJanela() {
	janela = new BrowserWindow({
		width: 1200,
		height: 800,
		minWidth: 900,
		minHeight: 560,
		title: NOME,
		backgroundColor: COR_FUNDO,
		frame: false,
		titleBarStyle: 'hidden',
		show: false,
		icon: path.join(__dirname, 'icon.ico'),
		webPreferences: {
			preload: path.join(__dirname, 'preload-titlebar.js'),
			contextIsolation: true,
			nodeIntegration: false,
			devTools: DEVTOOLS
		}
	});
	janela.loadFile(path.join(__dirname, 'titlebar.html'));
	janela.once('ready-to-show', () => janela.show());

	vista = new WebContentsView({
		webPreferences: {
			preload: path.join(__dirname, 'preload-painel.js'),
			contextIsolation: true,
			nodeIntegration: false,
			spellcheck: false,
			devTools: DEVTOOLS
		}
	});
	vista.setBackgroundColor(COR_FUNDO);
	janela.contentView.addChildView(vista);
	ajustarVista();
	vista.webContents.loadURL(urlPainel);

	// Links externos abrem no navegador, não dentro do app
	vista.webContents.setWindowOpenHandler(({ url }) => {
		if (/^https?:/i.test(url) && !mesmaOrigem(url)) shell.openExternal(url);
		return { action: 'deny' };
	});

	// Nenhuma navegação sai do servidor local
	const barrar = (evento) => {
		if (!mesmaOrigem(evento.url)) evento.preventDefault();
	};
	vista.webContents.on('will-navigate', barrar);
	vista.webContents.on('will-redirect', barrar);
	// O escritório não usa câmera, microfone, localização etc.
	vista.webContents.session.setPermissionRequestHandler((_wc, _permissao, responder) => responder(false));

	// Recarrega só se o renderizador realmente cair, no máximo duas vezes
	let recargas = 0;
	vista.webContents.on('render-process-gone', (_e, det) => {
		if (det && det.reason !== 'clean-exit' && recargas++ < 2) setTimeout(() => vista && vista.webContents.reload(), 800);
	});

	janela.on('resize', ajustarVista);
	janela.on('maximize', ajustarVista);
	janela.on('unmaximize', ajustarVista);
	janela.on('closed', () => {
		janela = null;
		vista = null;
	});
}

function mostrarMenu() {
	const itens = [
		{ label: 'Escritório', click: () => vista && vista.webContents.loadURL(urlPainel) },
		{ label: 'Recarregar', click: () => vista && vista.webContents.reload() },
		{ type: 'separator' },
		{ label: `Versão ${pkg.version}${process.env.APP_COMMIT ? ` (${process.env.APP_COMMIT.slice(0, 7)})` : ''}`, enabled: false }
	];
	if (DEVTOOLS) itens.push({ label: 'Ferramentas de desenvolvedor', click: () => vista && vista.webContents.toggleDevTools() });
	Menu.buildFromTemplate(itens).popup({ window: janela });
}

ipcMain.on('win-action', (_e, acao) => {
	if (!janela) return;
	if (acao === 'close') janela.close();
	else if (acao === 'min') janela.minimize();
	else if (acao === 'max') janela.isMaximized() ? janela.unmaximize() : janela.maximize();
});
ipcMain.on('app-menu', () => mostrarMenu());

app.on('second-instance', () => {
	if (!janela) return;
	if (janela.isMinimized()) janela.restore();
	janela.focus();
});

app.whenReady().then(async () => {
	Menu.setApplicationMenu(null);
	try {
		process.env.APP_DADOS = app.getPath('userData'); // pasta gravável (fora do asar)
		servidor = await iniciarServidor();
		urlPainel = servidor.url;
		criarJanela();
	} catch (erro) {
		console.error('[app] erro fatal:', (erro && erro.stack) || erro);
		dialog.showErrorBox(`${NOME}: erro ao iniciar`, String((erro && erro.stack) || erro));
		app.quit();
	}
});

app.on('window-all-closed', () => app.quit());
// Sem esperar: conexões abertas (SSE) segurariam o fechamento
app.on('will-quit', () => {
	if (servidor) Promise.resolve(servidor.close()).catch(() => {});
});
