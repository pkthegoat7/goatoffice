'use strict';
// Testes com dados sintéticos (nenhum dado real de conversa).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { FileTail, aplicarRegistro, visaoPublica, novoAgente, rotuloSeguro, categoriaDaFerramenta, nomeFerramenta } = require('../lib/parser');
const { Scanner } = require('../lib/scanner');

const T0 = Date.parse('2026-01-01T10:00:00Z');
const iso = (ms) => new Date(T0 + ms).toISOString();

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'goatoffice-')); }

const usoFerramenta = (id, name, input, ms) => ({
  type: 'assistant', timestamp: iso(ms), cwd: 'X:\\dev\\meuprojeto',
  message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }], stop_reason: 'tool_use' },
});
const resultado = (id, ms) => ({
  type: 'user', timestamp: iso(ms),
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'SEGREDO-RESULTADO' }] },
});
const prompt = (ms) => ({ type: 'user', timestamp: iso(ms), message: { role: 'user', content: 'SEGREDO-PROMPT' } });
const pensando = (ms) => ({ type: 'assistant', timestamp: iso(ms), message: { content: [{ type: 'thinking', thinking: 'SEGREDO' }], stop_reason: null } });
const fimTexto = (ms) => ({ type: 'assistant', timestamp: iso(ms), message: { content: [{ type: 'text', text: 'SEGREDO-RESPOSTA' }], stop_reason: 'end_turn' } });

test('FileTail lê incrementalmente e tolera linha parcial', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 's.jsonl');
  fs.writeFileSync(f, JSON.stringify({ a: 1 }) + '\n' + '{"b":');
  const t = new FileTail(f);
  assert.deepStrictEqual(await t.readNew(), [{ a: 1 }]);
  assert.deepStrictEqual(await t.readNew(), []);
  fs.appendFileSync(f, '2}\n{"c":"ação"}\n');
  assert.deepStrictEqual(await t.readNew(), [{ b: 2 }, { c: 'ação' }]);
  fs.appendFileSync(f, 'lixo-nao-json\n{"d":4}\n');
  assert.deepStrictEqual(await t.readNew(), [{ d: 4 }]);
});

test('FileTail começa pelo fim em arquivo grande e recomeça se truncado', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 'g.jsonl');
  const linhas = [];
  for (let i = 0; i < 200; i++) linhas.push(JSON.stringify({ i, pad: 'x'.repeat(50) }));
  fs.writeFileSync(f, linhas.join('\n') + '\n');
  const t = new FileTail(f, { initialTailBytes: 500 });
  const lidos = await t.readNew();
  assert.ok(lidos.length > 0 && lidos.length < 200);
  assert.strictEqual(lidos[lidos.length - 1].i, 199);
  fs.writeFileSync(f, '{"novo":true}\n');
  assert.deepStrictEqual(await t.readNew(), [{ novo: true }]);
});

test('rótulos seguros nunca vazam comando, prompt ou conteúdo', () => {
  assert.strictEqual(rotuloSeguro('Read', { file_path: 'C:\\a\\b\\arquivo.js' }), 'arquivo.js');
  assert.strictEqual(rotuloSeguro('Edit', { file_path: '/x/y/z.css', old_string: 'S', new_string: 'S' }), 'z.css');
  assert.strictEqual(rotuloSeguro('Bash', { command: 'rm -rf / --senha=123', description: 'algo' }), '');
  assert.strictEqual(rotuloSeguro('PowerShell', { command: 'Get-Secret' }), '');
  assert.strictEqual(rotuloSeguro('WebSearch', { query: 'segredo' }), '');
  assert.strictEqual(rotuloSeguro('WebFetch', { url: 'https://exemplo.com/caminho?token=abc' }), 'exemplo.com');
  assert.strictEqual(rotuloSeguro('Grep', { pattern: 'senha', path: 'F:\\dev\\proj' }), 'proj');
  assert.strictEqual(rotuloSeguro('Agent', { subagent_type: 'goat-motor:executor', prompt: 'SEGREDO' }), 'goat-motor:executor');
  assert.ok(rotuloSeguro('Read', { file_path: '/a/' + 'n'.repeat(100) }).length <= 40);
  assert.strictEqual(rotuloSeguro('Read', { file_path: '/a/<script>x.js' }), 'scriptx.js');
  assert.strictEqual(rotuloSeguro('Read', null), '');
});

test('categorias e nomes de ferramenta', () => {
  assert.strictEqual(categoriaDaFerramenta('Read'), 'ler');
  assert.strictEqual(categoriaDaFerramenta('Grep'), 'ler');
  assert.strictEqual(categoriaDaFerramenta('Bash'), 'terminal');
  assert.strictEqual(categoriaDaFerramenta('Write'), 'editar');
  assert.strictEqual(categoriaDaFerramenta('WebFetch'), 'web');
  assert.strictEqual(categoriaDaFerramenta('mcp__claude-in-chrome__navigate'), 'web');
  assert.strictEqual(categoriaDaFerramenta('Agent'), 'reuniao');
  assert.strictEqual(categoriaDaFerramenta('Qualquer'), 'outro');
  assert.strictEqual(nomeFerramenta('mcp__servidor__fazer_algo'), 'fazer_algo');
});

test('ciclo de estados do agente principal', () => {
  const a = novoAgente({ id: 's1', principal: true });
  aplicarRegistro(a, prompt(0));
  let v = visaoPublica(a, T0 + 1000);
  assert.strictEqual(v.estado, 'pensando');

  aplicarRegistro(a, usoFerramenta('t1', 'Read', { file_path: 'C:/p/app.js' }, 2000));
  v = visaoPublica(a, T0 + 3000);
  assert.strictEqual(v.estado, 'trabalhando');
  assert.strictEqual(v.categoria, 'ler');
  assert.strictEqual(v.ferramenta, 'Read');
  assert.strictEqual(v.rotulo, 'app.js');
  assert.strictEqual(v.projeto, 'meuprojeto');

  aplicarRegistro(a, resultado('t1', 4000));
  assert.strictEqual(visaoPublica(a, T0 + 5000).estado, 'pensando');

  aplicarRegistro(a, pensando(6000));
  aplicarRegistro(a, fimTexto(7000));
  v = visaoPublica(a, T0 + 8000);
  assert.strictEqual(v.estado, 'descansando');

  // inativo há muito tempo: sai do escritório
  assert.strictEqual(visaoPublica(a, T0 + 60 * 60 * 1000), null);

  // nada sensível no objeto público
  const json = JSON.stringify(visaoPublica(a, T0 + 8000));
  assert.ok(!json.includes('SEGREDO'));
});

test('ferramentas em paralelo: continua trabalhando até o último resultado', () => {
  const a = novoAgente({ id: 's2', principal: true });
  aplicarRegistro(a, usoFerramenta('a', 'Bash', { command: 'segredo' }, 0));
  aplicarRegistro(a, usoFerramenta('b', 'Grep', { pattern: 'x' }, 10));
  aplicarRegistro(a, resultado('b', 20));
  const v = visaoPublica(a, T0 + 30);
  assert.strictEqual(v.estado, 'trabalhando');
  assert.strictEqual(v.categoria, 'terminal');
  assert.strictEqual(v.rotulo, '');
});

test('pensando parado demais vira descansando; system turn_duration encerra turno', () => {
  const a = novoAgente({ id: 's3', principal: true });
  aplicarRegistro(a, prompt(0));
  assert.strictEqual(visaoPublica(a, T0 + 5 * 60 * 1000).estado, 'descansando');
  const b = novoAgente({ id: 's4', principal: true });
  aplicarRegistro(b, usoFerramenta('x', 'Edit', { file_path: 'a.txt' }, 0));
  aplicarRegistro(b, { type: 'system', subtype: 'turn_duration', timestamp: iso(100) });
  assert.strictEqual(visaoPublica(b, T0 + 200).estado, 'descansando');
});

test('subagente termina, aparece saindo e depois some', () => {
  const a = novoAgente({ id: 'ag1', pai: 's1', tipo: 'goat-motor:executor', principal: false });
  aplicarRegistro(a, usoFerramenta('t', 'Write', { file_path: '/p/novo.md', content: 'SEGREDO' }, 0));
  assert.strictEqual(visaoPublica(a, T0 + 100).categoria, 'editar');
  aplicarRegistro(a, resultado('t', 200));
  aplicarRegistro(a, fimTexto(300));
  const v = visaoPublica(a, T0 + 1000);
  assert.strictEqual(v.estado, 'saindo');
  assert.strictEqual(v.tipo, 'goat-motor:executor');
  assert.strictEqual(visaoPublica(a, T0 + 60 * 1000), null);
});

test('registros estranhos não quebram o parser', () => {
  const a = novoAgente({ id: 'z', principal: true });
  for (const r of [null, 1, 'x', {}, { type: 'assistant' }, { type: 'user', message: {} }, { type: 'assistant', message: { content: [null, 3, { type: 'tool_use' }] } }, { type: 'api-request-blob', message: { content: [{ type: 'tool_use', id: 'q', name: 'Bash' }] } }]) {
    aplicarRegistro(a, r);
  }
  assert.strictEqual(a.pendentes.size, 0);
});

test('Scanner encontra sessão principal e subagente (estrutura sintética)', async () => {
  const raiz = tmpDir();
  const agora = Date.now();
  const proj = path.join(raiz, 'X--dev-demo');
  const sess = '11111111-2222-3333-4444-555555555555';
  fs.mkdirSync(path.join(proj, sess, 'subagents'), { recursive: true });
  const isoAgora = new Date(agora - 1000).toISOString();
  fs.writeFileSync(path.join(proj, sess + '.jsonl'),
    JSON.stringify({ type: 'assistant', timestamp: isoAgora, cwd: 'X:\\dev\\demo', message: { content: [{ type: 'tool_use', id: 'u1', name: 'Agent', input: { subagent_type: 'goat-motor:rapido', prompt: 'SEGREDO' } }] } }) + '\n');
  fs.writeFileSync(path.join(proj, sess, 'subagents', 'agent-abc123.jsonl'),
    JSON.stringify({ type: 'assistant', timestamp: isoAgora, message: { content: [{ type: 'tool_use', id: 'u2', name: 'Bash', input: { command: 'SEGREDO' } }] } }) + '\n');
  fs.writeFileSync(path.join(proj, sess, 'subagents', 'agent-abc123.meta.json'), JSON.stringify({ agentType: 'goat-motor:rapido', description: 'SEGREDO' }));
  // sessão antiga: deve ser ignorada
  const velho = path.join(proj, '99999999-2222-3333-4444-555555555555.jsonl');
  fs.writeFileSync(velho, '{}\n');
  const t = (agora - 3 * 60 * 60 * 1000) / 1000;
  fs.utimesSync(velho, t, t);

  const sc = new Scanner(raiz);
  const lista = await sc.atualizar();
  assert.strictEqual(lista.length, 2);
  const [p, s] = lista;
  assert.strictEqual(p.principal, true);
  assert.strictEqual(p.categoria, 'reuniao');
  assert.strictEqual(p.projeto, 'demo');
  assert.strictEqual(s.tipo, 'goat-motor:rapido');
  assert.strictEqual(s.pai, sess);
  assert.strictEqual(s.projeto, 'demo');
  assert.strictEqual(s.categoria, 'terminal');
  assert.ok(!JSON.stringify(lista).includes('SEGREDO'));

  // meta marca finished -> sai
  fs.writeFileSync(path.join(proj, sess, 'subagents', 'agent-abc123.meta.json'), JSON.stringify({ agentType: 'goat-motor:rapido', finished: true }));
  const l2 = await sc.atualizar();
  assert.strictEqual(l2.find((x) => x.id === 'abc123').estado, 'saindo');
});

test('FileTail pula registros pesados que não são de agente (api-request etc.)', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 'p.jsonl');
  fs.writeFileSync(f, [
    JSON.stringify({ type: 'api-request-blob', message: { content: [{ type: 'tool_use', id: 'x', name: 'Bash' }] } }),
    JSON.stringify({ type: 'assistant', n: 1 }),
    JSON.stringify({ parentUuid: null, type: 'user', n: 2 }),
    JSON.stringify({ type: 'file-history-snapshot', n: 3 }),
  ].join('\n') + '\n');
  const t = new FileTail(f);
  assert.deepStrictEqual((await t.readNew()).map((r) => r.n), [1, 2]);
});

test('Scanner: passada normal é barata e acha subagente novo em sessão quente', async () => {
  const raiz = tmpDir();
  const proj = path.join(raiz, 'X--dev-q');
  const sess = 'aaaaaaaa-2222-3333-4444-555555555555';
  fs.mkdirSync(path.join(proj, sess, 'subagents'), { recursive: true });
  const ts = new Date(Date.now() - 500).toISOString();
  fs.writeFileSync(path.join(proj, sess + '.jsonl'), JSON.stringify({ parentUuid: null, type: 'user', timestamp: ts, message: { content: 'x' } }) + '\n');
  const sc = new Scanner(raiz, { varreduraMs: 60000 });
  assert.strictEqual((await sc.atualizar()).length, 1);
  fs.writeFileSync(path.join(proj, sess, 'subagents', 'agent-zz1.jsonl'), JSON.stringify({ parentUuid: null, type: 'assistant', timestamp: ts, message: { content: [{ type: 'tool_use', id: 'k', name: 'Read', input: { file_path: '/a/b.txt' } }] } }) + '\n');
  fs.writeFileSync(path.join(proj, sess, 'subagents', 'agent-zz1.meta.json'), JSON.stringify({ agentType: 'goat-motor:executor' }));
  const l = await sc.atualizar(); // sem varredura completa
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l[1].rotulo, 'b.txt');
});
