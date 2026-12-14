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
]

// Devolve a entrada da biblioteca para o nome do exercício, ou null
// quando ainda não há animação para ele.
export function buscarVideoExercicio(nomeExercicio) {
  const alvo = normalizar(nomeExercicio)
  if (!alvo) return null
  for (const entrada of BIBLIOTECA) {
    if (entrada.padroes.some((padrao) => alvo.includes(padrao))) {
      // Supino com halteres não é o supino com barra do vídeo.
      if (entrada.nome.startsWith('Supino') && alvo.includes('halter')) continue
      // Puxada com triângulo é outra pegada, não a frontal do vídeo.
      if (entrada.nome.startsWith('Puxada') && alvo.includes('triangulo')) continue
      return entrada
    }
  }
  return null
}
