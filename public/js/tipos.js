// Visual e textos de cada tipo de agente.

export const TIPOS = {
  principal: { nome: 'Principal', personagem: 'lider', forma: 'humano', cor: '#f1f5f9', ui: '#facc15', calca: '#2563eb', destaque: '#f97316', cabelo: '#f5d061', pele: '#f3c99b', sapato: '#3a2418', escala: 1.06, velocidade: 1.6, descricao: 'O líder: rapaz loiro de camisa clara e lenço laranja. É a conversa principal do Claude Code.' },
  'goat-motor:frontend': { nome: 'Frontend', personagem: 'ruiva', forma: 'humano', cor: '#7c3aed', ui: '#a855f7', calca: '#c4b5fd', manga: '#7c3aed', canela: '#c4b5fd', destaque: '#c084fc', cabelo: '#e8590c', pele: '#f6d3b3', sapato: '#6d28d9', sola: '#4c1d95', largura: 0.9, escala: 1, velocidade: 1.6, descricao: 'A moça ruiva de roupa roxa e faixa no cabelo: cuida das telas e do visual.' },
  'goat-motor:executor': { nome: 'Executor', personagem: 'magrelo', forma: 'humano', cor: '#84cc16', ui: '#65a30d', calca: '#7c4a1e', destaque: '#84cc16', cabelo: '#8b5a2b', pele: '#f1c27d', sapato: '#3f2a1a', largura: 0.8, curvado: 0.22, prop: { quadril: 0.98, coxa: 0.47, canela: 0.45, troncoH: 0.62, braco: 0.33, antebraco: 0.3, ombroX: 0.24 }, escala: 1.02, velocidade: 1.6, descricao: 'O magrelo de camiseta verde folgada e cavanhaque: põe a mão na massa.' },
  'goat-motor:rapido': { nome: 'Rápido', personagem: 'cao', forma: 'cao', cor: '#a86b32', ui: '#d6a26b', calca: '#a86b32', manga: '#a86b32', pele: '#d9b07c', destaque: '#2563eb', sapato: '#a86b32', sola: '#d9b07c', sobrancelha: '#4a2a10', prop: { cabecaR: 0.3, cabecaY: 0.74 }, escala: 1.3, velocidade: 2.4, descricao: 'O cachorrão marrom desajeitado de coleira: tarefas rápidas. Quando não tem nada, senta no sofá.' },
  'goat-motor:especialista': { nome: 'Especialista', personagem: 'baixinha', forma: 'humano', cor: '#f97316', ui: '#f97316', calca: '#f97316', canela: '#f97316', destaque: '#f97316', cabelo: '#7a4a24', pele: '#f3c99b', sapato: '#7f1d1d', sola: '#450a0a', largura: 1.05, prop: { quadril: 0.6, coxa: 0.29, canela: 0.29, troncoH: 0.48, braco: 0.24, antebraco: 0.22, cabecaY: 0.82 }, escala: 1, velocidade: 1.4, sobrancelha: '#5a3418', descricao: 'A baixinha de óculos redondos e gola alta laranja: casos difíceis e decisões importantes.' },
  outro: { nome: 'Ajudante', personagem: 'salsicha', forma: 'salsicha', cor: '#c4512d', ui: '#ef4444', calca: '#c4512d', manga: '#c4512d', luva: '#ffffff', antebraco: '#c4512d', destaque: '#ffd21f', sapato: '#b91c1c', escala: 1, velocidade: 1.7, sobrancelha: '#5a1f1f', descricao: 'Mascotes cachorro-quente: outros ajudantes (pesquisa, leitura de sites etc.).' },
};

export function infoTipo(tipo) {
  if (TIPOS[tipo]) return TIPOS[tipo];
  return TIPOS.outro;
}

// Nome amigável: tipos conhecidos ou o nome do tipo de forma legível.
export function nomeTipo(tipo) {
  if (TIPOS[tipo]) return TIPOS[tipo].nome;
  const base = String(tipo || 'ajudante').split(':').pop().replace(/[-_]+/g, ' ').trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'Ajudante';
}

const VERBOS = {
  Read: 'Lendo', Grep: 'Procurando', Glob: 'Procurando arquivos', LS: 'Olhando pasta', LSP: 'Analisando código',
  Bash: 'No terminal', PowerShell: 'No terminal', Monitor: 'Acompanhando tarefa', BashOutput: 'Vendo terminal',
  Edit: 'Editando', Write: 'Escrevendo', MultiEdit: 'Editando', NotebookEdit: 'Editando caderno',
  WebFetch: 'Abrindo site', WebSearch: 'Pesquisando na web',
  Agent: 'Chamando ajuda', Task: 'Chamando ajuda', SendMessage: 'Conversando com a equipe', SubagentHandback: 'Entregando relatório',
  TodoWrite: 'Organizando tarefas', Skill: 'Usando habilidade', ToolSearch: 'Buscando ferramentas',
};

export const ESTADOS = {
  trabalhando: { nome: 'Trabalhando', cor: '#34d399' },
  pensando: { nome: 'Pensando', cor: '#fbbf24' },
  descansando: { nome: 'Descansando', cor: '#60a5fa' },
  saindo: { nome: 'Indo embora', cor: '#9ca3af' },
};

export function textoAtividade(a) {
  if (a.estado === 'pensando') return 'Pensando…';
  if (a.estado === 'descansando') return 'Tomando um café';
  if (a.estado === 'saindo') return 'Terminou, indo embora';
  const verbo = VERBOS[a.ferramenta] || (a.ferramenta ? `Usando ${a.ferramenta}` : 'Trabalhando');
  return a.rotulo ? `${verbo} ${a.rotulo}` : verbo;
}

export const LUGARES = {
  ler: 'Estante', terminal: 'Terminal', editar: 'Mesa', web: 'Canto da web', reuniao: 'Quadro de reuniões',
  pensar: 'Mesa', outro: 'Mesa', descanso: 'Café', saida: 'Porta',
};
