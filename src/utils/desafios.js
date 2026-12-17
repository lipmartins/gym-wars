import { db, auth } from '../firebase'
import { doc, setDoc, getDoc, increment } from 'firebase/firestore'
import { semanaId } from './semana'

// Helpers puros de semana moram em utils/semana.js (sem Firestore,
// para a abertura do app não puxar este módulo inteiro); reexportados
// daqui para quem já importava de desafios.js.
export { segundaDaSemana, semanaId, diasDaSemana, semanaAnteriorId } from './semana'

// Desafios semanais (segunda a domingo).
// Os totais da semana ficam num documento por semana na coleção
// `desafios_semanais`, com doc id = data da segunda-feira (YYYY-MM-DD):
// { semanaInicio: 'YYYY-MM-DD', participantes: { [uid]: { checkins, xp } } }
// Cada ação (check-in ou meta concluída) incrementa os totais desse
// documento. O XP exato de metas passadas não é derivável do
// historicoDias, por isso os totais são acumulados no momento da ação.

/**
 * Registra uma ação do usuário nos totais da semana atual (fire-and-forget:
 * nunca lança erro para quem chama).
 *
 * AL-6 (scan 10/12/2026): antes, qualquer chamada com qualquer uid e
 * qualquer valor era aceita, inclusive para semanas passadas/futuras.
 * Agora: (a) só o próprio usuário logado pode registrar ações para si
 * (`uid === auth.currentUser.uid`); (b) os incrementos são validados e
 * limitados ao que uma ação honesta gera (no máximo 1 check-in e 50 XP
 * por chamada — o maior ganho honesto de uma única ação é o check-in);
 * (c) há um teto por dia no cliente (no máximo 235 XP/dia registrados —
 * ver a conta em MAX_XP_POR_DIA — e 1 check-in/dia); (d) a escrita
 * vai SEMPRE para a semana corrente, exceto quando o chamador passa `semanaId` explícita — usada SÓ pelo
 * encerramento de duelo (AL-5), que credita o bônus na semana do duelo;
 * a semana explícita precisa ser uma segunda-feira válida, nunca futura.
 * Tudo isso é defesa no cliente: a trava definitiva precisa estar nas
 * regras do Firestore / numa Cloud Function — por escrita direta no
 * console o placar continua burlável (ver relatório do scan).
 * @param {string} uid
 * @param {{ checkins?: number, xp?: number }} [totais]
 * @param {{ semanaId?: string }} [opts] - semana explícita (só duelo)
 * @returns {Promise<void>}
 */
// Maior ganho honesto de UMA ação: check-in (+50 XP). Metas dão no
// máximo 20 XP por chamada, o bônus de duelo 30 XP.
export const MAX_XP_POR_ACAO = 50
export const MAX_CHECKINS_POR_ACAO = 1
// Maior total honesto REGISTRADO num dia: check-in 50 + 9 metas
// diárias 95 + bônus "Dia perfeito" 15 + missão surpresa 10 + missão
// semanal da IA 30 + peso da semana 5 = 205. O bônus de duelo (+30)
// entra na conta (235) porque o resgate/encerramento pode cair no
// MESMO dia de um dia completo, e esta escrita conta no acumulado do
// dia do registro mesmo creditando a semana do duelo — sem os +30, o
// bônus seria descartado em silêncio justamente no dia perfeito. (O
// teto antigo, 200, incluía o duelo mas esquecia missão IA + peso.)
export const MAX_XP_POR_DIA = 235
export const MAX_CHECKINS_POR_DIA = 1

// Totais já registrados nesta sessão, por uid+dia — base do teto diário
// no cliente. É best-effort (zera ao recarregar a página); a trava
// definitiva é do servidor/regras.
const _totaisDoDia = new Map()

function _chaveDia(uid) {
  const hoje = new Date()
  const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  return `${uid}:${dia}`
}

function _ehSegundaValida(idSemana) {
  if (typeof idSemana !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(idSemana)) return false
  const [ano, mes, dia] = idSemana.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia)
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return false
  // Precisa ser segunda-feira e não pode ser semana futura.
  return data.getDay() === 1 && idSemana <= semanaId(new Date())
}

export async function registrarAcaoSemanal(uid, { checkins = 0, xp = 0 } = {}, { semanaId: semanaExplicita } = {}) {
  if (!uid) return
  // (a) só o próprio usuário logado registra ações para si.
  if (auth.currentUser?.uid !== uid) {
    console.error('registrarAcaoSemanal recusado: uid diferente do usuário logado.')
    return
  }
  // (b) valida e limita os incrementos de UMA chamada.
  const checkinsValidos = Number.isFinite(Number(checkins)) ? Math.floor(Number(checkins)) : 0
  const xpValido = Number.isFinite(Number(xp)) ? Math.floor(Number(xp)) : 0
  if (checkinsValidos < 0 || xpValido < 0) return
  if (checkinsValidos > MAX_CHECKINS_POR_ACAO || xpValido > MAX_XP_POR_ACAO) {
    console.error('registrarAcaoSemanal recusado: incremento acima do máximo honesto por ação.', { checkins, xp })
    return
  }
  if (checkinsValidos === 0 && xpValido === 0) return
  // (c) teto por dia no cliente (best-effort, por sessão).
  const chaveDia = _chaveDia(uid)
  const acumulado = _totaisDoDia.get(chaveDia) || { checkins: 0, xp: 0 }
  if (
    acumulado.checkins + checkinsValidos > MAX_CHECKINS_POR_DIA ||
    acumulado.xp + xpValido > MAX_XP_POR_DIA
  ) {
    console.error('registrarAcaoSemanal recusado: teto diário atingido.', { checkins, xp })
    return
  }
  // (d) semana: sempre a corrente, salvo semana explícita válida (duelo).
  let id = semanaId(new Date())
  if (semanaExplicita !== undefined && semanaExplicita !== null) {
    if (!_ehSegundaValida(semanaExplicita)) {
      console.error('registrarAcaoSemanal recusado: semana explícita inválida.', semanaExplicita)
      return
    }
    id = semanaExplicita
  }
  // Escrita com UMA nova tentativa após falha (espera curta): sem isso,
  // uma falha transitória de rede/regras apagava o registro da semana
  // (e do duelo) para sempre, em silêncio. Continua fire-and-forget:
  // nunca lança para quem chama nem bloqueia a UI (quem chama não
  // espera esta promessa, ou espera sem travar a tela).
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    try {
      // Objeto aninhado de verdade: no setDoc, chave com ponto
      // ('participantes.<uid>.xp') vira campo LITERAL com esse nome, não
      // caminho aninhado (só o updateDoc interpreta ponto como caminho).
      // Era por isso que o placar semanal ficava sempre zerado: a escrita
      // era negada pelas regras (chaves fora de semanaInicio/participantes)
      // e o erro morria no console. Com merge:true, o Firestore mescla o
      // mapa participantes sem apagar as linhas dos outros.
      await setDoc(
        doc(db, 'desafios_semanais', id),
        {
          semanaInicio: id,
          participantes: {
            [uid]: {
              checkins: increment(checkinsValidos),
              xp: increment(xpValido),
            },
          },
        },
        { merge: true }
      )
      // Só soma no acumulado do dia depois da escrita bem-sucedida
      // (uma vez só, mesmo que tenha precisado da 2ª tentativa).
      _totaisDoDia.set(chaveDia, {
        checkins: acumulado.checkins + checkinsValidos,
        xp: acumulado.xp + xpValido,
      })
      return
    } catch (err) {
      if (tentativa === 1) {
        await new Promise((resolve) => setTimeout(resolve, 800))
      } else {
        console.error('Erro ao registrar ação no desafio semanal (após 2 tentativas):', err)
      }
    }
  }
}

/**
 * Lê o documento do desafio de uma semana.
 * @param {string} idSemana - 'YYYY-MM-DD' da segunda-feira da semana
 * @returns {Promise<{ semanaInicio: string, participantes: Record<string, { checkins: number, xp: number }> } | null>}
 */
export async function lerDesafioSemana(idSemana) {
  if (!idSemana) return null
  try {
    const snap = await getDoc(doc(db, 'desafios_semanais', idSemana))
    if (!snap.exists()) return null
    const dados = snap.data()
    return {
      semanaInicio: dados.semanaInicio || idSemana,
      participantes: dados.participantes || {},
    }
  } catch (err) {
    console.error('Erro ao ler desafio semanal:', err)
    return null
  }
}
