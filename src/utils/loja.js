import { db } from '../firebase'
import { doc, getDoc, updateDoc, increment, arrayUnion, runTransaction } from 'firebase/firestore'

// Loja com XP (item 7): cosméticos comprados com "moedas".
//
// REGRA DA MOEDA: 1 XP ganho = 1 moeda ganha (concedida junto com o XP
// em incrementosXp(), em src/utils/xp.js). Comprar gasta SÓ moedas —
// xp e xpTemporada do ranking NUNCA são descontados nem tocados aqui.
//
// Campos no documento users/{uid}:
// - moedas: saldo atual (number)
// - itensComprados: ids dos itens já comprados (array de strings)
// - itemEquipado: { tipo, id } do item equipado no momento

export const TIPOS_ITEM = {
  titulo: 'Título',
  moldura: 'Moldura',
  tema: 'Tema',
}

// Catálogo da loja. Cada item:
// { id, tipo: 'titulo' | 'moldura' | 'tema', nome, descricao, preco,
//   icone (classe fa-solid), cor (hex, usada no destaque/moldura) }
export const ITENS_LOJA = [
  // --- Títulos (exibidos no Perfil, no lugar do título de nível) ---
  {
    id: 'titulo-novato-ouro',
    tipo: 'titulo',
    nome: 'Novato de Ouro',
    descricao: 'Para quem começou com tudo e não para mais.',
    preco: 100,
    icone: 'fa-medal',
    cor: '#fbbf24',
  },
  {
    id: 'titulo-guerreiro-academia',
    tipo: 'titulo',
    nome: 'Guerreiro da Academia',
    descricao: 'O treino é batalha e você nunca foge dela.',
    preco: 200,
    icone: 'fa-shield-halved',
    cor: '#f97316',
  },
  {
    id: 'titulo-lenda-ferro',
    tipo: 'titulo',
    nome: 'Lenda do Ferro',
    descricao: 'O ferro te respeita. A academia inteira sabe.',
    preco: 350,
    icone: 'fa-dumbbell',
    cor: '#ef4444',
  },
  {
    id: 'titulo-imortal-gym',
    tipo: 'titulo',
    nome: 'Imortal do Gym',
    descricao: 'Disciplina eterna. Ninguém treina mais que você.',
    preco: 500,
    icone: 'fa-crown',
    cor: '#a855f7',
  },

  // --- Molduras de avatar (anel colorido ao redor da foto) ---
  {
    id: 'moldura-bronze',
    tipo: 'moldura',
    nome: 'Moldura Bronze',
    descricao: 'Um anel bronze ao redor do seu avatar.',
    preco: 150,
    icone: 'fa-circle',
    cor: '#cd7f32',
  },
  {
    id: 'moldura-prata',
    tipo: 'moldura',
    nome: 'Moldura Prata',
    descricao: 'Um anel prata ao redor do seu avatar.',
    preco: 300,
    icone: 'fa-circle',
    cor: '#c0c0c0',
  },
  {
    id: 'moldura-ouro',
    tipo: 'moldura',
    nome: 'Moldura Ouro',
    descricao: 'Um anel dourado ao redor do seu avatar.',
    preco: 450,
    icone: 'fa-circle',
    cor: '#fbbf24',
  },
  {
    id: 'moldura-diamante',
    tipo: 'moldura',
    nome: 'Moldura Diamante',
    descricao: 'Um anel azul brilhante ao redor do seu avatar.',
    preco: 600,
    icone: 'fa-gem',
    cor: '#38bdf8',
  },

  // --- Temas/cores (cosmético de perfil; aplicação visual futura) ---
  {
    id: 'tema-fogo',
    tipo: 'tema',
    nome: 'Tema Fogo',
    descricao: 'Vermelho intenso para o seu perfil.',
    preco: 200,
    icone: 'fa-fire',
    cor: '#ef4444',
  },
  {
    id: 'tema-oceano',
    tipo: 'tema',
    nome: 'Tema Oceano',
    descricao: 'Azul profundo para o seu perfil.',
    preco: 400,
    icone: 'fa-water',
    cor: '#3b82f6',
  },
  {
    id: 'tema-neon',
    tipo: 'tema',
    nome: 'Tema Neon',
    descricao: 'Roxo neon para o seu perfil.',
    preco: 800,
    icone: 'fa-bolt',
    cor: '#a855f7',
  },
]

/**
 * Busca um item do catálogo pelo id.
 * @param {string} id
 * @returns {Object|undefined}
 */
export function buscarItemPorId(id) {
  return ITENS_LOJA.find((item) => item.id === id)
}

/**
 * Compra um item: desconta o preço das moedas e adiciona o id em
 * itensComprados. Transação com guarda: só compra se moedas >= preço
 * e o item ainda não foi comprado. NUNCA mexe em xp/xpTemporada.
 * @param {string} uid
 * @param {Object} item - item do catálogo (ITENS_LOJA)
 * @returns {Promise<{ sucesso: boolean, jaComprado?: boolean, erro?: string }>}
 */
export async function comprarItem(uid, item) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  if (!item?.id || typeof item.preco !== 'number') {
    return { sucesso: false, erro: 'Item inválido.' }
  }

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      const comprados = Array.isArray(dados.itensComprados) ? dados.itensComprados : []

      if (comprados.includes(item.id)) {
        return { sucesso: false, jaComprado: true }
      }

      const moedas = dados.moedas || 0
      if (moedas < item.preco) {
        return { sucesso: false, erro: 'Moedas insuficientes. Ganhe mais XP para juntar moedas.' }
      }

      // Só moedas são descontadas — o XP do ranking não é tocado.
      txn.update(userRef, {
        moedas: increment(-item.preco),
        itensComprados: arrayUnion(item.id),
      })

      return { sucesso: true }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao comprar item:', err)
    return { sucesso: false, erro: 'Erro ao comprar o item. Tente novamente.' }
  }
}

/**
 * Equipa um item já comprado: salva itemEquipado { tipo, id } no
 * documento do usuário. Só um item fica equipado por vez.
 * @param {string} uid
 * @param {Object} item - item do catálogo (ITENS_LOJA)
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function equiparItem(uid, item) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  if (!item?.id || !item?.tipo) {
    return { sucesso: false, erro: 'Item inválido.' }
  }

  try {
    const userRef = doc(db, 'users', uid)
    const snap = await getDoc(userRef)
    if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }

    const comprados = Array.isArray(snap.data().itensComprados) ? snap.data().itensComprados : []
    if (!comprados.includes(item.id)) {
      return { sucesso: false, erro: 'Você ainda não comprou este item.' }
    }

    await updateDoc(userRef, {
      itemEquipado: { tipo: item.tipo, id: item.id },
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao equipar item:', err)
    return { sucesso: false, erro: 'Erro ao equipar o item. Tente novamente.' }
  }
}
