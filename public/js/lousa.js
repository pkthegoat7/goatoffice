// Quadro de projetos desenhado NO quadro branco da parede: um canvas vira a
// textura do próprio quadro (mesma posição, escala e perspectiva da cena).
// Os botões desenhados (voltar, páginas) são achados por raycast; quem usa
// teclado ou leitor de tela usa os botões HTML equivalentes (ocultos), e o foco
// deles aparece desenhado aqui.
import * as THREE from '../vendor/three.module.min.js';

const FONTE = '"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const CANETA = '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Segoe UI", cursive';
const COR = {
  fundo: '#e6e7e3', texto: '#141b26', suave: '#38414d', azul: '#1e3a8a', vermelho: '#b42318',
  verde: '#15803d', laranja: '#b45309', foco: '#c2410c', realce: '#f7e3a1', linha: '#aab1bb',
};
// cores de caneta para os estados (escuras o bastante para ler no branco)
const COR_ESTADO = { trabalhando: '#15803d', pensando: '#a15c07', descansando: '#1d4ed8', saindo: '#4b5563' };

// sorteio fixo por posição: o traço "à mão" não treme quando o quadro se atualiza
function sorteio(semente) {
  let a = (Math.floor(semente * 997) >>> 0) || 1;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296 - 0.5; };
}

export function criarLousa(malha, { largura, altura }) {
  const canvas = document.createElement('canvas');
  canvas.width = 4; canvas.height = 4;
  const g = canvas.getContext('2d');
  let textura = null;
  const material = malha.material;
  let cfg = null; // { BW, BH, x0, x1, fator, s }
  let ultimo = null;
  let controles = [];
  const estado = { hover: null, foco: null };

  function novaTextura() {
    if (textura) textura.dispose();
    textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 8;
    // sem mipmaps: o texto é lido de perto e de frente, e assim fica mais nítido
    textura.generateMipmaps = false;
    textura.minFilter = THREE.LinearFilter;
    material.map = textura;
    material.needsUpdate = true;
  }

  // ppu = pixels de tela por unidade do mundo na posição de leitura;
  // x0/x1 = trecho do quadro que a câmera mostra (em px de tela, a partir da esquerda).
  function configurar({ ppu, x0, x1, dpr = 1, maxTextura = 4096 }) {
    const BW = largura * ppu, BH = altura * ppu;
    const fator = Math.max(0.5, Math.min(2 * dpr, maxTextura / BW, maxTextura / BH));
    const larg = Math.max(16, Math.round(BW * fator)), alt = Math.max(16, Math.round(BH * fator));
    const rw = x1 - x0;
    // escala do desenho: cresce em telas grandes para aproveitar o quadro
    const s = Math.max(1, Math.min(1.8, BH / 290, rw / 800));
    cfg = { BW, BH, x0, x1, fator, s };
    if (canvas.width !== larg || canvas.height !== alt || !textura) {
      canvas.width = larg; canvas.height = alt;
      novaTextura();
    }
  }

  // ---------- desenho à mão ----------
  function traco(pts, cor, larg, semente = 1) {
    const r = sorteio(semente);
    g.strokeStyle = cor; g.lineWidth = larg; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + r() * 1.2, jy = y + r() * 1.2; if (i) g.lineTo(jx, jy); else g.moveTo(jx, jy); });
    g.stroke();
  }
  function sublinhar(x, y, w, cor, larg = 2) {
    const r = sorteio(x + y * 3 + w);
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push([x + (w * i) / 6, y + r() * 1.6]);
    traco(pts, cor, larg, x + w);
  }
  function caixa(x, y, w, h, cor, larg = 2) {
    const r = sorteio(x * 2 + y + w);
    const k = 6;
    g.strokeStyle = cor; g.lineWidth = larg; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + k, y + r());
    g.lineTo(x + w - k, y + r()); g.quadraticCurveTo(x + w + r(), y + r(), x + w + r(), y + k);
    g.lineTo(x + w + r(), y + h - k); g.quadraticCurveTo(x + w + r(), y + h + r(), x + w - k, y + h + r());
    g.lineTo(x + k, y + h + r()); g.quadraticCurveTo(x + r(), y + h + r(), x + r(), y + h - k);
    g.lineTo(x + r(), y + k); g.quadraticCurveTo(x + r(), y + r(), x + k + 1.5, y - 0.5);
    g.stroke();
  }
  function fonte(peso, tam, familia = FONTE) { g.font = `${peso} ${tam}px ${familia}`; }
  function texto(t, x, y, cor, alinhar = 'left') { g.fillStyle = cor; g.textAlign = alinhar; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); }
  function cortar(t, w) {
    if (g.measureText(t).width <= w) return t;
    let a = 0, b = t.length;
    while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(`${t.slice(0, m)}…`).width <= w) a = m; else b = m - 1; }
    return `${t.slice(0, a)}…`;
  }
  function quebrar(t, w) {
    const linhas = [];
    let atual = '';
    for (const p of String(t).split(' ')) {
      const tent = atual ? `${atual} ${p}` : p;
      if (atual && g.measureText(tent).width > w) { linhas.push(atual); atual = p; } else atual = tent;
    }
    if (atual) linhas.push(atual);
    return linhas;
  }
  function bolinha(x, y, raio, cor) {
    g.fillStyle = cor; g.beginPath(); g.arc(x, y, raio, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(24,32,44,.75)'; g.lineWidth = 1.2; g.stroke();
  }

  // ---------- seções (medem e desenham; mesma conta nos dois modos) ----------
  function titulo(t, x, y, w, des) {
    if (des) {
      fonte(700, 12.5); g.letterSpacing = '1px';
      texto(t.toUpperCase(), x, y + 13, COR.azul);
      const tw = Math.min(w, g.measureText(t.toUpperCase()).width + 4);
      g.letterSpacing = '0px';
      sublinhar(x, y + 18, tw, COR.azul, 1.6);
    }
    return 26;
  }
  function secAgentes(p, x, y, w, maxH, des) {
    let h = titulo('Agentes agora', x, y, w, des);
    if (!p.agentes.length) {
      fonte('italic 400', 13);
      const ls = quebrar('Nenhum agente deste projeto no escritório agora.', w);
      if (des) ls.forEach((l, i) => texto(l, x, y + h + 13 + i * 18, COR.suave));
      return h + ls.length * 18;
    }
    const LIN = 38;
    let cabem = Math.max(1, Math.floor((maxH - h) / LIN));
    let lista = p.agentes;
    let resto = p.maisAgentes;
    if (lista.length > cabem) { const corte = Math.max(1, cabem - (lista.length > cabem ? 1 : 0)); resto += lista.length - corte; lista = lista.slice(0, corte); }
    for (const a of lista) {
      if (des) {
        bolinha(x + 6, y + h + 9, 5.5, a.cor);
        fonte(700, 12.5);
        const est = a.estadoNome;
        const ew = g.measureText(est).width;
        texto(est, x + w, y + h + 14, COR_ESTADO[a.estado] || COR.suave, 'right');
        sublinhar(x + w - ew, y + h + 18, ew, COR_ESTADO[a.estado] || COR.suave, 1.4);
        fonte(700, 13.5);
        texto(cortar(a.titulo, w - ew - 30), x + 18, y + h + 14, COR.texto);
        fonte(400, 12.5);
        texto(cortar(a.atividade, w - 18), x + 18, y + h + 31, COR.suave);
      }
      h += LIN;
    }
    if (resto > 0) {
      if (des) { fonte(400, 12.5); texto(`e mais ${resto} ${resto === 1 ? 'agente' : 'agentes'}`, x + 18, y + h + 12, COR.suave); }
      h += 18;
    }
    return h;
  }
  function secAndamento(p, x, y, w, maxH, des) {
    let h = titulo('Andamento', x, y, w, des);
    const t = p.tarefas;
    if (t && t.total > 0) {
      if (des) {
        const bw = w - 2, bh = 13, by = y + h + 2;
        const feito = bw * (t.concluidas / t.total), fazendo = bw * (t.andamento / t.total);
        g.fillStyle = 'rgba(21,128,61,.85)'; g.fillRect(x + 1, by, feito, bh);
        g.fillStyle = 'rgba(217,119,6,.8)'; g.fillRect(x + 1 + feito, by, fazendo, bh);
        caixa(x, by, bw, bh, COR.texto, 1.8);
      }
      h += 24;
      fonte(600, 13);
      const ls = quebrar(p.tarefasTexto, w);
      if (des) ls.forEach((l, i) => texto(l, x, y + h + 13 + i * 18, COR.texto));
      h += ls.length * 18 + 2;
    } else {
      fonte('italic 400', 13);
      if (des) texto('Sem lista de tarefas.', x, y + h + 13, COR.suave);
      h += 20;
    }
    if (p.agoraTexto) {
      fonte(400, 12.5);
      const ls = quebrar(p.agoraTexto, w);
      if (des) ls.forEach((l, i) => texto(l, x, y + h + 15 + i * 17, COR.suave));
      h += 4 + ls.length * 17;
    }
    return h;
  }
  function secTokens(p, x, y, w, maxH, des) {
    let h = titulo('Uso de tokens', x, y, w, des);
    if (!p.tokens) {
      fonte('italic 400', 13);
      const ls = quebrar('Ainda sem dados de tokens para este projeto.', w);
      if (des) ls.forEach((l, i) => texto(l, x, y + h + 13 + i * 18, COR.suave));
      return h + ls.length * 18;
    }
    for (const [rot, v, total] of p.tokens) {
      if (total) { h += 4; if (des) traco([[x, y + h - 1], [x + w, y + h - 1]], COR.linha, 1.4, w); }
      if (des) {
        fonte(total ? 700 : 400, 13);
        texto(rot, x, y + h + 13, total ? COR.texto : COR.suave);
        fonte(total ? 800 : 600, total ? 14 : 13);
        g.fontVariantNumeric = 'tabular-nums';
        texto(v, x + w, y + h + 13, COR.texto, 'right');
        if (total) { const vw = g.measureText(v).width; sublinhar(x + w - vw, y + h + 17, vw, COR.vermelho, 1.8); sublinhar(x + w - vw, y + h + 20, vw, COR.vermelho, 1.4); }
      }
      h += total ? 22 : 19;
    }
    fonte(400, 12);
    for (const [t, cor] of [[p.periodo, COR.suave], [p.somando ? 'Ainda lendo o histórico: os números vão subir até terminar.' : '', COR.laranja]]) {
      if (!t) continue;
      const ls = quebrar(t, w);
      if (des) ls.forEach((l, i) => texto(l, x, y + h + 16 + i * 16, cor));
      h += 4 + ls.length * 16;
    }
    return h;
  }
  const SECOES = [secAgentes, secAndamento, secTokens];

  // ---------- botões desenhados ----------
  function botao(id, x, y, w, h, rotulo, { desativado = false, icone = null } = {}) {
    const { s, x0 } = cfg;
    controles.push({ id, x: x0 + x * s, y: y * s, w: w * s, h: h * s, desativado });
    const hover = estado.hover === id && !desativado, foco = estado.foco === id;
    if (hover || foco) { g.fillStyle = COR.realce; g.fillRect(x + 1, y + 1, w - 2, h - 2); }
    caixa(x, y, w, h, desativado ? '#a8afb9' : COR.azul, hover ? 2.6 : 2);
    if (foco) caixa(x - 4, y - 4, w + 8, h + 8, COR.foco, 3);
    const cor = desativado ? '#8a929d' : COR.azul;
    let tx = x + w / 2;
    if (icone === 'x') {
      const cx = rotulo ? x + 15 : x + w / 2, cy = y + h / 2;
      traco([[cx - 5, cy - 5], [cx + 5, cy + 5]], cor, 2.4, x + 1);
      traco([[cx + 5, cy - 5], [cx - 5, cy + 5]], cor, 2.4, x + 2);
      tx = x + 26 + (w - 26) / 2 - 4;
    } else if (icone === 'ant' || icone === 'prox') {
      const cx = x + w / 2, cy = y + h / 2, d = icone === 'ant' ? -1 : 1;
      g.fillStyle = cor; g.beginPath();
      g.moveTo(cx + 5 * d, cy); g.lineTo(cx - 4 * d, cy - 6); g.lineTo(cx - 4 * d, cy + 6); g.closePath(); g.fill();
    }
    if (rotulo) { fonte(700, 13); g.textBaseline = 'middle'; g.fillStyle = cor; g.textAlign = 'center'; g.fillText(rotulo, tx, y + h / 2 + 1); }
  }

  // ---------- páginas ----------
  function paginar(projetos, DW, contH) {
    const n = DW >= 700 ? 3 : DW >= 470 ? 2 : 1;
    const P = 16, gap = 22;
    const colW = (DW - 2 * P - gap * (n - 1)) / n;
    const paginas = [];
    for (const p of projetos) {
      const colunas = [];
      let atual = [], h = 0;
      SECOES.forEach((f, i) => {
        const hs = f(p, 0, 0, colW, contH, false);
        if (atual.length && h + 14 + hs > contH) { colunas.push(atual); atual = []; h = 0; }
        atual.push(i); h += (atual.length > 1 ? 14 : 0) + hs;
      });
      if (atual.length) colunas.push(atual);
      const partes = Math.ceil(colunas.length / n);
      for (let k = 0; k < partes; k++) paginas.push({ p, colunas: colunas.slice(k * n, (k + 1) * n), parte: k + 1, partes });
    }
    return { paginas, n, colW, gap, P };
  }

  function desenhar(dados) {
    ultimo = dados;
    if (!cfg) return { pagina: 0, paginas: 1, nomes: [] };
    const { BH, x0, x1, fator, s } = cfg;
    const DW = (x1 - x0) / s, DH = BH / s;
    controles = [];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COR.fundo; g.fillRect(0, 0, canvas.width, canvas.height);
    // marcas fracas de caneta apagada, como num quadro de verdade
    g.setTransform(fator, 0, 0, fator, 0, 0);
    const r = sorteio(3);
    for (let i = 0; i < 7; i++) {
      const x = (r() + 0.5) * cfg.BW, y = (r() + 0.5) * BH;
      traco([[x, y], [x + 60 + r() * 60, y + r() * 14], [x + 140 + r() * 40, y + r() * 10]], 'rgba(150,160,175,.06)', 7, i + 1);
    }
    g.setTransform(fator * s, 0, 0, fator * s, fator * x0, 0);

    const P = 16;
    const rodapeH = 30;
    const topoH = 52;
    const contY = P + topoH, contH = DH - contY - P - rodapeH;
    const { paginas, n, colW, gap } = paginar(dados.projetos, DW, contH);
    const total = Math.max(1, paginas.length);
    const pagina = Math.max(0, Math.min(dados.pagina, total - 1));
    const pg = paginas[pagina];
    const estreito = DW < 470;

    // topo: rótulo, nome do projeto e "voltar"
    const vRot = estreito ? 'Voltar' : 'Voltar ao escritório';
    fonte(700, 13);
    const vW = g.measureText(vRot).width + 44;
    botao('voltar', DW - P - vW, P, vW, 32, vRot, { icone: 'x' });
    fonte(700, 11.5); g.letterSpacing = '1.2px';
    texto('QUADRO DE PROJETOS', P, P + 11, COR.vermelho);
    g.letterSpacing = '0px';
    const nomeW = DW - 2 * P - vW - 12;
    if (pg) {
      fonte(700, 21, CANETA);
      const nome = cortar(pg.p.nome, nomeW);
      texto(nome, P, P + 40, COR.texto);
      const nw = g.measureText(nome).width;
      const extra = [pg.partes > 1 ? `parte ${pg.parte} de ${pg.partes}` : '', pg.p.ultima ? `última atividade: ${pg.p.ultima}` : ''].filter(Boolean).join(' · ');
      fonte(400, 12);
      if (extra && nomeW - nw - 12 > 90) texto(cortar(extra, nomeW - nw - 12), P + nw + 12, P + 39, COR.suave);
    } else {
      fonte(700, 21, CANETA);
      texto('Quadro de projetos', P, P + 40, COR.texto);
    }
    traco([[P, contY - 6], [DW - P, contY - 6]], COR.linha, 1.6, 9);

    if (!pg) {
      fonte(600, 17, CANETA);
      const ls = quebrar('Nenhum projeto com agentes no escritório agora.', DW - 2 * P);
      ls.forEach((l, i) => texto(l, DW / 2, contY + 30 + i * 26, COR.texto, 'center'));
      fonte(400, 13.5);
      quebrar('Quando você usar o Claude Code, os projetos aparecem aqui.', DW - 2 * P)
        .forEach((l, i) => texto(l, DW / 2, contY + 36 + ls.length * 26 + i * 19, COR.suave, 'center'));
    } else {
      pg.colunas.forEach((col, ci) => {
        const cx = P + ci * (colW + gap);
        if (ci) traco([[cx - gap / 2, contY + 4], [cx - gap / 2, contY + contH - 4]], COR.linha, 1.4, ci * 5);
        let y = contY + 2;
        g.save();
        g.beginPath(); g.rect(cx - 6, contY - 2, colW + 12, contH + 4); g.clip();
        col.forEach((si, k) => {
          if (k) y += 14;
          y += SECOES[si](pg.p, cx, y, colW, contY + contH - y, true);
        });
        g.restore();
      });
    }

    // rodapé: nota de privacidade (ou aviso) e páginas
    const ry = DH - P - rodapeH + 4;
    let livre = DW - 2 * P;
    if (total > 1) {
      const rotulo = `Página ${pagina + 1} de ${total}`;
      fonte(600, 13);
      const tw = g.measureText(rotulo).width;
      const bw = 34, larguraPag = bw * 2 + tw + 24;
      const px = estreito ? (DW - larguraPag) / 2 : DW - P - larguraPag;
      botao('anterior', px, ry, bw, 28, '', { icone: 'ant', desativado: pagina === 0 });
      fonte(600, 13); g.textBaseline = 'middle';
      texto(rotulo, px + bw + 12 + tw / 2, ry + 15, COR.texto, 'center');
      g.textBaseline = 'alphabetic';
      botao('proxima', px + bw + tw + 24, ry, bw, 28, '', { icone: 'prox', desativado: pagina >= total - 1 });
      livre = estreito ? 0 : px - P - 14;
    }
    if (livre > 160) {
      const nota = dados.aviso || 'Só aparecem contagens: o texto das tarefas e das conversas não sai do seu computador.';
      fonte(dados.aviso ? 600 : 400, 11.5);
      texto(cortar(nota, livre), P, ry + 19, dados.aviso ? COR.vermelho : COR.suave);
    }

    textura.needsUpdate = true;
    return { pagina, paginas: total, nomes: pg ? [pg.p.nome] : [] };
  }

  function redesenhar() { if (ultimo) desenhar(ultimo); }
  function mudar(chave, v) { if (estado[chave] === v) return; estado[chave] = v; redesenhar(); }

  // uv do raycast → botão desenhado (ou null)
  function tocar(uv) {
    if (!cfg || !uv) return null;
    const x = uv.x * cfg.BW, y = (1 - uv.y) * cfg.BH;
    const c = controles.find((k) => x >= k.x - 4 && x <= k.x + k.w + 4 && y >= k.y - 4 && y <= k.y + k.h + 4);
    return c && !c.desativado ? c.id : null;
  }
  // centro de um botão em coordenadas locais da malha (para testes)
  function centroDe(id) {
    const c = cfg && controles.find((k) => k.id === id);
    if (!c) return null;
    return new THREE.Vector3(((c.x + c.w / 2) / cfg.BW - 0.5) * largura, (0.5 - (c.y + c.h / 2) / cfg.BH) * altura, 0);
  }

  return {
    configurar, desenhar, redesenhar, tocar, centroDe,
    definirHover: (id) => mudar('hover', id),
    definirFoco: (id) => mudar('foco', id),
  };
}
