'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { start } = require('../server');

function get(port, caminho, host) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: caminho, headers: { Host: host || `127.0.0.1:${port}` } }, (res) => {
      let corpo = '';
      res.on('data', (d) => { corpo += d; if (res.headers['content-type']?.startsWith('text/event-stream')) { req.destroy(); resolve({ status: res.statusCode, corpo }); } });
      res.on('end', () => resolve({ status: res.statusCode, corpo, headers: res.headers }));
    });
    req.on('error', (e) => (e.code === 'ECONNRESET' ? null : reject(e)));
    req.end();
  });
}

test('servidor: porta livre, ping, host inválido, arquivos e SSE', async () => {
  const vazio = fs.mkdtempSync(path.join(os.tmpdir(), 'goatoffice-srv-'));
  const s = await start({ port: 0, projetos: vazio });
  try {
    assert.ok(s.port > 0);
    assert.strictEqual(s.url, `http://127.0.0.1:${s.port}/`);
    const ping = await get(s.port, '/api/ping');
    assert.strictEqual(ping.status, 200);
    assert.strictEqual(JSON.parse(ping.corpo).app, 'goatoffice');
    assert.strictEqual((await get(s.port, '/api/ping', 'evil.com')).status, 403);
    assert.strictEqual((await get(s.port, '/api/ping', `localhost:${s.port}`)).status, 200);
    const idx = await get(s.port, '/');
    assert.strictEqual(idx.status, 200);
    assert.match(idx.corpo, /GoatOffice/);
    assert.strictEqual((await get(s.port, '/../server.js')).status !== 200, true);
    const est = JSON.parse((await get(s.port, '/api/estado')).corpo);
    assert.deepStrictEqual(est.agentes, []);
    const sse = await get(s.port, '/eventos');
    assert.match(sse.corpo, /event: estado/);
  } finally {
    await s.close();
  }
});
