export const DIAS_SEMANA_CHAVES = Object.freeze([
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
  'domingo'
])

export const DIAS_SEMANA_NOMES = Object.freeze({
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo'
})

export const DIAS_SEMANA_CURTO = Object.freeze({
  segunda: 'Seg',
  terca: 'Ter',
  quarta: 'Qua',
  quinta: 'Qui',
  sexta: 'Sex',
  sabado: 'Sáb',
  domingo: 'Dom'
})

export const NOMES_MESES = Object.freeze([
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
])

export const METAS_DIARIAS = Object.freeze({
  agua: 3000, // ml
  passos: 10000,
  sono: 8 // horas
})

export const EXERCICIO_CATEGORIAS = Object.freeze({
  cardio: { label: 'Cardio', icon: 'fa-heart-pulse', color: 'text-red-400' },
  peito: { label: 'Peito', icon: 'fa-person-running', color: 'text-blue-400' },
  costas: { label: 'Costas', icon: 'fa-child', color: 'text-green-400' },
  pernas: { label: 'Pernas', icon: 'fa-person-walking', color: 'text-yellow-400' },
  ombros: { label: 'Ombros', icon: 'fa-user-ninja', color: 'text-purple-400' },
  bracos: { label: 'Braços', icon: 'fa-dumbbell', color: 'text-pink-400' }
})

export const BANCO_EXERCICIOS = Object.freeze({
  cardio: ['Corrida na Esteira', 'Bicicleta Ergométrica', 'Polichinelos', 'Corda'],
  peito: ['Supino Reto com Barra', 'Supino Inclinado com Halteres', 'Crossover na Polia', 'Flexão de Braços'],
  costas: ['Puxada Frontal', 'Remada Curvada', 'Remada Baixa', 'Levantamento Terra'],
  pernas: ['Agachamento Livre', 'Leg Press 45°', 'Cadeira Extensora', 'Mesa Flexora'],
  ombros: ['Desenvolvimento com Halteres', 'Elevação Lateral', 'Elevação Frontal'],
  bracos: ['Rosca Direta', 'Rosca Martelo', 'Tríceps Testa', 'Tríceps Corda']
})

export const CONQUISTAS = Object.freeze([
  { id: 'primeiro_checkin', nome: 'Primeiro Passo', desc: 'Conclua o seu primeiro treino', icone: 'fa-award' },
  { id: 'streak_3', nome: 'Foco Inicial', desc: 'Mantenha 3 dias seguidos de constância', icone: 'fa-fire' },
  { id: 'streak_7', nome: 'Guerreiro Imparável', desc: 'Complete 7 dias seguidos de ofensiva', icone: 'fa-bolt' },
  { id: 'streak_30', nome: 'Lenda da Mente de Aço', desc: 'Conquiste 30 dias ininterruptos de treino', icone: 'fa-crown' },
  { id: 'lvl_5', nome: 'Titã do Treino', desc: 'Alcance o nível 5 no sistema RPG', icone: 'fa-shield-halved' },
  { id: 'fotos_5', nome: 'Evolução Visual', desc: 'Registre 5 fotos no seu histórico de progresso', icone: 'fa-camera' },
  { id: 'amigos_3', nome: 'Bando de Elite', desc: 'Conecte-se com 3 amigos no app', icone: 'fa-users' },
  { id: 'meta_perfeita', nome: 'Dia Perfeito', desc: 'Conclua todas as metas diárias em um único dia', icone: 'fa-circle-check' }
])
