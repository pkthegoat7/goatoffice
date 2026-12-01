'use strict';
// Quadro de projetos: soma de tokens e contagem de tarefas (dados sintéticos).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Contador, resumirProjetos } = require('../lib/projetos');
const { Scanner } = require('../lib/scanner');

const T0 = Date.parse('2026-01-01T10:00:00Z');
const iso = (ms) => new Date(T0 + ms).toISOString();
function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'goatoffice-proj-')); }
const linhas = (recs) => recs.map((r) => JSON.stringify(r)).join('\n') + '\n';

// uma resposta com 2 blocos = 2 linhas com o MESMO usage (como o Claude Code grava)
const resposta = (id, req, u, ms, conteudo = [{ type: 'text', text: 'SEGREDO-RESPOSTA' }]) => conteudo.map((c) => ({
  type: 'assistant', timestamp: iso(ms), requestId: req, cwd: 'X:\\dev\\meuprojeto',
  message: { id, role: 'assistant', content: [c], usage: { input_tokens: u[0], output_tokens: u[1], cache_creation_input_tokens: u[2], cache_read_input_tokens: u[3] } },
}));
const ferramenta = (id, name, input) => ({ type: 'tool_use', id, name, input });
const resultado = (toolId, texto, ms, extra = {}) => ({
  type: 'user', timestamp: iso(ms), ...extra,
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolId, content: texto }] },
});

test('tokens: soma o arquivo inteiro e desduplica linhas repetidas da mesma resposta', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 's.jsonl');
  const recs = [
    ...resposta('msg_1', 'req_1', [10, 5, 100, 1000], 0, [{ type: 'thinking', thinking: 'S' }, { type: 'text', text: 'S' }]),
    { type: 'user', timestamp: iso(1000), message: { role: 'user', content: 'SEGREDO-PROMPT' } },
    ...resposta('msg_2', 'req_2', [3, 7, 0, 2000], 2000),
  ];
  // muito texto antes, para garantir que lê desde o começo mesmo em arquivo grande
  const enchimento = linhas(Array.from({ length: 300 }, (_, i) => ({ type: 'user', i, pad: 'x'.repeat(200) })));
  fs.writeFileSync(f, enchimento + linhas(recs));
  const c = new Contador(f);
  await c.atualizar(4096); // lê aos poucos
  assert.strictEqual(c.completo, false);
  while (!c.completo) await c.atualizar(4096);
  assert.deepStrictEqual(c.tokens, { entrada: 13, saida: 12, cacheGravacao: 100, cacheLeitura: 3000 });
  assert.strictEqual(c.inicio, T0);
  assert.strictEqual(c.fim, T0 + 2000);

  // acrescenta: linha parcial + repetição de msg_2 com valor final maior (fica o último)
  const extra = JSON.stringify(resposta('msg_2', 'req_2', [3, 9, 0, 2000], 2500)[0]);
  fs.appendFileSync(f, extra.slice(0, 30));
  await c.atualizar();
  assert.deepStrictEqual(c.tokens, { entrada: 13, saida: 12, cacheGravacao: 100, cacheLeitura: 3000 });
  fs.appendFileSync(f, extra.slice(30) + '\n' + linhas(resposta('msg_3', 'req_3', [1, 1, 1, 1], 3000)));
  await c.atualizar();
  assert.deepStrictEqual(c.tokens, { entrada: 14, saida: 15, cacheGravacao: 101, cacheLeitura: 3001 });
  assert.strictEqual(c.completo, true);

  // arquivo recriado menor: recomeça do zero
  fs.writeFileSync(f, linhas(resposta('msg_9', 'req_9', [2, 2, 2, 2], 0)));
  await c.atualizar();
  assert.deepStrictEqual(c.tokens, { entrada: 2, saida: 2, cacheGravacao: 2, cacheLeitura: 2 });
});

test('tarefas: TodoWrite usa a última lista; só guarda contagens', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 't.jsonl');
  const todos = (sts) => sts.map((s, i) => ({ content: `SEGREDO-TAREFA-${i}`, activeForm: 'SEGREDO', status: s }));
  fs.writeFileSync(f, linhas([
    ...resposta('m1', 'r1', [1, 1, 0, 0], 0, [ferramenta('tu1', 'TodoWrite', { todos: todos(['pending', 'pending', 'pending']) })]),
    ...resposta('m2', 'r2', [1, 1, 0, 0], 1000, [ferramenta('tu2', 'TodoWrite', { todos: todos(['completed', 'in_progress', 'pending', 'pending']) })]),
  ]));
  const c = new Contador(f);
  await c.atualizar();
  assert.deepStrictEqual(c.andamento(), { total: 4, concluidas: 1, andamento: 1 });
  assert.ok(!JSON.stringify(c.andamento()).includes('SEGREDO'));
  const semLista = new Contador(path.join(dir, 'nao-existe.jsonl'));
  await semLista.atualizar();
  assert.strictEqual(semLista.andamento(), null);
});

test('tarefas: TaskCreate/TaskUpdate contam criadas, concluídas e apagadas', async () => {
  const dir = tmpDir();
  const f = path.join(dir, 'k.jsonl');
  fs.writeFileSync(f, linhas([
    ...resposta('m1', 'r1', [1, 1, 0, 0], 0, [ferramenta('c1', 'TaskCreate', { subject: 'SEGREDO-1', description: 'SEGREDO' })]),
    resultado('c1', 'Task #1 created successfully: SEGREDO-1', 100),
    ...resposta('m2', 'r2', [1, 1, 0, 0], 200, [ferramenta('c2', 'TaskCreate', { subject: 'SEGREDO-2' })]),
    resultado('c2', 'ok', 300, { toolUseResult: { task: { id: '2', subject: 'SEGREDO-2' } } }),
    ...resposta('m3', 'r3', [1, 1, 0, 0], 400, [ferramenta('c3', 'TaskCreate', { subject: 'SEGREDO-3' })]),
    resultado('c3', 'Task #3 created successfully', 500),
    ...resposta('m4', 'r4', [1, 1, 0, 0], 600, [ferramenta('c4', 'TaskCreate', { subject: 'falhou' })]),
    { type: 'user', timestamp: iso(650), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c4', is_error: true, content: 'erro' }] } },
    ...resposta('m5', 'r5', [1, 1, 0, 0], 700, [ferramenta('u1', 'TaskUpdate', { taskId: '1', status: 'completed' })]),
    ...resposta('m6', 'r6', [1, 1, 0, 0], 800, [ferramenta('u2', 'TaskUpdate', { taskId: '2', status: 'in_progress' })]),
    ...resposta('m7', 'r7', [1, 1, 0, 0], 900, [ferramenta('u3', 'TaskUpdate', { taskId: '3', status: 'deleted' })]),
  ]));
  const c = new Contador(f);
  await c.atualizar();
  assert.deepStrictEqual(c.andamento(), { total: 2, concluidas: 1, andamento: 1 });
});

test('resumirProjetos junta sessões e subagentes do mesmo projeto', async () => {
  const dir = tmpDir();
  const a = path.join(dir, 'a.jsonl'), b = path.join(dir, 'b.jsonl'), c = path.join(dir, 'c.jsonl');
  fs.writeFileSync(a, linhas(resposta('m1', 'r1', [1, 2, 3, 4], 0, [ferramenta('t', 'TodoWrite', { todos: [{ status: 'completed' }, { status: 'pending' }] })])));
  fs.writeFileSync(b, linhas(resposta('m2', 'r2', [10, 20, 30, 40], 5000)));
  fs.writeFileSync(c, linhas(resposta('m3', 'r3', [100, 0, 0, 0], 1000)));
  const cont = new Map();
  for (const f of [a, b, c]) { const x = new Contador(f); await x.atualizar(); cont.set(f, x); }
  const r = resumirProjetos([
    { projeto: 'alfa', arquivos: [{ file: a, sub: false }, { file: b, sub: true }] },
    { projeto: 'beta', arquivos: [{ file: c, sub: false }] },
  ], cont);
  assert.strictEqual(r.length, 2);
  assert.deepStrictEqual(r[0].tokens, { entrada: 11, saida: 22, cacheGravacao: 33, cacheLeitura: 44, total: 110 });
  assert.strictEqual(r[0].subagentes, 1);
  assert.strictEqual(r[0].desde, T0);
  assert.strictEqual(r[0].ate, T0 + 5000);
  assert.deepStrictEqual(r[0].tarefas, { total: 2, concluidas: 1, andamento: 0, listas: 1 });
  assert.strictEqual(r[1].tarefas, null);
  assert.strictEqual(r[1].tokens.total, 100);
});

test('Scanner: quadro de projetos inclui subagentes já encerrados e não vaza texto', async () => {
  const raiz = tmpDir();
  const pdir = path.join(raiz, 'X--dev-meuprojeto');
  const sessao = 'aaaaaaaa-1111-2222-3333-444444444444';
  const sub = path.join(pdir, sessao, 'subagents');
  fs.mkdirSync(sub, { recursive: true });
  const agora = Date.now();
  const recente = (ms) => new Date(agora - 60000 + ms).toISOString();
  const fix = (recs) => recs.map((r) => ({ ...r, timestamp: recente(0) }));
  fs.writeFileSync(path.join(pdir, `${sessao}.jsonl`), linhas(fix([
    ...resposta('p1', 'rp1', [5, 5, 5, 5], 0, [ferramenta('td', 'TodoWrite', { todos: [{ content: 'SEGREDO-TAREFA', status: 'in_progress' }] })]),
  ])));
  fs.writeFileSync(path.join(sub, 'agent-abc.jsonl'), linhas(fix(resposta('s1', 'rs1', [1, 1, 1, 1], 0))));
  fs.writeFileSync(path.join(sub, 'agent-abc.meta.json'), JSON.stringify({ agentType: 'Explore', finished: true }));
  // subagente antigo (já saiu do escritório) também entra na soma
  const velho = path.join(sub, 'agent-old.jsonl');
  fs.writeFileSync(velho, linhas(resposta('s2', 'rs2', [2, 2, 2, 2], 0)));
  const antigo = (agora - 3 * 3600 * 1000) / 1000;
  fs.utimesSync(velho, antigo, antigo);
  const sc = new Scanner(raiz);
  await sc.atualizar();
  const p = sc.projetos.find((x) => x.projeto === 'meuprojeto');
  assert.ok(p, 'projeto aparece');
  assert.strictEqual(p.sessoes, 1);
  assert.strictEqual(p.subagentes, 2);
  assert.deepStrictEqual(p.tokens, { entrada: 8, saida: 8, cacheGravacao: 8, cacheLeitura: 8, total: 32 });
  assert.deepStrictEqual(p.tarefas, { total: 1, concluidas: 0, andamento: 1, listas: 1 });
  assert.ok(!JSON.stringify(sc.projetos).includes('SEGREDO'));
});
