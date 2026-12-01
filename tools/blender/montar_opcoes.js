// Monta tools/blender/previews/opcoes.html: página autônoma (abre com dois
// cliques, sem servidor e sem internet) para comparar as opções do personagem
// principal com o modelo atual. Tudo vai embutido: three.js, GLTFLoader, o
// boneco.js atual (referência) e os .glb gerados por gerar_principal.py.
//
// Uso: node tools/blender/montar_opcoes.js
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const dataJs = (src) => 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');

const three = ler('public', 'vendor', 'three.module.min.js');
const bgu = ler('public', 'vendor', 'BufferGeometryUtils.js').replace(/from '\.\/three\.module\.min\.js'/g, "from 'three'");
const gltf = ler('tools', 'blender', 'vendor', 'GLTFLoader.js').replace(/from '\.\.\/utils\/BufferGeometryUtils\.js'/g, "from 'bgu'");
const mesclar = ler('public', 'js', 'mesclar.js')
  .replace(/from '\.\.\/vendor\/three\.module\.min\.js'/g, "from 'three'")
  .replace(/from '\.\.\/vendor\/BufferGeometryUtils\.js'/g, "from 'bgu'");
const boneco = ler('public', 'js', 'boneco.js')
  .replace(/from '\.\.\/vendor\/three\.module\.min\.js'/g, "from 'three'")
  .replace(/from '\.\/mesclar\.js'/g, "from 'mesclar'");
const tipos = ler('public', 'js', 'tipos.js');

const OPCOES = ['A', 'B', 'C', 'D'];
const glbs = {};
for (const o of OPCOES) {
  const f = path.join(__dirname, 'saida', `principal_${o}.glb`);
  glbs[o] = fs.readFileSync(f).toString('base64');
}

const mapa = { imports: { three: dataJs(three), bgu: dataJs(bgu), gltf: dataJs(gltf), mesclar: dataJs(mesclar), boneco: dataJs(boneco), tipos: dataJs(tipos) } };

const modelo = fs.readFileSync(path.join(__dirname, 'opcoes.template.html'), 'utf8');
const html = modelo
  .replace('/*IMPORTMAP*/', () => JSON.stringify(mapa))
  .replace('/*GLBS*/', () => JSON.stringify(glbs));
const saida = path.join(__dirname, 'previews', 'opcoes.html');
fs.writeFileSync(saida, html);
console.log(`[montar] ${saida} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);
