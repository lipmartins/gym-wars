import { db } from '../firebase'
import { doc, runTransaction, increment } from 'firebase/firestore'
import { METAS, METAS_DIARIAS, todayISO, BONUS_DIA_PERFEITO_XP } from '../lib/constants'
import { semanaId } from './semana'
import { registrarAcaoSemanal } from './desafios'

// A leitura do estado das metas mora em utils/metasEstado.js (a Home,
// na abertura do app, só precisa dela); importada para uso local em
// cumprirMeta e reexportada daqui para quem já importava de metas.js.
// (Só reexportar não cria o nome local: sem este import, cumprirMeta
// quebrava com ReferenceError antes da transação e a conclusão nunca
// era gravada — a tela otimista mostrava "Feito" e o servidor, não.)
import { isMetaConcluida } from './metasEstado'
export { isMetaConcluida }
import { incrementosXp } from './xp'
import { privadoDocRef } from './perfilPrivado'

// Lógica compartilhada de cumprir meta (item D.1): a MESMA função é usada
// pelo card "Metas do Dia" da HomeScreen e pela MetasScreen — sem duplicar
// a lógica de XP.
//
// Regras garantidas aqui (fonte de verdade = Firestore, nunca localStorage):
// - A meta só é marcada como feita DEPOIS do write bem-sucedido; se o
//   write falhar, nada fica marcado e o usuário pode tentar de novo.
// - A conclusão é atômica via transação: a transação relê o documento e
//   aborta sem escrever nada se a meta já estiver concluída — impossível
//   ganhar XP duas vezes pela mesma meta no mesmo dia.
// - XP de metas e do bônus passam por incrementosXp() (concederXp).
// - DESMARCAR não existe: depois de concluída e com XP creditado, tocar
//   novamente só mostra o toast "Meta já concluída hoje!" — o XP nunca
//   é devolvido nem duplicado.

// Trava em memória contra toque duplo na mesma meta (enquanto a transação
// da primeira tentativa ainda não terminou). A trava definitiva é a
// transação; esta só evita disparar o mesmo write duas vezes em seguida.
const emAndamento = new Set()

/**
 * Cumpre uma meta: grava a conclusão + XP (+ bônus "Dia perfeito" quando
 * for a última meta diária do dia) numa única transação do Firestore.
 * @param {{ uid: string, usuarioDados: Object, meta: Object, pesoKg?: number }} params
 * @returns {Promise<{ sucesso: boolean, xpGanho?: number, bonus?: boolean, jaConcluida?: boolean, emAndamento?: boolean, erro?: string }>}
 */
export async function cumprirMeta({ uid, usuarioDados, meta, pesoKg }) {
  if (!uid || !meta?.id) {
    return { sucesso: false, erro: 'Meta inválida.' }
  }

  // AL-4 (scan 10/12/2026): a meta é resolvida por id na tabela METAS
  // (fonte de verdade do app) e o XP / os atributos / a frequência do
  // argumento do chamador são IGNORADOS. Antes, `meta.xp` e `meta.attrs`
  // vindos do chamador eram aplicados direto, então qualquer um podia
  // chamar cumprirMeta com xp: 99999 e attrs forjados.
  const metaOficial = METAS.find((m) => m.id === meta.id)
  if (!metaOficial) {
    return { sucesso: false, erro: 'Meta desconhecida.' }
  }
  const xpMeta = metaOficial.xp
  const attrsMeta = metaOficial.attrs || {}
  const ehSemanal = metaOficial.frequencia === 'semanal'

  const hoje = todayISO()
  const semana = semanaId()

  // A meta semanal de peso é AUTODECLARADA: o peso vem do próprio
  // usuário, sem nenhuma verificação (não há balança conectada nem
  // prova). Aceita-se como registro pessoal — ela vale só os 5 XP da
  // meta e não serve como prova de nada. Faixa 0–500 kg, como antes.
  if (ehSemanal && !(Number(pesoKg) > 0 && Number(pesoKg) <= 500)) {
    return { sucesso: false, erro: 'Informe o peso em kg para registrar.' }
  }

  // A meta de passos só conclui com o total do dia registrado
  // (passosHoje de hoje >= 10.000, via registrarPassos). Sem esta
  // trava, o botão "Concluir" da lista marcava a meta com 0 passos e
  // o cartão exibia "concluída" com o contador zerado.
  if (metaOficial.id === 'passos_10k') {
    const registro = usuarioDados?.passosHoje
    const totalHoje =
      registro && registro.data === hoje ? Number(registro.total) || 0 : 0
    if (totalHoje < 10000) {
      return {
        sucesso: false,
        erro: 'Registre seus passos de hoje: a meta conclui ao atingir 10.000.',
      }
    }
  }

  // Checagem rápida com o snapshot local (a transação reconfere de forma
  // definitiva; o snapshot só evita um write obviamente desnecessário).
  if (isMetaConcluida(usuarioDados, meta)) {
    return { sucesso: false, jaConcluida: true }
  }

  const chave = `${uid}:${meta.id}:${hoje}`
  if (emAndamento.has(chave)) {
    return { sucesso: false, emAndamento: true }
  }
  emAndamento.add(chave)

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const privadoRef = privadoDocRef(uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()
      // O registro semanal de peso vive no documento privado
      // (users/{uid}/privado/dados) — a trava e a escrita são dele.
      const privadoSnap = await txn.get(privadoRef)
      const privado = privadoSnap.exists() ? privadoSnap.data() : {}

      // Trava definitiva (dentro da transação, com dados frescos):
      // meta semanal já registrada nesta semana.
      if (ehSemanal && privado.pesoSemanaRegistro === semana) {
        return { sucesso: false, jaConcluida: true }
      }

      // Base do dia: o array só vale se a última atividade foi hoje;
      // senão é o array velho do dia anterior e começa vazio (item A.5).
      const base =
        dados.dataUltimaAtividade === hoje && Array.isArray(dados.metasConcluidasHoje)
          ? [...dados.metasConcluidasHoje]
          : []

      // Trava definitiva: meta diária já concluída hoje.
      if (!ehSemanal && base.includes(meta.id)) {
        return { sucesso: false, jaConcluida: true }
      }

      if (!base.includes(meta.id)) base.push(meta.id)

      const statusDiaAtual = (dados.historicoDias || {})[hoje]
      const historicoDias = {
        ...(dados.historicoDias || {}),
        // 'treinou_e_metas' também contém o treino: concluir meta depois
        // do check-in não pode rebaixar o dia para só 'metas'.
        [hoje]: statusDiaAtual === 'treinou' || statusDiaAtual === 'treinou_e_metas'
          ? 'treinou_e_metas'
          : 'metas',
      }

      // Bônus "Dia perfeito" (+15 XP): todas as 9 metas DIÁRIAS concluídas
      // no mesmo dia. A meta semanal de peso NÃO conta. Uma vez por dia,
      // controlada por bonusDiaPerfeitoEm.
      const todasDiariasFeitas = METAS_DIARIAS.every((m) => base.includes(m.id))
      const bonus = todasDiariasFeitas && dados.bonusDiaPerfeitoEm !== hoje
      const xpTotal = xpMeta + (bonus ? BONUS_DIA_PERFEITO_XP : 0)

      const updates = {
        metasConcluidasHoje: base,
        ...incrementosXp(xpTotal, dados),
        dataUltimaAtividade: hoje,
        historicoDias,
      }

      // Atributos da tabela oficial (AL-4), nunca do argumento.
      if (attrsMeta.disciplina) updates.disciplina = increment(attrsMeta.disciplina)
      if (attrsMeta.resistencia) updates.resistencia = increment(attrsMeta.resistencia)
      if (attrsMeta.forca) updates.forca = increment(attrsMeta.forca)

      if (ehSemanal) {
        // Peso semanal vai para o documento privado (só o dono lê).
        txn.set(privadoRef, {
          pesoSemanaRegistro: semana,
          historicoPeso: [
            ...(Array.isArray(privado.historicoPeso) ? privado.historicoPeso : []),
            { data: hoje, peso: Number(pesoKg) },
          ],
        }, { merge: true })
      }

      if (bonus) updates.bonusDiaPerfeitoEm = hoje

      txn.update(userRef, updates)

      return { sucesso: true, bonus, xpGanho: xpTotal }
    })

    if (resultado.sucesso) {
      // Soma o XP da meta (e do bônus, se houve) no desafio semanal.
      // XP oficial da tabela (AL-4), nunca o do argumento do chamador.
      registrarAcaoSemanal(uid, { checkins: 0, xp: xpMeta }).catch((err) =>
        console.error('Erro ao registrar meta no desafio semanal:', err)
      )
      if (resultado.bonus) {
        registrarAcaoSemanal(uid, { checkins: 0, xp: BONUS_DIA_PERFEITO_XP }).catch((err) =>
          console.error('Erro ao registrar bônus no desafio semanal:', err)
        )
      }
    }

    return resultado
  } catch (err) {
    console.error('Erro ao cumprir meta:', err)
    return { sucesso: false, erro: 'Erro ao salvar progresso da meta.' }
  } finally {
    emAndamento.delete(chave)
  }
}
