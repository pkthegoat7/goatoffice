'use strict';
// Procura sessões recentes em ~/.claude/projects (somente leitura) e mantém
// o estado de cada agente (principal + subagentes).
//
// Desempenho: tudo é assíncrono (não trava o processo, que no app desktop é o
// mesmo da janela). A varredura completa das pastas (cara: centenas de stat)
// só acontece a cada `varreduraMs`; a cada passada normal só se olham os
// arquivos já acompanhados e as pastas de subagentes das sessões "quentes".

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { FileTail, aplicarRegistro, visaoPublica, novoAgente, LIMITES } = require('./parser');
const { Contador, resumirProjetos } = require('./projetos');

const SUB_RE = /^agent-([A-Za-z0-9_-]{1,80})\.jsonl$/;
const SESSAO_RE = /^([A-Za-z0-9-]{8,80})\.jsonl$/;
const RECENTE_MS = 24 * 60 * 60 * 1000; // sessões mais velhas que isso nem são olhadas

async function listar(dir) {
  try { return await fsp.readdir(dir, { withFileTypes: true }); } catch { return []; }
}

async function mtime(file) {
  try { return (await fsp.stat(file)).mtimeMs; } catch { return 0; }
}

// Nome do projeto a partir da pasta (ex.: "F--dev-goatoffice" -> "goatoffice")
function projetoDaPasta(nome) {
  const partes = String(nome).split('-').filter(Boolean);
  return partes[partes.length - 1] || nome;
}

class Scanner {
  constructor(raiz, { janelaMs = LIMITES.principalSaiMs, limites = LIMITES, agora = () => Date.now(), varreduraMs = 5000 } = {}) {
    this.raiz = raiz;
    this.janelaMs = janelaMs;
    this.limites = limites;
    this.agora = agora;
    this.varreduraMs = varreduraMs;
    this.ultimaVarredura = -Infinity;
    this.sessoes = new Map();   // arquivo principal -> {pdir, sessao, subdir, mtimeMs}
    this.trilhas = new Map();   // arquivo -> {tail, agente, metaFile}
    this.conhecidos = new Map(); // arquivo de subagente não acompanhado -> mtime visto
    this.encerrados = new Map(); // arquivo -> mtime quando saiu (não reabre se não mudar)
    this.metas = new Map();     // meta.json -> {mtimeMs, meta}
    this.contadores = new Map(); // arquivo -> Contador (tokens e tarefas do arquivo inteiro)
    this.subArquivos = new Map(); // arquivo da sessão -> arquivos de subagentes (todos, até os que já saíram)
    this.orcamentoBytes = 16 * 1024 * 1024; // leitura máxima por passada para somar tokens
    this.projetos = [];
    this.ultimaDuracaoMs = 0;
  }

  _acompanhar(file, info, metaFile) {
    let t = this.trilhas.get(file);
    if (!t) {
      t = { tail: new FileTail(file), agente: novoAgente(info), metaFile };
      this.trilhas.set(file, t);
    }
    return t;
  }

  async _lerMeta(metaFile) {
    let st;
    try { st = await fsp.stat(metaFile); } catch { return {}; }
    const c = this.metas.get(metaFile);
    if (c && c.mtimeMs === st.mtimeMs) return c.meta;
    let meta = {};
    try { meta = JSON.parse(await fsp.readFile(metaFile, 'utf8')) || {}; } catch { /* meta incompleto */ }
    this.metas.set(metaFile, { mtimeMs: st.mtimeMs, meta });
    return meta;
  }

  // Varredura completa (a cada varreduraMs): descobre sessões recentes.
  async _varrer(agora) {
    const projetos = (await listar(this.raiz)).filter((d) => d.isDirectory());
    const porProjeto = await Promise.all(projetos.map(async (p) => {
      const pdir = path.join(this.raiz, p.name);
      const ents = (await listar(pdir)).filter((e) => e.isFile() && SESSAO_RE.test(e.name));
      return Promise.all(ents.map(async (e) => {
        const file = path.join(pdir, e.name);
        const sessao = SESSAO_RE.exec(e.name)[1];
        return { file, pdir, sessao, subdir: path.join(pdir, sessao, 'subagents'), mtimeMs: await mtime(file) };
      }));
    }));
    const novas = new Map();
    for (const lista of porProjeto) for (const s of lista) if (agora - s.mtimeMs < RECENTE_MS || this.trilhas.has(s.file)) novas.set(s.file, s);
    this.sessoes = novas;
    this.conhecidos.clear(); // força olhar de novo os subagentes parados
  }

  // Procura subagentes de uma sessão. `completo` = também re-stat dos já vistos.
  async _subagentes(s, agora, completo) {
    const ents = await listar(s.subdir);
    let algumAtivo = false;
    await Promise.all(ents.map(async (e) => {
      const sm = SUB_RE.exec(e.name);
      if (!sm || !e.isFile()) return;
      const sfile = path.join(s.subdir, e.name);
      if (this.trilhas.has(sfile)) { algumAtivo = true; return; }
      if (!completo && this.conhecidos.has(sfile)) return;
      const smt = await mtime(sfile);
      this.conhecidos.set(sfile, smt);
      if (agora - smt > this.limites.subSaiMs) return;
      if (this.encerrados.get(sfile) === smt) return;
      const metaFile = path.join(s.subdir, `agent-${sm[1]}.meta.json`);
      const meta = await this._lerMeta(metaFile);
      this._acompanhar(sfile, {
        id: sm[1],
        pai: s.sessao,
        tipo: typeof meta.agentType === 'string' ? meta.agentType : 'outro',
        principal: false,
        projeto: '',
      }, metaFile);
      this.conhecidos.delete(sfile);
      algumAtivo = true;
    }));
    return algumAtivo;
  }

  // Quadro de projetos: soma tokens e tarefas das sessões que estão no
  // escritório (principal + TODOS os subagentes dela, desde o começo do arquivo).
  async _contar(lista, completo) {
    const sessaoPorId = new Map();
    for (const s of this.sessoes.values()) sessaoPorId.set(s.sessao, s);
    const projetoDe = new Map();
    const subsVisiveis = new Map(); // sessão -> arquivos de subagentes acompanhados
    for (const [file, t] of this.trilhas) {
      const a = t.agente;
      const id = a.principal ? a.id : a.pai;
      if (!id) continue;
      if (a.principal || !projetoDe.has(id)) projetoDe.set(id, a.projeto);
      if (!a.principal) { if (!subsVisiveis.has(id)) subsVisiveis.set(id, []); subsVisiveis.get(id).push(file); }
    }
    for (const v of lista) { const id = v.principal ? v.id : v.pai; if (id && !projetoDe.has(id)) projetoDe.set(id, v.projeto); }
    const sessoes = [];
    const usados = new Set();
    await Promise.all([...projetoDe.keys()].map(async (id) => {
      const s = sessaoPorId.get(id);
      if (!s) return;
      let subs = this.subArquivos.get(s.file);
      const faltando = (subsVisiveis.get(id) || []).some((f) => !subs || !subs.includes(f));
      if (!subs || completo || faltando) {
        subs = (await listar(s.subdir)).filter((e) => e.isFile() && SUB_RE.test(e.name)).map((e) => path.join(s.subdir, e.name)).sort();
        this.subArquivos.set(s.file, subs);
      }
      sessoes.push({ projeto: projetoDe.get(id) || projetoDaPasta(path.basename(s.pdir)), arquivos: [{ file: s.file, sub: false }, ...subs.map((f) => ({ file: f, sub: true }))] });
    }));
    let orcamento = this.orcamentoBytes;
    for (const s of sessoes) {
      for (const a of s.arquivos) {
        usados.add(a.file);
        let c = this.contadores.get(a.file);
        if (!c) { c = new Contador(a.file); this.contadores.set(a.file, c); }
        if (orcamento <= 0) continue; // o resto fica para a próxima passada
        const antes = c.offset;
        await c.atualizar(Math.min(orcamento, 8 * 1024 * 1024));
        orcamento -= Math.max(0, c.offset - antes);
      }
    }
    for (const f of this.contadores.keys()) if (!usados.has(f)) this.contadores.delete(f);
    for (const f of this.subArquivos.keys()) if (!projetoDe.has(path.basename(f, '.jsonl'))) this.subArquivos.delete(f);
    this.projetos = resumirProjetos(sessoes, this.contadores);
  }

  // Uma passada: descobre arquivos novos e lê o que mudou.
  async atualizar() {
    const inicio = Date.now();
    const agora = this.agora();
    const completo = agora - this.ultimaVarredura >= this.varreduraMs;
    if (completo) {
      await this._varrer(agora);
      this.ultimaVarredura = agora;
    } else {
      // atualiza o mtime só das sessões quentes (as frias esperam a varredura)
      await Promise.all([...this.sessoes.values()].filter((s) => this.trilhas.has(s.file)).map(async (s) => { s.mtimeMs = await mtime(s.file); }));
    }

    const paisAcompanhados = new Set();
    for (const t of this.trilhas.values()) if (!t.agente.principal) paisAcompanhados.add(t.agente.pai);

    await Promise.all([...this.sessoes.values()].map(async (s) => {
      const quente = agora - s.mtimeMs < this.janelaMs || this.trilhas.has(s.file) || paisAcompanhados.has(s.sessao);
      if (!quente && !completo) return;
      const temSub = await this._subagentes(s, agora, completo);
      if (agora - s.mtimeMs < this.janelaMs || temSub) {
        this._acompanhar(s.file, { id: s.sessao, tipo: 'principal', principal: true, projeto: '' });
      }
    }));

    // lê novidades de cada arquivo acompanhado
    await Promise.all([...this.trilhas].map(async ([file, t]) => {
      for (const rec of await t.tail.readNew()) aplicarRegistro(t.agente, rec);
      t.agente.mtimeMs = t.tail.mtimeMs;
      if (t.metaFile) t.agente.finalizadoMeta = (await this._lerMeta(t.metaFile)).finished === true;
      if (!t.agente.projeto) t.agente.projeto = projetoDaPasta(path.basename(path.dirname(t.agente.principal ? file : path.dirname(path.dirname(file)))));
    }));

    const projetoPorSessao = new Map();
    for (const t of this.trilhas.values()) if (t.agente.principal) projetoPorSessao.set(t.agente.id, t.agente.projeto);

    const lista = [];
    for (const [file, t] of this.trilhas) {
      const a = t.agente;
      if (!a.principal && projetoPorSessao.has(a.pai)) a.projeto = projetoPorSessao.get(a.pai) || a.projeto;
      const v = visaoPublica(a, agora, this.limites);
      if (v) { lista.push(v); continue; }
      // saiu do escritório: para de acompanhar (volta se o arquivo mudar)
      this.trilhas.delete(file);
      if (!a.principal) this.encerrados.set(file, t.tail.mtimeMs);
      if (t.metaFile) this.metas.delete(t.metaFile);
    }
    if (this.encerrados.size > 500) this.encerrados.clear();
    await this._contar(lista, completo);
    lista.sort((x, y) => (y.principal - x.principal) || x.id.localeCompare(y.id));
    this.ultimaDuracaoMs = Date.now() - inicio;
    return lista;
  }
}

module.exports = { Scanner, projetoDaPasta };
