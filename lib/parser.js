'use strict';
// Interpreta os registros .jsonl do Claude Code e mantém um estado resumido
// por agente. Só guarda o mínimo seguro: tipo, projeto, estado, nome da
// ferramenta e um rótulo curto (ex.: nome-base de arquivo). Nunca guarda
// prompts, respostas, comandos ou resultados.

const fs = require('fs');
const path = require('path');

const MAX_ROTULO = 40;
const PREFIXO_IGNORAR = Buffer.from('{"type":"');

// ---------- leitura incremental ----------

class FileTail {
  constructor(file, { initialTailBytes = 1024 * 1024 } = {}) {
    this.file = file;
    this.offset = null; // null = ainda não leu nada
    this.rest = Buffer.alloc(0);
    this.initialTailBytes = initialTailBytes;
    this.size = 0;
    this.mtimeMs = 0;
  }

  // Lê o que foi acrescentado desde a última leitura. Devolve objetos JSON.
  // Linha parcial (sem \n no fim) fica guardada para a próxima chamada.
  // Assíncrono: não trava o processo (no app desktop o servidor roda junto da janela).
  async readNew() {
    let st;
    try { st = await fs.promises.stat(this.file); } catch { return []; }
    this.mtimeMs = st.mtimeMs;
    if (this.offset !== null && st.size === this.offset) return []; // nada novo
    let skipFirstLine = false;
    if (this.offset === null) {
      if (st.size > this.initialTailBytes) {
        this.offset = st.size - this.initialTailBytes;
        skipFirstLine = true; // começa no meio de uma linha
      } else {
        this.offset = 0;
      }
    } else if (st.size < this.offset) {
      // arquivo truncado/recriado: recomeça
      this.offset = 0;
      this.rest = Buffer.alloc(0);
    }
    this.size = st.size;
    if (st.size === this.offset) return [];

    const len = st.size - this.offset;
    const buf = Buffer.alloc(len);
    let fh;
    try {
      fh = await fs.promises.open(this.file, 'r');
      let read = 0;
      while (read < len) {
        const { bytesRead } = await fh.read(buf, read, len - read, this.offset + read);
        if (bytesRead <= 0) break;
        read += bytesRead;
      }
      this.offset += read;
      return this._consume(read === len ? buf : buf.subarray(0, read), skipFirstLine);
    } catch {
      return [];
    } finally {
      if (fh) try { await fh.close(); } catch { /* ignora */ }
    }
  }

  _consume(chunk, skipFirstLine) {
    let data = this.rest.length ? Buffer.concat([this.rest, chunk]) : chunk;
    const out = [];
    let start = 0;
    if (skipFirstLine) {
      const nl = data.indexOf(0x0a);
      if (nl === -1) { this.rest = data; return out; }
      start = nl + 1;
    }
    for (;;) {
      const nl = data.indexOf(0x0a, start);
      if (nl === -1) break;
      const ini = start;
      start = nl + 1;
      // Registros que começam com {"type":"...  (api-request-blob, snapshots etc.)
      // nunca são de agente/usuário/sistema: pula sem gastar JSON.parse.
      if (nl - ini > PREFIXO_IGNORAR.length + 10 && data.compare(PREFIXO_IGNORAR, 0, PREFIXO_IGNORAR.length, ini, ini + PREFIXO_IGNORAR.length) === 0) {
        const tipo = data.toString('latin1', ini + PREFIXO_IGNORAR.length, ini + PREFIXO_IGNORAR.length + 10);
        if (!/^(user|assistant|system)"/.test(tipo)) continue;
      }
      const line = data.subarray(ini, nl).toString('utf8').trim();
      if (!line) continue;
      try { out.push(JSON.parse(line)); } catch { /* linha corrompida: ignora */ }
    }
    this.rest = Buffer.from(data.subarray(start));
    return out;
  }
}

// ---------- rótulos seguros ----------

function limpar(s) {
  if (typeof s !== 'string') return '';
  // tira caracteres de controle e limita tamanho
  s = s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  if (s.length > MAX_ROTULO) s = s.slice(0, MAX_ROTULO - 1) + '…';
  return s;
}

function baseName(p) {
  if (typeof p !== 'string' || !p) return '';
  const parts = p.split(/[\\/]+/).filter(Boolean);
  return limpar(parts[parts.length - 1] || '');
}

function hostOf(u) {
  try { return limpar(new URL(u).hostname); } catch { return ''; }
}

const CATEGORIAS = {
  Read: 'ler', Grep: 'ler', Glob: 'ler', LS: 'ler', NotebookRead: 'ler', LSP: 'ler',
  Bash: 'terminal', PowerShell: 'terminal', BashOutput: 'terminal', KillShell: 'terminal', Monitor: 'terminal', TaskStop: 'terminal',
  Edit: 'editar', Write: 'editar', MultiEdit: 'editar', NotebookEdit: 'editar',
  WebFetch: 'web', WebSearch: 'web',
  Agent: 'reuniao', Task: 'reuniao', SendMessage: 'reuniao', TodoWrite: 'reuniao', SubagentHandback: 'reuniao',
};

function categoriaDaFerramenta(nome) {
  if (typeof nome !== 'string') return 'outro';
  if (CATEGORIAS[nome]) return CATEGORIAS[nome];
  const n = nome.toLowerCase();
  if (n.includes('browser') || n.includes('chrome') || n.includes('web') || n.includes('fetch') || n.includes('navigate')) return 'web';
  return 'outro';
}

// Nome curto e seguro da ferramenta (MCP: só o último pedaço do nome).
function nomeFerramenta(nome) {
  if (typeof nome !== 'string') return '';
  if (nome.startsWith('mcp__')) {
    const partes = nome.split('__');
    return limpar(partes[partes.length - 1]);
  }
  return limpar(nome);
}

function rotuloSeguro(nome, input) {
  const i = input && typeof input === 'object' ? input : {};
  switch (nome) {
    case 'Read': case 'Edit': case 'Write': case 'MultiEdit':
      return baseName(i.file_path);
    case 'NotebookEdit': case 'NotebookRead':
      return baseName(i.notebook_path);
    case 'Grep': case 'Glob': case 'LS':
      return i.path ? baseName(i.path) : '';
    case 'WebFetch':
      return hostOf(i.url);
    case 'Agent': case 'Task':
      return limpar(typeof i.subagent_type === 'string' ? i.subagent_type : '');
    case 'Skill':
      return limpar(typeof i.skill === 'string' ? i.skill : '');
    default:
      return ''; // Bash, PowerShell, WebSearch etc.: nada do conteúdo
  }
}

// ---------- estado por agente ----------

function novoAgente(info) {
  return {
    id: info.id,
    pai: info.pai || null,
    tipo: info.tipo || 'principal',
    principal: !!info.principal,
    projeto: info.projeto || '',
    fase: 'inicio',       // inicio | pensando | ferramenta | fim
    pendentes: new Map(), // tool_use_id -> {nome, rotulo, categoria, ts}
    ultimaFerramenta: null,
    ultimaAtividade: 0,
    desde: 0,
    terminou: false,
  };
}

function tsDe(rec) {
  const t = Date.parse(rec && rec.timestamp);
  return Number.isFinite(t) ? t : 0;
}

function mudarFase(a, fase, ts) {
  if (a.fase !== fase) { a.fase = fase; a.desde = ts || a.desde; }
}

// Aplica um registro ao estado do agente. Só olha campos estruturais.
function aplicarRegistro(a, rec) {
  if (!rec || typeof rec !== 'object') return;
  const ts = tsDe(rec);
  const tipo = rec.type;
  if (tipo !== 'assistant' && tipo !== 'user' && tipo !== 'system') return;
  if (ts) a.ultimaAtividade = Math.max(a.ultimaAtividade, ts);
  if (!a.projeto && typeof rec.cwd === 'string') a.projeto = baseName(rec.cwd);

  if (tipo === 'system') {
    if (rec.subtype === 'turn_duration') {
      a.pendentes.clear();
      mudarFase(a, 'fim', ts);
    }
    return;
  }

  const msg = rec.message;
  if (!msg) return;
  const content = msg.content;

  if (tipo === 'user') {
    a.terminou = false;
    if (typeof content === 'string') {
      if (!rec.isMeta) mudarFase(a, 'pensando', ts);
      return;
    }
    if (!Array.isArray(content)) return;
    let teveResultado = false;
    let tevePrompt = false;
    for (const b of content) {
      if (!b || typeof b !== 'object') continue;
      if (b.type === 'tool_result') {
        teveResultado = true;
        a.pendentes.delete(b.tool_use_id);
      } else if (b.type === 'text' && !rec.isMeta) {
        tevePrompt = true;
      }
    }
    if (teveResultado && a.pendentes.size === 0) mudarFase(a, 'pensando', ts);
    else if (tevePrompt) mudarFase(a, 'pensando', ts);
    return;
  }

  // assistant
  a.terminou = false;
  if (Array.isArray(content)) {
    for (const b of content) {
      if (!b || typeof b !== 'object') continue;
      if (b.type === 'tool_use' && typeof b.name === 'string') {
        const f = {
          nome: nomeFerramenta(b.name),
          rotulo: rotuloSeguro(b.name, b.input),
          categoria: categoriaDaFerramenta(b.name),
          ts,
        };
        if (typeof b.id === 'string') a.pendentes.set(b.id, f);
        a.ultimaFerramenta = f;
        a.fase = 'ferramenta';
        a.desde = ts || a.desde;
      } else if ((b.type === 'thinking' || b.type === 'text') && a.pendentes.size === 0) {
        mudarFase(a, 'pensando', ts);
      }
    }
  }
  if (msg.stop_reason === 'end_turn' && a.pendentes.size === 0) {
    mudarFase(a, 'fim', ts);
    if (!a.principal) a.terminou = true;
  }
}

// ---------- visão pública ----------

const LIMITES = {
  pensandoMs: 2 * 60 * 1000,       // sem novidade além disso: vai descansar
  ferramentaMs: 10 * 60 * 1000,    // ferramenta pendurada além disso: descansa
  principalSaiMs: 20 * 60 * 1000,  // principal inativo sai do escritório
  subSaiMs: 10 * 60 * 1000,        // subagente inativo sai
  saindoMs: 15 * 1000,             // tempo mostrando "saindo" antes de sumir
};

// Devolve o objeto que vai para o navegador, ou null se o agente já saiu.
function visaoPublica(a, agora, limites = LIMITES) {
  const ultima = Math.max(a.ultimaAtividade || 0, a.mtimeMs || 0);
  const parado = agora - ultima;
  let estado, categoria, ferramenta = '', rotulo = '';

  const terminou = a.terminou || a.finalizadoMeta;
  if (!a.principal && terminou) {
    if (parado > limites.saindoMs) return null;
    estado = 'saindo'; categoria = 'saida';
  } else if (parado > (a.principal ? limites.principalSaiMs : limites.subSaiMs)) {
    if (a.principal) return null;
    if (parado > limites.subSaiMs + limites.saindoMs) return null;
    estado = 'saindo'; categoria = 'saida';
  } else if (a.fase === 'ferramenta' && a.pendentes.size > 0 && parado < limites.ferramentaMs) {
    const f = [...a.pendentes.values()].pop();
    estado = 'trabalhando';
    categoria = f.categoria;
    ferramenta = f.nome;
    rotulo = f.rotulo;
  } else if ((a.fase === 'pensando' || a.fase === 'inicio' || a.fase === 'ferramenta') && parado < limites.pensandoMs) {
    estado = 'pensando'; categoria = 'pensar';
  } else {
    estado = 'descansando'; categoria = 'descanso';
  }

  return {
    id: a.id,
    pai: a.pai,
    tipo: limpar(a.tipo) || 'outro',
    principal: a.principal,
    projeto: limpar(a.projeto) || 'projeto',
    estado,
    categoria,
    ferramenta,
    rotulo,
    desde: a.desde || ultima,
    ultimaAtividade: ultima,
  };
}

module.exports = {
  FileTail,
  aplicarRegistro,
  visaoPublica,
  novoAgente,
  rotuloSeguro,
  categoriaDaFerramenta,
  nomeFerramenta,
  baseName,
  LIMITES,
};
