// Monta tools/blender/previews/opcoes-magrelo-cao.html: página autônoma (abre
// com dois cliques, sem servidor e sem internet) para escolher o novo magrelo e
// o novo cachorrão. Usa o boneco.js e o modelos.js de verdade do app (as mesmas
// poses e a mesma montagem por partes), com os .glb embutidos.
//
// Uso: node tools/blender/montar_opcoes_mc.js
'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const ler = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const dataJs = (src) => 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
const deVendor = (s) => s
  .replace(/from '(\.\.\/vendor|\.)\/three\.module\.min\.js'/g, "from 'three'")
  .replace(/from '(\.\.\/vendor|\.)\/BufferGeometryUtils\.js'/g, "from 'bgu'")
  .replace(/from '\.\.\/vendor\/GLTFLoader\.js'/g, "from 'gltf'")
  .replace(/from '\.\/mesclar\.js'/g, "from 'mesclar'")
  .replace(/from '\.\/modelos\.js'/g, "from 'modelos'");

const three = ler('public', 'vendor', 'three.module.min.js');
const bgu = deVendor(ler('public', 'vendor', 'BufferGeometryUtils.js'));
const gltf = deVendor(ler('public', 'vendor', 'GLTFLoader.js'));
const mesclar = deVendor(ler('public', 'js', 'mesclar.js'));
// só na página: registra um modelo já lido (o app busca por URL)
const modelos = deVendor(ler('public', 'js', 'modelos.js')) + '\nexport function registrarModelo(nome, g) { modelos.set(nome, preparar(g)); }\n';
const boneco = deVendor(ler('public', 'js', 'boneco.js'));
const tipos = ler('public', 'js', 'tipos.js');

const glbs = {};
const b64 = (f) => fs.readFileSync(f).toString('base64');
for (const p of ['magrelo', 'cao', 'lider']) glbs[`${p}_atual`] = b64(path.join(RAIZ, 'public', 'models', `${p}.glb`));
for (const p of ['magrelo', 'cao']) for (const o of ['A', 'A2', 'B', 'C']) glbs[`${p}_${o}`] = b64(path.join(__dirname, 'saida', `${p}_${o}.glb`));

const mapa = { imports: { three: dataJs(three), bgu: dataJs(bgu), gltf: dataJs(gltf), mesclar: dataJs(mesclar), modelos: dataJs(modelos), boneco: dataJs(boneco), tipos: dataJs(tipos) } };
const html = fs.readFileSync(path.join(__dirname, 'opcoes-mc.template.html'), 'utf8')
  .replace('/*IMPORTMAP*/', () => JSON.stringify(mapa))
  .replace('/*GLBS*/', () => JSON.stringify(glbs));
const saida = path.join(__dirname, 'previews', 'opcoes-magrelo-cao.html');
fs.writeFileSync(saida, html);
console.log(`[montar] ${saida} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);
