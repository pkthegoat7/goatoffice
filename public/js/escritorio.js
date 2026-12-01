// Escritório em vista de diorama, à noite, com brilho verde e roxo.
// Tudo é gerado por código (geometrias simples + texturas desenhadas em canvas)
// e as peças paradas são mescladas no fim (poucos desenhos por quadro).
import * as THREE from '../vendor/three.module.min.js';
import { Nav } from './nav.js';
import { mesclarEstaticos } from './mesclar.js';

const mats = new Map();
export function mat(cor, extra = {}) {
  const chave = cor + JSON.stringify(extra);
  if (!mats.has(chave)) mats.set(chave, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, metalness: 0.02, flatShading: true, ...extra }));
  return mats.get(chave);
}

function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function malha(pai, geo, material, x = 0, y = 0, z = 0, { sombra = true, recebe = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = sombra;
  m.receiveShadow = recebe;
  pai.add(m);
  return m;
}
const caixa = (pai, w, h, d, cor, x, y, z, op = {}) => malha(pai, new THREE.BoxGeometry(w, h, d), op.material || mat(cor, op.extra), x, y, z, op);
const cil = (pai, rt, rb, h, seg, cor, x, y, z, op = {}) => malha(pai, new THREE.CylinderGeometry(rt, rb, h, seg), op.material || mat(cor, op.extra), x, y, z, op);

// ---------- texturas desenhadas ----------

function canvas(w, h, desenhar) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  desenhar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONTE = '"Segoe UI", system-ui, sans-serif';

function texPiso() {
  const r = rnd(7);
  const t = canvas(1024, 1024, (g) => {
    const tons = ['#b07a4c', '#a8723f', '#ba8455', '#9f6c3c', '#b47d4e', '#c08b5c'];
    const alt = 86;
    for (let y = 0; y < 1024; y += alt) {
      let x = -Math.floor(r() * 300);
      while (x < 1024) {
        const w = 260 + Math.floor(r() * 260);
        g.fillStyle = tons[Math.floor(r() * tons.length)];
        g.fillRect(x, y, w, alt);
        g.strokeStyle = 'rgba(70,40,18,0.18)';
        g.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
          const yy = y + 12 + r() * (alt - 24);
          g.beginPath(); g.moveTo(x, yy);
          g.bezierCurveTo(x + w * 0.3, yy + (r() - 0.5) * 12, x + w * 0.6, yy + (r() - 0.5) * 12, x + w, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(50,28,10,0.55)';
        g.fillRect(x, y, 3, alt);
        x += w;
      }
      g.fillStyle = 'rgba(50,28,10,0.5)';
      g.fillRect(0, y, 1024, 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2.2);
  return t;
}

function texTapete(base, borda, faixa) {
  const r = rnd(5);
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = borda; g.fillRect(0, 0, w, h);
    g.fillStyle = base; g.fillRect(18, 18, w - 36, h - 36);
    g.strokeStyle = faixa; g.lineWidth = 5; g.strokeRect(34, 34, w - 68, h - 68);
    g.globalAlpha = 0.06; g.fillStyle = '#fff';
    for (let i = 0; i < 4000; i++) g.fillRect(r() * w, r() * h, 2, 2);
  });
}

function texCodigo() {
  const r = rnd(11);
  return canvas(256, 160, (g, w) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, 160);
    for (let l = 0; l < 13; l++) {
      let x = 10 + Math.floor(r() * 3) * 14;
      const y = 10 + l * 11.5;
      while (x < w - 20 && r() > 0.12) {
        const len = 10 + r() * 46;
        g.fillStyle = r() > 0.75 ? '#9a9a9a' : '#ffffff';
        g.fillRect(x, y, Math.min(len, w - 14 - x), 5);
        x += len + 6;
      }
    }
  });
}

function texTexto(linhas, { w = 512, h = 128, fundo = null, cor = '#fff', fonte = `700 64px ${FONTE}`, contorno = null, contornoLarg = 10 } = {}) {
  return canvas(w, h, (g) => {
    if (fundo) { g.fillStyle = fundo; g.fillRect(0, 0, w, h); }
    g.font = fonte; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ls = Array.isArray(linhas) ? linhas : [linhas];
    ls.forEach((txt, i) => {
      const y = (h / (ls.length + 1)) * (i + 1) + 4;
      if (contorno) { g.lineJoin = 'round'; g.lineWidth = contornoLarg; g.strokeStyle = contorno; g.strokeText(txt, w / 2, y); }
      g.fillStyle = cor; g.fillText(txt, w / 2, y);
    });
  });
}

function seta(g, x1, y1, x2, y2, cor) {
  g.strokeStyle = cor; g.fillStyle = cor; g.lineWidth = 7;
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.beginPath(); g.moveTo(x2, y2);
  g.lineTo(x2 - 22 * Math.cos(a - 0.45), y2 - 22 * Math.sin(a - 0.45));
  g.lineTo(x2 - 22 * Math.cos(a + 0.45), y2 - 22 * Math.sin(a + 0.45));
  g.fill();
}

function fantasma(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-30, 40); g.lineTo(-30, -5); g.arc(0, -5, 30, Math.PI, 0); g.lineTo(30, 40);
  for (let i = 0; i < 4; i++) g.lineTo(30 - (i + 0.5) * 15, i % 2 ? 40 : 30);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#222'; g.beginPath(); g.ellipse(-10, -6, 5, 8, 0, 0, 7); g.ellipse(10, -6, 5, 8, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(0, 12, 6, 8, 0, 0, 7); g.fill();
  g.restore();
}

function texQuadroBranco() {
  return canvas(1024, 512, (g, w) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, 512);
    g.fillStyle = '#222'; g.font = `700 54px ${FONTE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('esquemas', w / 2, 52);
    g.fillRect(w / 2 - 120, 84, 240, 5);
    for (const [x, y, c] of [[110, 120, '#f4d27a'], [150, 140, '#cfe8ff']]) {
      g.fillStyle = c; g.strokeStyle = '#333'; g.lineWidth = 3;
      g.fillRect(x, y, 110, 66); g.strokeRect(x, y, 110, 66);
      g.fillStyle = '#333'; g.fillRect(x + 10, y + 14, 26, 18);
    }
    g.fillStyle = '#c7f2c9'; g.strokeStyle = '#333'; g.fillRect(320, 118, 120, 70); g.strokeRect(320, 118, 120, 70);
    g.fillStyle = '#333'; g.font = `500 18px ${FONTE}`; g.fillText('anotações', 380, 153);
    g.font = `800 52px ${FONTE}`;
    g.fillStyle = '#18a558'; g.fillText('PIX', 150, 250);
    g.fillStyle = '#222'; g.fillText('GOLPE', 510, 255);
    g.fillStyle = '#e0701a'; g.font = `800 40px ${FONTE}`; g.fillText('CONTA', 760, 260); g.fillText('LARANJA', 760, 304);
    g.fillStyle = '#222'; g.font = `800 42px ${FONTE}`; g.fillText('ESTELIONATO', 640, 430);
    seta(g, 215, 245, 395, 252, '#c62828');
    seta(g, 625, 245, 690, 245, '#c62828');
    seta(g, 600, 200, 700, 140, '#c62828');
    seta(g, 440, 290, 360, 350, '#c62828');
    seta(g, 600, 300, 640, 395, '#c62828');
    seta(g, 150, 285, 150, 335, '#c62828');
    g.fillStyle = '#d9a441'; g.beginPath(); g.ellipse(760, 130, 40, 34, 0, 0, 7); g.fill();
    g.fillStyle = '#222'; g.font = `800 34px ${FONTE}`; g.fillText('$', 760, 134);
    g.strokeStyle = '#222'; g.lineWidth = 7; g.beginPath(); g.arc(900, 420, 34, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(925, 445); g.lineTo(965, 485); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#333'; g.lineWidth = 3; g.fillRect(300, 360, 110, 80); g.strokeRect(300, 360, 110, 80);
    g.fillStyle = '#333';
    for (let i = 0; i < 4; i++) g.fillRect(315, 375 + i * 15, 80, 3);
    g.fillStyle = '#ff8a3d'; g.beginPath(); g.moveTo(560, 470); g.lineTo(600, 470); g.lineTo(588, 420); g.lineTo(572, 420); g.fill();
    g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(900, 270, 32, 0, 7); g.fill();
    g.fillStyle = '#222'; g.font = `700 20px ${FONTE}`; g.fillText('R$', 900, 272);
    fantasma(g, 120, 430, 0.9);
    fantasma(g, 900, 120, 0.8);
    g.fillStyle = '#ffe066'; g.fillRect(130, 330, 60, 60);
    g.fillStyle = '#222'; g.font = `800 40px ${FONTE}`; g.fillText('?', 160, 362);
  });
}

function texQuadroNegro() {
  const r = rnd(3);
  return canvas(512, 384, (g, w, h) => {
    g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8f5c8'; g.font = '600 26px Consolas, monospace'; g.textBaseline = 'top';
    for (let l = 0; l < 9; l++) {
      let s = '';
      for (let k = 0; k < 4; k++) s += (r() > 0.5 ? '$' : '') + Math.floor(r() * 9000 + 1000) + (k < 3 ? ' · ' : '');
      g.fillText(s.slice(0, 30), 20, 20 + l * 39);
    }
  });
}

function texGrafico() {
  return canvas(512, 320, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0d1b3d'); gr.addColorStop(1, '#14306b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,170,255,0.25)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const pts = [[40, 260], [110, 200], [170, 230], [240, 120], [300, 160], [370, 70], [450, 110]];
    g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.fillStyle = '#7fd3ff';
    for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  });
}

function texPoster(tipo) {
  return canvas(256, 340, (g, w, h) => {
    const fundos = { fantasma: '#4a2a6b', bode: '#1f5d4a', pizza: '#e8d5a0', van: '#2b6b8a', monstro: '#2e3b2a' };
    g.fillStyle = fundos[tipo] || '#333'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (tipo === 'fantasma') {
      fantasma(g, w / 2, h / 2 + 10, 2.2);
      g.fillStyle = '#ffd34d'; g.font = `900 46px ${FONTE}`; g.fillText('BUU!', w / 2, 50);
    } else if (tipo === 'bode') {
      g.fillStyle = '#efe6d2';
      g.beginPath(); g.ellipse(w / 2, h / 2 + 20, 60, 75, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(w / 2 - 40, h / 2 - 40); g.quadraticCurveTo(w / 2 - 90, h / 2 - 120, w / 2 - 50, h / 2 - 130); g.lineTo(w / 2 - 25, h / 2 - 50); g.fill();
      g.beginPath(); g.moveTo(w / 2 + 40, h / 2 - 40); g.quadraticCurveTo(w / 2 + 90, h / 2 - 120, w / 2 + 50, h / 2 - 130); g.lineTo(w / 2 + 25, h / 2 - 50); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(w / 2 - 22, h / 2 + 5, 8, 0, 7); g.arc(w / 2 + 22, h / 2 + 5, 8, 0, 7); g.fill();
      g.fillStyle = '#ffd34d'; g.font = `900 34px ${FONTE}`; g.fillText('GOAT', w / 2, h - 36);
    } else if (tipo === 'pizza') {
      g.fillStyle = '#d9822b'; g.beginPath(); g.arc(w / 2, h / 2, 85, 0, 7); g.fill();
      g.fillStyle = '#f4c542'; g.beginPath(); g.arc(w / 2, h / 2, 72, 0, 7); g.fill();
      g.fillStyle = '#b8322a';
      for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w / 2 + Math.cos(i) * 45, h / 2 + Math.sin(i * 1.7) * 45, 11, 0, 7); g.fill(); }
      g.fillStyle = '#7a3b12'; g.font = `900 34px ${FONTE}`; g.fillText('PIZZA', w / 2, h - 36);
    } else if (tipo === 'monstro') {
      g.fillStyle = '#5fbf4a'; g.beginPath(); g.ellipse(w / 2, h / 2, 70, 90, 0, 0, 7); g.fill();
      g.fillStyle = '#ffeb3b'; g.beginPath(); g.arc(w / 2 - 25, h / 2 - 20, 14, 0, 7); g.arc(w / 2 + 25, h / 2 - 20, 14, 0, 7); g.fill();
      g.fillStyle = '#111'; g.fillRect(w / 2 - 35, h / 2 + 30, 70, 12);
    } else {
      g.fillStyle = '#f08a24'; g.fillRect(40, 140, 176, 90);
      g.fillStyle = '#f3e3c3'; g.fillRect(40, 140, 176, 40);
      g.fillStyle = '#8fd0ff'; g.fillRect(60, 150, 40, 26); g.fillRect(110, 150, 40, 26); g.fillRect(160, 150, 40, 26);
      g.fillStyle = '#222'; g.beginPath(); g.arc(80, 232, 20, 0, 7); g.arc(180, 232, 20, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `900 34px ${FONTE}`; g.fillText('GOAT VAN', w / 2, 70);
    }
  });
}

function texBrilho(cor) {
  return canvas(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, cor); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

function texSombraContato() {
  return canvas(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

function texFolha() {
  return canvas(128, 128, (g, w, h) => {
    g.translate(w / 2, h / 2 + 30);
    g.fillStyle = '#3f9b3a';
    for (let i = -3; i <= 3; i++) {
      g.save(); g.rotate(i * 0.42);
      const len = 58 - Math.abs(i) * 10;
      g.beginPath(); g.ellipse(0, -len / 2, 7, len / 2, 0, 0, 7); g.fill();
      g.restore();
    }
  });
}

function placaChao(pai, texto, x, z, rot = 0) {
  const tex = canvas(512, 128, (g) => {
    g.fillStyle = 'rgba(18,22,34,0.82)';
    g.beginPath(); g.roundRect(8, 14, 496, 100, 50); g.fill();
    g.fillStyle = '#ffffff'; g.font = `700 62px ${FONTE}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(texto, 256, 68);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rot;
  m.position.set(x, 0.04, z);
  pai.add(m);
}

// ---------- objetos ----------

function planta(pai, nav, x, z, alto = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  cil(g, 0.26, 0.2, 0.42, 8, '#b5562f', 0, 0.21, 0);
  cil(g, 0.28, 0.28, 0.06, 8, '#9c4724', 0, 0.42, 0);
  cil(g, 0.22, 0.22, 0.03, 8, '#3a2716', 0, 0.44, 0);
  const verdes = ['#2f8a3c', '#3aa14a', '#2a7a35'];
  for (let i = 0; i < 3; i++) {
    const c = malha(g, new THREE.ConeGeometry(0.42 - i * 0.1, 0.75 * alto, 7), mat(verdes[i]), 0, 0.8 + i * 0.42 * alto, 0);
    c.rotation.y = i * 0.6;
  }
  pai.add(g);
  nav.bloquear(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
}

function livros(pai, r, x, y, z, larguraZ) {
  const cores = ['#c0392b', '#2e86c1', '#27ae60', '#f39c12', '#8e44ad', '#16a085', '#d35400', '#ecf0f1', '#34495e', '#b03a6b'];
  let p = -larguraZ / 2 + 0.03;
  while (p < larguraZ / 2 - 0.05) {
    const lw = 0.06 + r() * 0.07;
    const lh = 0.28 + r() * 0.14;
    if (r() > 0.1) {
      const b = caixa(pai, 0.3, lh, lw, cores[Math.floor(r() * cores.length)], x, y + lh / 2, z + p + lw / 2, { sombra: false });
      if (r() > 0.93) b.rotation.x = 0.22;
    }
    p += lw + 0.008;
  }
}

function dinheiro(pai, r, x, y, z, n = 1) {
  for (let i = 0; i < n; i++) {
    const b = caixa(pai, 0.3, 0.05 + r() * 0.05, 0.14, '#4f9a4a', x + (r() - 0.5) * 0.3, y + 0.03, z + (r() - 0.5) * 0.3, { sombra: false });
    b.rotation.y = r() * Math.PI;
    caixa(b, 0.06, 0.012, 0.145, '#d8e8c8', 0, 0.03, 0, { sombra: false });
  }
}

function cartao(pai, r, x, y, z) {
  const cores = ['#f2c14e', '#2e86c1', '#e74c3c', '#1abc9c', '#9b59b6', '#ecf0f1'];
  const c = caixa(pai, 0.2, 0.01, 0.13, cores[Math.floor(r() * cores.length)], x, y + 0.006, z, { sombra: false });
  c.rotation.y = r() * Math.PI;
}

// ---------- montagem ----------

export function construirEscritorio(scene) {
  const raiz = new THREE.Group();
  scene.add(raiz);
  const nav = new Nav({ minX: -17.2, maxX: 14.4, minZ: -7.4, maxZ: 7.6, celula: 0.4 });
  const r = rnd(42);
  const piscando = [];
  const luzes = [];

  const W = 14, D = 7; // metade da largura e da profundidade
  // lado de fora só existe na frente da porta
  nav.bloquear(-17.2, -7.4, -14.0, 3.3, 0);
  nav.bloquear(-17.2, 5.1, -14.0, 7.6, 0);

  // ---------- piso, paredes ----------
  const piso = malha(raiz, new THREE.BoxGeometry(W * 2, 0.24, D * 2), new THREE.MeshStandardMaterial({ map: texPiso(), roughness: 0.75 }), 0, -0.12, 0, { sombra: false });
  piso.receiveShadow = true;
  caixa(raiz, W * 2 + 0.3, 0.1, D * 2 + 0.3, '#3b2a1e', 0, -0.2, 0, { sombra: false });
  caixa(raiz, 3, 0.1, 1.8, '#6f7682', -15.5, -0.05, 4.2, { sombra: false });

  const corParede = '#e9e1d2';
  const corLateral = '#e2d8c6';
  const H = 4.2;
  caixa(raiz, W * 2 + 0.4, H, 0.24, corParede, 0, H / 2, -D - 0.12);
  caixa(raiz, 0.24, H, D * 2, corLateral, W + 0.12, H / 2, 0);
  caixa(raiz, 0.24, H, 10.4, corLateral, -W - 0.12, H / 2, -1.8);
  caixa(raiz, 0.24, H, 2.0, corLateral, -W - 0.12, H / 2, 6.0);
  caixa(raiz, 0.24, H - 2.4, 1.6, corLateral, -W - 0.12, 2.4 + (H - 2.4) / 2, 4.2);
  caixa(raiz, W * 2, 0.16, 0.05, '#7b5b40', 0, 0.08, -D + 0.02, { sombra: false });
  caixa(raiz, 0.05, 0.16, D * 2, '#7b5b40', W - 0.02, 0.08, 0, { sombra: false });
  caixa(raiz, 0.05, 0.16, 10.4, '#7b5b40', -W + 0.02, 0.08, -1.8, { sombra: false });
  caixa(raiz, W * 2 + 0.5, 0.08, 0.3, '#cfc4b0', 0, H, -D - 0.12, { sombra: false });
  caixa(raiz, 0.3, 0.08, D * 2, '#cfc4b0', W + 0.12, H, 0, { sombra: false });
  caixa(raiz, 0.3, 0.08, D * 2, '#cfc4b0', -W - 0.12, H, 0, { sombra: false });
  nav.bloquear(-W - 0.3, -D - 0.4, W + 0.4, -D + 0.05, 0.3);
  nav.bloquear(W - 0.05, -D, W + 0.4, D + 0.6, 0.3);
  nav.bloquear(-W - 0.3, -D, -W + 0.05, 3.35, 0.3);
  nav.bloquear(-W - 0.3, 5.05, -W + 0.05, D + 0.6, 0.3);

  // porta (batente + folha aberta) e placa ENTRADA
  caixa(raiz, 0.34, 2.4, 0.14, '#5a3a22', -W - 0.1, 1.2, 3.33);
  caixa(raiz, 0.34, 2.4, 0.14, '#5a3a22', -W - 0.1, 1.2, 5.07);
  caixa(raiz, 0.34, 0.14, 1.88, '#5a3a22', -W - 0.1, 2.4, 4.2);
  caixa(raiz, 0.05, 2.3, 1.6, '#160f0a', -W - 0.2, 1.15, 4.2, { sombra: false });
  const folha = caixa(raiz, 0.08, 2.28, 1.55, '#7a4a2a', -W + 0.55, 1.14, 2.75);
  folha.rotation.y = Math.PI / 2.3;
  caixa(raiz, 1.0, 0.03, 0.9, '#3d2a1c', -W + 0.6, 0.015, 4.2, { sombra: false });
  const placaEntrada = malha(raiz, new THREE.PlaneGeometry(1.3, 0.38), new THREE.MeshBasicMaterial({ map: texTexto('ENTRADA', { w: 512, h: 150, fundo: '#1f7a4f', fonte: `800 82px ${FONTE}` }) }), -W + 0.02, 2.85, 4.2, { sombra: false });
  placaEntrada.rotation.y = Math.PI / 2;

  // janelas (noite)
  const r2 = rnd(9);
  const vidroNoite = canvas(256, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#0c1430'); gr.addColorStop(1, '#22345e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 30; i++) g.fillRect(r2() * w, r2() * h * 0.6, 2, 2);
    g.fillStyle = '#0a0f1f';
    for (let x = 0; x < w; x += 34) { const bh = 40 + r2() * 60; g.fillRect(x, h - bh, 30, bh); }
    g.fillStyle = '#f5d76e';
    for (let i = 0; i < 18; i++) g.fillRect(r2() * w, h - 10 - r2() * 50, 4, 5);
  });
  const matVidro = new THREE.MeshBasicMaterial({ map: vidroNoite });
  for (const x of [-7.5, 8.6]) {
    caixa(raiz, 2.5, 1.5, 0.1, '#3b4250', x, 2.35, -D + 0.02);
    malha(raiz, new THREE.PlaneGeometry(2.3, 1.3), matVidro, x, 2.35, -D + 0.08, { sombra: false });
    caixa(raiz, 0.07, 1.3, 0.06, '#3b4250', x, 2.35, -D + 0.1, { sombra: false });
    caixa(raiz, 2.7, 0.08, 0.25, '#d8cfbe', x, 1.57, -D + 0.12);
  }
  {
    caixa(raiz, 0.1, 1.5, 2.2, '#3b4250', W - 0.02, 2.35, 0.2);
    const v = malha(raiz, new THREE.PlaneGeometry(2.0, 1.3), matVidro, W - 0.08, 2.35, 0.2, { sombra: false });
    v.rotation.y = -Math.PI / 2;
  }

  // letreiro na parede do fundo
  const letreiro = malha(raiz, new THREE.PlaneGeometry(8.4, 1.5), new THREE.MeshBasicMaterial({
    map: texTexto('GOATOFFICE S/A', { w: 1400, h: 250, cor: '#f39a2b', contorno: '#3a1f5c', contornoLarg: 22, fonte: `900 170px "Segoe UI Black", ${FONTE}` }), transparent: true,
  }), 0, 3.45, -D + 0.04, { sombra: false });
  letreiro.renderOrder = 1;

  // brilhos coloridos nas paredes (aditivos, baratos)
  const brilho = (cor, x, y, z, s, rotY = 0) => {
    const m = malha(raiz, new THREE.PlaneGeometry(s, s * 0.8), new THREE.MeshBasicMaterial({ map: texBrilho(cor), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), x, y, z, { sombra: false, recebe: false });
    m.rotation.y = rotY;
    m.renderOrder = 2;
  };
  brilho('rgba(80,255,120,0.55)', 9.5, 2.4, -D + 0.06, 10);
  brilho('rgba(80,255,120,0.45)', W - 0.06, 2.2, -4.5, 9, -Math.PI / 2);
  brilho('rgba(190,90,255,0.6)', W - 0.06, 2.6, -0.6, 6, -Math.PI / 2);
  brilho('rgba(80,255,140,0.28)', -W + 0.06, 2.8, -3.5, 7, Math.PI / 2);

  // luzes coloridas (algumas desligam na qualidade Baixa)
  const luzVerde = new THREE.PointLight('#3dff7a', 22, 15, 1.6);
  luzVerde.position.set(9.5, 3.0, -5.2);
  scene.add(luzVerde);
  const luzRoxa = new THREE.PointLight('#c04dff', 14, 9, 1.6);
  luzRoxa.position.set(12.8, 2.8, -0.8);
  scene.add(luzRoxa); luzes.push(luzRoxa);
  const luzAbajur = new THREE.PointLight('#ffc477', 9, 8, 1.6);
  luzAbajur.position.set(9.6, 1.9, 5.6);
  scene.add(luzAbajur); luzes.push(luzAbajur);

  // ---------- van retrô na parede esquerda (pintura em relevo) ----------
  {
    const v = new THREE.Group();
    v.position.set(-W + 0.06, 2.55, -4.2);
    v.rotation.y = Math.PI / 2;
    raiz.add(v);
    const laranja = '#f08a24', creme = '#f3e3c3';
    caixa(v, 4.2, 1.2, 0.12, laranja, 0, -0.1, 0.06, { sombra: false });
    caixa(v, 4.0, 0.55, 0.13, creme, -0.1, 0.62, 0.06, { sombra: false });
    caixa(v, 0.9, 1.7, 0.14, laranja, 1.75, 0.15, 0.07, { sombra: false });
    for (const x of [-1.5, -0.6, 0.3]) caixa(v, 0.75, 0.45, 0.02, '#7fc6f0', x, 0.62, 0.135, { sombra: false });
    caixa(v, 0.6, 0.5, 0.02, '#7fc6f0', 1.7, 0.6, 0.15, { sombra: false });
    caixa(v, 2.4, 0.12, 0.02, '#2f6f8a', -0.4, 0.15, 0.13, { sombra: false });
    for (const x of [-1.3, 1.3]) {
      cil(v, 0.38, 0.38, 0.16, 14, '#1d1d1d', x, -0.72, 0.1, { sombra: false }).rotation.x = Math.PI / 2;
      cil(v, 0.16, 0.16, 0.18, 10, '#c9c9c9', x, -0.72, 0.1, { sombra: false }).rotation.x = Math.PI / 2;
    }
    caixa(v, 0.2, 0.15, 0.03, '#ffe58a', 2.18, -0.25, 0.13, { sombra: false });
    const logo = malha(v, new THREE.PlaneGeometry(1.6, 0.42), new THREE.MeshBasicMaterial({ map: texTexto('GOAT VAN', { w: 512, h: 140, cor: '#3a1f5c', fonte: `900 96px ${FONTE}` }), transparent: true }), -0.5, -0.15, 0.14, { sombra: false });
    logo.renderOrder = 1;
  }

  // pôsteres
  const poster = (tipo, x, y, z, rotY, w = 0.9) => {
    const m = malha(raiz, new THREE.PlaneGeometry(w, w * 1.33), new THREE.MeshBasicMaterial({ map: texPoster(tipo) }), x, y, z, { sombra: false });
    m.rotation.y = rotY;
  };
  poster('fantasma', -5.6, 2.5, -D + 0.05, 0);
  poster('bode', -4.5, 2.4, -D + 0.05, 0, 0.8);
  poster('fantasma', 5.6, 2.6, -D + 0.05, 0, 0.75);
  poster('monstro', 6.5, 2.65, -D + 0.05, 0, 0.75);
  poster('pizza', 10.2, 2.7, -D + 0.05, 0, 0.75);
  poster('van', -W + 0.05, 1.6, 6.3, Math.PI / 2, 0.8);
  poster('bode', W - 0.05, 2.3, 2.0, -Math.PI / 2, 0.75);

  // ---------- quadro branco "esquemas" (reunião) ----------
  const reuniao = [];
  let quadroAlvo, quadroRealce, quadroTela;
  {
    caixa(raiz, 5.4, 2.0, 0.1, '#c9cfd6', -0.2, 2.15, -D + 0.06);
    // área de clique (invisível) e brilho ao passar o mouse: abrem o quadro de projetos
    quadroAlvo = malha(raiz, new THREE.BoxGeometry(5.4, 2.0, 0.3), new THREE.MeshBasicMaterial({ visible: false }), -0.2, 2.15, -D + 0.12, { sombra: false, recebe: false });
    quadroAlvo.userData.dinamico = true;
    quadroRealce = malha(raiz, new THREE.PlaneGeometry(6.0, 2.6), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, depthWrite: false }), -0.2, 2.15, -D + 0.115, { sombra: false, recebe: false });
    quadroRealce.userData.dinamico = true;
    quadroRealce.visible = false;
    malha(raiz, new THREE.PlaneGeometry(5.2, 1.82), new THREE.MeshBasicMaterial({ map: texQuadroBranco() }), -0.2, 2.15, -D + 0.12, { sombra: false });
    // superfície onde o quadro de projetos é escrito (cobre o desenho "esquemas" enquanto aparece)
    quadroTela = malha(raiz, new THREE.PlaneGeometry(5.2, 1.82), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, toneMapped: false }), -0.2, 2.15, -D + 0.123, { sombra: false, recebe: false });
    quadroTela.userData.dinamico = true;
    quadroTela.visible = false;
    caixa(raiz, 5.2, 0.05, 0.16, '#9aa3ad', -0.2, 1.12, -D + 0.16);
    for (const [x, c] of [[-1.4, '#e53935'], [-1.2, '#1e88e5'], [-1.0, '#222']]) {
      cil(raiz, 0.025, 0.025, 0.16, 6, c, x, 1.17, -D + 0.17, { sombra: false }).rotation.z = Math.PI / 2;
    }
    for (let i = 0; i < 4; i++) reuniao.push({ x: -2.2 + i * 1.35, z: -5.65, rot: Math.PI, sentado: false });
  }
  placaChao(raiz, 'Reunião', -0.2, -4.75);

  // balcão de potes e mesinha redonda (fundo à esquerda)
  {
    caixa(raiz, 2.4, 0.9, 0.8, '#2bb3a3', -5.2, 0.45, -6.35);
    caixa(raiz, 2.5, 0.08, 0.9, '#f08a24', -5.2, 0.93, -6.35);
    for (let i = 0; i < 3; i++) {
      const x = -6.0 + i * 0.8;
      cil(raiz, 0.16, 0.16, 0.34, 10, '#cfe9e3', x, 1.14, -6.35, { extra: { transparent: true, opacity: 0.6, roughness: 0.15 } });
      cil(raiz, 0.12, 0.12, 0.2, 8, '#3f7a3a', x, 1.07, -6.35);
      cil(raiz, 0.17, 0.17, 0.06, 10, '#6b5a4a', x, 1.33, -6.35);
    }
    nav.bloquear(-6.45, -6.8, -3.95, -5.9, 0.25);
    cil(raiz, 0.55, 0.55, 0.06, 14, '#d9b48a', -8.4, 1.0, -5.2);
    cil(raiz, 0.06, 0.06, 1.0, 6, '#5b4636', -8.4, 0.5, -5.2);
    cil(raiz, 0.32, 0.32, 0.05, 12, '#5b4636', -8.4, 0.025, -5.2);
    nav.bloquear(-8.95, -5.75, -7.85, -4.65, 0.2);
  }

  // ---------- estantes (Read/Grep) na parede esquerda ----------
  const ler = [];
  for (const zc of [-5.6, -3.2, -0.8]) {
    const g = new THREE.Group();
    g.position.set(-W + 0.38, 0, zc);
    raiz.add(g);
    const madeira = '#5a3a22';
    caixa(g, 0.6, 2.6, 0.08, madeira, 0, 1.3, -1.12);
    caixa(g, 0.6, 2.6, 0.08, madeira, 0, 1.3, 1.12);
    caixa(g, 0.06, 2.6, 2.3, '#4a2f1b', -0.27, 1.3, 0);
    caixa(g, 0.6, 0.08, 2.3, madeira, 0, 2.62, 0);
    for (let n = 0; n < 5; n++) {
      const y = 0.08 + n * 0.5;
      caixa(g, 0.58, 0.05, 2.22, madeira, 0, y, 0, { sombra: false });
      livros(g, r, 0.04, y + 0.025, 0, 2.15);
    }
    nav.bloquear(-W, zc - 1.2, -W + 0.75, zc + 1.2, 0.25);
    for (const dz of [-0.55, 0.55]) ler.push({ x: -W + 1.35, z: zc + dz, rot: -Math.PI / 2, sentado: false });
  }
  placaChao(raiz, 'Estante', -11.3, 1.2, 0);
  {
    const p = new THREE.Group();
    p.position.set(-9.6, 0, -2.0);
    p.rotation.y = 0.45;
    raiz.add(p);
    caixa(p, 0.12, 2.0, 1.6, '#2a9d8f', 0, 1.1, 0);
    caixa(p, 0.14, 0.08, 1.7, '#f08a24', 0, 2.12, 0);
    caixa(p, 0.5, 0.06, 0.1, '#333', 0, 0.03, -0.7);
    caixa(p, 0.5, 0.06, 0.1, '#333', 0, 0.03, 0.7);
    nav.bloquear(-10.1, -2.8, -9.1, -1.2, 0.2);
  }

  // ---------- mesas sobre o tapete azul ----------
  const tapete = malha(raiz, new THREE.BoxGeometry(15.4, 0.03, 7.4), new THREE.MeshStandardMaterial({ map: texTapete('#2f4d8a', '#22396a', '#5f86c9'), roughness: 0.95 }), -0.6, 0.015, -0.1, { sombra: false });
  tapete.receiveShadow = true;
  const mesas = [];
  const texCod = texCodigo();
  const xs = [-6.6, -3.6, -0.6, 2.4, 5.4];
  const zs = [-2.2, 1.6];
  for (const z of zs) {
    for (const x of xs) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      raiz.add(g);
      caixa(g, 1.7, 0.08, 0.85, '#e3c28f', 0, 0.76, 0);
      caixa(g, 1.72, 0.03, 0.87, '#b8935f', 0, 0.71, 0, { sombra: false });
      for (const lx of [-0.8, 0.8]) {
        caixa(g, 0.05, 0.72, 0.05, '#3a3f4a', lx, 0.36, -0.36);
        caixa(g, 0.05, 0.72, 0.05, '#3a3f4a', lx, 0.36, 0.36);
        caixa(g, 0.05, 0.05, 0.75, '#3a3f4a', lx, 0.06, 0);
      }
      caixa(g, 1.6, 0.45, 0.03, '#c9a57a', 0, 0.48, -0.4, { sombra: false });
      caixa(g, 0.32, 0.03, 0.2, '#22262e', 0, 0.81, -0.22);
      caixa(g, 0.06, 0.3, 0.05, '#22262e', 0, 0.96, -0.24);
      caixa(g, 0.92, 0.58, 0.06, '#1a1d24', 0, 1.33, -0.25);
      caixa(g, 0.6, 0.36, 0.08, '#22262e', 0, 1.33, -0.31, { sombra: false });
      const tela = malha(g, new THREE.PlaneGeometry(0.84, 0.5), new THREE.MeshStandardMaterial({ color: '#05070a', emissive: '#2bd65a', emissiveMap: texCod, emissiveIntensity: 0.55, roughness: 0.35 }), 0, 1.33, -0.218, { sombra: false });
      tela.userData.dinamico = true;
      caixa(g, 0.56, 0.025, 0.18, '#2c3038', 0, 0.81, 0.1);
      for (let k = 0; k < 3; k++) caixa(g, 0.5, 0.012, 0.035, '#5a606c', 0, 0.828, 0.05 + k * 0.05, { sombra: false });
      caixa(g, 0.07, 0.03, 0.11, '#2c3038', 0.42, 0.81, 0.12);
      if (r() > 0.35) dinheiro(g, r, -0.55, 0.8, 0.05, 1 + Math.floor(r() * 2));
      if (r() > 0.4) cartao(g, r, 0.55, 0.8, -0.1);
      if (r() > 0.5) cil(g, 0.05, 0.045, 0.11, 8, ['#e85d5d', '#5d9be8', '#f2c14e'][Math.floor(r() * 3)], -0.68, 0.855, -0.25);
      const cad = new THREE.Group();
      cad.position.set(0, 0, 0.9);
      g.add(cad);
      caixa(cad, 0.52, 0.09, 0.5, '#23262e', 0, 0.47, 0);
      caixa(cad, 0.5, 0.6, 0.08, '#23262e', 0, 0.85, 0.25).rotation.x = -0.08;
      for (const s of [-1, 1]) caixa(cad, 0.05, 0.05, 0.36, '#555b66', 0.27 * s, 0.66, 0.02);
      cil(cad, 0.035, 0.035, 0.38, 6, '#7b828e', 0, 0.24, 0);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566;
        caixa(cad, 0.04, 0.04, 0.3, '#555b66', Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, { sombra: false }).rotation.y = a;
        malha(cad, new THREE.SphereGeometry(0.035, 6, 4), mat('#1d1d1d'), Math.sin(a) * 0.29, 0.03, Math.cos(a) * 0.29, { sombra: false });
      }
      nav.bloquear(x - 0.86, z - 0.44, x + 0.86, z + 0.44, 0.25);
      mesas.push({ x, z: z + 0.92, rot: Math.PI, sentado: true, tela, ocupante: null });
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = -7.8 + r() * 14.4, z = -3.4 + r() * 6.8;
    if (r() > 0.5) dinheiro(raiz, r, x, 0.03, z); else cartao(raiz, r, x, 0.03, z);
  }
  for (const x of [-2.1, 3.9]) {
    caixa(raiz, 0.1, 1.9, 2.4, '#2a9d8f', x, 0.95, -2.0);
    caixa(raiz, 0.12, 0.06, 2.5, '#1f7a6f', x, 1.92, -2.0);
    caixa(raiz, 0.1, 1.9, 2.4, '#2a9d8f', x, 0.95, 1.8);
    caixa(raiz, 0.12, 0.06, 2.5, '#1f7a6f', x, 1.92, 1.8);
    nav.bloquear(x - 0.06, -3.2, x + 0.06, -0.8, 0.25);
    nav.bloquear(x - 0.06, 0.6, x + 0.06, 3.0, 0.25);
  }

  // ---------- terminal (Bash) + racks, fundo à direita ----------
  const terminal = [];
  {
    caixa(raiz, 3.6, 0.95, 0.8, '#1d2128', 6.6, 0.475, -6.4);
    caixa(raiz, 3.7, 0.06, 0.9, '#2a2f38', 6.6, 0.98, -6.4);
    const texTerm = texCodigo();
    const matTerm = new THREE.MeshStandardMaterial({ color: '#020402', emissive: '#3dff7a', emissiveMap: texTerm, emissiveIntensity: 0.85 });
    for (let i = 0; i < 2; i++) {
      const x = 5.9 + i * 1.4;
      caixa(raiz, 0.06, 0.32, 0.06, '#111', x, 1.17, -6.55);
      caixa(raiz, 1.0, 0.64, 0.06, '#0e1014', x, 1.6, -6.58);
      malha(raiz, new THREE.PlaneGeometry(0.92, 0.56), matTerm, x, 1.6, -6.545, { sombra: false, recebe: false });
      caixa(raiz, 0.55, 0.025, 0.18, '#22262e', x, 1.02, -6.15);
    }
    for (let i = 0; i < 3; i++) terminal.push({ x: 5.4 + i * 1.2, z: -5.45, rot: Math.PI, sentado: false });
    nav.bloquear(4.75, -6.85, 8.45, -5.95, 0.3);
    const matsPisca = [0, 1, 2].map((k) => {
      const m = new THREE.MeshBasicMaterial({ color: k === 1 ? '#ffb020' : '#3dff7a' });
      piscando.push({ mat: m, fase: k * 2.1, vel: 1.4 + k });
      return m;
    });
    for (const x of [9.3, 10.25]) {
      caixa(raiz, 0.88, 2.3, 0.9, '#15181d', x, 1.15, -6.45);
      for (let k = 0; k < 8; k++) {
        caixa(raiz, 0.76, 0.18, 0.02, '#262a33', x, 0.35 + k * 0.25, -5.99, { sombra: false });
        malha(raiz, new THREE.BoxGeometry(0.05, 0.05, 0.02), matsPisca[Math.floor(r() * 3)], x + 0.28, 0.35 + k * 0.25, -5.975, { sombra: false });
        malha(raiz, new THREE.BoxGeometry(0.05, 0.05, 0.02), matsPisca[Math.floor(r() * 3)], x + 0.2, 0.35 + k * 0.25, -5.975, { sombra: false });
      }
    }
    nav.bloquear(8.8, -6.95, 10.75, -5.95, 0.3);
  }
  placaChao(raiz, 'Terminal', 6.6, -4.55);
  planta(raiz, nav, 11.3, -6.4, 1.0);

  // ---------- canto da web: telão com gráfico + quadro-negro de números ----------
  const web = [];
  {
    caixa(raiz, 0.12, 1.9, 3.0, '#101318', W - 0.07, 2.0, -3.2);
    const tv = malha(raiz, new THREE.PlaneGeometry(2.8, 1.7), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: texGrafico(), emissiveIntensity: 0.9 }), W - 0.14, 2.0, -3.2, { sombra: false });
    tv.rotation.y = -Math.PI / 2;
    cil(raiz, 0.04, 0.04, 1.8, 8, null, W - 0.15, 3.25, -0.9, { material: new THREE.MeshBasicMaterial({ color: '#e7a6ff' }), sombra: false }).rotation.x = Math.PI / 2;
    const q = new THREE.Group();
    q.position.set(9.4, 0, -3.6);
    q.rotation.y = -0.5;
    raiz.add(q);
    caixa(q, 2.3, 1.6, 0.08, '#6b4b33', 0, 1.6, 0);
    malha(q, new THREE.PlaneGeometry(2.15, 1.45), new THREE.MeshBasicMaterial({ map: texQuadroNegro() }), 0, 1.6, 0.045, { sombra: false });
    for (const s of [-1, 1]) caixa(q, 0.06, 2.4, 0.06, '#5a3a22', 1.05 * s, 1.2, -0.25).rotation.x = 0.12;
    nav.bloquear(8.3, -4.3, 10.5, -2.9, 0.15);
    for (let i = 0; i < 3; i++) web.push({ x: 12.5, z: -4.2 + i * 1.0, rot: Math.PI / 2, sentado: false });
    web.push({ x: 9.9, z: -2.3, rot: Math.PI + 0.5, sentado: false });
    caixa(raiz, 0.45, 0.95, 0.45, '#e8eef3', 13.4, 0.475, 0.6);
    cil(raiz, 0.2, 0.2, 0.55, 12, '#8fd0ff', 13.4, 1.25, 0.6, { extra: { transparent: true, opacity: 0.7, roughness: 0.1 } });
    nav.bloquear(13.1, 0.3, 13.7, 0.9, 0.2);
  }
  placaChao(raiz, 'Web', 11.6, -1.0, -Math.PI / 2);

  // ---------- cantinho do café ----------
  const descanso = [];
  {
    const tap = malha(raiz, new THREE.CylinderGeometry(2.4, 2.4, 0.025, 28), new THREE.MeshStandardMaterial({ map: texTapete('#b3352c', '#8e2620', '#e0644f'), roughness: 0.95 }), 11.0, 0.015, 4.6, { sombra: false });
    tap.receiveShadow = true;
    const azul = '#2f5f8f', azulEsc = '#244a70';
    caixa(raiz, 1.0, 0.45, 3.4, azulEsc, 13.4, 0.225, 4.6);
    caixa(raiz, 0.3, 1.0, 3.4, azul, 13.82, 0.6, 4.6);
    for (const z of [2.85, 6.35]) caixa(raiz, 1.0, 0.7, 0.28, azul, 13.4, 0.35, z);
    for (const z of [3.6, 4.6, 5.6]) caixa(raiz, 0.85, 0.14, 0.95, '#3b74ad', 13.32, 0.52, z);
    caixa(raiz, 0.15, 0.4, 0.5, '#f2c14e', 13.6, 0.8, 3.3).rotation.x = 0.2;
    nav.bloquear(12.9, 2.7, 13.95, 6.5, 0.25);
    for (const z of [3.6, 4.6, 5.6]) descanso.push({ x: 13.05, z, rot: -Math.PI / 2, sentado: true, sofa: true });
    {
      const p = new THREE.Group();
      p.position.set(8.9, 0, 4.4);
      p.rotation.y = 0.35;
      raiz.add(p);
      caixa(p, 0.95, 0.45, 0.95, '#e0a43b', 0, 0.225, 0);
      caixa(p, 0.25, 1.0, 0.95, '#c88d2a', -0.38, 0.5, 0);
      for (const s of [-1, 1]) caixa(p, 0.8, 0.62, 0.2, '#c88d2a', 0.05, 0.31, 0.42 * s);
      caixa(p, 0.7, 0.12, 0.7, '#f0b84f', 0.05, 0.5, 0);
      nav.bloquear(8.3, 3.8, 9.5, 5.0, 0.15);
      descanso.push({ x: 9.05, z: 4.35, rot: Math.PI / 2 + 0.35, sentado: true, sofa: true });
    }
    caixa(raiz, 1.1, 0.07, 0.75, '#e8d8b8', 11.3, 0.42, 4.7);
    for (const [dx, dz] of [[-0.48, -0.3], [0.48, -0.3], [-0.48, 0.3], [0.48, 0.3]]) caixa(raiz, 0.05, 0.4, 0.05, '#5b4636', 11.3 + dx, 0.2, 4.7 + dz);
    cil(raiz, 0.05, 0.045, 0.1, 8, '#ffffff', 11.1, 0.5, 4.55);
    cil(raiz, 0.05, 0.045, 0.1, 8, '#e85d5d', 11.5, 0.5, 4.85);
    nav.bloquear(10.7, 4.25, 11.9, 5.15, 0.15);
    cil(raiz, 0.2, 0.25, 0.05, 10, '#2b2b2b', 9.6, 0.025, 5.9);
    cil(raiz, 0.025, 0.025, 1.55, 6, '#2b2b2b', 9.6, 0.8, 5.9);
    cil(raiz, 0.18, 0.32, 0.38, 12, null, 9.6, 1.65, 5.9, { material: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffcf80', emissiveIntensity: 0.9 }) });
    nav.bloquear(9.35, 5.65, 9.85, 6.15, 0.15);
    caixa(raiz, 0.8, 1.0, 1.6, '#f4f4f2', 13.5, 0.5, 1.75);
    caixa(raiz, 0.85, 0.06, 1.65, '#9aa3ad', 13.5, 1.03, 1.75);
    caixa(raiz, 0.45, 0.55, 0.42, '#23262e', 13.55, 1.33, 1.4);
    cil(raiz, 0.05, 0.04, 0.1, 8, '#ffffff', 13.4, 1.11, 1.95);
    caixa(raiz, 0.1, 0.08, 0.04, '#ff5a36', 13.3, 1.4, 1.4, { sombra: false });
    nav.bloquear(13.05, 0.9, 13.95, 2.6, 0.25);
    descanso.push({ x: 12.3, z: 1.6, rot: Math.PI / 2, sentado: false, cafe: true });
    descanso.push({ x: 12.3, z: 0.6, rot: Math.PI / 2, sentado: false, cafe: true });
    descanso.push({ x: 10.4, z: 6.5, rot: Math.PI * 0.8, sentado: false, cafe: true });
    descanso.push({ x: 11.4, z: 3.2, rot: 0, sentado: false, cafe: true });
    const cq = malha(raiz, new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: canvas(320, 240, (g, w, h) => {
      g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1f2f25'; g.fillRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#f4f1e6'; g.font = `italic 600 34px ${FONTE}`; g.textAlign = 'center'; g.fillText('cantinho do café', w / 2, 70);
      g.strokeStyle = '#f4f1e6'; g.lineWidth = 4; g.strokeRect(w / 2 - 30, 110, 50, 50);
      g.beginPath(); g.arc(w / 2 + 30, 135, 14, -1.4, 1.4); g.stroke();
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w / 2 - 15 + i * 12, 100); g.quadraticCurveTo(w / 2 - 5 + i * 12, 90, w / 2 - 15 + i * 12, 80); g.stroke(); }
    }) }), W - 0.05, 2.5, 4.6, { sombra: false });
    cq.rotation.y = -Math.PI / 2;
  }
  placaChao(raiz, 'Café', 11.6, 7.0);
  planta(raiz, nav, 13.5, 7.0, 1.0);

  // ---------- bancadas da frente ----------
  const matFolha = new THREE.MeshStandardMaterial({ map: texFolha(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
  const folhaChao = (x, y, z, s = 0.5) => {
    const f = malha(raiz, new THREE.PlaneGeometry(s, s), matFolha, x, y, z, { sombra: false });
    f.rotation.x = -Math.PI / 2; f.rotation.z = r() * 6;
  };
  const bancada = (x, z, w, corTampo, corBase) => {
    caixa(raiz, w, 0.08, 1.0, corTampo, x, 0.86, z);
    caixa(raiz, w - 0.1, 0.76, 0.9, corBase, x, 0.41, z);
    nav.bloquear(x - w / 2, z - 0.5, x + w / 2, z + 0.5, 0.25);
  };
  bancada(-6.0, 5.6, 3.8, '#2bb3a3', '#239488');
  bancada(0.4, 5.6, 3.2, '#f08a24', '#d9741a');
  bancada(6.2, 5.6, 4.4, '#9aa3ad', '#2bb3a3');
  for (const [x, z] of [[-6.8, 5.5], [-6.3, 5.7], [0.0, 5.5], [0.4, 5.7]]) {
    cil(raiz, 0.14, 0.14, 0.3, 10, '#cfe9e3', x, 1.05, z, { extra: { transparent: true, opacity: 0.6, roughness: 0.15 } });
    cil(raiz, 0.15, 0.15, 0.06, 10, '#6b5a4a', x, 1.23, z);
  }
  for (const x of [-5.3, 1.2]) cil(raiz, 0.2, 0.2, 0.06, 10, '#888', x, 0.93, 5.5);
  folhaChao(-5.6, 0.92, 5.6, 0.6);
  folhaChao(0.9, 0.92, 5.6, 0.6);
  folhaChao(-3.2, 0.03, 4.6);
  folhaChao(-10.6, 0.03, 3.2);
  folhaChao(-1.6, 0.03, 6.8);
  // mesa dos celulares
  const telasCel = [0, 1, 2].map((k) => new THREE.MeshBasicMaterial({ color: ['#3a7bd5', '#2bb3a3', '#6c5ce7'][k] }));
  for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) {
    const x = 4.35 + i * 0.27, z = 5.3 + j * 0.45;
    caixa(raiz, 0.2, 0.03, 0.36, '#15171c', x, 0.915, z, { sombra: false });
    malha(raiz, new THREE.BoxGeometry(0.17, 0.005, 0.31), telasCel[Math.floor(r() * 3)], x, 0.932, z, { sombra: false });
  }
  planta(raiz, nav, -12.9, 6.6, 0.9);
  planta(raiz, nav, -12.8, -6.5, 1.1);

  // sombras de contato (escurecem a base dos móveis, 1 desenho só)
  const matContato = new THREE.MeshBasicMaterial({ map: texSombraContato(), transparent: true, depthWrite: false });
  const contato = (x, z, w, d) => {
    const m = malha(raiz, new THREE.PlaneGeometry(w, d), matContato, x, 0.035, z, { sombra: false, recebe: false });
    m.rotation.x = -Math.PI / 2;
  };
  for (const z of zs) for (const x of xs) contato(x, z, 2.3, 1.3);
  contato(13.3, 4.6, 1.8, 4.2); contato(-W + 0.4, -3.2, 1.4, 7.8); contato(6.6, -6.3, 4.4, 1.4);
  contato(9.8, -6.3, 2.6, 1.4); contato(-6.0, 5.6, 4.4, 1.5); contato(0.4, 5.6, 3.8, 1.5); contato(6.2, 5.6, 5.0, 1.5);
  contato(-5.2, -6.3, 3, 1.3);

  // relógio de parede (ponteiros com a hora real)
  const relogio = new THREE.Group();
  relogio.position.set(3.4, 3.0, -D + 0.06);
  raiz.add(relogio);
  cil(relogio, 0.34, 0.34, 0.06, 20, '#ffffff', 0, 0, 0).rotation.x = Math.PI / 2;
  cil(relogio, 0.36, 0.36, 0.04, 20, '#3a1f5c', 0, 0, -0.01).rotation.x = Math.PI / 2;
  const ponteiroH = new THREE.Group(); ponteiroH.position.z = 0.04; relogio.add(ponteiroH);
  const ponteiroM = new THREE.Group(); ponteiroM.position.z = 0.05; relogio.add(ponteiroM);
  caixa(ponteiroH, 0.04, 0.18, 0.01, '#222', 0, 0.09, 0, { sombra: false });
  caixa(ponteiroM, 0.03, 0.27, 0.01, '#222', 0, 0.135, 0, { sombra: false });
  ponteiroH.userData.dinamico = true; ponteiroM.userData.dinamico = true;

  const extras = [];
  for (let i = 0; i < 10; i++) extras.push({ x: -6.6 + (i % 5) * 3 + 1.5, z: i < 5 ? -0.3 : 3.6, rot: Math.PI, sentado: false });

  mesclarEstaticos(raiz);

  function atualizar(t) {
    for (const p of piscando) p.mat.visible = Math.sin(t * p.vel + p.fase) > -0.5;
    const d = new Date();
    ponteiroM.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2;
    ponteiroH.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;
  }

  return {
    nav,
    pontos: { mesas, ler, terminal, web, reuniao, descanso, extras },
    porta: { dentro: { x: -W + 1.2, z: 4.2 }, fora: { x: -16.6, z: 4.2 } },
    luzes,
    quadro: { alvo: quadroAlvo, realce: quadroRealce, tela: quadroTela, largura: 5.2, altura: 1.82 },
    atualizar,
  };
}
