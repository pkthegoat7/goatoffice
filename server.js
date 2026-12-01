'use strict';
// GoatOffice - servidor local (CommonJS, sem dependências). Lê os registros do
// Claude Code em modo somente leitura e envia um resumo seguro por SSE.
//
// Uso como módulo:  const { start } = require('./server');
//                   const { url, port, close } = await start({ port: 0 });
// Uso direto:       node server.js   (porta 4477 ou GOATOFFICE_PORT)

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Scanner } = require('./lib/scanner');

const HOST = '127.0.0.1';
const PORTA_PADRAO = 4477;
const PUBLICO = path.join(__dirname, 'public');
const INTERVALO_MS = 1000;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
};

function cabecalhosSeguranca(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    ...extra,
  };
}

// Host precisa ser 127.0.0.1:porta ou localhost:porta (protege contra DNS rebinding).
function hostValido(req, porta) {
  const ok = new Set([`127.0.0.1:${porta}`, `localhost:${porta}`]);
  const h = String(req.headers.host || '').toLowerCase();
  if (!ok.has(h)) return false;
  const origem = req.headers.origin;
  if (origem && !ok.has(String(origem).toLowerCase().replace(/^https?:\/\//, ''))) return false;
  return true;
}

function servirArquivo(res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  const alvo = path.normalize(path.join(PUBLICO, rel));
  if (!alvo.startsWith(PUBLICO + path.sep)) { res.writeHead(403, cabecalhosSeguranca()); return res.end('Proibido'); }
  fs.readFile(alvo, (err, data) => {
    if (err) { res.writeHead(404, cabecalhosSeguranca({ 'Content-Type': 'text/plain; charset=utf-8' })); return res.end('Não encontrado'); }
    res.writeHead(200, cabecalhosSeguranca({
      'Content-Type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    }));
    res.end(data);
  });
}

// Sobe o servidor. port 0 = porta livre. Não abre navegador nem encerra o processo.
function start({ port = PORTA_PADRAO, projetos } = {}) {
  const raiz = projetos || process.env.GOATOFFICE_PROJECTS || path.join(os.homedir(), '.claude', 'projects');
  const scanner = new Scanner(raiz);
  const clientes = new Set();
  let ultimoJson = '';
  let ultimoEstado = { agora: Date.now(), agentes: [], projetos: [] };
  let porta = port;

  let ocupado = false;
  async function tick() {
    if (ocupado) return; // passada anterior ainda lendo: não empilha
    ocupado = true;
    let agentes;
    try { agentes = await scanner.atualizar(); } catch (e) { console.error('[goatoffice] erro ao ler sessões:', e.message); return; } finally { ocupado = false; }
    const quadro = scanner.projetos;
    ultimoEstado = { agora: Date.now(), agentes, projetos: quadro };
    const json = JSON.stringify([agentes, quadro]);
    if (json !== ultimoJson) {
      ultimoJson = json;
      const msg = `event: estado\ndata: ${JSON.stringify(ultimoEstado)}\n\n`;
      for (const res of clientes) res.write(msg);
    }
  }

  const server = http.createServer((req, res) => {
    if (!hostValido(req, porta)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Host não permitido'); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let url;
    try { url = new URL(req.url, `http://${req.headers.host}`); } catch { res.writeHead(400); return res.end(); }

    if (url.pathname === '/api/ping') {
      res.writeHead(200, cabecalhosSeguranca({ 'Content-Type': 'application/json' }));
      return res.end(JSON.stringify({ app: 'goatoffice', ok: true }));
    }
    if (url.pathname === '/api/estado') {
      res.writeHead(200, cabecalhosSeguranca({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }));
      return res.end(JSON.stringify(ultimoEstado));
    }
    if (url.pathname === '/eventos') {
      res.writeHead(200, cabecalhosSeguranca({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      }));
      res.write('retry: 2000\n\n');
      res.write(`event: estado\ndata: ${JSON.stringify(ultimoEstado)}\n\n`);
      clientes.add(res);
      req.on('close', () => clientes.delete(res));
      return;
    }
    servirArquivo(res, url);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      porta = server.address().port;
      tick().catch(() => {});
      const t1 = setInterval(tick, INTERVALO_MS);
      const t2 = setInterval(() => { for (const res of clientes) res.write(': ping\n\n'); }, 15000);
      t1.unref(); t2.unref();
      const close = () => new Promise((ok) => {
        clearInterval(t1); clearInterval(t2);
        for (const res of clientes) res.end();
        clientes.clear();
        server.close(() => ok());
        if (server.closeAllConnections) server.closeAllConnections();
      });
      resolve({ url: `http://${HOST}:${porta}/`, port: porta, close, raiz });
    });
  });
}

module.exports = { start, hostValido };

if (require.main === module) {
  const port = Number(process.env.GOATOFFICE_PORT) || PORTA_PADRAO;
  start({ port }).then(({ url, raiz }) => {
    console.log(`[goatoffice] Escritório aberto em ${url}  (lendo ${raiz})`);
  }).catch((e) => {
    if (e.code === 'EADDRINUSE') console.error(`[goatoffice] A porta ${port} já está em uso (o GoatOffice já está aberto?).`);
    else console.error('[goatoffice]', e.message);
    process.exit(1);
  });
}
