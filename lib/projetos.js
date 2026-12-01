'use strict';
// Quadro de projetos: soma de tokens (message.usage) e andamento das listas de
// tarefas (TodoWrite / TaskCreate / TaskUpdate) de cada arquivo .jsonl.
//
// Diferente do FileTail (que só lê o fim do arquivo), o Contador lê o arquivo
// INTEIRO desde o começo, aos poucos (maxBytes por passada), e depois só o que
// for acrescentado. Guarda apenas números: nunca o texto das tarefas, prompts,
// respostas ou resultados.

const fs = require('fs');

const MARCAS = ['"usage"', '"TodoWrite"', '"TaskCreate"', '"TaskUpdate"'].map((s) => Buffer.from(s));
const MARCA_RESULTADO = Buffer.from('"tool_result"');
const CAMPOS = [
  ['entrada', 'input_tokens'],
  ['saida', 'output_tokens'],
  ['cacheGravacao', 'cache_creation_input_tokens'],
  ['cacheLeitura', 'cache_read_input_tokens'],
];

function num(v) { return Number.isFinite(v) && v > 0 ? v : 0; }
function tsDe(rec) { const t = Date.parse(rec && rec.timestamp); return Number.isFinite(t) ? t : 0; }
function tokensZerados() { return { entrada: 0, saida: 0, cacheGravacao: 0, cacheLeitura: 0 }; }

class Contador {
  constructor(file) {
    this.file = file;
    this._zerar();
  }

  _zerar() {
    this.offset = 0;
    this.rest = Buffer.alloc(0);
    this.tamanho = 0;
    this.completo = false;
    this.tokens = tokensZerados();
    this.vistos = new Map();    // id da mensagem/pedido -> uso já somado (as linhas repetem o usage)
    this.todo = null;           // última lista do TodoWrite: {total, concluidas, andamento}
    this.tarefas = new Map();   // TaskCreate/TaskUpdate: id -> status
    this.criando = new Map();   // tool_use_id de TaskCreate esperando o resultado
    this.seqTarefa = 0;
    this.fonte = null;          // 'todo' | 'task' (a que foi usada por último)
    this.inicio = 0;
    this.fim = 0;
  }

  // Lê até maxBytes do que ainda não foi lido. Devolve true se mudou algo.
  async atualizar(maxBytes = 8 * 1024 * 1024) {
    let st;
    try { st = await fs.promises.stat(this.file); } catch { return false; }
    if (st.size < this.offset) this._zerar(); // truncado/recriado: recomeça
    this.tamanho = st.size;
    if (st.size === this.offset) { this.completo = true; return false; }
    const len = Math.min(maxBytes, st.size - this.offset);
    const buf = Buffer.alloc(len);
    let fh, lidos = 0;
    try {
      fh = await fs.promises.open(this.file, 'r');
      while (lidos < len) {
        const { bytesRead } = await fh.read(buf, lidos, len - lidos, this.offset + lidos);
        if (bytesRead <= 0) break;
        lidos += bytesRead;
      }
    } catch {
      return false;
    } finally {
      if (fh) try { await fh.close(); } catch { /* ignora */ }
    }
    this.offset += lidos;
    this.completo = this.offset >= st.size;
    this._consumir(lidos === len ? buf : buf.subarray(0, lidos));
    return true;
  }

  _consumir(chunk) {
    const data = this.rest.length ? Buffer.concat([this.rest, chunk]) : chunk;
    let ini = 0;
    for (;;) {
      const nl = data.indexOf(0x0a, ini);
      if (nl === -1) break;
      const linha = data.subarray(ini, nl);
      ini = nl + 1;
      // só gasta JSON.parse nas linhas que podem interessar
      let interessa = MARCAS.some((m) => linha.includes(m));
      if (!interessa && this.criando.size && linha.includes(MARCA_RESULTADO)) interessa = true;
      if (!interessa) continue;
      let rec;
      try { rec = JSON.parse(linha.toString('utf8')); } catch { continue; }
      this.aplicar(rec);
    }
    this.rest = Buffer.from(data.subarray(ini));
  }

  aplicar(rec) {
    if (!rec || typeof rec !== 'object') return;
    const msg = rec.message;
    if (!msg || typeof msg !== 'object') return;
    if (rec.type === 'assistant') {
      if (msg.usage && typeof msg.usage === 'object') this._somarUso(rec, msg);
      if (Array.isArray(msg.content)) for (const b of msg.content) this._ferramenta(b);
    } else if (rec.type === 'user' && Array.isArray(msg.content) && this.criando.size) {
      for (const b of msg.content) {
        if (!b || b.type !== 'tool_result' || !this.criando.has(b.tool_use_id)) continue;
        this.criando.delete(b.tool_use_id);
        if (b.is_error) continue;
        const id = idDaTarefaCriada(rec, b) || String(++this.seqTarefa);
        const n = Number(id);
        if (Number.isFinite(n) && n > this.seqTarefa) this.seqTarefa = n;
        if (!this.tarefas.has(id)) this.tarefas.set(id, 'pending');
        this.fonte = 'task';
      }
    }
  }

  _somarUso(rec, msg) {
    const u = msg.usage;
    const novo = CAMPOS.map(([, k]) => num(u[k]));
    // a mesma resposta aparece em várias linhas (uma por bloco) com o mesmo usage:
    // conta uma vez só por mensagem/pedido (se repetir, fica o último valor)
    const chave = (typeof msg.id === 'string' && msg.id) || (typeof rec.requestId === 'string' && rec.requestId)
      ? `${msg.id || ''}|${rec.requestId || ''}`
      : `uuid:${rec.uuid || Math.random()}`;
    const antigo = this.vistos.get(chave);
    CAMPOS.forEach(([campo], i) => { this.tokens[campo] += novo[i] - (antigo ? antigo[i] : 0); });
    this.vistos.set(chave, novo);
    const ts = tsDe(rec);
    if (ts) {
      if (!this.inicio || ts < this.inicio) this.inicio = ts;
      if (ts > this.fim) this.fim = ts;
    }
  }

  _ferramenta(b) {
    if (!b || b.type !== 'tool_use') return;
    const i = b.input && typeof b.input === 'object' ? b.input : {};
    if (b.name === 'TodoWrite' && Array.isArray(i.todos)) {
      const t = { total: 0, concluidas: 0, andamento: 0 };
      for (const x of i.todos) {
        if (!x || typeof x !== 'object') continue;
        t.total++;
        if (x.status === 'completed') t.concluidas++;
        else if (x.status === 'in_progress') t.andamento++;
      }
      this.todo = t;
      this.fonte = 'todo';
    } else if (b.name === 'TaskCreate') {
      if (typeof b.id === 'string') this.criando.set(b.id, true);
    } else if (b.name === 'TaskUpdate') {
      const id = i.taskId !== undefined ? String(i.taskId) : '';
      if (!id) return;
      if (i.status === 'deleted') this.tarefas.delete(id);
      else if (typeof i.status === 'string') this.tarefas.set(id, i.status);
      else if (!this.tarefas.has(id)) this.tarefas.set(id, 'pending');
      this.fonte = 'task';
    }
  }

  // Andamento atual da lista deste arquivo (só contagens) ou null.
  andamento() {
    if (this.tarefas.size && (this.fonte === 'task' || !this.todo || !this.todo.total)) {
      const t = { total: this.tarefas.size, concluidas: 0, andamento: 0 };
      for (const s of this.tarefas.values()) {
        if (s === 'completed') t.concluidas++;
        else if (s === 'in_progress') t.andamento++;
      }
      return t;
    }
    if (this.todo && this.todo.total) return { ...this.todo };
    return null;
  }
}

// Número da tarefa criada, olhando só campos estruturados ou "#123" do resultado.
function idDaTarefaCriada(rec, bloco) {
  const r = rec.toolUseResult;
  if (r && typeof r === 'object') {
    const t = r.task && typeof r.task === 'object' ? r.task : r;
    if (t.id !== undefined && /^[\w-]{1,40}$/.test(String(t.id))) return String(t.id);
    if (t.taskId !== undefined && /^[\w-]{1,40}$/.test(String(t.taskId))) return String(t.taskId);
  }
  let texto = '';
  if (typeof bloco.content === 'string') texto = bloco.content;
  else if (Array.isArray(bloco.content)) for (const c of bloco.content) if (c && typeof c.text === 'string') { texto = c.text; break; }
  const m = /#(\d{1,9})\b/.exec(texto.slice(0, 200));
  return m ? m[1] : '';
}

// Junta os contadores por projeto. `sessoes` = [{projeto, arquivos:[{file, sub}]}]
function resumirProjetos(sessoes, contadores) {
  const porProjeto = new Map();
  for (const s of sessoes) {
    let p = porProjeto.get(s.projeto);
    if (!p) {
      p = { projeto: s.projeto, sessoes: 0, subagentes: 0, desde: 0, ate: 0, somando: false, tokens: tokensZerados(), tarefas: null };
      porProjeto.set(s.projeto, p);
    }
    p.sessoes++;
    for (const a of s.arquivos) {
      const c = contadores.get(a.file);
      if (!c) { p.somando = true; continue; }
      if (a.sub) p.subagentes++;
      if (!c.completo) p.somando = true;
      for (const k of Object.keys(p.tokens)) p.tokens[k] += c.tokens[k];
      if (c.inicio && (!p.desde || c.inicio < p.desde)) p.desde = c.inicio;
      if (c.fim > p.ate) p.ate = c.fim;
      const and = c.andamento();
      if (and) {
        if (!p.tarefas) p.tarefas = { total: 0, concluidas: 0, andamento: 0, listas: 0 };
        p.tarefas.total += and.total;
        p.tarefas.concluidas += and.concluidas;
        p.tarefas.andamento += and.andamento;
        p.tarefas.listas++;
      }
    }
  }
  const lista = [...porProjeto.values()];
  for (const p of lista) p.tokens.total = p.tokens.entrada + p.tokens.saida + p.tokens.cacheGravacao + p.tokens.cacheLeitura;
  lista.sort((a, b) => a.projeto.localeCompare(b.projeto));
  return lista;
}

module.exports = { Contador, resumirProjetos, idDaTarefaCriada };
