// Modo demonstração: agentes falsos para ver o escritório funcionando.

const FERRAMENTAS = [
  ['Read', 'ler', ['app.js', 'index.html', 'reservas.ts', 'README.md', 'config.json']],
  ['Grep', 'ler', ['src', 'componentes', '']],
  ['Glob', 'ler', ['']],
  ['Bash', 'terminal', ['']],
  ['PowerShell', 'terminal', ['']],
  ['Edit', 'editar', ['style.css', 'painel.tsx', 'server.js', 'quartos.ts']],
  ['Write', 'editar', ['novo-relatorio.md', 'teste.spec.js']],
  ['WebFetch', 'web', ['developer.mozilla.org', 'nodejs.org']],
  ['WebSearch', 'web', ['']],
  ['TodoWrite', 'reuniao', ['']],
];

const TIPOS_SUB = ['goat-motor:frontend', 'goat-motor:executor', 'goat-motor:rapido', 'goat-motor:especialista', 'web-fetch', 'Explore'];

function escolher(lista) { return lista[Math.floor(Math.random() * lista.length)]; }

export function iniciarDemo(aoAtualizar) {
  let seq = 1;
  const agora = () => Date.now();
  const agentes = [];

  function criar(tipo, principal, projeto, pai = null) {
    const a = { id: (principal ? 'demo-p' : 'demo-s') + seq++, pai, tipo, principal, projeto, estado: 'pensando', categoria: 'pensar', ferramenta: '', rotulo: '', desde: agora(), ultimaAtividade: agora(), proxima: agora() + 1500 + Math.random() * 3000 };
    agentes.push(a);
    return a;
  }

  function sortear(a) {
    const r = Math.random();
    const descanso = a.principal ? 0.3 : 0.08;
    if (r < descanso) {
      Object.assign(a, { estado: 'descansando', categoria: 'descanso', ferramenta: '', rotulo: '' });
    } else if (r < descanso + 0.2) {
      Object.assign(a, { estado: 'pensando', categoria: 'pensar', ferramenta: '', rotulo: '' });
    } else {
      const [nome, cat, rotulos] = escolher(FERRAMENTAS);
      Object.assign(a, { estado: 'trabalhando', categoria: cat, ferramenta: nome, rotulo: escolher(rotulos) });
    }
    if (a.principal && Math.random() < 0.15) Object.assign(a, { estado: 'trabalhando', categoria: 'reuniao', ferramenta: 'Agent', rotulo: escolher(TIPOS_SUB) });
    a.desde = agora();
    a.ultimaAtividade = agora();
    a.proxima = agora() + 4000 + Math.random() * 7000;
  }

  const p1 = criar('principal', true, 'adelina-pms');
  const p2 = criar('principal', true, 'crm-placas');
  for (const t of TIPOS_SUB.slice(0, 5)) criar(t, false, Math.random() > 0.4 ? 'adelina-pms' : 'crm-placas', p1.id);
  for (const a of agentes) sortear(a);
  p2.estado = 'descansando'; p2.categoria = 'descanso';

  // quadro de projetos de mentira: tokens sobem enquanto trabalham, uma lista de tarefas anda
  const inicioDemo = agora() - 42 * 60 * 1000;
  const projetos = {
    'adelina-pms': { tokens: { entrada: 18420, saida: 61250, cacheGravacao: 402300, cacheLeitura: 5120400 }, tarefas: { total: 7, concluidas: 2 } },
    'crm-placas': { tokens: { entrada: 3210, saida: 9870, cacheGravacao: 88400, cacheLeitura: 702100 }, tarefas: null },
  };
  let proximaTarefa = agora() + 12000;
  function resumoProjetos(t) {
    for (const a of agentes) {
      const p = projetos[a.projeto];
      if (!p || a.estado === 'saindo' || a.estado === 'descansando') continue;
      p.tokens.entrada += Math.round(Math.random() * 40);
      p.tokens.saida += Math.round(Math.random() * 260);
      p.tokens.cacheGravacao += Math.round(Math.random() * 900);
      p.tokens.cacheLeitura += Math.round(Math.random() * 9000);
    }
    const ta = projetos['adelina-pms'].tarefas;
    if (t > proximaTarefa) { ta.concluidas = ta.concluidas >= ta.total ? 1 : ta.concluidas + 1; proximaTarefa = t + 12000 + Math.random() * 8000; }
    return Object.entries(projetos).map(([projeto, p]) => {
      const subs = agentes.filter((a) => !a.principal && a.projeto === projeto).length;
      const k = p.tokens;
      return {
        projeto, sessoes: 1, subagentes: subs + 2, desde: inicioDemo, ate: t, somando: false,
        tokens: { ...k, total: k.entrada + k.saida + k.cacheGravacao + k.cacheLeitura },
        tarefas: p.tarefas ? { total: p.tarefas.total, concluidas: p.tarefas.concluidas, andamento: p.tarefas.concluidas < p.tarefas.total ? 1 : 0, listas: 1 } : null,
      };
    });
  }

  let proximaSaida = agora() + 15000;
  let proximaEntrada = 0;

  function passo() {
    const t = agora();
    for (const a of agentes) {
      if (a.estado === 'saindo') continue;
      if (t > a.proxima) sortear(a);
    }
    if (t > proximaSaida) {
      const subs = agentes.filter((a) => !a.principal && a.estado !== 'saindo');
      if (subs.length > 2) {
        const s = escolher(subs);
        Object.assign(s, { estado: 'saindo', categoria: 'saida', ferramenta: '', rotulo: '', desde: t, fim: t + 5000 });
      }
      proximaSaida = t + 14000 + Math.random() * 10000;
      proximaEntrada = t + 5000 + Math.random() * 4000;
    }
    if (proximaEntrada && t > proximaEntrada) {
      const novo = criar(escolher(TIPOS_SUB), false, escolher(['adelina-pms', 'crm-placas']), p1.id);
      sortear(novo);
      proximaEntrada = 0;
    }
    for (let i = agentes.length - 1; i >= 0; i--) if (agentes[i].fim && t > agentes[i].fim) agentes.splice(i, 1);
    aoAtualizar({ agora: t, agentes: agentes.map(({ proxima, fim, ...resto }) => ({ ...resto })), projetos: resumoProjetos(t) });
  }

  passo();
  const timer = setInterval(passo, 1000);
  return () => clearInterval(timer);
}
