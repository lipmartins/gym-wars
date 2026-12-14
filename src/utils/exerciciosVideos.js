// Biblioteca de animações de exercícios (aba Treino).
// Cada entrada casa pelo nome do exercício — venha ele da biblioteca,
// da IA ou digitado pela pessoa — e mostra o vídeo em loop com o
// músculo trabalhado em vermelho + explicação curta de execução.
// Para adicionar um exercício novo: gere o vídeo no mesmo estilo,
// comprima para public/exercicios/<slug>.mp4 e some uma entrada aqui.

const normalizar = (texto) =>
  String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const BIBLIOTECA = [
  {
    padroes: ['rosca direta'],
    nome: 'Rosca Direta na Barra',
    video: '/exercicios/rosca-direta-barra.mp4',
    musculo: 'Bíceps',
    comoFazer: [
      'Em pé, segure a barra com as palmas para cima, na largura dos ombros.',
      'Cotovelos colados ao lado do corpo, sem balançar o tronco.',
      'Suba a barra até a altura do peito, apertando o bíceps.',
      'Desça devagar até quase estender os braços e repita.',
    ],
    dica: 'Se o tronco balança, a carga está pesada demais.',
  },
  {
    padroes: ['agachamento livre', 'agachamento com barra'],
    nome: 'Agachamento Livre com Barra',
    video: '/exercicios/agachamento-livre-barra.mp4',
    musculo: 'Quadríceps e glúteos',
    comoFazer: [
      'Barra apoiada nas costas, pés na largura dos ombros.',
      'Desça empurrando o quadril para trás, como sentar numa cadeira.',
      'Joelhos acompanham a ponta dos pés, peito aberto.',
      'Desça até as coxas ficarem paralelas ao chão e suba empurrando o chão.',
    ],
    dica: 'Calcanhar sempre no chão; comece leve até dominar o movimento.',
  },
  {
    padroes: ['supino reto com barra', 'supino reto'],
    nome: 'Supino Reto com Barra',
    video: '/exercicios/supino-reto-barra.mp4',
    musculo: 'Peitoral',
    comoFazer: [
      'Deitado no banco, pés firmes no chão e omoplatas juntas.',
      'Pegada um pouco mais aberta que os ombros.',
      'Desça a barra até tocar levemente o meio do peito.',
      'Empurre para cima até quase estender os cotovelos.',
    ],
    dica: 'Use presilhas e, com carga alta, peça ajuda de alguém atrás do banco.',
  },
  {
    padroes: ['puxada alta frontal', 'puxada frontal', 'puxada alta'],
    nome: 'Puxada Alta Frontal',
    video: '/exercicios/puxada-alta-frontal.mp4',
    musculo: 'Dorsais (costas)',
    comoFazer: [
      'Sentado, joelhos presos no apoio e pegada aberta na barra.',
      'Peito aberto, tronco levemente inclinado para trás.',
      'Puxe a barra até a altura do peito, cotovelos para baixo.',
      'Solte devagar até estender os braços, sem deixar o peso bater.',
    ],
    dica: 'Pense em puxar com as costas, não só com os braços.',
  },
  {
    padroes: ['leg press'],
    nome: 'Leg Press 45º',
    video: '/exercicios/leg-press-45.mp4',
    musculo: 'Quadríceps e glúteos',
    comoFazer: [
      'Costas e quadril bem apoiados no encosto.',
      'Pés na plataforma, na largura dos ombros.',
      'Desça dobrando os joelhos até cerca de 90 graus.',
      'Empurre a plataforma sem travar os joelhos no final.',
    ],
    dica: 'Não deixe o quadril sair do banco na descida.',
  },
  {
    padroes: ['desenvolvimento com halteres', 'desenvolvimento halteres'],
    nome: 'Desenvolvimento com Halteres',
    video: '/exercicios/desenvolvimento-halteres.mp4',
    musculo: 'Ombros (deltoides)',
    comoFazer: [
      'Sentado com as costas apoiadas, halteres na altura das orelhas.',
      'Palmas voltadas para a frente.',
      'Empurre os halteres para cima até quase se tocarem.',
      'Desça devagar até a altura dos ombros e repita.',
    ],
    dica: 'Não arqueie a lombar; se arquear, diminua a carga.',
  },
  {
    padroes: ['triceps pulley', 'triceps corda', 'pulley corda'],
    nome: 'Tríceps Pulley / Corda',
    video: '/exercicios/triceps-pulley-corda.mp4',
    musculo: 'Tríceps',
    comoFazer: [
      'De frente para a polia alta, segure a corda com as duas mãos.',
      'Cotovelos colados ao lado do corpo, tronco firme.',
      'Empurre a corda para baixo até estender os braços, abrindo as pontas no final.',
      'Volte devagar até os antebraços ficarem paralelos ao chão.',
    ],
    dica: 'Só o antebraço se move; ombro e cotovelo ficam parados.',
  },
  {
    padroes: ['levantamento terra'],
    nome: 'Levantamento Terra',
    video: '/exercicios/levantamento-terra.mp4',
    musculo: 'Glúteos e posteriores de coxa',
    comoFazer: [
      'Pés sob a barra, pegada na largura dos ombros.',
      'Quadril para trás, peito aberto e costas retas.',
      'Empurre o chão com os pés e suba a barra rente às pernas.',
      'Fique em pé apertando os glúteos e desça pelo mesmo caminho.',
    ],
    dica: 'Costas sempre retas; aprenda com carga leve antes de subir o peso.',
  },
  {
    padroes: ['remada curvada'],
    nome: 'Remada Curvada com Barra',
    video: '/exercicios/remada-curvada-barra.mp4',
    musculo: 'Dorsais e meio das costas',
    comoFazer: [
      'Pés na largura dos ombros, incline o tronco com as costas retas.',
      'Segure a barra com as palmas para baixo, braços estendidos.',
      'Puxe a barra até a barriga, apertando as costas.',
      'Desça devagar até estender os braços e repita.',
    ],
    dica: 'Tronco parado: quem puxa são as costas, sem balançar o corpo.',
  },
  {
    padroes: ['cadeira extensora'],
    nome: 'Cadeira Extensora',
    video: '/exercicios/cadeira-extensora.mp4',
    musculo: 'Quadríceps',
    comoFazer: [
      'Sente com as costas apoiadas e o rolo sobre os tornozelos.',
      'Segure nas alças laterais para firmar o quadril.',
      'Estenda as pernas até quase travar os joelhos.',
      'Desça devagar, sem deixar o peso bater.',
    ],
    dica: 'Segure 1 segundo no topo apertando a coxa.',
  },
  {
    padroes: ['mesa flexora'],
    nome: 'Mesa Flexora',
    video: '/exercicios/mesa-flexora.mp4',
    musculo: 'Posteriores de coxa',
    comoFazer: [
      'Deitado de bruços, rolo acolchoado atrás dos tornozelos.',
      'Quadril colado no banco durante todo o movimento.',
      'Dobre os joelhos puxando o rolo em direção aos glúteos.',
      'Volte devagar até quase estender as pernas.',
    ],
    dica: 'Se o quadril levanta, a carga está pesada demais.',
  },
  {
    padroes: ['elevacao lateral com halteres', 'elevacao lateral halteres'],
    nome: 'Elevação Lateral com Halteres',
    video: '/exercicios/elevacao-lateral-halteres.mp4',
    musculo: 'Ombros (deltoide lateral)',
    comoFazer: [
      'Em pé, halteres ao lado do corpo, cotovelos levemente dobrados.',
      'Levante os braços para os lados até a altura dos ombros.',
      'Cotovelos sempre um pouco acima das mãos.',
      'Desça devagar, sem balançar o tronco.',
    ],
    dica: 'Carga leve e movimento controlado valem mais que peso alto.',
  },
  {
    padroes: ['flexao de bracos', 'flexao de braco'],
    nome: 'Flexão de Braços (Solo)',
    video: '/exercicios/flexao-de-bracos.mp4',
    musculo: 'Peitoral e tríceps',
    comoFazer: [
      'Mãos no chão na largura dos ombros, corpo reto como uma prancha.',
      'Desça dobrando os cotovelos até o peito quase tocar o chão.',
      'Empurre o chão até estender os braços.',
      'Mantenha o abdômen apertado o tempo todo.',
    ],
    dica: 'Difícil no começo? Apoie os joelhos no chão até ganhar força.',
  },
  {
    padroes: ['rosca martelo'],
    nome: 'Rosca Martelo',
    video: '/exercicios/rosca-martelo.mp4',
    musculo: 'Bíceps e antebraços',
    comoFazer: [
      'Em pé, halteres ao lado do corpo com as palmas uma de frente para a outra.',
      'Cotovelos colados ao lado do corpo.',
      'Suba os halteres até a altura dos ombros, sem girar os pulsos.',
      'Desça devagar até quase estender os braços.',
    ],
    dica: 'A pegada neutra é o segredo: não vire as palmas para cima.',
  },
  {
    padroes: ['supino inclinado com halteres', 'supino inclinado halteres'],
    nome: 'Supino Inclinado com Halteres',
    video: '/exercicios/supino-inclinado-halteres.mp4',
    musculo: 'Peitoral superior',
    comoFazer: [
      'Banco inclinado a cerca de 30 graus, pés firmes no chão.',
      'Halteres na altura do peito, palmas para a frente.',
      'Empurre para cima até quase se tocarem.',
      'Desça devagar até a altura do peito e repita.',
    ],
    dica: 'Inclinação demais vira exercício de ombro; 30 graus é o ponto.',
  },
  {
    padroes: ['barra fixa'],
    nome: 'Barra Fixa',
    video: '/exercicios/barra-fixa.mp4',
    musculo: 'Dorsais (costas) e bíceps',
    comoFazer: [
      'Pegada na barra um pouco mais aberta que os ombros.',
      'Comece pendurado, braços estendidos e abdômen firme.',
      'Puxe o corpo para cima até o queixo passar da barra.',
      'Desça devagar até estender os braços.',
    ],
    dica: 'Ainda não consegue? Use o graviton ou elástico de ajuda.',
  },
  {
    padroes: ['stiff'],
    nome: 'Stiff',
    video: '/exercicios/stiff.mp4',
    musculo: 'Posteriores de coxa e glúteos',
    comoFazer: [
      'Em pé, segure a barra ou os halteres na frente das coxas.',
      'Empurre o quadril para trás descendo o peso rente às pernas.',
      'Joelhos quase estendidos e costas sempre retas.',
      'Desça até sentir alongar atrás da coxa e suba apertando os glúteos.',
    ],
    dica: 'É o quadril que vai para trás, não o tronco que dobra.',
  },
  {
    padroes: ['afundo', 'passada'],
    nome: 'Afundo / Passada',
    video: '/exercicios/afundo.mp4',
    musculo: 'Quadríceps e glúteos',
    comoFazer: [
      'Dê um passo à frente e desça o corpo na vertical.',
      'Os dois joelhos dobram cerca de 90 graus.',
      'Tronco ereto e joelho da frente alinhado com o pé.',
      'Empurre o chão com a perna da frente para voltar.',
    ],
    dica: 'Passo curto foca a coxa; passo longo foca o glúteo.',
  },
  {
    padroes: ['triceps testa'],
    nome: 'Tríceps Testa',
    video: '/exercicios/triceps-testa.mp4',
    musculo: 'Tríceps',
    comoFazer: [
      'Deitado no banco, segure a barra acima do peito.',
      'Cotovelos apontando para o teto e parados.',
      'Dobre só os cotovelos, descendo a barra em direção à testa.',
      'Estenda os braços de volta apertando o tríceps.',
    ],
    dica: 'Cotovelos fechados: se abrirem, diminua a carga.',
  },
  {
    padroes: ['encolhimento com halteres', 'encolhimento halteres'],
    nome: 'Encolhimento com Halteres',
    video: '/exercicios/encolhimento-halteres.mp4',
    musculo: 'Trapézio',
    comoFazer: [
      'Em pé, halteres ao lado do corpo, braços estendidos.',
      'Eleve os ombros em direção às orelhas.',
      'Segure 1 segundo no topo apertando o trapézio.',
      'Desça devagar até relaxar os ombros.',
    ],
    dica: 'Não gire os ombros; o movimento é só para cima e para baixo.',
  },
  {
    padroes: ['crucifixo reto com halteres', 'crucifixo reto halteres', 'crucifixo com halteres'],
    nome: 'Crucifixo Reto com Halteres',
    video: '/exercicios/crucifixo-halteres.mp4',
    musculo: 'Peitoral',
    comoFazer: [
      'Deitado no banco reto, halteres acima do peito.',
      'Abra os braços para os lados, cotovelos levemente dobrados.',
      'Desça até sentir alongar o peito, sem passar da linha do banco.',
      'Feche os halteres acima do peito, como abraçar uma árvore.',
    ],
    dica: 'Carga leve: é alongamento e contração, não força bruta.',
  },
  {
    padroes: ['remada baixa'],
    nome: 'Remada Baixa no Cabo',
    video: '/exercicios/remada-baixa-cabo.mp4',
    musculo: 'Dorsais e meio das costas',
    comoFazer: [
      'Sentado, pés apoiados e joelhos levemente dobrados.',
      'Peito aberto e costas retas durante todo o movimento.',
      'Puxe o triângulo até a barriga, cotovelos rente ao corpo.',
      'Solte devagar até estender os braços, sem arredondar as costas.',
    ],
    dica: 'Aperte as omoplatas no final de cada repetição.',
  },
  {
    padroes: ['agachamento bulgaro'],
    nome: 'Agachamento Búlgaro',
    video: '/exercicios/agachamento-bulgaro.mp4',
    musculo: 'Quadríceps e glúteos',
    comoFazer: [
      'Um pé à frente no chão e o outro apoiado atrás, num banco.',
      'Desça o corpo na vertical dobrando o joelho da frente.',
      'Tronco levemente inclinado e joelho alinhado com o pé.',
      'Empurre o chão com a perna da frente para subir.',
    ],
    dica: 'Comece sem peso até pegar o equilíbrio.',
  },
  {
    padroes: ['elevacao de gemeos em pe', 'elevacao de panturrilha', 'panturrilha em pe'],
    nome: 'Elevação de Panturrilha em Pé',
    video: '/exercicios/elevacao-panturrilha.mp4',
    musculo: 'Panturrilhas',
    comoFazer: [
      'Pontas dos pés num degrau, calcanhares livres.',
      'Suba na ponta dos pés o mais alto que conseguir.',
      'Segure 1 segundo no topo apertando a panturrilha.',
      'Desça devagar até alongar bem, abaixo da linha do degrau.',
    ],
    dica: 'Amplitude completa vale mais que carga alta.',
  },
  {
    padroes: ['rosca alternada'],
    nome: 'Rosca Alternada com Halteres',
    video: '/exercicios/rosca-alternada-halteres.mp4',
    musculo: 'Bíceps',
    comoFazer: [
      'Em pé, halteres ao lado do corpo.',
      'Suba um halter girando a palma para cima durante a subida.',
      'Cotovelos fixos ao lado do corpo, sem balançar.',
      'Desça devagar e repita com o outro braço.',
    ],
    dica: 'Um braço de cada vez, apertando o bíceps no topo.',
  },
  {
    padroes: ['desenvolvimento militar'],
    nome: 'Desenvolvimento Militar com Barra',
    video: '/exercicios/desenvolvimento-militar-barra.mp4',
    musculo: 'Ombros (deltoides)',
    comoFazer: [
      'Em pé, barra na altura dos ombros, pegada na largura dos ombros.',
      'Abdômen e glúteos apertados para firmar o corpo.',
      'Empurre a barra para cima até estender os braços.',
      'Desça devagar até a altura do queixo e repita.',
    ],
    dica: 'Não arqueie a lombar; se arquear, diminua a carga.',
  },
  {
    padroes: ['peck deck', 'voador'],
    nome: 'Peck Deck / Voador',
    video: '/exercicios/peck-deck.mp4',
    musculo: 'Peitoral',
    comoFazer: [
      'Sente com as costas apoiadas e antebraços nas almofadas.',
      'Feche os braços à frente do peito apertando o peitoral.',
      'Segure 1 segundo com as almofadas juntas.',
      'Abra devagar até sentir alongar, sem soltar o peso.',
    ],
    dica: 'Ombros para baixo e para trás durante todo o movimento.',
  },
  {
    padroes: ['remada unilateral', 'serrote'],
    nome: 'Remada Unilateral com Halter (Serrote)',
    video: '/exercicios/remada-unilateral-halter.mp4',
    musculo: 'Dorsais (costas)',
    comoFazer: [
      'Um joelho e uma mão apoiados no banco, costas retas.',
      'Halter na outra mão, braço estendido para baixo.',
      'Puxe o halter até a lateral da barriga, cotovelo rente ao corpo.',
      'Desça devagar até estender o braço e repita.',
    ],
    dica: 'Não gire o tronco; quem puxa são as costas.',
  },
  {
    padroes: ['cadeira flexora'],
    nome: 'Cadeira Flexora',
    video: '/exercicios/cadeira-flexora.mp4',
    musculo: 'Posteriores de coxa',
    comoFazer: [
      'Sentado, rolo acolchoado atrás dos tornozelos.',
      'Segure nas alças e firme o quadril no banco.',
      'Dobre os joelhos empurrando o rolo para baixo e para trás.',
      'Volte devagar até quase estender as pernas.',
    ],
    dica: 'Segure 1 segundo no final apertando atrás da coxa.',
  },
  {
    padroes: ['rosca scott'],
    nome: 'Rosca Scott',
    video: '/exercicios/rosca-scott.mp4',
    musculo: 'Bíceps',
    comoFazer: [
      'Braços apoiados no banco inclinado, axilas encostadas no topo.',
      'Segure a barra com as palmas para cima.',
      'Suba a barra até perto do queixo apertando o bíceps.',
      'Desça devagar, sem estender totalmente os cotovelos.',
    ],
    dica: 'Não tire os braços do apoio em nenhum momento.',
  },
  {
    padroes: ['triceps frances'],
    nome: 'Tríceps Francês',
    video: '/exercicios/triceps-frances.mp4',
    musculo: 'Tríceps',
    comoFazer: [
      'Segure o halter com as duas mãos acima da cabeça.',
      'Cotovelos apontando para cima e perto da cabeça.',
      'Desça o halter atrás da nuca dobrando só os cotovelos.',
      'Estenda os braços de volta apertando o tríceps.',
    ],
    dica: 'Cotovelos fechados: se abrirem muito, diminua a carga.',
  },
  {
    padroes: ['elevacao frontal com halteres', 'elevacao frontal halteres'],
    nome: 'Elevação Frontal com Halteres',
    video: '/exercicios/elevacao-frontal-halteres.mp4',
    musculo: 'Ombros (deltoide frontal)',
    comoFazer: [
      'Em pé, halteres na frente das coxas.',
      'Levante os halteres à frente até a altura dos ombros.',
      'Braços quase estendidos, sem balançar o tronco.',
      'Desça devagar até a posição inicial.',
    ],
    dica: 'Suba só até a linha dos ombros, sem passar dela.',
  },
  {
    padroes: ['crossover na polia alta', 'crossover polia alta'],
    nome: 'Crossover na Polia Alta',
    video: '/exercicios/crossover-polia-alta.mp4',
    musculo: 'Peitoral',
    comoFazer: [
      'Em pé entre as polias altas, um pé à frente para firmar.',
      'Tronco levemente inclinado e cotovelos quase estendidos.',
      'Puxe os cabos para baixo e para a frente até as mãos se cruzarem.',
      'Abra devagar até sentir alongar o peito.',
    ],
    dica: 'Aperte o peito no final, como abraçar alguém.',
  },
  {
    padroes: ['pulldown'],
    nome: 'Pulldown na Polia',
    video: '/exercicios/pulldown-polia.mp4',
    musculo: 'Dorsais (costas)',
    comoFazer: [
      'De frente para a polia alta, segure a barra com braços estendidos.',
      'Tronco levemente inclinado e abdômen firme.',
      'Puxe a barra até as coxas mantendo os braços quase retos.',
      'Volte devagar até a altura da cabeça.',
    ],
    dica: 'Quem puxa são as costas; os braços são só alavancas.',
  },
  {
    padroes: ['agachamento hack'],
    nome: 'Agachamento Hack',
    video: '/exercicios/agachamento-hack.mp4',
    musculo: 'Quadríceps',
    comoFazer: [
      'Costas apoiadas no encosto e ombros sob as almofadas.',
      'Pés na plataforma, na largura dos ombros.',
      'Desça dobrando os joelhos até cerca de 90 graus.',
      'Suba empurrando a plataforma sem travar os joelhos.',
    ],
    dica: 'Calcanhar sempre apoiado na plataforma.',
  },
  {
    padroes: ['cadeira abdutora'],
    nome: 'Cadeira Abdutora',
    video: '/exercicios/cadeira-abdutora.mp4',
    musculo: 'Glúteo médio e lateral do quadril',
    comoFazer: [
      'Sentado com as costas apoiadas e almofadas na lateral das coxas.',
      'Abra as pernas para os lados o máximo que conseguir.',
      'Segure 1 segundo com as pernas abertas.',
      'Feche devagar, sem deixar o peso bater.',
    ],
    dica: 'Tronco firme: quem abre são os glúteos, não o corpo balançando.',
  },
  {
    padroes: ['rosca concentrada'],
    nome: 'Rosca Concentrada',
    video: '/exercicios/rosca-concentrada.mp4',
    musculo: 'Bíceps',
    comoFazer: [
      'Sentado, cotovelo apoiado na parte interna da coxa.',
      'Halter na mão, braço estendido para baixo.',
      'Suba o halter até perto do ombro apertando o bíceps.',
      'Desça devagar até quase estender o braço.',
    ],
    dica: 'Olhe para o bíceps trabalhando; concentração é o nome do jogo.',
  },
  {
    padroes: ['triceps coice', 'kickback'],
    nome: 'Tríceps Coice / Kickback',
    video: '/exercicios/triceps-coice.mp4',
    musculo: 'Tríceps',
    comoFazer: [
      'Inclinado com uma mão apoiada no banco e costas retas.',
      'Cotovelo do outro braço colado ao lado do corpo.',
      'Estenda o braço para trás até travar o cotovelo.',
      'Volte devagar até o antebraço ficar na vertical.',
    ],
    dica: 'Só o antebraço se move; o cotovelo fica parado.',
  },
  {
    padroes: ['supino reto com halteres', 'supino reto halteres'],
    nome: 'Supino Reto com Halteres',
    video: '/exercicios/supino-reto-halteres.mp4',
    musculo: 'Peitoral',
    comoFazer: [
      'Deitado no banco reto, halteres na altura do peito.',
      'Pés firmes no chão e omoplatas juntas.',
      'Empurre os halteres para cima até quase se tocarem.',
      'Desça devagar até a altura do peito e repita.',
    ],
    dica: 'Halteres dão mais amplitude que a barra; controle a descida.',
  },
  {
    padroes: ['supino inclinado com barra', 'supino inclinado barra'],
    nome: 'Supino Inclinado com Barra',
    video: '/exercicios/supino-inclinado-barra.mp4',
    musculo: 'Peitoral superior',
    comoFazer: [
      'Banco inclinado a cerca de 30 graus, pés firmes no chão.',
      'Pegada um pouco mais aberta que os ombros.',
      'Desça a barra até a parte alta do peito.',
      'Empurre para cima até quase estender os cotovelos.',
    ],
    dica: 'Use presilhas e, com carga alta, peça ajuda atrás do banco.',
  },
  {
    padroes: ['crossover na polia baixa', 'crossover polia baixa'],
    nome: 'Crossover na Polia Baixa',
    video: '/exercicios/crossover-polia-baixa.mp4',
    musculo: 'Peitoral superior',
    comoFazer: [
      'Em pé entre as polias baixas, um pé à frente para firmar.',
      'Cotovelos quase estendidos durante todo o movimento.',
      'Puxe os cabos para cima e para a frente até as mãos se encontrarem.',
      'Abra devagar até sentir alongar o peito.',
    ],
    dica: 'Aperte o peito no topo, como abraçar alguém.',
  },
  {
    padroes: ['puxada alta com pegada triangulo', 'puxada triangulo'],
    nome: 'Puxada Alta com Pegada Triângulo',
    video: '/exercicios/puxada-triangulo.mp4',
    musculo: 'Dorsais (costas)',
    comoFazer: [
      'Sentado, joelhos presos no apoio, segure o triângulo.',
      'Peito aberto, tronco levemente inclinado para trás.',
      'Puxe o triângulo até a altura do peito, cotovelos para baixo.',
      'Solte devagar até estender os braços.',
    ],
    dica: 'A pegada fechada pega mais a parte baixa das dorsais.',
  },
  {
    padroes: ['cadeira adutora'],
    nome: 'Cadeira Adutora',
    video: '/exercicios/cadeira-adutora.mp4',
    musculo: 'Parte interna das coxas (adutores)',
    comoFazer: [
      'Sentado com as costas apoiadas e almofadas na parte interna das coxas.',
      'Feche as pernas até as almofadas quase se tocarem.',
      'Segure 1 segundo com as pernas fechadas.',
      'Abra devagar, sem deixar o peso bater.',
    ],
    dica: 'Não force a abertura inicial além do confortável.',
  },
  {
    padroes: ['gemeos sentado', 'panturrilha sentado'],
    nome: 'Elevação de Gêmeos Sentado',
    video: '/exercicios/gemeos-sentado.mp4',
    musculo: 'Panturrilhas (sóleo)',
    comoFazer: [
      'Sentado, almofada sobre os joelhos e pontas dos pés na plataforma.',
      'Suba na ponta dos pés o mais alto que conseguir.',
      'Segure 1 segundo no topo apertando a panturrilha.',
      'Desça devagar até alongar bem.',
    ],
    dica: 'Sentado pega mais o sóleo, o músculo profundo da panturrilha.',
  },
]

// Devolve a entrada da biblioteca para o nome do exercício, ou null
// quando ainda não há animação para ele.
export function buscarVideoExercicio(nomeExercicio) {
  const alvo = normalizar(nomeExercicio)
  if (!alvo) return null
  for (const entrada of BIBLIOTECA) {
    if (entrada.padroes.some((padrao) => alvo.includes(padrao))) {
      // Supino com halteres não é o supino com barra do vídeo.
      if (entrada.nome === 'Supino Reto com Barra' && alvo.includes('halter')) continue
      // Puxada com triângulo é outra pegada, não a frontal do vídeo.
      if (entrada.nome === 'Puxada Alta Frontal' && alvo.includes('triangulo')) continue
      // Crucifixo invertido no aparelho é ombro posterior, não peito.
      if (entrada.nome.startsWith('Peck Deck') && alvo.includes('invertido')) continue
      return entrada
    }
  }
  return null
}
