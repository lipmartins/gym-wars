export const DIAS_SEMANA_CHAVES = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']

export const DIAS_SEMANA_NOMES = {
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo'
}

export const DIAS_SEMANA_CURTO = {
  segunda: 'Seg',
  terca: 'Ter',
  quarta: 'Qua',
  quinta: 'Qui',
  sexta: 'Sex',
  sabado: 'Sáb',
  domingo: 'Dom'
}

export const NOMES_MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
]

export const METAS_DIARIAS = {
  agua: 3000, // ml
  passos: 10000,
  sono: 8 // horas
}

export const EXERCICIO_CATEGORIAS = {
  cardio: { label: 'Cardio', icon: 'fa-heart-pulse', color: 'text-red-400' },
  peito: { label: 'Peito', icon: 'fa-person-running', color: 'text-blue-400' },
  costas: { label: 'Costas', icon: 'fa-child', color: 'text-green-400' },
  pernas: { label: 'Pernas', icon: 'fa-person-walking', color: 'text-yellow-400' },
  ombros: { label: 'Ombros', icon: 'fa-user-ninja', color: 'text-purple-400' },
  braços: { label: 'Braços', icon: 'fa-dumbbell', color: 'text-pink-400' }
}

export const BANCO_EXERCICIOS = {
  cardio: ['Corrida na Esteira', 'Bicicleta Ergométrica', 'Polichinelos', 'Corda'],
  peito: ['Supino Reto com Barra', 'Supino Inclinado com Halteres', 'Crossover na Polia', 'Flexão de Braços'],
  costas: ['Puxada Frontal', 'Remada Curvada', 'Remada Baixa', 'Levantamento Terra'],
  pernas: ['Agachamento Livre', 'Leg Press 45°', 'Cadeira Extensora', 'Mesa Flexora'],
  ombros: ['Desenvolvimento com Halteres', 'Elevação Lateral', 'Elevação Frontal'],
  braços: ['Rosca Direta', 'Rosca Martelo', 'Tríceps Testa', 'Tríceps Corda']
}

export const CONQUISTAS = [
  { id: 'primeiro_treino', nome: 'Primeiro Passo', desc: 'Conclua o seu primeiro treino', icone: 'fa-award' },
  { id: 'foco_dieta', nome: 'Nutrição de Elite', desc: 'Siga a alimentação por 3 dias seguidos', icone: 'fa-apple-whole' },
  { id: 'mestre_frequencia', nome: 'Guerreiro Imparável', desc: 'Conclua 5 treinos em uma semana', icone: 'fa-fire' },
  { id: 'hidratado', nome: 'Tanque Cheio', desc: 'Bata a meta diária de água', icone: 'fa-droplet' }
]
