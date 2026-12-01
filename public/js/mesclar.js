// Junta malhas que não se mexem num só desenho (menos draw calls).
// Materiais "lisos" (só cor) viram cores por vértice: muitas cores = 1 desenho.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const cache = new Map();
function materialVC(base) {
  const chave = `${base.flatShading ? 1 : 0}|${base.roughness.toFixed(1)}|${base.metalness.toFixed(1)}`;
  if (!cache.has(chave)) {
    cache.set(chave, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: base.flatShading, roughness: base.roughness, metalness: base.metalness }));
  }
  return cache.get(chave);
}

export function eLiso(m) {
  return m && m.isMeshStandardMaterial && !m.map && !m.emissiveMap && !m.transparent && m.opacity === 1 && !m.wireframe &&
    (!m.emissive || m.emissive.getHex() === 0) && !m.vertexColors;
}

function preparar(geo, matriz, cor) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const nome of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nome)) g.deleteAttribute(nome);
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const c = new Float32Array(n * 3);
  const r = cor ? cor.r : 1, gg = cor ? cor.g : 1, b = cor ? cor.b : 1;
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.morphAttributes = {};
  g.applyMatrix4(matriz);
  return g;
}

// Mescla TODAS as malhas estáticas abaixo de `raiz` (em coordenadas da raiz).
// Malhas (ou grupos) com userData.dinamico ficam como estão.
export function mesclarEstaticos(raiz) {
  raiz.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
  const grupos = new Map();
  const remover = [];
  raiz.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dinamico) return;
    for (let p = o.parent; p && p !== raiz; p = p.parent) if (p.userData.dinamico) return;
    const liso = eLiso(o.material);
    const mat = liso ? materialVC(o.material) : o.material;
    const chave = `${mat.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${o.renderOrder}`;
    if (!grupos.has(chave)) grupos.set(chave, { mat, sombra: o.castShadow, recebe: o.receiveShadow, ordem: o.renderOrder, geos: [] });
    grupos.get(chave).geos.push(preparar(o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), liso ? o.material.color : null));
    remover.push(o);
  });
  for (const o of remover) { o.parent.remove(o); o.geometry.dispose(); }
  for (const g of grupos.values()) {
    const geo = mergeGeometries(g.geos, false);
    for (const x of g.geos) x.dispose();
    if (!geo) continue;
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, g.mat);
    m.castShadow = g.sombra;
    m.receiveShadow = g.recebe;
    m.renderOrder = g.ordem;
    m.matrixAutoUpdate = false;
    raiz.add(m);
  }
  raiz.traverse((o) => { if (o !== raiz && !o.isMesh && !o.userData.dinamico) o.matrixAutoUpdate = false; });
  raiz.updateMatrixWorld(true);
}

// Mescla os filhos diretos (malhas lisas) de um grupo articulado num só desenho
// com o material `matVC` (cores por vértice). Devolve a malha criada.
export function mesclarFilhos(grupo, matVC) {
  const lisos = grupo.children.filter((c) => c.isMesh && !c.userData.dinamico && eLiso(c.material));
  if (lisos.length < 2) return null;
  const geos = lisos.map((c) => { c.updateMatrix(); return preparar(c.geometry, c.matrix, c.material.color); });
  const geo = mergeGeometries(geos, false);
  for (const x of geos) x.dispose();
  if (!geo) return null;
  const m = new THREE.Mesh(geo, matVC);
  m.castShadow = true;
  m.receiveShadow = true;
  for (const c of lisos) { grupo.remove(c); c.geometry.dispose(); }
  grupo.add(m);
  return m;
}
