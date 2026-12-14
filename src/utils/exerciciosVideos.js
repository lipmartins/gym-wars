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
