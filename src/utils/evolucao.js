import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore'
import app, { db } from '../firebase'
import { uploadFotoUsuario } from './photoStorage'
import { privadoDocRef } from './perfilPrivado'

// Ângulos/poses de foto de um registro de evolução, na ordem exibida
// na tela. A pose é escolhida no upload (seletor Frente/Costas/Lado)
// e fica salva no registro: cada foto vai no campo do seu ângulo
// (frente/costas/lado) e o campo `poses` lista as poses presentes.
export const ANGULOS_EVOLUCAO = [
  { id: 'frente', label: 'Frente' },
  { id: 'costas', label: 'Costas' },
  { id: 'lado', label: 'Lado' },
]

/**
 * Poses presentes num registro (para rótulo/filtro na galeria).
 * Registros antigos sem o campo `poses` derivam dos campos de foto;
 * registro sem foto nenhuma retorna [] (sem marcação).
 * @param {Object} registro
 * @returns {Array<string>} ids de ângulo presentes
 */
export function posesDoRegistro(registro) {
  if (!registro) return []
  if (Array.isArray(registro.poses) && registro.poses.length > 0) {
    return ANGULOS_EVOLUCAO.map((a) => a.id).filter((id) => registro.poses.includes(id) && registro[id])
  }
  return ANGULOS_EVOLUCAO.map((a) => a.id).filter((id) => Boolean(registro[id]))
}

// Caminho da subcoleção privada de evolução de um usuário.
export function evolucaoCollectionRef(uid) {
  return collection(db, 'users', uid, 'evolucao')
}

// Formata uma data ISO (YYYY-MM-DD) para o padrão brasileiro.
export function formatarDataEvolucao(dataISO) {
  if (!dataISO) return ''
  return String(dataISO).split('-').reverse().join('/')
}

/**
 * Assina os registros de evolução do usuário logado, ordenados por data
 * (mais recente primeiro). Retorna a função para cancelar a escuta.
 * @param {string} uid ID do usuário logado
 * @param {(registros: Array)} onDados Callback com a lista de registros
 * @param {(erro: Error) => void} [onErro] Callback opcional de erro
 */
export function ouvirRegistrosEvolucao(uid, onDados, onErro, limite = 100) {
  const q = query(evolucaoCollectionRef(uid), orderBy('data', 'desc'), limit(limite))
  return onSnapshot(
    q,
    (snap) => {
      const registros = snap.docs.map((d) => ({ ...d.data(), id: d.id }))
      // Desempate estável quando dois registros têm a mesma data.
      registros.sort((a, b) => {
        if (a.data !== b.data) return a.data < b.data ? 1 : -1
        return String(b.id).localeCompare(String(a.id))
      })
      onDados(registros)
    },
    (err) => {
      console.error('Erro ao ouvir registros de evolução:', err)
      if (onErro) onErro(err)
    }
  )
}

/**
 * Salva um novo registro de evolução: faz upload das fotos para o Storage
 * em `evolucao/{uid}/{registroId}/{angulo}/{ts}.jpg` e cria o documento na
 * subcoleção privada `users/{uid}/evolucao`.
 * @param {string} uid ID do usuário logado
 * @param {{ data: string, peso: number|null, files: { frente?: File|null, lado?: File|null, costas?: File|null } }} dados
 * @returns {Promise<string>} ID do registro criado
 */
export async function salvarRegistroEvolucao(uid, { data, peso, files }) {
  if (!uid) throw new Error('Usuário não autenticado.')
  // Foto é opcional: registro só de peso também vale (o gráfico usa).
  const temFoto = ANGULOS_EVOLUCAO.some((a) => files?.[a.id])
  const temPeso = Number.isFinite(Number(peso)) && Number(peso) > 0
  if (!temFoto && !temPeso) {
    throw new Error('Informe o peso ou adicione pelo menos uma foto para salvar o registro.')
  }

  const registroId = Date.now().toString()
  const urls = { frente: '', lado: '', costas: '' }

  for (const angulo of ANGULOS_EVOLUCAO) {
    const file = files?.[angulo.id]
    if (!file) continue
    urls[angulo.id] = await uploadFotoUsuario(uid, file, `${registroId}/${angulo.id}`, 'evolucao')
  }

  await setDoc(doc(db, 'users', uid, 'evolucao', registroId), {
    id: registroId,
    data,
    peso: peso ?? null,
    frente: urls.frente,
    lado: urls.lado,
    costas: urls.costas,
    // Poses escolhidas no upload (só as que têm foto).
    poses: ANGULOS_EVOLUCAO.map((a) => a.id).filter((id) => Boolean(urls[id])),
    ownerUid: uid,
    criadoEm: serverTimestamp(),
  })

  return registroId
}

/**
 * Exclui um registro de evolução. O documento é apagado e os arquivos no
 * Storage são removidos em best-effort: falha no Storage (ex.: URL Base64
 * do fallback, arquivo já removido) não impede a exclusão do registro.
 * @param {string} uid ID do usuário logado
 * @param {{ id: string, frente?: string, lado?: string, costas?: string }} registro
 */
export async function excluirRegistroEvolucao(uid, registro) {
  if (!uid || !registro?.id) throw new Error('Registro inválido.')

  await deleteDoc(doc(db, 'users', uid, 'evolucao', registro.id))

  for (const angulo of ANGULOS_EVOLUCAO) {
    const url = registro[angulo.id]
    if (!url || typeof url !== 'string' || url.startsWith('data:')) continue
    try {
      const { getStorage, ref, deleteObject } = await import('firebase/storage')
      await deleteObject(ref(getStorage(app), url))
    } catch (err) {
      console.warn(`Não foi possível apagar a foto ${angulo.id} do Storage (best-effort):`, err)
    }
  }
}

/**
 * Migração idempotente do legado: copia os registros do array
 * `evolucaoCorporal` para a subcoleção privada `users/{uid}/evolucao`
 * e depois remove o campo de onde ele estava. O array pode estar no
 * documento privado (depois da migração do perfil) ou ainda no documento
 * público (contas antigas) — lê o privado primeiro e só usa o público
 * como reserva. Só roda quando o array legado não está vazio E a
 * subcoleção está vazia; se a subcoleção já tiver registros, não faz
 * nada. Não mexe em `historicoFotos` (FotosScreen continua existindo).
 * @param {string} uid ID do usuário logado
 * @returns {Promise<number>} Quantidade de registros migrados (0 = nada a migrar)
 */
export async function migrarEvolucaoLegada(uid) {
  if (!uid) return 0

  // O array legado pode estar no documento privado (depois da migração
  // do perfil) ou ainda no documento público (contas antigas).
  let legado = null
  let origemRef = null
  const privadoSnap = await getDoc(privadoDocRef(uid))
  const legadoPrivado = privadoSnap.exists() ? privadoSnap.data()?.evolucaoCorporal : null
  if (Array.isArray(legadoPrivado) && legadoPrivado.length > 0) {
    legado = legadoPrivado
    origemRef = privadoDocRef(uid)
  } else {
    const userSnap = await getDoc(doc(db, 'users', uid))
    const legadoPublico = userSnap.exists() ? userSnap.data()?.evolucaoCorporal : null
    if (Array.isArray(legadoPublico) && legadoPublico.length > 0) {
      legado = legadoPublico
      origemRef = doc(db, 'users', uid)
    }
  }
  if (!legado || !origemRef) return 0

  const existentesSnap = await getDocs(evolucaoCollectionRef(uid))
  if (!existentesSnap.empty) return 0

  const batch = writeBatch(db)
  let migrados = 0

  legado.forEach((reg, i) => {
    if (!reg || typeof reg !== 'object') return
    const id = reg.id ? String(reg.id) : `${Date.now()}_${i}`
    batch.set(doc(db, 'users', uid, 'evolucao', id), {
      id,
      data: reg.data || '',
      peso: reg.peso ?? null,
      frente: reg.frente || '',
      lado: reg.lado || '',
      costas: reg.costas || '',
      poses: ANGULOS_EVOLUCAO.map((a) => a.id).filter((id) => Boolean(reg[id])),
      ownerUid: uid,
      criadoEm: serverTimestamp(),
    })
    migrados += 1
  })

  if (migrados === 0) return 0

  await batch.commit()
  // Remove o campo da origem (deleteField, não lista vazia — as regras
  // do documento público só permitem REMOVER esses campos, nunca
  // reescrevê-los).
  await updateDoc(origemRef, { evolucaoCorporal: deleteField() })
  return migrados
}
