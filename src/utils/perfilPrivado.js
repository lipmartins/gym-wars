// Dados pessoais do perfil — documento privado `users/{uid}/privado/dados`.
//
// O documento público `users/{uid}` é legível por qualquer usuário
// autenticado (o ranking e a busca de amigos precisam dele), então NADA
// pessoal pode ficar nele. Os campos abaixo vivem aqui, onde só o dono
// lê e escreve (ver firestore.rules, bloco `privado`):
//   - email: e-mail da conta;
//   - historicoPeso: registros da meta semanal de peso;
//   - pesoSemanaRegistro: semana (segunda-feira) do último peso registrado;
//   - evolucaoCorporal: array legado de registros de evolução;
//   - historicoFotos: fotos antigas da tela Fotos;
//   - objetivo: objetivo do atleta (Emagrecer / Ganhar Massa / etc.).
//
// As telas continuam lendo esses campos de `usuarioDados` (AuthContext
// mescla o documento privado no estado), então só as ESCRITAS mudam:
// quem escreve um desses campos usa `atualizarDadosPrivados` em vez de
// updateDoc no documento público.

import { db } from '../firebase'
import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore'

// Campos que vivem no documento privado (nunca no documento público).
export const CAMPOS_PRIVADOS = [
  'email',
  'historicoPeso',
  'pesoSemanaRegistro',
  'evolucaoCorporal',
  'historicoFotos',
  'objetivo',
]

export function privadoDocRef(uid) {
  return doc(db, 'users', uid, 'privado', 'dados')
}

// Lê os dados privados do usuário. Devolve {} se o documento não existir.
export async function lerDadosPrivados(uid) {
  if (!uid) return {}
  try {
    const snap = await getDoc(privadoDocRef(uid))
    return snap.exists() ? snap.data() : {}
  } catch (err) {
    console.error('Erro ao ler dados privados do perfil:', err)
    return {}
  }
}

// Grava campos no documento privado (cria se não existir). Nunca lança
// erro para o chamador decidir: devolve { sucesso }.
export async function atualizarDadosPrivados(uid, dados) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado.' }
  try {
    await setDoc(privadoDocRef(uid), dados, { merge: true })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao salvar dados privados do perfil:', err)
    return { sucesso: false, erro: 'Erro ao salvar. Tente novamente.' }
  }
}

// Migração dos dados pessoais do documento público para o documento
// privado. Chamada no login (AuthContext), em segundo plano, sem
// bloquear o acesso.
//
// Idempotente: se o documento privado já tiver um campo, o valor dele
// vence (nunca sobrescreve); se o campo antigo não existir no público,
// não faz nada. Só remove um campo do documento público DEPOIS de ele
// estar garantido no privado — se a escrita no privado falhar, nada é
// apagado e o próximo login tenta de novo. Nunca lança erro.
//
// Detalhe: o campo é removido do público com deleteField — as regras do
// Firestore permitem a remoção (e só a remoção) desses campos no
// documento público.
export async function migrarPerfilPrivado(uid, perfilPublico = null, emailAuth = null) {
  if (!uid) return { sucesso: false, migrados: 0 }
  try {
    let publico = perfilPublico
    if (!publico) {
      const snap = await getDoc(doc(db, 'users', uid))
      publico = snap.exists() ? snap.data() : null
    }
    if (!publico) return { sucesso: true, migrados: 0 }

    const privadoSnap = await getDoc(privadoDocRef(uid))
    const privadoAtual = privadoSnap.exists() ? privadoSnap.data() : {}

    // Monta o que falta no privado: o valor que já existe lá sempre vence.
    const paraCopiar = {}
    for (const campo of CAMPOS_PRIVADOS) {
      if (privadoAtual[campo] === undefined && publico[campo] !== undefined) {
        paraCopiar[campo] = publico[campo]
      }
    }
    // E-mail de reserva: se o privado não tem e-mail e o Auth tem, usa o
    // do Auth (cobre contas cujo documento privado não foi criado).
    if (paraCopiar.email === undefined && privadoAtual.email === undefined && emailAuth) {
      paraCopiar.email = emailAuth
    }
    // A regra do privado exige que o e-mail seja igual ao e-mail da conta:
    // se o valor a copiar for diferente, não copia o e-mail (ele fica no
    // público até alguém corrigir — nunca apaga dado por divergência).
    if (paraCopiar.email !== undefined && emailAuth && paraCopiar.email !== emailAuth) {
      delete paraCopiar.email
    }

    if (Object.keys(paraCopiar).length > 0) {
      await setDoc(privadoDocRef(uid), paraCopiar, { merge: true })
    }

    // Remove do público só o que já está garantido no privado.
    const paraRemover = {}
    for (const campo of CAMPOS_PRIVADOS) {
      if (publico[campo] === undefined) continue
      if (privadoAtual[campo] !== undefined || paraCopiar[campo] !== undefined) {
        paraRemover[campo] = deleteField()
      }
    }
    if (Object.keys(paraRemover).length > 0) {
      await updateDoc(doc(db, 'users', uid), paraRemover)
    }

    return { sucesso: true, migrados: Object.keys(paraCopiar).length }
  } catch (err) {
    console.error('Erro ao migrar perfil privado:', err)
    return { sucesso: false, migrados: 0 }
  }
}
