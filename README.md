# GoatOffice

Escritório 3D que mostra, em tempo real, os agentes do Claude Code trabalhando: o agente principal e os subagentes (goat-motor: frontend, executor, rápido, especialista e outros).

## Como abrir

Dê dois cliques em **`Abrir GoatOffice.cmd`**. Ele liga o servidor (se ainda não estiver ligado) e abre o navegador em `http://127.0.0.1:4477/`.
Para desligar, feche a janela minimizada "GoatOffice - servidor".

Precisa do Node.js 20 ou mais novo. Não há nada para instalar com `npm install`.

- Demonstração com agentes de mentira: `http://127.0.0.1:4477/?demo=1`
- Linha de comando: `npm start` (porta em `GOATOFFICE_PORT`, pasta lida em `GOATOFFICE_PROJECTS`)
- Testes: `npm test`

## O que aparece

| Área do escritório | Quando |
|---|---|
| Estante | lendo ou procurando arquivos (Read, Grep, Glob) |
| Terminal | rodando comandos (Bash, PowerShell) |
| Mesa | editando/escrevendo (Edit, Write) ou pensando |
| Canto da web | WebFetch, WebSearch, navegador |
| Quadro de reuniões | chamando subagentes, organizando tarefas |
| Café | parado: terminou a vez e está esperando |

### Quadro de projetos

Clique no quadro branco da parede (ele brilha quando o mouse passa por cima) ou no botão **Quadro de projetos**. A câmera voa até ficar de frente para o quadro e as informações aparecem nele mesmo, dentro da cena, atualizando sozinhas. Com muitos projetos, use as setas de página no rodapé do quadro. Para voltar ao escritório: Esc, o botão **Voltar ao escritório** ou um clique fora do quadro. Com "reduzir movimento" ligado no sistema, a câmera muda de lugar sem animação. Para cada projeto, ele mostra:

- **Agentes agora**: quem do projeto está no escritório, o tipo de cada um e o que está fazendo.
- **Andamento**: quantas tarefas já foram concluídas e quantas estão em andamento, contadas nas listas de tarefas que os próprios agentes mantêm (TodoWrite, TaskCreate e TaskUpdate). Se não houver lista, aparece "Sem lista de tarefas". O app não calcula porcentagem por conta própria.
- **Uso de tokens**: entrada, saída, gravação de cache, leitura de cache e o total, lidos do campo `usage` dos registros. Cada resposta conta uma vez só. O período coberto aparece na tela: são as sessões que estão no escritório agora, contadas desde o começo de cada uma, com todos os subagentes delas (inclusive os que já terminaram). Não há estimativa de custo em dinheiro.

Subagente novo entra pela porta, senta numa mesa e, ao terminar, vai embora. Agente principal sem atividade por 20 minutos sai do escritório.

### Quem é quem

| Tipo | Personagem |
|---|---|
| Principal | rapaz loiro de camisa clara e lenço laranja |
| Frontend | moça ruiva de roupa roxa e faixa no cabelo |
| Executor | magrelo curvado de camiseta verde folgada e cavanhaque |
| Rápido | cachorrão marrom de coleira (senta no sofá quando está parado) |
| Especialista | baixinha de óculos redondos e gola alta laranja |
| Outros | mascotes cachorro-quente |

Quando há vários do mesmo tipo, cada um ganha uma cor de detalhe diferente.

O cenário (escritório de diorama à noite, quadro "esquemas", estantes, bancada de celulares, cantinho do café) foi inspirado numa imagem de referência, e os personagens lembram o clima das turmas de detetives de desenho dos anos 60-70, mas tudo é desenhado por código, com traço próprio e sem nomes, logotipos ou cópia fiel de personagens de franquia ("GOATOFFICE S/A", "GOAT VAN" e os pôsteres são próprios). O dinheiro, os cartões e o quadro de "golpes" são só piada de decoração. Os personagens (estilo "fofinho") são modelos 3D próprios em `public/models/*.glb`, gerados por script no Blender (veja "Para desenvolvedores"). Se um modelo não carregar, o app usa o boneco desenhado por código. Não há imagens nem modelos de terceiros.

### Qualidade

Em cima do 3D há o seletor **Qualidade** (Automática, Alta, Média, Baixa) e a caixa **FPS**, que mostra os quadros por segundo. No modo automático, o app mede o computador por 3 segundos e escolhe o nível. Se o navegador estiver desenhando sem a placa de vídeo, aparece um aviso explicando como ligar a aceleração de hardware.

## Privacidade

- Lê `~/.claude/projects` **somente para leitura**; nunca altera nada lá.
- O navegador recebe apenas: tipo do agente, projeto (nome da pasta), estado, nome da ferramenta e um rótulo curto (nome do arquivo ou domínio do site). Prompts, respostas, comandos e resultados nunca saem do servidor.
- O quadro de projetos recebe só números: contagens de tokens e de tarefas (total, concluídas e em andamento), quantidade de sessões e subagentes, e as datas do período. O texto das tarefas fica no servidor.
- O servidor escuta só em `127.0.0.1` e recusa pedidos com outro `Host`.

## Para desenvolvedores

- `server.js` (CommonJS): `require('./server').start({ port })` devolve `Promise<{ url, port, close() }>`; `port: 0` escolhe uma porta livre. Só sobe sozinho quando executado direto.
- `lib/parser.js`: leitura incremental dos `.jsonl` (tolerante a linha parcial) e cálculo do estado.
- `lib/scanner.js`: encontra sessões recentes e subagentes (`<sessão>/subagents/agent-*.jsonl` + `.meta.json`).
- `lib/projetos.js`: `Contador` lê cada `.jsonl` das sessões no escritório desde o começo, aos poucos (até 16 MB por passada no total), soma `message.usage` sem repetir a mesma mensagem (`message.id` + `requestId`) e conta as tarefas. `resumirProjetos` junta tudo por projeto e o resultado vai em `projetos` no evento `estado`.
- `public/`: página (three.js 0.170 vendorizado em `public/vendor`, licença MIT; os imports de `OrbitControls.js`, `GLTFLoader.js`, `BufferGeometryUtils.js` e `CSS3DRenderer.js` foram apontados para os arquivos locais).
- Personagens: `tools/blender/gerar_elenco.py` gera `public/models/{lider,ruiva,magrelo,cao,baixinha,salsicha}.glb` (rode `blender --background --factory-startup --python tools/blender/gerar_elenco.py`). `public/js/modelos.js` carrega os modelos e `boneco.js` monta o boneco com eles, com as mesmas poses. `?modelos=0` na URL força o boneco antigo. Prévias em `tools/blender/previews/elenco-c*.png`.
- Quadro de projetos: painel HTML posicionado no quadro branco com `CSS3DRenderer` (texto nítido, botões e teclado normais).
