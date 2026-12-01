// GoatOffice - cena 3D, painel e conexão com o servidor.
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { construirEscritorio } from './escritorio.js';
import { Boneco } from './boneco.js';
import { infoTipo, nomeTipo, textoAtividade, ESTADOS, LUGARES, TIPOS } from './tipos.js';
import { iniciarDemo } from './demo.js';
import { carregarModelos } from './modelos.js';
import { criarLousa } from './lousa.js';

const $ = (s) => document.querySelector(s);
// vista de diorama: de frente e um pouco de cima
const CAM_INICIAL = new THREE.Vector3(3.2, 12, 25);
const ALVO_INICIAL = new THREE.Vector3(-1.0, 1.0, -0.4);
const corUI = (info) => info.ui || info.cor;
const DEMO = new URLSearchParams(location.search).get('demo') === '1';

const el = {
  cena: $('#cena'),
  etiquetas: $('#etiquetas'),
  lista: $('#lista'),
  listaVazia: $('#lista-vazia'),
  conexao: $('#conexao'),
  contagem: $('#contagem'),
  vazio: $('#aviso-vazio'),
  carregando: $('#carregando'),
  detalhes: $('#detalhes'),
  detalhesConteudo: $('#detalhes-conteudo'),
  detalhesTitulo: $('#detalhes-titulo'),
  fecharDetalhes: $('#fechar-detalhes'),
  seguir: $('#seguir'),
  centralizar: $('#centralizar'),
  mostrarEtiquetas: $('#mostrar-etiquetas'),
  legenda: $('#legenda'),
  erro3d: $('#erro-3d'),
  modoDemo: $('#modo-demo'),
  painel: $('#painel'),
  alternarPainel: $('#alternar-painel'),
  qualidade: $('#qualidade'),
  qualidadeEfetiva: $('#qualidade-efetiva'),
  mostrarFps: $('#mostrar-fps'),
  fps: $('#fps'),
  avisoSoftware: $('#aviso-software'),
  fecharAvisoSoftware: $('#fechar-aviso-software'),
  abrirQuadro: $('#abrir-quadro'),
};

// ---------- cena ----------

// ---------- qualidade ----------
// Alta: sombras dos bonecos em tempo real, nitidez máxima.
// Média: sombras do escritório calculadas uma vez + sombra simples sob os bonecos.
// Baixa: resolução 1x, sem suavização de bordas, 30 quadros/s.
const QUALIDADES = {
  alta: { pixelRatio: 2, sombraDinamica: true, mapa: 2048, suave: true, fpsParado: 60, antialias: true, luzExtra: true },
  media: { pixelRatio: 1.5, sombraDinamica: false, mapa: 2048, suave: false, fpsParado: 30, antialias: true, luzExtra: true },
  baixa: { pixelRatio: 1, sombraDinamica: false, mapa: 1024, suave: false, fpsParado: 30, fpsMax: 30, antialias: false, luzExtra: false },
};
function lerPreferencia(chave, padrao) { try { return localStorage.getItem(chave) ?? padrao; } catch { return padrao; } }
function gravarPreferencia(chave, v) { try { localStorage.setItem(chave, v); } catch { /* sem armazenamento */ } }
let escolhaQualidade = lerPreferencia('goatoffice.qualidade', 'auto');
if (!['auto', 'alta', 'media', 'baixa'].includes(escolhaQualidade)) escolhaQualidade = 'auto';
let qualidade = escolhaQualidade === 'auto' ? 'media' : escolhaQualidade;
let gpuInfo = { nome: '', software: false };

let renderer, scene, camera, controls, escritorio, sol, luzCafe;
let ok3d = true;
try {
  // antialias só pode ser escolhido na criação: Baixa desliga
  renderer = new THREE.WebGLRenderer({ antialias: lerPreferencia('goatoffice.aa', '1') !== '0', powerPreference: 'high-performance' });
} catch {
  ok3d = false;
}

if (ok3d) {
  // Está usando a placa de vídeo ou desenhando por software?
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpuInfo.nome = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gpuInfo.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpuInfo.nome);
  } catch { /* sem informação */ }
  if (gpuInfo.software && escolhaQualidade === 'auto') qualidade = 'baixa';
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  el.cena.prepend(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#151a2b');
  scene.fog = new THREE.Fog('#151a2b', 80, 160);

  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.copy(CAM_INICIAL);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(ALVO_INICIAL);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 5;
  controls.maxDistance = 60;
  controls.maxPolarAngle = 1.35;
  controls.update();

  // noite: luz ambiente fria e fraca + luz principal morna de cima (como luminárias do teto)
  scene.add(new THREE.HemisphereLight('#aab6e0', '#3a2a1c', 0.95));
  sol = new THREE.DirectionalLight('#ffe7c4', 1.7);
  sol.position.set(-4, 18, 10);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 50 });
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.02;
  scene.add(sol);
  const preenchimento = new THREE.DirectionalLight('#9fb6ff', 0.35);
  preenchimento.position.set(10, 8, 12);
  scene.add(preenchimento);
  luzCafe = new THREE.PointLight('#ffd9a8', 7, 14, 1.4);
  luzCafe.position.set(-6, 3.2, 0);
  scene.add(luzCafe);

  const chaoFora = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: '#1c2234', roughness: 1 }));
  chaoFora.rotation.x = -Math.PI / 2;
  chaoFora.position.y = -0.22;
  chaoFora.receiveShadow = true;
  scene.add(chaoFora);

  escritorio = construirEscritorio(scene);
} else {
  el.erro3d.hidden = false;
}

let larg = 1, alt = 1; // tamanho da cena (atualizado pelo ResizeObserver, nunca lido a cada quadro)
let enquadrado = false;
function redimensionar() {
  if (!ok3d) return;
  const w = el.cena.clientWidth, h = el.cena.clientHeight;
  larg = w; alt = h;
  renderer.setSize(w, h, false);
  if (quadro3d.aberto) reenquadrarQuadro();
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  if (!enquadrado && w > 0) {
    // tela estreita (celular): afasta a câmera para caber o escritório
    enquadrado = true;
    // afasta a câmera até a sala inteira caber na largura disponível
    const meiaLarg = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const f = Math.min(2.6, Math.max(1, 17.6 / meiaLarg / CAM_INICIAL.distanceTo(ALVO_INICIAL)));
    if (f > 1.01) {
      CAM_INICIAL.sub(ALVO_INICIAL).multiplyScalar(f).add(ALVO_INICIAL);
      camera.position.copy(CAM_INICIAL);
      controls.maxDistance = Math.max(controls.maxDistance, CAM_INICIAL.distanceTo(ALVO_INICIAL) + 5);
      controls.update();
    }
  }
}
new ResizeObserver(redimensionar).observe(el.cena);

function aplicarQualidade(nivel) {
  qualidade = nivel;
  const q = QUALIDADES[nivel];
  if (ok3d) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    renderer.shadowMap.type = q.suave ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (sol.shadow.mapSize.x !== q.mapa) {
      sol.shadow.mapSize.set(q.mapa, q.mapa);
      if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
    }
    // Sem sombra dinâmica, o mapa de sombras é desenhado uma vez só
    renderer.shadowMap.autoUpdate = q.sombraDinamica;
    renderer.shadowMap.needsUpdate = true;
    luzCafe.visible = q.luzExtra;
    for (const l of escritorio.luzes) l.visible = q.luzExtra;
    for (const ag of agentes.values()) ag.boneco && ag.boneco.definirSombra(q.sombraDinamica);
    redimensionar();
  }
  el.qualidade.value = escolhaQualidade;
  el.qualidadeEfetiva.textContent = escolhaQualidade === 'auto' ? `(${NOMES_QUALIDADE[nivel]})` : '';
}
const NOMES_QUALIDADE = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

// Automático: testa por alguns segundos sem limite de quadros e ajusta.
const auto = { fase: escolhaQualidade === 'auto' && !gpuInfo.software ? 'testando' : 'fixo', inicio: 0, quadros: 0 };
function avaliarAuto(agora) {
  if (auto.fase !== 'testando' || document.hidden) return;
  if (!auto.inicio) { auto.inicio = agora; auto.quadros = 0; return; }
  auto.quadros++;
  const passou = agora - auto.inicio;
  if (passou < 3000) return;
  const fps = (auto.quadros * 1000) / passou;
  auto.inicio = 0;
  if (qualidade === 'media' && fps >= 55) { aplicarQualidade('alta'); auto.testouAlta = true; return; }
  if (qualidade === 'alta' && fps < 45) aplicarQualidade('media');
  else if (qualidade === 'media' && fps < 35) aplicarQualidade('baixa');
  auto.fase = 'fixo';
}

// ---------- agentes ----------

const agentes = new Map(); // id -> ag
let selecionado = null;
let congelado = false; // vitrine de testes: para de mover os bonecos
let seguindo = false;
let primeiraCarga = true;
let ultimoEstado = [];
// quadro de projetos espacial (declarado cedo: redimensionar() usa)
let lousa = null, voo = null;
const quadro3d = { aberto: false, pagina: 0, paginas: 1, porPagina: 1, volta: null, limites: null, dims: null, revelar: 0 };
let ultimosProjetos = []; // resumo por projeto vindo do servidor (tokens e tarefas)

function pontoLivre(lista) {
  const livres = lista.filter((p) => !p.ocupante);
  if (!livres.length) return null;
  return livres[Math.floor(Math.random() * livres.length)];
}

function ocupar(ag, ponto) {
  if (ag.ponto && ag.ponto !== ag.mesa) ag.ponto.ocupante = null;
  ag.ponto = ponto;
  if (ponto) ponto.ocupante = ag.id;
}

function destinoDe(ag) {
  const d = ag.dados;
  const P = escritorio.pontos;
  switch (d.categoria) {
    case 'ler': return { lista: P.ler, pose: 'ler' };
    case 'terminal': return { lista: P.terminal, pose: 'digitar_em_pe' };
    case 'web': return { lista: P.web, pose: 'apontar' };
    case 'reuniao': return { lista: P.reuniao, pose: 'apontar' };
    case 'descanso': return { lista: P.descanso, pose: null };
    case 'pensar': return { mesa: true, pose: 'pensar' };
    default: return { mesa: true, pose: 'digitar' };
  }
}

function poseNoPonto(ponto, pose) {
  if (pose) {
    if (!ponto.sentado && (pose === 'digitar' || pose === 'pensar')) return pose === 'digitar' ? 'digitar_em_pe' : 'em_pe';
    return pose;
  }
  return ponto.sentado ? 'sofa' : 'cafe';
}

function irPara(ag, ponto, pose, imediato = false) {
  ag.poseFinal = poseNoPonto(ponto, pose);
  if (imediato) {
    ag.boneco.raiz.position.set(ponto.x, 0, ponto.z);
    ag.boneco.raiz.rotation.y = ponto.rot;
    ag.caminho = [];
    ag.boneco.pose = ag.poseFinal;
    ag.rotFinal = ponto.rot;
    return;
  }
  const pos = ag.boneco.raiz.position;
  if (Math.hypot(pos.x - ponto.x, pos.z - ponto.z) < 0.05 && !ag.caminho.length) {
    ag.boneco.pose = ag.poseFinal;
    return;
  }
  ag.caminho = escritorio.nav.caminho({ x: pos.x, z: pos.z }, ponto);
  ag.rotFinal = ponto.rot;
}

function decidir(ag, imediato = false) {
  if (!ok3d || congelado) return;
  if (ag.dados.estado === 'saindo') return sair(ag);
  const dest = destinoDe(ag);
  let ponto;
  if (dest.mesa) {
    ponto = ag.mesa;
  } else {
    ponto = ag.ponto && ag.ponto !== ag.mesa && dest.lista.includes(ag.ponto) ? ag.ponto : null;
    // o cachorro prefere cochilar no sofá
    if (!ponto && dest.lista === escritorio.pontos.descanso && ag.info.personagem === 'cao') ponto = pontoLivre(dest.lista.filter((p) => p.sofa));
    if (!ponto) ponto = pontoLivre(dest.lista);
    if (!ponto) ponto = ag.mesa; // área cheia: volta para a mesa
  }
  if (ponto !== ag.ponto) ocupar(ag, ponto);
  irPara(ag, ponto, dest.pose, imediato);
}

function sair(ag) {
  if (ag.saindo || congelado) return;
  ag.saindo = true;
  if (ag.ponto && ag.ponto !== ag.mesa) ag.ponto.ocupante = null;
  if (ag.mesa) ag.mesa.ocupante = null;
  ag.ponto = null;
  const pos = ag.boneco.raiz.position;
  const porta = escritorio.porta;
  ag.caminho = [...escritorio.nav.caminho({ x: pos.x, z: pos.z }, porta.dentro), { ...porta.fora }];
  ag.poseFinal = 'em_pe';
  ag.removerAoChegar = true;
}

function criarEtiqueta(ag) {
  const e = document.createElement('div');
  e.className = 'etiqueta';
  e.style.setProperty('--cor', corUI(ag.info));
  const nome = document.createElement('span');
  nome.className = 'etiqueta-nome';
  const ativ = document.createElement('span');
  ativ.className = 'etiqueta-ativ';
  e.append(nome, ativ);
  e.addEventListener('click', () => selecionar(ag.id, true));
  el.etiquetas.append(e);
  return { e, nome, ativ };
}

function nomeBase(d) {
  return d.principal ? `Principal · ${d.projeto}` : nomeTipo(d.tipo);
}

// Quando dois agentes têm o mesmo nome, acrescenta um pedaço da identificação.
function nomeAgente(d) {
  const base = nomeBase(d);
  let iguais = 0;
  for (const a of agentes.values()) if (!a.saindo && nomeBase(a.dados) === base) iguais++;
  return iguais > 1 ? `${base} #${String(d.id).slice(0, 4)}` : base;
}

function criarAgente(d, imediato) {
  const info = infoTipo(d.tipo);
  const ag = { id: d.id, dados: d, info, caminho: [], saindo: false, ponto: null, mesa: null, opacidade: imediato ? 1 : 0 };
  if (ok3d) {
    let variante = 0;
    for (const o of agentes.values()) if (o.dados.tipo === d.tipo && !o.saindo) variante++;
    ag.boneco = new Boneco(d.id, info, variante);
    ag.boneco.definirSombra(QUALIDADES[qualidade].sombraDinamica);
    scene.add(ag.boneco.raiz);
    const P = escritorio.pontos;
    ag.mesa = pontoLivre(P.mesas) || pontoLivre(P.extras) || P.extras[0];
    ag.mesa.ocupante = d.id;
    ag.ponto = ag.mesa;
    if (!imediato) {
      const f = escritorio.porta.fora;
      ag.boneco.raiz.position.set(f.x, 0, f.z);
      ag.boneco.raiz.rotation.y = Math.PI / 2;
    }
    ag.etiqueta = criarEtiqueta(ag);
  }
  agentes.set(d.id, ag);
  decidir(ag, imediato);
  return ag;
}

function removerAgente(ag) {
  if (ok3d) {
    scene.remove(ag.boneco.raiz);
    ag.boneco.descartar();
    ag.etiqueta.e.remove();
    if (ag.mesa && ag.mesa.ocupante === ag.id) ag.mesa.ocupante = null;
    if (ag.ponto && ag.ponto.ocupante === ag.id) ag.ponto.ocupante = null;
  }
  agentes.delete(ag.id);
  if (selecionado === ag.id) fecharDetalhes();
}

function aplicarEstado(estado) {
  const lista = Array.isArray(estado && estado.agentes) ? estado.agentes : [];
  ultimoEstado = lista;
  ultimosProjetos = Array.isArray(estado && estado.projetos) ? estado.projetos : [];
  const ids = new Set();
  for (const d of lista) {
    ids.add(d.id);
    let ag = agentes.get(d.id);
    if (!ag) {
      if (d.estado === 'saindo') continue; // já estava indo embora: não precisa entrar
      criarAgente(d, primeiraCarga);
      continue;
    }
    const mudou = ag.dados.estado !== d.estado || ag.dados.categoria !== d.categoria;
    ag.dados = d;
    if (ag.saindo && d.estado !== 'saindo') {
      // voltou a trabalhar: entra de novo
      ag.saindo = false; ag.removerAoChegar = false;
      const P = escritorio.pontos;
      ag.mesa = pontoLivre(P.mesas) || pontoLivre(P.extras) || P.extras[0];
      ag.mesa.ocupante = d.id; ag.ponto = ag.mesa;
      decidir(ag);
    } else if (mudou) {
      decidir(ag);
    }
  }
  for (const ag of agentes.values()) {
    if (!ids.has(ag.id)) {
      if (!ok3d) { removerAgente(ag); continue; }
      ag.dados = { ...ag.dados, estado: 'saindo', categoria: 'saida' };
      sair(ag);
    }
  }
  primeiraCarga = false;
  el.carregando.hidden = true;
  atualizarPainel();
  if (quadro3d.aberto) preencherQuadro();
}

// ---------- painel ----------

function tempoDesde(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 45) return 'agora mesmo';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  return `há ${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
}

function visiveis() {
  return [...agentes.values()].filter((a) => !a.saindo || a.dados.estado === 'saindo');
}

let ultimaAssinatura = '';
function atualizarPainel() {
  const lista = [...agentes.values()];
  const cont = { trabalhando: 0, pensando: 0, descansando: 0 };
  for (const a of lista) if (cont[a.dados.estado] !== undefined && !a.saindo) cont[a.dados.estado]++;
  const ativos = lista.filter((a) => !a.saindo).length;
  el.contagem.textContent = ativos
    ? `${ativos} no escritório · ${cont.trabalhando} trabalhando · ${cont.pensando} pensando · ${cont.descansando} descansando`
    : 'Ninguém no escritório';
  el.vazio.hidden = ativos > 0 || el.carregando.hidden === false;

  const ordem = { trabalhando: 0, pensando: 1, descansando: 2, saindo: 3 };
  lista.sort((a, b) => (b.dados.principal - a.dados.principal) || (ordem[a.dados.estado] - ordem[b.dados.estado]) || a.id.localeCompare(b.id));
  // só refaz a lista quando algo visível mudou (e devolve o foco do teclado)
  const assinatura = JSON.stringify([selecionado, lista.map((a) => [a.id, a.saindo, a.dados.estado, a.dados.categoria, a.dados.ferramenta, a.dados.rotulo, a.dados.projeto, nomeAgente(a.dados)])]);
  const mudouLista = assinatura !== ultimaAssinatura;
  ultimaAssinatura = assinatura;
  const focado = mudouLista && document.activeElement && document.activeElement.closest && document.activeElement.closest('#lista') ? document.activeElement.dataset.id : null;
  if (mudouLista) el.lista.replaceChildren();
  for (const a of mudouLista ? lista : []) {
    const d = a.saindo ? { ...a.dados, estado: 'saindo' } : a.dados;
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'item' + (selecionado === a.id ? ' ativo' : '');
    b.setAttribute('aria-pressed', selecionado === a.id ? 'true' : 'false');
    b.style.setProperty('--cor', corUI(a.info));
    const bola = document.createElement('span'); bola.className = 'bola'; bola.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span'); txt.className = 'item-texto';
    const n = document.createElement('strong'); n.textContent = nomeAgente(d);
    const at = document.createElement('span'); at.className = 'item-ativ'; at.textContent = textoAtividade(d);
    const pr = document.createElement('span'); pr.className = 'item-proj'; pr.textContent = d.principal ? LUGARES[d.categoria] || '' : `${d.projeto} · ${LUGARES[d.categoria] || ''}`;
    txt.append(n, at, pr);
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.setProperty('--cor-estado', (ESTADOS[d.estado] || ESTADOS.saindo).cor);
    chip.textContent = (ESTADOS[d.estado] || ESTADOS.saindo).nome;
    b.append(bola, txt, chip);
    b.addEventListener('click', () => selecionar(a.id, true));
    b.dataset.id = a.id;
    li.append(b);
    el.lista.append(li);
    if (focado === a.id) b.focus();
  }
  el.listaVazia.hidden = lista.length > 0;

  for (const a of mudouLista ? lista : []) {
    if (!a.etiqueta) continue;
    const d = a.saindo ? { ...a.dados, estado: 'saindo' } : a.dados;
    a.etiqueta.nome.textContent = nomeAgente(d);
    a.etiqueta.ativ.textContent = textoAtividade(d);
    a.etiqueta.e.dataset.estado = d.estado;
    a.etiqueta.e.classList.toggle('selecionada', selecionado === a.id);
    if (a.boneco) {
      a.boneco.definirCorEstado((ESTADOS[d.estado] || ESTADOS.saindo).cor);
      a.boneco.selecao.visible = selecionado === a.id;
    }
  }
  if (selecionado) preencherDetalhes();
}

function linha(dl, rotulo, valor) {
  if (!valor) return;
  const dt = document.createElement('dt'); dt.textContent = rotulo;
  const dd = document.createElement('dd'); dd.textContent = valor;
  dl.append(dt, dd);
}

function preencherDetalhes() {
  const a = agentes.get(selecionado);
  if (!a) return;
  const d = a.saindo ? { ...a.dados, estado: 'saindo' } : a.dados;
  el.detalhesTitulo.textContent = nomeAgente(d);
  el.detalhes.style.setProperty('--cor', corUI(a.info));
  const dl = document.createElement('dl');
  linha(dl, 'Tipo', d.principal ? 'Conversa principal' : `${nomeTipo(d.tipo)} (${d.tipo})`);
  linha(dl, 'Função', d.principal ? TIPOS.principal.descricao : infoTipo(d.tipo).descricao);
  linha(dl, 'Projeto', d.projeto);
  linha(dl, 'Estado', (ESTADOS[d.estado] || ESTADOS.saindo).nome);
  linha(dl, 'Fazendo agora', textoAtividade(d));
  linha(dl, 'Ferramenta', d.ferramenta);
  linha(dl, 'Arquivo / alvo', d.rotulo);
  linha(dl, 'Onde está', LUGARES[d.categoria]);
  linha(dl, 'Nesse estado', tempoDesde(d.desde));
  linha(dl, 'Última atividade', tempoDesde(d.ultimaAtividade));
  if (d.pai) {
    const chefe = agentes.get(d.pai);
    linha(dl, 'Chamado por', chefe ? nomeAgente(chefe.dados) : 'Conversa principal');
  }
  linha(dl, 'Identificação', String(d.id).slice(0, 8));
  el.detalhesConteudo.replaceChildren(dl);
  el.seguir.setAttribute('aria-pressed', seguindo ? 'true' : 'false');
  el.seguir.textContent = seguindo ? 'Parar de seguir' : 'Seguir com a câmera';
}

let focoAlvo = null;
let zoomAlvo = null;
function selecionar(id, focar) {
  if (!agentes.has(id)) return;
  const abrindo = selecionado !== id;
  selecionado = id;
  el.detalhes.hidden = false;
  if (focar && ok3d) {
    const p = agentes.get(id).boneco.raiz.position;
    focoAlvo = new THREE.Vector3(p.x, 0.8, p.z);
    if (camera.position.distanceTo(controls.target) > 16) zoomAlvo = 15;
  }
  atualizarPainel();
  if (abrindo && window.matchMedia('(max-width: 760px)').matches) el.painel.classList.remove('aberto');
}

function fecharDetalhes() {
  selecionado = null;
  seguindo = false;
  el.detalhes.hidden = true;
  atualizarPainel();
}

el.fecharDetalhes.addEventListener('click', fecharDetalhes);
el.seguir.addEventListener('click', () => { seguindo = !seguindo; preencherDetalhes(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (quadro3d.aberto) { fecharQuadro(); return; }
  if (selecionado) fecharDetalhes();
});
el.centralizar.addEventListener('click', () => {
  if (!ok3d) return;
  seguindo = false;
  focoAlvo = null;
  controls.target.copy(ALVO_INICIAL);
  camera.position.copy(CAM_INICIAL);
  controls.update();
});
let etiquetasVisiveis = true;
el.mostrarEtiquetas.addEventListener('change', () => {
  etiquetasVisiveis = el.mostrarEtiquetas.checked;
  el.etiquetas.hidden = !etiquetasVisiveis;
});
el.qualidade.addEventListener('change', () => {
  escolhaQualidade = el.qualidade.value;
  gravarPreferencia('goatoffice.qualidade', escolhaQualidade);
  const nivel = escolhaQualidade === 'auto' ? (gpuInfo.software ? 'baixa' : 'media') : escolhaQualidade;
  auto.fase = escolhaQualidade === 'auto' && !gpuInfo.software ? 'testando' : 'fixo';
  auto.inicio = 0;
  const aa = QUALIDADES[nivel].antialias ? '1' : '0';
  if (aa !== lerPreferencia('goatoffice.aa', '1')) {
    // suavização de bordas só muda recriando a cena
    gravarPreferencia('goatoffice.aa', aa);
    location.reload();
    return;
  }
  aplicarQualidade(nivel);
});
el.mostrarFps.addEventListener('change', () => {
  el.fps.hidden = !el.mostrarFps.checked;
  gravarPreferencia('goatoffice.fps', el.mostrarFps.checked ? '1' : '0');
});
el.mostrarFps.checked = lerPreferencia('goatoffice.fps', '0') === '1';
el.fps.hidden = !el.mostrarFps.checked;
el.fecharAvisoSoftware.addEventListener('click', () => { el.avisoSoftware.hidden = true; });
if (gpuInfo.software) el.avisoSoftware.hidden = false;
if (ok3d) {
  controls.addEventListener('start', () => { ultimaInteracao = performance.now() + 1e9; });
  controls.addEventListener('end', () => { ultimaInteracao = performance.now(); });
  renderer.domElement.addEventListener('wheel', () => { ultimaInteracao = performance.now(); }, { passive: true });
}
aplicarQualidade(qualidade);
el.alternarPainel.addEventListener('click', () => {
  const aberto = el.painel.classList.toggle('aberto');
  el.alternarPainel.setAttribute('aria-expanded', aberto ? 'true' : 'false');
});

// legenda de tipos
for (const [chave, t] of Object.entries(TIPOS)) {
  const li = document.createElement('li');
  li.style.setProperty('--cor', corUI(t));
  const b = document.createElement('span'); b.className = 'bola'; b.setAttribute('aria-hidden', 'true');
  const s = document.createElement('span');
  const n = document.createElement('strong'); n.textContent = t.nome;
  s.append(n, document.createTextNode(` — ${t.descricao}`));
  li.dataset.tipo = chave;
  li.append(b, s);
  el.legenda.append(li);
}

// ---------- quadro de projetos (quadro branco da parede) ----------
const numero = new Intl.NumberFormat('pt-BR');
const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const dataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function criar(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// Projetos = os que o servidor resumiu + os que têm agente no escritório.
function dadosDoQuadro() {
  const mapa = new Map();
  for (const p of ultimosProjetos) if (p && typeof p.projeto === 'string') mapa.set(p.projeto, { resumo: p, agentes: [] });
  for (const a of agentes.values()) {
    if (a.saindo) continue;
    const nome = a.dados.projeto || 'projeto';
    if (!mapa.has(nome)) mapa.set(nome, { resumo: null, agentes: [] });
    mapa.get(nome).agentes.push(a);
  }
  const ordem = { trabalhando: 0, pensando: 1, descansando: 2, saindo: 3 };
  for (const p of mapa.values()) p.agentes.sort((x, y) => (y.dados.principal - x.dados.principal) || (ordem[x.dados.estado] - ordem[y.dados.estado]));
  return [...mapa.entries()].sort((x, y) => (y[1].agentes.length - x[1].agentes.length) || x[0].localeCompare(y[0]));
}

// O quadro de projetos é escrito NO próprio quadro branco da parede: a câmera voa
// até ficar de frente e o conteúdo é desenhado como textura do quadro (lousa.js),
// com a moldura e a parede em volta. Os botões desenhados respondem ao clique
// (raycast). Para teclado e leitor de tela existe o mesmo conteúdo em HTML, fora
// da vista, cujos botões mostram o foco desenhado no quadro. Sem 3D, esse HTML
// aparece como painel comum.
const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
const painelQuadro = document.createElement('section');
painelQuadro.className = 'quadro3d';
painelQuadro.id = 'quadro';
painelQuadro.hidden = true;
painelQuadro.setAttribute('role', 'dialog');
painelQuadro.setAttribute('aria-modal', 'false');
painelQuadro.setAttribute('aria-labelledby', 'quadro-titulo');
painelQuadro.innerHTML = `<div class="q3-caixa">
  <header class="q3-topo">
    <div class="q3-titulos">
      <h2 id="quadro-titulo">Quadro de projetos</h2>
      <p class="q3-sub">Sessões que estão no escritório agora, contadas desde o começo de cada uma (com todos os subagentes). Atualiza sozinho.</p>
    </div>
    <button type="button" class="botao q3-voltar" id="fechar-quadro">Voltar ao escritório</button>
  </header>
  <div class="q3-conteudo" id="quadro-conteudo" aria-label="Projetos"></div>
  <footer class="q3-rodape">
    <p class="q3-nota">Só aparecem contagens: o texto das tarefas e das conversas não sai do seu computador. Tokens lidos dos registros do Claude Code, sem estimativa de custo.</p>
    <div class="q3-paginas" id="q3-paginas">
      <button type="button" class="botao" id="q3-ant" aria-label="Página anterior do quadro">◀</button>
      <span id="q3-pag" aria-live="polite"></span>
      <button type="button" class="botao" id="q3-prox" aria-label="Próxima página do quadro">▶</button>
    </div>
  </footer>
</div>`;
el.quadro = painelQuadro;
el.quadroConteudo = painelQuadro.querySelector('#quadro-conteudo');
el.fecharQuadro = painelQuadro.querySelector('#fechar-quadro');
const pag = { caixa: painelQuadro.querySelector('#q3-paginas'), ant: painelQuadro.querySelector('#q3-ant'), prox: painelQuadro.querySelector('#q3-prox'), texto: painelQuadro.querySelector('#q3-pag') };

if (ok3d) {
  painelQuadro.classList.add('acessivel');
  lousa = criarLousa(escritorio.quadro.tela, escritorio.quadro);
  // foco do teclado nos botões HTML aparece desenhado nos botões do quadro
  // (só quando quem está usando é o teclado; abrir com o mouse não desenha o contorno)
  let usandoTeclado = false;
  window.addEventListener('keydown', () => { usandoTeclado = true; }, true);
  window.addEventListener('pointerdown', () => { usandoTeclado = false; }, true);
  const ligar = [[el.fecharQuadro, 'voltar'], [pag.ant, 'anterior'], [pag.prox, 'proxima']];
  for (const [b, id] of ligar) {
    b.addEventListener('focus', () => lousa.definirFoco(usandoTeclado ? id : null));
    b.addEventListener('blur', () => lousa.definirFoco(null));
  }
} else {
  // sem 3D: o mesmo painel, solto sobre a área da cena
  painelQuadro.classList.add('plano');
  el.quadroConteudo.tabIndex = 0;
}
el.cena.append(painelQuadro);

// o que o quadro desenha: só números e rótulos curtos (os mesmos do cartão HTML)
function modeloProjeto(nome, { resumo, agentes: lista }) {
  const ultima = Math.max(resumo ? resumo.ate || 0 : 0, ...lista.map((a) => a.dados.ultimaAtividade || 0));
  const t = resumo && resumo.tarefas;
  let tarefasTexto = '';
  if (t && t.total > 0) {
    const partes = [`${numero.format(t.concluidas)} de ${numero.format(t.total)} ${t.total === 1 ? 'tarefa concluída' : 'tarefas concluídas'}`];
    if (t.andamento) partes.push(`${numero.format(t.andamento)} em andamento`);
    if (t.listas > 1) partes.push(`somando ${t.listas} listas`);
    tarefasTexto = partes.join(' · ');
  }
  const cont = { trabalhando: 0, pensando: 0, descansando: 0 };
  for (const a of lista) if (cont[a.dados.estado] !== undefined) cont[a.dados.estado]++;
  const est = Object.entries(cont).filter(([, n]) => n).map(([k, n]) => `${n} ${ESTADOS[k].nome.toLowerCase()}`);
  let tokens = null, periodo = '';
  if (resumo && resumo.tokens) {
    const k = resumo.tokens;
    tokens = [['Entrada', k.entrada], ['Saída', k.saida], ['Gravação de cache', k.cacheGravacao], ['Leitura de cache', k.cacheLeitura], ['Total', k.total, true]]
      .map(([r, v, total]) => [r, numero.format(v || 0), !!total]);
    const sess = `${resumo.sessoes} ${resumo.sessoes === 1 ? 'sessão' : 'sessões'}${resumo.subagentes ? ` + ${resumo.subagentes} ${resumo.subagentes === 1 ? 'subagente' : 'subagentes'}` : ''}`;
    periodo = `Período: ${sess}, ${resumo.desde ? `de ${dataHora.format(resumo.desde)} até ${dataHora.format(resumo.ate || resumo.desde)}` : 'ainda sem respostas registradas'}.`;
  }
  return {
    nome,
    ultima: ultima ? tempoDesde(ultima) : '',
    agentes: lista.slice(0, MAX_AGENTES_CARTAO).map((a) => {
      const d = a.dados;
      const e = ESTADOS[d.estado] ? d.estado : 'saindo';
      return { titulo: d.principal ? 'Principal' : nomeTipo(d.tipo), atividade: textoAtividade(d), estado: e, estadoNome: ESTADOS[e].nome, cor: corUI(a.info) };
    }),
    maisAgentes: Math.max(0, lista.length - MAX_AGENTES_CARTAO),
    tarefas: t && t.total > 0 ? t : null,
    tarefasTexto,
    agoraTexto: est.length ? `Agora: ${est.join(', ')}.` : '',
    tokens, periodo, somando: !!(resumo && resumo.somando),
  };
}

let assinaturaQuadro = '';
function preencherQuadro(forcar = false) {
  const todos = dadosDoQuadro();
  const aviso = el.conexao.dataset.tipo === 'erro' ? 'Sem conexão com o servidor: mostrando os últimos dados recebidos.' : '';
  const assinatura = JSON.stringify([quadro3d.pagina, quadro3d.porPagina, aviso, todos.map(([n, p]) => [n, p.resumo, p.agentes.map((a) => [a.id, a.dados.estado, a.dados.ferramenta, a.dados.rotulo])]), Math.floor(Date.now() / 30000)]);
  if (!forcar && assinatura === assinaturaQuadro) return;
  assinaturaQuadro = assinatura;
  let dados, paginas;
  if (lousa) {
    const r = lousa.desenhar({ projetos: todos.map(([n, p]) => modeloProjeto(n, p)), pagina: quadro3d.pagina, aviso });
    quadro3d.pagina = r.pagina;
    paginas = r.paginas;
    dados = todos.filter(([n]) => r.nomes.includes(n));
  } else {
    const porPagina = quadro3d.porPagina;
    paginas = Math.max(1, Math.ceil(todos.length / porPagina));
    quadro3d.pagina = Math.min(quadro3d.pagina, paginas - 1);
    dados = todos.slice(quadro3d.pagina * porPagina, (quadro3d.pagina + 1) * porPagina);
  }
  quadro3d.paginas = paginas;
  el.quadroConteudo.style.setProperty('--colunas', String(Math.max(1, Math.min(quadro3d.porPagina, dados.length || 1))));
  const rolagem = el.quadroConteudo.scrollTop;
  const frag = document.createDocumentFragment();
  if (!dados.length) {
    frag.append(criar('p', 'quadro-vazio', 'Nenhum projeto com agentes no escritório agora. Quando você usar o Claude Code, os projetos aparecem aqui.'));
  }
  dados.forEach(([nome, p]) => frag.append(cartaoProjeto(nome, p)));
  el.quadroConteudo.replaceChildren(frag);
  el.quadroConteudo.scrollTop = rolagem;
  pag.caixa.hidden = paginas <= 1;
  pag.texto.textContent = `Página ${quadro3d.pagina + 1} de ${paginas}`;
  // aria-disabled (e não disabled) para o foco do teclado não se perder na última página
  pag.ant.setAttribute('aria-disabled', String(quadro3d.pagina === 0));
  pag.prox.setAttribute('aria-disabled', String(quadro3d.pagina >= paginas - 1));
}
function mudarPagina(d) {
  const nova = Math.max(0, Math.min(quadro3d.paginas - 1, quadro3d.pagina + d));
  if (nova === quadro3d.pagina) return;
  quadro3d.pagina = nova;
  preencherQuadro(true);
}
pag.ant.addEventListener('click', () => mudarPagina(-1));
pag.prox.addEventListener('click', () => mudarPagina(1));

const MAX_AGENTES_CARTAO = 4;
function cartaoProjeto(nome, { resumo, agentes: lista }) {
  const art = criar('article', 'projeto');
  const cab = criar('header', 'projeto-topo');
  cab.append(criar('h3', '', nome));
  const ultima = Math.max(resumo ? resumo.ate || 0 : 0, ...lista.map((a) => a.dados.ultimaAtividade || 0));
  if (ultima) cab.append(criar('span', 'projeto-ultima', `Última atividade: ${tempoDesde(ultima)}`));
  art.append(cab);

  // agentes ativos
  const sAg = criar('section', 'projeto-bloco');
  sAg.append(criar('h4', '', 'Agentes agora'));
  if (lista.length) {
    const ul = criar('ul', 'projeto-agentes');
    for (const a of lista.slice(0, MAX_AGENTES_CARTAO)) {
      const d = a.dados;
      const li = criar('li');
      li.style.setProperty('--cor', corUI(a.info));
      const bola = criar('span', 'bola'); bola.setAttribute('aria-hidden', 'true');
      const txt = criar('span', 'projeto-agente-texto');
      txt.append(criar('strong', '', d.principal ? 'Principal' : nomeTipo(d.tipo)), criar('span', '', textoAtividade(d)));
      const chip = criar('span', 'chip', (ESTADOS[d.estado] || ESTADOS.saindo).nome);
      chip.style.setProperty('--cor-estado', (ESTADOS[d.estado] || ESTADOS.saindo).cor);
      li.append(bola, txt, chip);
      ul.append(li);
    }
    sAg.append(ul);
    if (lista.length > MAX_AGENTES_CARTAO) {
      const resto = lista.length - MAX_AGENTES_CARTAO;
      sAg.append(criar('p', 'projeto-texto projeto-suave', `e mais ${resto} ${resto === 1 ? 'agente' : 'agentes'}`));
    }
  } else {
    sAg.append(criar('p', 'projeto-nada', 'Nenhum agente deste projeto no escritório agora.'));
  }
  art.append(sAg);

  // andamento (só o que as listas de tarefas dizem; nada de porcentagem inventada)
  const sAnd = criar('section', 'projeto-bloco');
  sAnd.append(criar('h4', '', 'Andamento'));
  const t = resumo && resumo.tarefas;
  if (t && t.total > 0) {
    const barra = criar('div', 'barra');
    barra.setAttribute('role', 'progressbar');
    barra.setAttribute('aria-valuemin', '0');
    barra.setAttribute('aria-valuemax', String(t.total));
    barra.setAttribute('aria-valuenow', String(t.concluidas));
    barra.setAttribute('aria-label', `Tarefas concluídas em ${nome}`);
    const feito = criar('span', 'barra-feito'); feito.style.width = `${(t.concluidas / t.total) * 100}%`;
    const fazendo = criar('span', 'barra-fazendo'); fazendo.style.width = `${(t.andamento / t.total) * 100}%`;
    barra.append(feito, fazendo);
    sAnd.append(barra);
    const partes = [`${numero.format(t.concluidas)} de ${numero.format(t.total)} ${t.total === 1 ? 'tarefa concluída' : 'tarefas concluídas'}`];
    if (t.andamento) partes.push(`${numero.format(t.andamento)} em andamento`);
    if (t.listas > 1) partes.push(`somando ${t.listas} listas`);
    sAnd.append(criar('p', 'projeto-texto', partes.join(' · ')));
  } else {
    sAnd.append(criar('p', 'projeto-nada', 'Sem lista de tarefas.'));
  }
  const cont = { trabalhando: 0, pensando: 0, descansando: 0 };
  for (const a of lista) if (cont[a.dados.estado] !== undefined) cont[a.dados.estado]++;
  const est = Object.entries(cont).filter(([, n]) => n).map(([k, n]) => `${n} ${ESTADOS[k].nome.toLowerCase()}`);
  if (est.length) sAnd.append(criar('p', 'projeto-texto projeto-suave', `Agora: ${est.join(', ')}.`));
  art.append(sAnd);

  // tokens
  const sTok = criar('section', 'projeto-bloco');
  sTok.append(criar('h4', '', 'Uso de tokens'));
  if (resumo && resumo.tokens) {
    const k = resumo.tokens;
    const dl = criar('dl', 'tokens');
    const item = (rotulo, v, total = false) => {
      const dt = criar('dt', total ? 'tokens-total' : '', rotulo);
      const dd = criar('dd', total ? 'tokens-total' : '', numero.format(v || 0));
      if (total && v >= 10000) dd.title = `${compacto.format(v)} tokens`;
      dl.append(dt, dd);
    };
    item('Entrada', k.entrada);
    item('Saída', k.saida);
    item('Gravação de cache', k.cacheGravacao);
    item('Leitura de cache', k.cacheLeitura);
    item('Total', k.total, true);
    sTok.append(dl);
    const sess = `${resumo.sessoes} ${resumo.sessoes === 1 ? 'sessão' : 'sessões'}${resumo.subagentes ? ` + ${resumo.subagentes} ${resumo.subagentes === 1 ? 'subagente' : 'subagentes'}` : ''}`;
    const periodo = resumo.desde ? `de ${dataHora.format(resumo.desde)} até ${dataHora.format(resumo.ate || resumo.desde)}` : 'ainda sem respostas registradas';
    sTok.append(criar('p', 'projeto-texto projeto-suave', `Período: ${sess}, ${periodo}.`));
    if (resumo.somando) sTok.append(criar('p', 'projeto-texto projeto-aviso', 'Ainda lendo o histórico: os números vão subir até terminar.'));
  } else {
    sTok.append(criar('p', 'projeto-nada', 'Ainda sem dados de tokens para este projeto.'));
  }
  art.append(sTok);
  return art;
}

// ---- enquadramento e voo da câmera ----
// Tela larga: a câmera mostra o quadro inteiro com a moldura e um pouco de parede.
// Tela estreita: chega mais perto (o quadro ocupa a altura) e o conteúdo é escrito
// só no trecho do meio que aparece, em uma coluna, para o texto continuar legível.
const MOLDURA = { w: 5.6, h: 2.3 }; // quadro + moldura + respiro, em unidades da cena
function medirQuadro() {
  const w = Math.max(1, larg), h = Math.max(1, alt);
  const asp = w / h;
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const { largura: BW, altura: BH } = escritorio.quadro;
  const centro = escritorio.quadro.tela.getWorldPosition(new THREE.Vector3());
  let vistaH = Math.max(MOLDURA.h, MOLDURA.w / asp);
  let ppu = h / vistaH;
  let trecho = BW;
  if (BW * ppu < 700) {
    vistaH = 2.2;
    ppu = h / vistaH;
    trecho = Math.min(BW, vistaH * asp - 0.24);
  }
  const x0 = ((BW - trecho) / 2) * ppu;
  return { centro, dist: vistaH / 2 / tanV, ppu, x0, x1: x0 + trecho * ppu, meiaVista: (vistaH * asp) / 2 };
}
function aplicarMedidas(m) {
  quadro3d.dims = m;
  lousa.configurar({ ppu: m.ppu, x0: m.x0, x1: m.x1, dpr: renderer.getPixelRatio(), maxTextura: Math.min(4096, renderer.capabilities.maxTextureSize) });
}
function posicaoDeLeitura(m) { return m.centro.clone().add(new THREE.Vector3(0, 0, m.dist)); }
function reenquadrarQuadro() {
  if (!lousa) return;
  const m = medirQuadro();
  aplicarMedidas(m);
  if (voo && voo.indo) { voo.p1.copy(posicaoDeLeitura(m)); voo.t1.copy(m.centro); }
  else if (!voo) { camera.position.copy(posicaoDeLeitura(m)); controls.target.copy(m.centro); }
  preencherQuadro(true);
}

function voar(p1, t1, ms, indo, fim) {
  if (reduzirMovimento.matches) ms = 0;
  voo = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p1.clone(), t1: t1.clone(), ini: performance.now(), ms, indo, fim, x: 0 };
  if (!ms) passoVoo(performance.now());
}
function passoVoo(agora) {
  if (!voo) return;
  const x = voo.ms ? Math.min(1, (agora - voo.ini) / voo.ms) : 1;
  voo.x = x;
  const k = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; // suave no começo e no fim
  camera.position.lerpVectors(voo.p0, voo.p1, k);
  controls.target.lerpVectors(voo.t0, voo.t1, k);
  if (x >= 1) { const f = voo.fim; voo = null; if (f) f(); }
}

// o conteúdo "aparece escrito" no fim da ida e some no começo da volta
// (com reduzir movimento o voo é instantâneo, então troca de uma vez)
function atualizarRevelar() {
  if (!lousa) return;
  let r = quadro3d.aberto ? 1 : 0;
  if (voo) r = voo.indo ? Math.min(1, Math.max(0, (voo.x - 0.45) / 0.45)) : Math.max(0, 1 - voo.x / 0.35);
  r = Math.round(r * 40) / 40;
  if (r === quadro3d.revelar) return;
  quadro3d.revelar = r;
  const tela = escritorio.quadro.tela;
  const mat = tela.material;
  const transp = r < 1;
  if (mat.transparent !== transp) { mat.transparent = transp; mat.needsUpdate = true; }
  mat.opacity = r;
  tela.visible = r > 0;
}

let focoAntesDoQuadro = null;
function abrirQuadro() {
  if (quadro3d.aberto) return;
  quadro3d.aberto = true;
  focoAntesDoQuadro = document.activeElement;
  el.abrirQuadro.setAttribute('aria-expanded', 'true');
  quadro3d.pagina = 0;
  painelQuadro.hidden = false;
  if (!ok3d) {
    quadro3d.porPagina = 1;
    preencherQuadro(true);
    el.fecharQuadro.focus();
    return;
  }
  // guarda a vista para voltar (se reabrir no meio da volta, mantém a original)
  if (!quadro3d.volta) quadro3d.volta = { pos: camera.position.clone(), alvo: controls.target.clone() };
  if (!quadro3d.limites) quadro3d.limites = { min: controls.minDistance, polar: controls.maxPolarAngle, amortecer: controls.enableDamping };
  seguindo = false; focoAlvo = null; zoomAlvo = null;
  controls.enabled = false;
  controls.enableDamping = false;
  controls.minDistance = 0.5;
  controls.maxPolarAngle = Math.PI / 2 + 0.05;
  el.cena.classList.add('com-quadro');
  escritorio.quadro.realce.visible = false;
  renderer.domElement.style.cursor = '';
  renderer.domElement.title = '';
  const m = medirQuadro();
  aplicarMedidas(m);
  preencherQuadro(true);
  voar(posicaoDeLeitura(m), m.centro, 1100, true, null);
  el.fecharQuadro.focus({ preventScroll: true });
}

function fecharQuadro() {
  if (!quadro3d.aberto) return;
  quadro3d.aberto = false;
  el.abrirQuadro.setAttribute('aria-expanded', 'false');
  const volta = focoAntesDoQuadro;
  focoAntesDoQuadro = null;
  const devolverFoco = () => { if (volta && volta.focus && volta !== document.body && document.contains(volta)) volta.focus({ preventScroll: true }); };
  if (document.activeElement && painelQuadro.contains(document.activeElement)) document.activeElement.blur();
  painelQuadro.hidden = true;
  if (!ok3d) { devolverFoco(); return; }
  lousa.definirHover(null);
  renderer.domElement.style.cursor = '';
  const v = quadro3d.volta || { pos: CAM_INICIAL.clone(), alvo: ALVO_INICIAL.clone() };
  voar(v.pos, v.alvo, 950, false, () => {
    if (quadro3d.aberto) return;
    const l = quadro3d.limites;
    if (l) { controls.minDistance = l.min; controls.maxPolarAngle = l.polar; controls.enableDamping = l.amortecer; }
    controls.enabled = true;
    quadro3d.limites = null;
    quadro3d.volta = null;
    el.cena.classList.remove('com-quadro');
    controls.update();
    devolverFoco();
  });
}

el.abrirQuadro.setAttribute('aria-expanded', 'false');
el.abrirQuadro.addEventListener('click', () => (quadro3d.aberto ? fecharQuadro() : abrirQuadro()));
el.fecharQuadro.addEventListener('click', fecharQuadro);
setInterval(() => { if (quadro3d.aberto) preencherQuadro(); }, 5000);

// botões desenhados no quadro
function acionarControle(id) {
  if (id === 'voltar') fecharQuadro();
  else if (id === 'anterior') mudarPagina(-1);
  else if (id === 'proxima') mudarPagina(1);
}

// clique nos bonecos e no quadro branco
if (ok3d) {
  const ray = new THREE.Raycaster();
  const ponteiro = new THREE.Vector2();
  let inicio = null;
  const apontar = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    ponteiro.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ponteiro, camera);
  };
  const mirar = (e) => {
    apontar(e);
    return ray.intersectObjects([...[...agentes.values()].map((a) => a.boneco.alvo), escritorio.quadro.alvo], false)[0];
  };
  // com o quadro aberto: qual botão desenhado está sob o ponteiro? (fora = null; no quadro sem botão = '')
  const mirarLousa = (e) => {
    apontar(e);
    const hit = ray.intersectObject(escritorio.quadro.tela, false)[0];
    if (hit) return lousa.tocar(hit.uv) || '';
    return ray.intersectObject(escritorio.quadro.alvo, false)[0] ? '' : null;
  };
  let sobreQuadro = false;
  const realcar = (sim) => {
    if (sim === sobreQuadro) return;
    sobreQuadro = sim;
    escritorio.quadro.realce.visible = sim;
    renderer.domElement.style.cursor = sim ? 'pointer' : '';
    renderer.domElement.title = sim ? 'Quadro de projetos: clique para abrir' : '';
  };
  renderer.domElement.addEventListener('pointerdown', (e) => { inicio = [e.clientX, e.clientY]; realcar(false); });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.buttons || e.pointerType === 'touch') return; // arrastando a câmera: não realça
    if (quadro3d.aberto) {
      if (voo) return;
      const id = mirarLousa(e);
      lousa.definirHover(id || null);
      renderer.domElement.style.cursor = id ? 'pointer' : '';
      return;
    }
    const hit = mirar(e);
    realcar(!!hit && hit.object === escritorio.quadro.alvo);
  });
  renderer.domElement.addEventListener('pointerleave', () => { realcar(false); if (lousa) lousa.definirHover(null); });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!inicio || Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 6) return; // foi arraste, não clique
    if (quadro3d.aberto) {
      const id = mirarLousa(e);
      if (id === null) fecharQuadro(); // clique fora do quadro: volta
      else if (id) acionarControle(id);
      return;
    }
    const hit = mirar(e);
    if (hit && hit.object === escritorio.quadro.alvo) abrirQuadro();
    else if (hit) selecionar(hit.object.userData.agenteId, false);
    else if (selecionado) fecharDetalhes();
  });
}

// ---------- laço de animação ----------

const relogio = new THREE.Clock();
const tmp = new THREE.Vector3();
const corTelaDesligada = new THREE.Color('#1b2433');

function anguloPara(atual, alvo, k) {
  let d = alvo - atual;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return atual + d * k;
}

const medidas = { quadros: [], logica: [], render: [] };
function medir(lista, v) { lista.push(v); if (lista.length > 240) lista.shift(); }
function media(l) { return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; }
let ultimoQuadro = performance.now();

let ultimaInteracao = 0;
let algoAndando = false;
function quadro() {
  requestAnimationFrame(quadro);
  if (!ok3d || document.hidden) return; // aba/janela oculta: não desenha
  const t0 = performance.now();
  // limite de quadros: parado = fpsParado; em movimento = fpsMax (ou sem limite)
  const q = QUALIDADES[qualidade];
  const movendo = algoAndando || focoAlvo || zoomAlvo || voo || t0 - ultimaInteracao < 1200;
  const fpsAlvo = auto.fase === 'testando' ? 0 : (movendo ? (q.fpsMax || 0) : q.fpsParado);
  if (fpsAlvo && fpsAlvo < 60 && t0 - ultimoQuadro < 1000 / fpsAlvo - 4) return;
  medir(medidas.quadros, t0 - ultimoQuadro);
  ultimoQuadro = t0;
  avaliarAuto(t0);
  quadroInterno();
  if (el.mostrarFps.checked && t0 - ultimoFpsTexto > 500) {
    ultimoFpsTexto = t0;
    const d = diagnostico();
    el.fps.textContent = `${d.fps.toFixed(0)} FPS · ${d.drawCalls} desenhos · ${(d.triangulos / 1000).toFixed(0)} mil triângulos · ${NOMES_QUALIDADE[qualidade]}`;
  }
}
let ultimoFpsTexto = 0;

function quadroInterno() {
  const tIni = performance.now();
  const dt = Math.min(relogio.getDelta(), 0.1);
  const t = relogio.elapsedTime;
  escritorio.atualizar(t);

  algoAndando = false;
  for (const ag of [...agentes.values()]) {
    const b = ag.boneco;
    const pos = b.raiz.position;
    let andando = false;
    if (ag.caminho.length) {
      const alvo = ag.caminho[0];
      const dx = alvo.x - pos.x, dz = alvo.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const passo = ag.info.velocidade * dt;
      if (dist <= passo) {
        pos.x = alvo.x; pos.z = alvo.z;
        ag.caminho.shift();
      } else {
        pos.x += (dx / dist) * passo;
        pos.z += (dz / dist) * passo;
        b.raiz.rotation.y = anguloPara(b.raiz.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12));
      }
      andando = ag.caminho.length > 0;
      algoAndando = true;
      if (!andando) {
        if (ag.removerAoChegar) ag.sumindo = true;
        else b.pose = ag.poseFinal;
      }
    } else if (ag.rotFinal !== undefined && !ag.sumindo) {
      b.raiz.rotation.y = anguloPara(b.raiz.rotation.y, ag.rotFinal, 1 - Math.exp(-dt * 8));
    }
    b.animar(t, dt, andando, ag.info.velocidade / 1.6);

    // entrar/sair com fade
    if (ag.sumindo) {
      ag.opacidade -= dt * 1.5;
      if (ag.opacidade <= 0) { removerAgente(ag); atualizarPainel(); continue; }
    } else if (ag.opacidade < 1) {
      ag.opacidade = Math.min(1, ag.opacidade + dt * 1.5);
    }
    // quem está entre a câmera e o quadro some enquanto o quadro está sendo lido
    const naFrente = quadro3d.revelar > 0 && quadro3d.dims && pos.z > quadro3d.dims.centro.z - 0.3 && pos.z < quadro3d.dims.centro.z + quadro3d.dims.dist + 0.6 && Math.abs(pos.x - quadro3d.dims.centro.x) < quadro3d.dims.meiaVista + 0.8;
    b.definirOpacidade(Math.round(ag.opacidade * (naFrente ? 1 - quadro3d.revelar : 1) * 20) / 20);
    const some = naFrente && quadro3d.revelar >= 1; // some de vez (anel e sombra no chão também)
    if (b.raiz.visible === some) b.raiz.visible = !some;

    // etiqueta: só escreve no DOM o que mudou (evita recalcular estilo a cada quadro)
    if (ag.etiqueta && etiquetasVisiveis) {
      tmp.set(pos.x, b.alturaEtiqueta(), pos.z).project(camera);
      const visivel = tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
      const et = ag.etiqueta;
      if (visivel) {
        const x = Math.round((tmp.x * 0.5 + 0.5) * larg);
        const y = Math.round((-tmp.y * 0.5 + 0.5) * alt);
        const dist = camera.position.distanceTo(pos);
        const esc = Math.round(Math.max(larg < 600 ? 0.62 : 0.82, Math.min(1, 22 / dist)) * 50) / 50;
        const tr = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%) scale(${esc})`;
        if (tr !== et.tr) { et.e.style.transform = tr; et.tr = tr; }
        const op = Math.round(Math.max(0, ag.opacidade) * 10) / 10;
        if (op !== et.op) { et.e.style.opacity = String(op); et.op = op; }
        const z = 1000 - Math.round(dist * 4);
        if (z !== et.z) { et.e.style.zIndex = String(z); et.z = z; }
        if (et.oculta !== false) { et.e.hidden = false; et.oculta = false; }
      } else if (et.oculta !== true) {
        et.e.hidden = true; et.oculta = true;
      }
    }
  }

  // telas das mesas acendem quando alguém está trabalhando nelas
  for (const m of escritorio.pontos.mesas) {
    const ag = m.ocupante && agentes.get(m.ocupante);
    const usando = ag && ag.ponto === m && !ag.caminho.length && !ag.saindo;
    const mat = m.tela.material;
    if (usando) {
      mat.emissive.set(corUI(ag.info));
      mat.emissiveIntensity = ag.boneco.pose === 'digitar' ? 0.75 + Math.sin(t * 12) * 0.08 : 0.5;
    } else {
      mat.emissive.copy(corTelaDesligada);
      mat.emissiveIntensity = 1;
    }
  }

  // câmera
  if (seguindo && selecionado && agentes.has(selecionado)) {
    const p = agentes.get(selecionado).boneco.raiz.position;
    focoAlvo = new THREE.Vector3(p.x, 0.8, p.z);
  }
  if (focoAlvo) {
    const delta = focoAlvo.clone().sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 4));
    controls.target.add(delta);
    camera.position.add(delta);
    if (focoAlvo.distanceTo(controls.target) < 0.02 && !seguindo) focoAlvo = null;
  }
  if (zoomAlvo) {
    const off = camera.position.clone().sub(controls.target);
    const d = off.length();
    const nd = d + (zoomAlvo - d) * (1 - Math.exp(-dt * 3));
    camera.position.copy(controls.target).add(off.multiplyScalar(nd / d));
    if (Math.abs(nd - zoomAlvo) < 0.05) zoomAlvo = null;
  }
  passoVoo(performance.now());
  atualizarRevelar();
  controls.target.x = Math.max(-14, Math.min(12, controls.target.x));
  controls.target.z = Math.max(-8, Math.min(8, controls.target.z));
  controls.target.y = Math.max(0, Math.min(3, controls.target.y));
  controls.update();
  const tRender = performance.now();
  renderer.render(scene, camera);
  const tFim = performance.now();
  medir(medidas.logica, tRender - tIni);
  medir(medidas.render, tFim - tRender);
}

function diagnostico() {
  const info = renderer ? renderer.info : null;
  return {
    fps: medidas.quadros.length ? 1000 / media(medidas.quadros) : 0,
    quadroMs: media(medidas.quadros),
    logicaMs: media(medidas.logica),
    renderMs: media(medidas.render),
    drawCalls: info ? info.render.calls : 0,
    triangulos: info ? info.render.triangles : 0,
    geometrias: info ? info.memory.geometries : 0,
    texturas: info ? info.memory.textures : 0,
  };
}

redimensionar();
requestAnimationFrame(quadro);
setInterval(() => { if (selecionado) preencherDetalhes(); }, 5000);

// ---------- dados ----------

function definirConexao(tipo, texto) {
  el.conexao.dataset.tipo = tipo;
  el.conexao.textContent = texto;
}

// modelos 3D dos personagens (o que falhar fica com o boneco antigo; ?modelos=0 força os antigos)
let modelosUsados = [];
if (ok3d && new URLSearchParams(location.search).get('modelos') !== '0') modelosUsados = await carregarModelos();

if (DEMO) {
  definirConexao('demo', 'Demonstração');
  el.modoDemo.hidden = false;
  iniciarDemo(aplicarEstado);
} else {
  definirConexao('conectando', 'Conectando…');
  const fonte = new EventSource('/eventos');
  fonte.addEventListener('open', () => definirConexao('ao-vivo', 'Ao vivo'));
  fonte.addEventListener('error', () => {
    definirConexao('erro', 'Sem conexão com o servidor. Tentando de novo…');
    if (el.carregando.hidden === false) {
      el.carregando.hidden = true;
      atualizarPainel();
    }
  });
  fonte.addEventListener('estado', (ev) => {
    try { aplicarEstado(JSON.parse(ev.data)); } catch { /* mensagem inválida: ignora */ }
    definirConexao('ao-vivo', 'Ao vivo');
  });
}

// para testes manuais no console
// vitrine para conferir os personagens de perto (usada nos testes de captura)
function vitrine(pose = 'em_pe') {
  congelado = true;
  let i = 0;
  for (const ag of agentes.values()) {
    if (!ag.boneco) continue;
    ag.caminho = []; ag.saindo = false; ag.removerAoChegar = false; ag.sumindo = false; ag.opacidade = 1;
    ag.boneco.raiz.position.set(-4.5 + i * 1.5, 0, 6.7);
    ag.boneco.raiz.rotation.y = 0; ag.rotFinal = 0;
    ag.boneco.pose = Array.isArray(pose) ? pose[i % pose.length] : pose;
    i++;
  }
}
// posição do quadro branco na tela (para testes de clique)
function quadroNaTela() {
  if (!ok3d) return null;
  // parte de cima do quadro (a de baixo pode estar atrás de quem está na reunião)
  const p = escritorio.quadro.alvo.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.65, 0.15)).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
}
// posição na tela de um botão desenhado no quadro aberto ('voltar', 'anterior', 'proxima')
function controleNaTela(id) {
  const p = lousa && lousa.centroDe(id);
  if (!p) return null;
  escritorio.quadro.tela.localToWorld(p).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
}
window.__goatoffice = { diagnostico, vitrine, quadroNaTela,camera: (px, py, pz, tx, ty, tz) => { focoAlvo = null; zoomAlvo = null; seguindo = false; camera.position.set(px, py, pz); controls.target.set(tx, ty, tz); controls.update(); }, get total() { return agentes.size; }, get gpu() { return { ...gpuInfo, qualidade }; }, get modelos() { return modelosUsados; }, get quadro() { return { aberto: quadro3d.aberto, voando: !!voo, pagina: quadro3d.pagina, paginas: quadro3d.paginas, revelar: quadro3d.revelar }; }, abrirQuadro, fecharQuadro, controleNaTela };
