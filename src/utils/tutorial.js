import { Dumbbell, Target, Users, Trophy, Medal } from 'lucide-react'
import { db } from '../firebase'
import { doc, updateDoc } from 'firebase/firestore'

// Tutorial de primeiro acesso do Gym Wars.
//
// A conclusão (ou o pulo) é persistida no documento do usuário como
// `tutorialVisto: true`, para o tutorial aparecer uma única vez.
// O componente <Tutorial /> lê essa flag de `usuarioDados` (AuthContext)
// e se exibe sozinho quando ela ainda não está marcada.

// 5 passos curtos do onboarding. `Icone` é o componente lucide
// renderizado no passo; `destaque` é o texto em verde dentro do card.
export const PASSOS_TUTORIAL = [
  {
    id: 'checkin',
    titulo: 'Faça check-in na academia',
    texto:
      'Toda vez que treinar, faça o check-in do dia com uma foto. Cada check-in vale 50 XP — mas só vale 1 por dia, então não perca nenhum!',
    destaque: '50 XP por check-in · 1 por dia',
    Icone: Dumbbell,
  },
  {
    id: 'metas',
    titulo: 'Complete suas metas diárias',
    texto:
      'Você tem 10 metas: 9 diárias e 1 semanal (registrar o peso). Cada meta concluída soma XP e, ao completar as metas diárias no mesmo dia, você ganha o bônus de Dia Perfeito (+15 XP).',
    destaque: '10 metas · bônus de Dia Perfeito',
    Icone: Target,
  },
  {
    id: 'amigos',
    titulo: 'Adicione amigos e entre em clãs',
    texto:
      'Busque amigos pelo nickname, aceite convites e entre em um clã. Dá para conversar no chat do clã e compartilhar seus check-ins com o grupo.',
    destaque: 'Amigos, clãs e chat',
    Icone: Users,
  },
  {
    id: 'ranking',
    titulo: 'Dispute o ranking e os desafios',
    texto:
      'No ranking, a aba Todos mostra o XP total e a aba Amigos, o XP da temporada. Toda semana rola um desafio com seus amigos: quem faz mais check-ins e ganha mais XP leva a semana.',
    destaque: 'Ranking mensal · desafio semanal',
    Icone: Trophy,
  },
  {
    id: 'conquistas',
    titulo: 'Acompanhe conquistas e evolução',
    texto:
      'Desbloqueie conquistas conforme treina — sequência de dias, nível 5, fotos de evolução — e acompanhe seu progresso em Minha Evolução.',
    destaque: '8 conquistas para desbloquear',
    Icone: Medal,
  },
]

// Diz se o tutorial deve ser exibido para este usuário (primeiro acesso).
export function deveMostrarTutorial(usuarioDados) {
  if (!usuarioDados) return false
  return usuarioDados.tutorialVisto !== true
}

// Marca o tutorial como visto (conclusão ou pulo). Nunca lança erro.
export async function marcarTutorialVisto(uid) {
  if (!uid) return false
  try {
    await updateDoc(doc(db, 'users', uid), { tutorialVisto: true })
    return true
  } catch (err) {
    console.error('Erro ao marcar tutorial como visto:', err)
    return false
  }
}

// Reseta a flag (útil para testar o tutorial ou para um botão
// "Ver tutorial novamente"). Nunca lança erro.
export async function redefinirTutorial(uid) {
  if (!uid) return false
  try {
    await updateDoc(doc(db, 'users', uid), { tutorialVisto: false })
    return true
  } catch (err) {
    console.error('Erro ao redefinir tutorial:', err)
    return false
  }
}
