// Personagens cartoon originais, feitos por código, com juntas (ombro, cotovelo,
// quadril, joelho), rosto que pisca e muda de expressão.
// Cada parte articulada vira 1 desenho (cores por vértice), para pesar pouco.
import * as THREE from '../vendor/three.module.min.js';
import { mesclarFilhos } from './mesclar.js';
import { obterModelo, geometriaDaParte } from './modelos.js';

const SOMBRA_MAT = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false });
const PELES = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const cacheMat = new Map();
function cor(c) {
  if (!cacheMat.has(c)) cacheMat.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
  return cacheMat.get(c);
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function m(pai, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, typeof c === 'string' ? cor(c) : c);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  pai.add(mesh);
  return mesh;
}
const esfera = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
const capsula = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10);
const cilindro = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const caixa = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function grupo(pai, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  pai.add(g);
  return g;
}

// Variações quando há vários do mesmo tipo
const VARIACOES = ['#e53935', '#1e88e5', '#43a047', '#8e24aa', '#fb8c00', '#00897b'];

export class Boneco {
  constructor(id, info, variante = 0) {
    this.id = id;
    this.info = info;
    const h = hash(id);
    this.fase = (h % 1000) / 160;
    this.proximaPiscada = 1 + (h % 30) / 10;
    this.variante = variante;
    const forma = info.forma || 'humano';
    this.forma = forma;
    const pele = info.pele || PELES[h % PELES.length];
    const destaque = variante > 0 ? VARIACOES[(variante - 1 + (h % 3)) % VARIACOES.length] : info.destaque;

    // proporções
    const P = forma === 'cao'
      ? { quadril: 0.6, coxa: 0.26, canela: 0.26, troncoH: 0.5, troncoL: 0.24, cabecaY: 0.68, cabecaR: 0.27, ombroX: 0.27, ombroY: 0.42, braco: 0.22, antebraco: 0.2, pernaX: 0.13 }
      : forma === 'salsicha'
        ? { quadril: 0.5, coxa: 0.22, canela: 0.22, troncoH: 1.0, troncoL: 0.24, cabecaY: 0.72, cabecaR: 0.22, ombroX: 0.3, ombroY: 0.5, braco: 0.2, antebraco: 0.2, pernaX: 0.11 }
        : { quadril: 0.84, coxa: 0.4, canela: 0.38, troncoH: 0.56, troncoL: 0.23, cabecaY: 0.9, cabecaR: 0.3, ombroX: 0.27, ombroY: 0.5, braco: 0.28, antebraco: 0.26, pernaX: 0.11 };
    if (info.prop) Object.assign(P, info.prop);
    // modelo 3D (Blender) quando carregou; senão, o boneco feito por código
    const modelo = info.personagem ? obterModelo(info.personagem) : null;
    if (modelo) Object.assign(P, modelo.P);
    this.modelo = !!modelo;
    this.P = P;
    this.curvado = info.curvado || 0;
    this.alturaQuadrilEmPe = P.quadril;
    this.alturaQuadril = P.quadril;

    this.matVC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });

    const raiz = new THREE.Group();
    raiz.userData.agenteId = id;
    raiz.scale.setScalar(info.escala || 1);
    this.raiz = raiz;
    const corpo = grupo(raiz, 0, P.quadril, 0);
    this.corpo = corpo;
    const tronco = grupo(corpo);
    this.tronco = tronco;
    const cabeca = grupo(tronco, 0, P.cabecaY, 0);
    this.cabeca = cabeca;
    const rosto = grupo(cabeca, 0, 0, 0);
    this.rosto = rosto;

    if (modelo) this._montarModelo(modelo, destaque, tronco, cabeca, rosto, corpo);
    else this._montarCodigo(forma, info, pele, destaque, tronco, cabeca, rosto, corpo);


    // ---------- objetos ----------
    this.livro = grupo(tronco, 0, P.ombroY - 0.15, this.modelo ? Math.max(0.36, P.cabecaR * 0.95 + 0.1) : 0.36);
    m(this.livro, caixa(0.36, 0.05, 0.27), '#b3352c');
    m(this.livro, caixa(0.34, 0.055, 0.25), '#fbf6ea', 0, 0.004, 0);
    this.livro.rotation.x = -0.9;
    mesclarFilhos(this.livro, this.matVC);
    this.xicara = grupo(this.bracoD.c, 0, -P.antebraco - 0.07, 0.08);
    m(this.xicara, cilindro(0.055, 0.045, 0.11, 10), '#ffffff');
    m(this.xicara, cilindro(0.046, 0.046, 0.01, 10), '#5a3a22', 0, 0.05, 0);
    mesclarFilhos(this.xicara, this.matVC);
    this.pensamento = grupo(cabeca, 0, P.cabecaR + 0.35, 0);
    for (const [r, x, y] of [[0.045, 0.14, -0.05], [0.07, 0.26, 0.08], [0.14, 0.42, 0.3]]) m(this.pensamento, esfera(r, 10, 8), '#ffffff', x, y, 0);
    mesclarFilhos(this.pensamento, this.matVC);

    // mescla cada parte articulada num desenho só
    for (const g of [tronco, cabeca, rosto, corpo, this.bracoE.o, this.bracoE.c, this.bracoD.o, this.bracoD.c, this.pernaE.q, this.pernaE.j, this.pernaD.q, this.pernaD.j, this.cauda, this.orelhas].filter(Boolean)) mesclarFilhos(g, this.matVC);

    // anel de estado, seleção, sombra simples e área de clique
    this.anelMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.85, depthWrite: false });
    this.anel = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28), this.anelMat);
    this.anel.rotation.x = -Math.PI / 2;
    this.anel.position.y = 0.045;
    raiz.add(this.anel);
    this.selecao = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.66, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    this.selecao.rotation.x = -Math.PI / 2;
    this.selecao.position.y = 0.046;
    this.selecao.visible = false;
    raiz.add(this.selecao);
    this.sombraBlob = new THREE.Mesh(new THREE.CircleGeometry(0.38, 18), SOMBRA_MAT);
    this.sombraBlob.rotation.x = -Math.PI / 2;
    this.sombraBlob.position.y = 0.04;
    raiz.add(this.sombraBlob);
    this.alvo = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.9, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.alvo.position.y = 0.95;
    this.alvo.userData.agenteId = id;
    raiz.add(this.alvo);

    this.pose = 'em_pe';
    this.opacidade = 1;
    this.expressao = null;
    this.definirExpressao('sorriso');
  }

  // Boneco antigo, feito por código (usado quando o .glb não carrega).
  _montarCodigo(forma, info, pele, destaque, tronco, cabeca, rosto, corpo) {
    const P = this.P;
      // ---------- membros ----------
      const roupaBraco = info.manga || info.cor;
      const mao = info.luva || pele;
      const braco = (lado) => {
        const o = grupo(tronco, P.ombroX * lado, P.ombroY, 0);
        m(o, capsula(0.07, P.braco - 0.06), roupaBraco, 0, -P.braco / 2, 0);
        const c = grupo(o, 0, -P.braco, 0);
        m(c, capsula(0.062, P.antebraco - 0.06), info.antebraco || roupaBraco, 0, -P.antebraco / 2, 0);
        m(c, esfera(0.075, 10, 8), mao, 0, -P.antebraco - 0.04, 0.01);
        m(c, capsula(0.025, 0.04), mao, 0.05 * lado, -P.antebraco - 0.02, 0.05, 0.6, 0, 0);
        return { o, c };
      };
      this.bracoE = braco(1);
      this.bracoD = braco(-1);
      const perna = (lado) => {
        const q = grupo(corpo, P.pernaX * lado, 0, 0);
        m(q, capsula(0.09, P.coxa - 0.05), info.calca, 0, -P.coxa / 2, 0);
        const j = grupo(q, 0, -P.coxa, 0);
        m(j, capsula(0.08, P.canela - 0.06), info.canela || info.calca, 0, -P.canela / 2, 0);
        // sapato com sola
        const sap = info.sapato || '#2a2a2a';
        m(j, caixa(0.17, 0.09, 0.28), sap, 0, -P.canela - 0.03, 0.05);
        m(j, esfera(0.085, 10, 6), sap, 0, -P.canela - 0.02, 0.17);
        m(j, caixa(0.18, 0.03, 0.3), info.sola || '#f2f2f2', 0, -P.canela - 0.08, 0.06);
        return { q, j };
      };
      this.pernaE = perna(1);
      this.pernaD = perna(-1);

      // ---------- corpo e cabeça por personagem ----------
      this._montar(forma, info, pele, destaque, tronco, cabeca, rosto, corpo);

      // ---------- rosto (olhos que piscam, sobrancelhas, bocas) ----------
      const olhoY = this.olhoY ?? (P.cabecaR * 0.15);
      const olhoZ = this.olhoZ ?? (P.cabecaR * 0.88);
      const olhoX = this.olhoX ?? (P.cabecaR * 0.34);
      const ko = Math.min(1.3, Math.max(0.9, P.cabecaR / 0.25));
      this.olhos = grupo(rosto, 0, olhoY, olhoZ);
      this.olhos.userData.dinamico = true;
      for (const s of [-1, 1]) {
        m(this.olhos, esfera(0.058 * ko, 12, 10), '#ffffff', olhoX * s, 0, 0).scale.set(1, 1.15, 0.6);
        const pup = m(this.olhos, esfera(0.032 * ko, 10, 8), '#1b1b1b', olhoX * s, -0.005, 0.03 * ko);
        pup.scale.set(1, 1.15, 0.6);
        m(this.olhos, esfera(0.011 * ko, 6, 4), '#ffffff', olhoX * s + 0.012, 0.012, 0.05 * ko);
        if (this.cilios) m(this.olhos, caixa(0.03, 0.06, 0.01), '#1b1b1b', olhoX * s + 0.06 * s, 0.055, 0, 0, 0, -0.6 * s);
      }
      mesclarFilhos(this.olhos, this.matVC);
      const corSobr = info.sobrancelha || '#3b2a1e';
      this.sobrE = grupo(rosto, olhoX, olhoY + 0.085, olhoZ + 0.01);
      this.sobrD = grupo(rosto, -olhoX, olhoY + 0.085, olhoZ + 0.01);
      m(this.sobrE, caixa(0.09, 0.022, 0.02), corSobr);
      m(this.sobrD, caixa(0.09, 0.022, 0.02), corSobr);
      this.sobrE.userData.dinamico = this.sobrD.userData.dinamico = true;
      const bocaY = this.bocaY ?? (-P.cabecaR * 0.35);
      const bocaZ = this.bocaZ ?? (P.cabecaR * 0.93);
      const corBoca = '#5a1f1f';
      this.bocas = {
        sorriso: m(rosto, new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI), corBoca, 0, bocaY + 0.02, bocaZ, 0, 0, Math.PI),
        neutra: m(rosto, caixa(0.08, 0.016, 0.02), corBoca, 0, bocaY, bocaZ),
        o: m(rosto, new THREE.TorusGeometry(0.026, 0.012, 6, 12), corBoca, 0, bocaY, bocaZ),
      };
      for (const b of Object.values(this.bocas)) b.userData.dinamico = true;
  }

  // Boneco a partir do modelo 3D: cada parte vai para o grupo da sua junta.
  _montarModelo(modelo, destaque, tronco, cabeca, rosto, corpo) {
    const partes = modelo.partes;
    const personagem = this.info.personagem;
    const rel = (n, pai) => partes.get(n).pos.clone().sub(partes.get(pai).pos);
    const grupoEm = (pai, v) => grupo(pai, v.x, v.y, v.z);
    const malha = (n, g) => {
      const p = partes.get(n);
      if (!p) return null;
      const mesh = new THREE.Mesh(geometriaDaParte(personagem, n, p, destaque), this.matVC);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    malha('corpo', corpo);
    malha('tronco', tronco);
    malha('cabeca', cabeca);
    const braco = (L) => {
      const o = grupoEm(tronco, rel(`braco${L}_o`, 'tronco'));
      malha(`braco${L}_o`, o);
      const c = grupoEm(o, rel(`braco${L}_c`, `braco${L}_o`));
      malha(`braco${L}_c`, c);
      return { o, c };
    };
    this.bracoE = braco('E');
    this.bracoD = braco('D');
    const perna = (L) => {
      const q = grupoEm(corpo, rel(`perna${L}_q`, 'corpo'));
      malha(`perna${L}_q`, q);
      const j = grupoEm(q, rel(`perna${L}_j`, `perna${L}_q`));
      malha(`perna${L}_j`, j);
      return { q, j };
    };
    this.pernaE = perna('E');
    this.pernaD = perna('D');
    // rosto: olhos piscam (escala no centro dos olhos), sobrancelhas e bocas trocam
    this.olhos = grupoEm(rosto, rel('olhos', 'cabeca'));
    malha('olhos', this.olhos);
    this.olhos.userData.dinamico = true;
    this.sobrE = grupoEm(rosto, rel('sobrE', 'cabeca'));
    this.sobrD = grupoEm(rosto, rel('sobrD', 'cabeca'));
    malha('sobrE', this.sobrE);
    malha('sobrD', this.sobrD);
    this.sobrE.userData.dinamico = this.sobrD.userData.dinamico = true;
    this.sobrY = rel('sobrE', 'olhos').y;
    this.bocas = {};
    for (const k of ['sorriso', 'neutra', 'o']) {
      const g = grupoEm(rosto, rel(`boca_${k}`, 'cabeca'));
      malha(`boca_${k}`, g);
      g.userData.dinamico = true;
      this.bocas[k] = g;
    }
    if (partes.has('orelhas')) { this.orelhas = grupoEm(cabeca, rel('orelhas', 'cabeca')); malha('orelhas', this.orelhas); }
    if (partes.has('cauda')) { this.cauda = grupoEm(corpo, rel('cauda', 'corpo')); malha('cauda', this.cauda); }
  }

  // ---------- personagens ----------
  _montar(forma, info, pele, destaque, tronco, cabeca, rosto, corpo) {
    const P = this.P;
    const R = P.cabecaR;
    const L = info.largura || 1; // largura do tronco
    if (forma === 'humano') {
      m(corpo, capsula(0.15 * L, 0.12), info.calca, 0, 0.02, 0, 0, 0, Math.PI / 2).scale.set(1, 1.3, 0.85); // quadril
      m(tronco, cilindro(0.23 * L, 0.19 * L, P.troncoH, 14), info.cor, 0, P.troncoH / 2 + 0.04, 0).scale.set(1, 1, 0.68);
      m(tronco, esfera(0.23 * L, 14, 8), info.cor, 0, P.troncoH + 0.02, 0).scale.set(1, 0.35, 0.68);
      m(tronco, cilindro(0.07, 0.08, 0.16, 10), pele, 0, P.troncoH + 0.1, 0);
      m(cabeca, esfera(R, 20, 16), pele, 0, 0, 0).scale.set(1, 1.05, 0.95);
      m(cabeca, esfera(R * 0.17, 8, 6), pele, 0, -R * 0.08, R * 0.97); // nariz
      for (const s of [-1, 1]) m(cabeca, esfera(R * 0.22, 8, 6), pele, R * 0.97 * s, -R * 0.05, 0).scale.set(0.5, 1, 0.8); // orelhas
    }
    const cabelo = info.cabelo || '#3b2a1e';

    if (info.personagem === 'lider') {
      // principal: rapaz loiro, camisa clara, lenço laranja no pescoço, calça azul
      m(tronco, caixa(0.035, P.troncoH * 0.7, 0.02), '#cbd5e1', 0, P.troncoH * 0.5, 0.16);
      for (const s of [-1, 1]) m(tronco, caixa(0.11, 0.07, 0.03), '#f8fafc', 0.07 * s, P.troncoH - 0.02, 0.13, 0, 0, 0.5 * s); // gola
      m(tronco, new THREE.ConeGeometry(0.11, 0.2, 8), destaque, 0, P.troncoH - 0.1, 0.17, Math.PI, 0, 0).scale.set(1, 1, 0.45); // lenço
      m(tronco, esfera(0.055, 8, 6), destaque, 0, P.troncoH - 0.01, 0.17).scale.set(1.3, 1, 0.7);
      m(cabeca, new THREE.SphereGeometry(R * 1.05, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), cabelo, 0, R * 0.08, -R * 0.06, -0.55, 0, 0).scale.set(1.02, 1, 1.02);
      m(cabeca, esfera(R * 0.75, 14, 10), cabelo, R * 0.22, R * 0.72, R * 0.42, 0, 0, -0.35).scale.set(1.25, 0.45, 0.8); // topete de lado
      m(cabeca, caixa(R * 1.7, R * 0.5, R * 0.3), cabelo, 0, R * 0.05, -R * 0.75); // nuca
      m(cabeca, esfera(R * 0.35, 10, 8), pele, 0, -R * 0.7, R * 0.4).scale.set(1.5, 0.7, 1); // queixo forte
      this.bocaY = -R * 0.42;
    } else if (info.personagem === 'ruiva') {
      // frontend: moça ruiva, vestido roxo, faixa no cabelo, lenço verde
      m(corpo, new THREE.ConeGeometry(0.3, 0.42, 14, 1, true), info.cor, 0, -0.14, 0).scale.set(1, 1, 0.8); // saia
      m(corpo, cilindro(0.2, 0.3, 0.05, 14), info.cor, 0, -0.35, 0).scale.set(1, 1, 0.8);
      m(tronco, cilindro(0.1, 0.11, 0.07, 12), '#86efac', 0, P.troncoH + 0.07, 0);
      m(tronco, new THREE.ConeGeometry(0.06, 0.13, 6), '#86efac', 0.08, P.troncoH, 0.1, Math.PI, 0, 0.4);
      m(cabeca, esfera(R * 1.1, 18, 14), cabelo, 0, R * 0.1, -R * 0.32).scale.set(1.05, 1, 1);
      for (const s of [-1, 1]) m(cabeca, capsula(R * 0.4, R * 1.3), cabelo, R * 0.78 * s, -R * 0.55, -R * 0.1).scale.set(1, 1, 1.1); // cabelo longo
      m(cabeca, caixa(R * 1.9, R * 1.4, R * 0.5), cabelo, 0, -R * 0.75, -R * 0.65);
      m(cabeca, esfera(R * 0.85, 14, 10), cabelo, -R * 0.18, R * 0.6, R * 0.45, 0, 0, 0.3).scale.set(1.3, 0.4, 0.65); // franja
      m(cabeca, new THREE.TorusGeometry(R * 1.05, R * 0.09, 6, 20, Math.PI * 1.1), destaque, 0, R * 0.3, -R * 0.05, -0.35, 0, -0.05 * Math.PI); // faixa
      this.cilios = true;
    } else if (info.personagem === 'magrelo') {
      // executor: magrelo curvado, camiseta verde folgada, calça marrom, cavanhaque e cabelo bagunçado
      m(tronco, cilindro(0.21, 0.24, P.troncoH * 0.98, 12), info.cor, 0, P.troncoH * 0.48, 0).scale.set(1, 1, 0.7);
      m(tronco, cilindro(0.25, 0.25, 0.05, 12), info.cor, 0, 0.02, 0).scale.set(1, 1, 0.72);
      m(tronco, cilindro(0.06, 0.06, 0.2, 10), pele, 0, P.troncoH + 0.12, 0.03); // pescoço comprido
      m(cabeca, new THREE.SphereGeometry(R * 1.04, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), cabelo, 0, R * 0.12, -R * 0.08, -0.6, 0, 0).scale.set(1.05, 1.05, 1.05);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        m(cabeca, new THREE.ConeGeometry(R * 0.22, R * 0.5, 5), cabelo, Math.sin(a) * R * 0.72, R * 0.78, Math.cos(a) * R * 0.6 - R * 0.1, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
      }
      m(cabeca, new THREE.ConeGeometry(R * 0.2, R * 0.55, 7), cabelo, 0, -R * 1.05, R * 0.72, Math.PI + 0.3, 0, 0); // cavanhaque
      m(cabeca, esfera(R * 0.42, 10, 8), pele, 0, -R * 0.6, R * 0.45).scale.set(1, 1.2, 1); // queixo comprido
      this.bocaY = -R * 0.45;
    } else if (info.personagem === 'baixinha') {
      // especialista: baixinha, óculos redondos, cabelo curto castanho, gola alta laranja, saia vermelha
      m(corpo, new THREE.ConeGeometry(0.27, 0.3, 14, 1, true), '#c2410c', 0, -0.08, 0).scale.set(1, 1, 0.8);
      m(tronco, cilindro(0.1, 0.11, 0.14, 12), info.cor, 0, P.troncoH + 0.08, 0); // gola alta
      for (let i = 0; i < 3; i++) m(tronco, cilindro(0.235 * L, 0.235 * L, 0.012, 12), '#ea580c', 0, P.troncoH * (0.3 + i * 0.22), 0).scale.set(1, 1, 0.69);
      m(cabeca, esfera(R * 1.08, 18, 14), cabelo, 0, R * 0.14, -R * 0.32).scale.set(1.08, 1, 1);
      m(cabeca, caixa(R * 1.9, R * 0.8, R * 0.9), cabelo, 0, -R * 0.35, -R * 0.45); // corte chanel
      for (const s of [-1, 1]) m(cabeca, caixa(R * 0.35, R * 0.9, R * 1.0), cabelo, R * 0.9 * s, -R * 0.3, -R * 0.05);
      m(cabeca, caixa(R * 1.7, R * 0.28, R * 0.5), cabelo, 0, R * 0.52, R * 0.62); // franja reta
      const aro = '#111827';
      for (const s of [-1, 1]) m(cabeca, new THREE.TorusGeometry(R * 0.33, R * 0.06, 6, 18), aro, R * 0.36 * s, R * 0.12, R * 0.98);
      m(cabeca, caixa(R * 0.2, R * 0.06, R * 0.06), aro, 0, R * 0.14, R * 1.02);
      this.olhoZ = R * 0.92; this.olhoY = R * 0.12;
      this.bocaY = -R * 0.4;
    } else if (info.personagem === 'cao') {
      // rápido: cachorrão marrom desajeitado, focinho comprido, orelhas caídas e coleira
      const pelo = '#a86b32', claro = '#d9b07c';
      m(corpo, esfera(0.22, 14, 10), pelo, 0, 0.02, -0.02).scale.set(1.15, 0.9, 1.05);
      m(tronco, esfera(0.26, 16, 12), pelo, 0, P.troncoH * 0.5, 0).scale.set(0.95, 1.2, 0.9);
      m(tronco, esfera(0.18, 14, 10), claro, 0, P.troncoH * 0.48, 0.1).scale.set(0.85, 1.1, 0.7);
      m(tronco, cilindro(0.15, 0.17, 0.07, 14), destaque, 0, P.troncoH * 0.98, 0.02); // coleira
      m(tronco, esfera(0.05, 8, 6), '#facc15', 0, P.troncoH * 0.93, 0.17); // plaquinha redonda
      m(cabeca, esfera(R, 20, 16), pelo, 0, 0, 0).scale.set(1, 1.05, 1);
      m(cabeca, capsula(R * 0.45, R * 0.75), claro, 0, -R * 0.35, R * 0.85, Math.PI / 2 - 0.15, 0, 0).scale.set(1.15, 1, 0.85); // focinho
      m(cabeca, esfera(0.06, 10, 8), '#1b1b1b', 0, -R * 0.12, R * 1.62).scale.set(1.3, 1, 1); // nariz
      m(cabeca, esfera(R * 0.3, 10, 8), pelo, 0, R * 0.55, R * 0.2).scale.set(1.6, 0.6, 1);
      this.orelhas = grupo(cabeca, 0, R * 0.55, -0.02);
      for (const s of [-1, 1]) m(this.orelhas, capsula(R * 0.24, R * 0.75), '#6b3f1d', R * 0.82 * s, -R * 0.4, -R * 0.05, 0, 0, 0.25 * s).scale.set(1, 1, 0.5);
      this.cauda = grupo(corpo, 0, 0.05, -0.22);
      m(this.cauda, capsula(0.045, 0.24), pelo, 0, 0.14, -0.06, -0.6, 0, 0);
      this.olhoY = R * 0.28; this.olhoX = R * 0.32; this.olhoZ = R * 0.82;
      this.bocaY = -R * 0.72; this.bocaZ = R * 1.15;
    } else if (info.personagem === 'salsicha') {
      // ajudante: mascote cachorro-quente com pão, molho e luvas brancas
      const salsicha = '#c4512d', pao = '#e9b46a';
      m(tronco, capsula(0.21, P.troncoH * 0.62), salsicha, 0, P.troncoH * 0.45, 0);
      for (const s of [-1, 1]) m(tronco, capsula(0.15, P.troncoH * 0.5), pao, 0.2 * s, P.troncoH * 0.38, -0.02).scale.set(1, 1, 1.25);
      const molho = destaque || '#ffd21f';
      for (let i = 0; i < 6; i++) {
        const y = P.troncoH * 0.15 + i * 0.1;
        m(tronco, capsula(0.022, 0.12), molho, (i % 2 ? 0.05 : -0.05), y, 0.205, 0, 0, i % 2 ? 1.1 : -1.1);
      }
      m(cabeca, esfera(0.01, 4, 4), salsicha, 0, 0, 0); // cabeça = topo da salsicha
      this.olhoY = 0.05; this.olhoZ = 0.19; this.olhoX = 0.075;
      this.bocaY = -0.08; this.bocaZ = 0.2;
    }
  }

  definirSombra(dinamica) {
    this.raiz.traverse((o) => { if (o.isMesh && o !== this.alvo && o !== this.anel && o !== this.selecao && o !== this.sombraBlob) o.castShadow = dinamica; });
    this.sombraBlob.visible = !dinamica;
  }

  alturaEtiqueta() {
    const P = this.P;
    const topo = P.quadril + P.cabecaY + P.cabecaR + 0.55;
    return topo * (this.info.escala || 1) - (this.alturaQuadril < P.quadril - 0.15 ? P.quadril - 0.52 : 0);
  }

  definirCorEstado(c) { this.anelMat.color.set(c); }

  definirExpressao(e) {
    if (e === this.expressao) return;
    this.expressao = e;
    for (const [k, b] of Object.entries(this.bocas)) b.visible = k === (e === 'pensativo' ? 'o' : e === 'focado' ? 'neutra' : 'sorriso');
  }

  // Calcula a pose-alvo e aproxima suavemente (juntas com amortecimento).
  animar(t, dt, andando, velocidade = 1) {
    const T = t + this.fase;
    const P = this.P;
    const sentado = P.quadril > 0.6 ? 0.52 : 0.5;
    const a = {
      quadril: P.quadril, inclinacao: 0, cabecaX: 0, cabecaY: 0, cabecaZ: 0,
      oE: 0, oD: 0, oEz: 0.08, oDz: -0.08, cE: -0.15, cD: -0.15,
      qE: 0, qD: 0, jE: 0, jD: 0, bob: 0,
      livro: false, xicara: false, pensando: false, expr: 'sorriso', sobr: 0, sobrE: 0, cauda: 2,
    };
    const respirar = Math.sin(T * 2) * 0.008;
    const p = andando ? 'andar' : this.pose;
    switch (p) {
      case 'andar': {
        const w = T * 8.5 * velocidade;
        const s = Math.sin(w);
        a.qE = s * 0.55; a.qD = -s * 0.55;
        a.jE = Math.max(0, -Math.cos(w)) * 0.85; a.jD = Math.max(0, Math.cos(w)) * 0.85;
        a.oE = -s * 0.45; a.oD = s * 0.45;
        a.cE = -0.35 - Math.max(0, s) * 0.3; a.cD = -0.35 - Math.max(0, -s) * 0.3;
        a.bob = Math.abs(Math.cos(w)) * 0.035;
        a.inclinacao = 0.05; a.cabecaZ = s * 0.04;
        a.cauda = 10;
        break;
      }
      case 'digitar': case 'pensar': case 'sofa': {
        a.quadril = sentado;
        a.qE = a.qD = -1.5; a.jE = a.jD = 1.45;
        if (p === 'digitar') {
          a.inclinacao = 0.12;
          a.oE = a.oD = -0.5; a.oEz = -0.12; a.oDz = 0.12;
          a.cE = -0.95 + Math.sin(T * 17) * 0.08; a.cD = -0.95 + Math.sin(T * 17 + 2) * 0.08;
          a.cabecaX = 0.1 + Math.sin(T * 0.7) * 0.04; a.cabecaY = Math.sin(T * 0.5) * 0.12;
          a.expr = 'focado'; a.sobr = -0.012;
        } else if (p === 'pensar') {
          a.inclinacao = 0.04;
          a.oD = -0.35; a.cD = -2.35; a.oDz = 0.35;
          a.oE = -0.45; a.cE = -0.9;
          a.cabecaX = -0.12; a.cabecaZ = Math.sin(T * 0.8) * 0.12; a.cabecaY = Math.sin(T * 0.45) * 0.25;
          a.pensando = true; a.expr = 'pensativo'; a.sobrE = 0.025;
        } else {
          a.inclinacao = -0.22;
          const gole = Math.sin(T * 0.6) > 0.7;
          a.oD = gole ? -0.75 : -0.25; a.cD = gole ? -2.25 : -1.5; a.oDz = 0.15;
          a.oE = -0.1; a.cE = -0.5;
          a.cabecaX = gole ? -0.22 : -0.05; a.cabecaY = Math.sin(T * 0.3) * 0.35;
          a.xicara = true; a.cauda = 3;
        }
        break;
      }
      case 'ler': {
        a.oE = a.oD = -0.55; a.cE = a.cD = -1.15; a.oEz = -0.22; a.oDz = 0.22;
        a.cabecaX = 0.32 + Math.sin(T * 0.6) * 0.05; a.cabecaY = Math.sin(T * 1.3) * 0.1;
        a.livro = true; a.inclinacao = 0.05; a.expr = 'focado';
        if (Math.sin(T * 0.8) > 0.92) { a.oD = -0.9; a.cD = -1.5; }
        break;
      }
      case 'digitar_em_pe': {
        a.inclinacao = 0.1;
        a.oE = a.oD = -0.55; a.oEz = -0.1; a.oDz = 0.1;
        a.cE = -1.0 + Math.sin(T * 16) * 0.08; a.cD = -1.0 + Math.sin(T * 16 + 1.7) * 0.08;
        a.cabecaX = 0.08; a.qE = Math.sin(T * 1.5) * 0.03; a.expr = 'focado';
        break;
      }
      case 'apontar': {
        const gesto = Math.sin(T * 0.9);
        a.oD = gesto > 0 ? -2.6 : -0.3; a.cD = gesto > 0 ? -0.15 : -0.4; a.oDz = gesto > 0 ? 0.2 : -0.08;
        a.oE = -0.2; a.cE = -1.6; a.oEz = 0.2; // mão na cintura
        a.cabecaX = -0.18; a.cabecaY = Math.sin(T * 0.4) * 0.25; a.sobr = 0.015;
        break;
      }
      case 'cafe': {
        const gole = Math.sin(T * 0.7) > 0.6;
        a.oD = gole ? -0.75 : -0.3; a.cD = gole ? -2.25 : -1.45; a.oDz = 0.15;
        a.cabecaX = gole ? -0.22 : 0; a.cabecaY = Math.sin(T * 0.35) * 0.45;
        a.xicara = true; a.cauda = 4;
        break;
      }
      default: {
        a.cabecaY = Math.sin(T * 0.4) * 0.3;
        a.oE = Math.sin(T * 1.1) * 0.05; a.oD = -Math.sin(T * 1.1) * 0.05;
      }
    }

    const k = 1 - Math.exp(-dt * 9);
    const ap = (o, prop, v) => { o[prop] += (v - o[prop]) * k; };
    this.alturaQuadril += (a.quadril - this.alturaQuadril) * k;
    this.corpo.position.y = this.alturaQuadril + a.bob + respirar;
    ap(this.tronco.rotation, 'x', a.inclinacao + this.curvado);
    ap(this.cabeca.rotation, 'x', a.cabecaX - this.curvado * 0.7);
    ap(this.cabeca.rotation, 'y', a.cabecaY);
    ap(this.cabeca.rotation, 'z', a.cabecaZ);
    ap(this.bracoE.o.rotation, 'x', a.oE); ap(this.bracoD.o.rotation, 'x', a.oD);
    ap(this.bracoE.o.rotation, 'z', a.oEz); ap(this.bracoD.o.rotation, 'z', a.oDz);
    ap(this.bracoE.c.rotation, 'x', a.cE); ap(this.bracoD.c.rotation, 'x', a.cD);
    ap(this.pernaE.q.rotation, 'x', a.qE); ap(this.pernaD.q.rotation, 'x', a.qD);
    ap(this.pernaE.j.rotation, 'x', a.jE); ap(this.pernaD.j.rotation, 'x', a.jD);
    this.livro.visible = a.livro;
    this.xicara.visible = a.xicara;
    this.pensamento.visible = a.pensando;
    if (a.pensando) this.pensamento.position.y = this.P.cabecaR + 0.35 + Math.sin(T * 2) * 0.03;

    // rosto: piscar, sobrancelhas, boca
    this.definirExpressao(a.expr);
    this.proximaPiscada -= dt;
    let olho = 1;
    if (this.proximaPiscada < 0) {
      olho = Math.max(0.08, Math.abs(this.proximaPiscada + 0.07) / 0.07);
      if (this.proximaPiscada < -0.14) this.proximaPiscada = 2 + Math.random() * 3.5;
    }
    this.olhos.scale.y = olho;
    this.sobrE.position.y += ((this.olhos.position.y + (this.sobrY ?? 0.085) + a.sobr + a.sobrE) - this.sobrE.position.y) * k;
    this.sobrD.position.y += ((this.olhos.position.y + (this.sobrY ?? 0.085) + a.sobr) - this.sobrD.position.y) * k;
    this.sobrE.rotation.z = a.expr === 'focado' ? -0.18 : 0.05;
    this.sobrD.rotation.z = a.expr === 'focado' ? 0.18 : -0.05;
    if (this.cauda) this.cauda.rotation.z = Math.sin(T * a.cauda * 2) * 0.5;
    if (this.orelhas) this.orelhas.rotation.x = Math.sin(T * 3) * 0.05 + (andando ? Math.sin(T * 17) * 0.06 : 0);
    this.anel.scale.setScalar(1 + Math.sin(T * 3) * 0.04);
    this.selecao.rotation.z = T * 0.8;
  }

  definirOpacidade(o) {
    if (o === this.opacidade) return;
    this.opacidade = o;
    const transp = o < 0.999;
    const mats = new Set();
    this.raiz.traverse((x) => { if (x.isMesh && x !== this.alvo && x !== this.sombraBlob && x !== this.anel && x !== this.selecao) mats.add(x); });
    for (const x of mats) {
      if (!x.userData.matProprio) { x.material = x.material === this.matVC ? this.matVC : x.material.clone(); x.userData.matProprio = true; }
      // trocar opaco <-> transparente muda o shader (sem needsUpdate, o alfa seria ignorado)
      if (x.material.transparent !== transp) { x.material.transparent = transp; x.material.needsUpdate = true; }
      x.material.opacity = o;
    }
  }

  descartar() {
    this.raiz.traverse((x) => {
      if (!x.isMesh) return;
      if (!x.geometry.userData.compartilhada) x.geometry.dispose();
      if (x.userData.matProprio && x.material !== this.matVC) x.material.dispose();
    });
    this.matVC.dispose();
    this.anelMat.dispose();
  }
}
