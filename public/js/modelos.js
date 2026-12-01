// Modelos 3D dos personagens (estilo "Fofinho"), feitos no Blender por
// tools/blender/gerar_elenco.py e salvos em public/models/<personagem>.glb.
// Cada parte articulada vem separada (mesmos nomes dos grupos de boneco.js) e
// vira um desenho só com cores por vértice. Se algum arquivo falhar, aquele
// personagem continua com o boneco antigo, feito por código.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export const PERSONAGENS = ['lider', 'ruiva', 'magrelo', 'cao', 'baixinha', 'salsicha'];
const PARTES_OBRIGATORIAS = ['corpo', 'tronco', 'cabeca', 'olhos', 'sobrE', 'sobrD', 'boca_sorriso', 'boca_neutra', 'boca_o',
  'bracoE_o', 'bracoE_c', 'bracoD_o', 'bracoD_c', 'pernaE_q', 'pernaE_j', 'pernaD_q', 'pernaD_j'];

const modelos = new Map();
const cacheGeo = new Map();

export function obterModelo(personagem) { return modelos.get(personagem) || null; }
export function modelosCarregados() { return [...modelos.keys()]; }

// Carrega todos (em paralelo). Nunca lança erro: o que falhar fica de fora.
export async function carregarModelos({ base = 'models/', limiteMs = 8000, lista = PERSONAGENS } = {}) {
  const loader = new GLTFLoader();
  const tarefas = lista.map(async (nome) => {
    try {
      const g = await loader.loadAsync(`${base}${nome}.glb`);
      modelos.set(nome, preparar(g));
    } catch (e) {
      console.warn(`[goatoffice] modelo ${nome} não carregou; usando o boneco antigo.`, e && e.message ? e.message : e);
    }
  });
  await Promise.race([Promise.all(tarefas), new Promise((r) => setTimeout(r, limiteMs))]);
  return modelosCarregados();
}

function preparar(g) {
  let meta = {};
  try { meta = JSON.parse(g.scene.userData.goatoffice || '{}'); } catch { /* sem extras */ }
  if (!meta.P || !Number.isFinite(meta.P.quadril)) throw new Error('proporções ausentes');
  const partes = new Map();
  g.scene.updateMatrixWorld(true);
  for (const no of g.scene.children) {
    const inv = new THREE.Matrix4().copy(no.matrixWorld).invert();
    const pecas = [];
    no.traverse((o) => {
      if (!o.isMesh) return;
      pecas.push({ geo: o.geometry, mat: o.material, matriz: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) });
    });
    if (pecas.length) partes.set(no.name, { pos: no.position.clone(), pecas });
  }
  for (const p of PARTES_OBRIGATORIAS) if (!partes.has(p)) throw new Error(`parte ${p} ausente`);
  return { P: { ...meta.P }, partes };
}

// Geometria de uma parte com a cor de cada material gravada nos vértices.
// O material "destaque" recebe a cor de detalhe do agente. Compartilhada entre
// bonecos iguais (não é descartada junto com o boneco).
export function geometriaDaParte(personagem, nome, parte, destaque) {
  const chave = `${personagem}|${nome}|${destaque || ''}`;
  if (cacheGeo.has(chave)) return cacheGeo.get(chave);
  const corDestaque = destaque ? new THREE.Color(destaque) : null;
  const geos = parte.pecas.map(({ geo, mat, matriz }) => {
    const g = geo.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.morphAttributes = {};
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const c = mat && mat.name === 'destaque' && corDestaque ? corDestaque : (mat && mat.color) || new THREE.Color('#ffffff');
    const n = g.attributes.position.count;
    const cores = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cores[i * 3] = c.r; cores[i * 3 + 1] = c.g; cores[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.applyMatrix4(matriz);
    return g;
  });
  const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) for (const x of geos) x.dispose();
  geo.computeBoundingSphere();
  geo.userData.compartilhada = true;
  cacheGeo.set(chave, geo);
  return geo;
}
