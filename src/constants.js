export const BANCO_EXERCICIOS = {
  cardio: ['Esteira (Corrida/Caminhada)', 'Bicicleta Ergométrica', 'Elíptico / Transport', 'Pular Corda', 'Simulador de Escada', 'Outro Cardio'],
  bracos: ['Bíceps: Rosca Direta', 'Bíceps: Rosca Alternada', 'Bíceps: Rosca Martelo', 'Tríceps: Pulley Corda', 'Tríceps: Testa', 'Antebraço: Rosca Inversa'],
  peito: ['Supino Reto', 'Supino Inclinado', 'Crucifixo', 'Peck Deck', 'Flexão de Braços'],
  costas: ['Puxada Alta', 'Remada Curvada', 'Remada Serrote', 'Barra Fixa', 'Levantamento Terra'],
  perna: ['Agachamento Livre', 'Leg Press 45º', 'Cadeira Extensora', 'Mesa Flexora', 'Panturrilha em Pé'],
  ombro: ['Desenvolvimento Halteres', 'Elevação Lateral', 'Elevação Frontal', 'Crucifixo Invertido'],
  trapezio: ['Encolhimento Halteres', 'Remada Alta'],
}

export const EXERCICIO_CATEGORIAS = {
  cardio: { label: 'Cardio', icon: 'fa-person-running', color: 'text-yellow-400' },
  bracos: { label: 'Braços', icon: 'fa-hand-fist', color: 'text-orange-400' },
  peito: { label: 'Peito', icon: 'fa-heart', color: 'text-red-400' },
  costas: { label: 'Costas', icon: 'fa-layer-group', color: 'text-blue-400' },
  perna: { label: 'Pernas', icon: 'fa-person-walking', color: 'text-emerald-400' },
  ombro: { label: 'Ombro', icon: 'fa-up-down', color: 'text-cyan-400' },
  trapezio: { label: 'Trapézio', icon: 'fa-mountain', color: 'text-purple-400' },
}

export const DIAS_SEMANA_CHAVES = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']
export const DIAS_SEMANA_NOMES = {
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo (Descanso)',
}
export const DIAS_SEMANA_CURTO = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
export const NOMES_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export const METAS_DIARIAS = [
  { id: 'agua', nome: 'Beber 2L de água', icon: 'fa-glass-water', iconColor: 'text-blue-400', xp: 10, atributos: { disciplina: 2 } },
  { id: 'frutas', nome: 'Comer duas frutas', icon: 'fa-apple-whole', iconColor: 'text-red-400', xp: 10, atributos: { resistencia: 2 } },
  { id: 'esteira', nome: '20 min de esteira', icon: 'fa-person-running', iconColor: 'text-yellow-400', xp: 20, atributos: { resistencia: 5 } },
  { id: 'abdomen', nome: 'Treinar abdômen', icon: 'fa-dumbbell', iconColor: 'text-purple-400', xp: 10, atributos: { forca: 3 } },
  { id: 'salada', nome: 'Comer salada', icon: 'fa-leaf', iconColor: 'text-green-400', xp: 10, atributos: { disciplina: 2 } },
]

export const CONQUISTAS = [
  { id: 'primeiro_checkin', titulo: 'Primeiro Check-in', icon: 'fa-camera', desc: 'Faça seu primeiro check-in fotográfico' },
  { id: 'streak_3', titulo: 'Pegando Fogo', icon: 'fa-fire', desc: 'Sequência de 3 dias' },
  { id: 'streak_7', titulo: 'Semana Perfeita', icon: 'fa-bolt', desc: 'Sequência de 7 dias' },
  { id: 'streak_30', titulo: 'Máquina', icon: 'fa-gears', desc: 'Sequência de 30 dias' },
  { id: 'lvl_5', titulo: 'Lenda', icon: 'fa-crown', desc: 'Alcance o nível 5' },
  { id: 'meta_perfeita', titulo: 'Disciplinado', icon: 'fa-check-double', desc: 'Complete todas as metas do dia' },
  { id: 'fotos_5', titulo: 'Arquiteto do Corpo', icon: 'fa-images', desc: 'Registre 5 fotos de evolução' },
  { id: 'amigos_3', titulo: 'Social', icon: 'fa-user-group', desc: 'Adicione 3 amigos' },
]
