'use strict';

// Servidor de mentira, só para testar a casca em desenvolvimento (npm run start:stub).
// Segue o mesmo contrato do ../../server.js e não entra no instalador.
const http = require('http');

function start({ port = 0 } = {}) {
	const server = http.createServer((_req, res) => {
		res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
		res.end('<!doctype html><meta charset="utf-8"><title>Stub</title><body style="background:#16161c;color:#e6e6ef;font:16px Segoe UI;padding:32px"><h1>GoatOffice (stub)</h1><p>A casca desktop está funcionando.</p>');
	});
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, '127.0.0.1', () => {
			const porta = server.address().port;
			resolve({ url: `http://127.0.0.1:${porta}/`, port: porta, close: () => new Promise((r) => server.close(() => r())) });
		});
	});
}

module.exports = { start };
