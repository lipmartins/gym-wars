// Passos automáticos do dia — item 1 da quarta rodada.
//
// Fonte de verdade = Firestore (doc users/{uid}), campo:
//   passosHoje: { data: 'YYYY-MM-DD', total: number }
// A contagem zera sozinha quando a data muda (o total só vale se a data
// for hoje). O total do dia nunca regride: registrar um valor menor que
// o já salvo mantém o maior (o sensor e o app Saúde só contam para cima).
//
// Quando o total atinge 10.000, a meta 'passos_10k' (+10 XP) é concluída
// chamando cumprirMeta() (utils/metas.js), que já é transacional e
// idempotente — impossível ganhar o XP duas vezes no mesmo dia, mesmo
// que registrarPassos() seja chamado várias vezes com >= 10.000.
//
// ---------------------------------------------------------------------------
// O QUE FUNCIONA NO WEB PURO (e o que NÃO funciona)
// ---------------------------------------------------------------------------
// - Entrada manual do total do dia: funciona em qualquer navegador.
// - Sincronização automática (beta): usa DeviceMotionEvent (iOS/Android)
//   ou a API Accelerometer (Chrome/Android) para contar passos ENQUANTO
//   O APP ESTÁ ABERTO. O navegador não permite contar passos em segundo
//   plano nem ler o histórico do app Saúde do celular — por isso a
//   sincronização é uma sessão curta (15s) com o celular no bolso/na mão.
// - Se o sensor não existir ou a permissão for negada, a função retorna
//   { disponivel: false } sem erro — a UI avisa e sugere a entrada manual.
//
// ---------------------------------------------------------------------------
// CAMINHO PARA O APP NATIVO (contagem o dia todo, em segundo plano)
// ---------------------------------------------------------------------------
// 1. Empacotar o app com Capacitor (npx cap init + cap add android/ios).
// 2. Android — Health Connect: plugin @capacitor-community/health
//    (ou capacitor-health), ler Steps via Health Connect com a permissão
//    android.permission.health.READ_STEPS; o usuário precisa ter o app
//    Health Connect instalado e conceder o acesso.
// 3. iOS — HealthKit: o mesmo plugin lê HKQuantityTypeIdentifierStepCount
//    com a capability HealthKit ativada no Xcode e a chave
//    NSHealthShareUsageDescription no Info.plist.
// 4. Com o plugin, trocar sincronizarPassosAutomaticos() por uma leitura
//    do total do dia no Health Connect/HealthKit e chamar registrarPassos()
//    com esse total — o resto (meta, XP, UI) não muda. Um sync em
//    segundo plano (Background Fetch / WorkManager) é opcional.
// Falta hoje: Capacitor não configurado no projeto, nenhum plugin de
// saúde instalado e nenhuma permissão nativa pedida.

import { db, auth } from '../firebase'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { METAS, todayISO } from '../lib/constants'
import { cumprirMeta, isMetaConcluida } from './metas'

export const META_PASSOS_ID = 'passos_10k'
export const META_PASSOS_TOTAL = 10000
// M-10: faixa válida da entrada manual de passos (total do dia).
export const PASSOS_MIN = 0
export const PASSOS_MAX = 999999

// Duração padrão da sessão de contagem do sensor (beta).
export const SYNC_SESSAO_MS = 15000

/**
 * Total de passos de hoje, lido do snapshot do usuário. Retorna 0 quando
 * não há registro ou quando o registro é de outro dia (a contagem zerou).
 * @param {Object} usuarioDados - doc users/{uid} (snapshot do AuthContext)
 * @returns {number}
 */
export function obterPassosHoje(usuarioDados) {
  const registro = usuarioDados?.passosHoje
  if (!registro || registro.data !== todayISO()) return 0
  const total = Number(registro.total)
  return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0
}

/**
 * Salva o total de passos do dia e, ao atingir 10.000, conclui a meta
 * passos_10k (XP via cumprirMeta — transacional e idempotente, nunca
 * duplica). O total do dia nunca regride: vale o maior entre o salvo e
 * o novo valor.
 *
 * M-10 (scan 10/12/2026): (a) a entrada é VALIDADA — total inteiro de
 * 0 a 999.999 (valores fora da faixa ou não-numéricos são recusados, não
 * mais cortados em silêncio); (b) o "nunca regride" compara contra o
 * valor do SERVIDOR, lido do documento com getDoc — antes usava o
 * snapshot passado pelo chamador, que podia estar desatualizado ou ser
 * forjado; (c) a data gravada é sempre hoje (o registro de outro dia
 * nunca é reaproveitado); (d) só o próprio usuário logado registra
 * passos para si.
 *
 * Passos são AUTODECLARADOS: a entrada manual e o sensor beta (balançar
 * o celular conta passos) não provam nada — por isso passos só destravam
 * a meta passos_10k (+10 XP/dia, idempotente) e nunca valem como prova
 * para nenhum outro XP, ranking ou premiação. Contagem confiável só com
 * Health Connect/HealthKit no app nativo futuro (ver cabeçalho).
 *
 * @param {string} uid
 * @param {number} total - total de passos do dia (não o incremento)
 * @param {Object} usuarioDados - snapshot atual, p/ a checagem da meta
 * @returns {Promise<{ sucesso: boolean, total?: number, metaConcluida?: boolean, jaConcluida?: boolean, xpGanho?: number, bonus?: boolean, erro?: string, erroMeta?: string }>}
 */
export async function registrarPassos(uid, total, usuarioDados) {
  if (!uid) {
    return { sucesso: false, erro: 'Usuário não identificado.' }
  }
  // M-10: só o próprio usuário logado registra passos para si.
  if (auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Só você pode registrar seus passos.' }
  }
  // M-10: valida a entrada manual (inteiro, 0–999.999).
  const totalNumero = Number(total)
  if (!Number.isFinite(totalNumero) || !Number.isInteger(totalNumero) || totalNumero < PASSOS_MIN || totalNumero > PASSOS_MAX) {
    return { sucesso: false, erro: 'Total de passos inválido (0 a 999.999).' }
  }

  const hoje = todayISO()

  // M-10: o "nunca regride" usa o valor do SERVIDOR (getDoc no
  // documento), não o snapshot passado pelo chamador. Se a leitura do
  // servidor falhar, usa o snapshot como fallback (best-effort) — mas
  // nunca grava um total menor que o do servidor quando ele é conhecido.
  let totalServidor = 0
  try {
    const snapServidor = await getDoc(doc(db, 'users', uid))
    if (snapServidor.exists()) {
      totalServidor = obterPassosHoje(snapServidor.data())
    }
  } catch (err) {
    console.error('Erro ao ler passos do servidor, usando snapshot local:', err)
    totalServidor = obterPassosHoje(usuarioDados)
  }
  const novoTotal = Math.max(totalServidor, totalNumero)

  try {
    await updateDoc(doc(db, 'users', uid), {
      passosHoje: { data: hoje, total: novoTotal },
    })
  } catch (err) {
    console.error('Erro ao salvar passos:', err)
    return { sucesso: false, erro: 'Erro ao salvar os passos.' }
  }

  const meta = METAS.find((m) => m.id === META_PASSOS_ID)

  // Abaixo da meta: só salvou os passos, nada de XP.
  if (novoTotal < META_PASSOS_TOTAL || !meta) {
    return { sucesso: true, total: novoTotal, metaConcluida: false }
  }

  // Atingiu 10.000: cumprirMeta é idempotente — se a meta já foi
  // concluída hoje, retorna jaConcluida e nenhum XP é creditado de novo.
  if (isMetaConcluida(usuarioDados, meta)) {
    return { sucesso: true, total: novoTotal, metaConcluida: true, jaConcluida: true }
  }

  let res
  try {
    // Snapshot com o total recém-gravado: cumprirMeta exige
    // passosHoje >= 10.000 para a meta de passos, e o snapshot do
    // chamador ainda tem o total anterior.
    res = await cumprirMeta({
      uid,
      usuarioDados: { ...usuarioDados, passosHoje: { data: hoje, total: novoTotal } },
      meta,
    })
  } catch (err) {
    console.error('Erro ao concluir meta de passos:', err)
    res = { sucesso: false, erro: 'Erro ao concluir a meta de passos.' }
  }
  if (res.sucesso) {
    return {
      sucesso: true,
      total: novoTotal,
      metaConcluida: true,
      xpGanho: res.xpGanho,
      bonus: res.bonus,
    }
  }
  if (res.jaConcluida) {
    return { sucesso: true, total: novoTotal, metaConcluida: true, jaConcluida: true }
  }
  // Os passos foram salvos; só a conclusão da meta falhou — o usuário
  // pode tentar de novo (a próxima chamada retenta cumprirMeta).
  return {
    sucesso: true,
    total: novoTotal,
    metaConcluida: false,
    erroMeta: res.erro || 'Erro ao concluir a meta de passos.',
  }
}

/**
 * Diz se o navegador/aparelho tem algum sensor de movimento usável
 * para a contagem beta de passos.
 * @returns {{ suportado: boolean, precisaPermissao?: boolean, motivo?: string }}
 */
export function suporteSensorPassos() {
  if (typeof window === 'undefined') {
    return { suportado: false, motivo: 'sem_sensor' }
  }
  const temDeviceMotion = typeof window.DeviceMotionEvent !== 'undefined'
  const temAccelerometer = typeof window.Accelerometer !== 'undefined'
  if (!temDeviceMotion && !temAccelerometer) {
    return { suportado: false, motivo: 'sem_sensor' }
  }
  // iOS 13+ exige pedido explícito de permissão p/ DeviceMotionEvent.
  const precisaPermissao =
    typeof window.DeviceMotionEvent?.requestPermission === 'function'
  return { suportado: true, precisaPermissao }
}

/**
 * Sincronização automática de passos (BETA): conta passos com o sensor
 * de movimento do aparelho durante uma sessão curta com o app aberto.
 * Nunca lança erro: sem sensor ou com permissão negada, retorna
 * { disponivel: false, motivo } e a UI sugere a entrada manual.
 *
 * Heurística simples de detecção de passo: picos do desvio da
 * aceleração em relação à gravidade (DeviceMotionEvent) ou da
 * aceleração linear (API Accelerometer), com intervalo mínimo entre
 * passos. Pode contar a mais ou a menos — é uma estimativa, não um
 * pedômetro. Para contagem precisa o dia todo, ver o caminho nativo
 * no cabeçalho deste arquivo.
 *
 * @param {{ duracaoMs?: number, onPasso?: (total: number) => void }} opts
 * @returns {Promise<{ disponivel: boolean, passosDetectados: number, motivo?: 'sem_sensor' | 'permissao_negada' | 'erro_sensor' }>}
 */
export async function sincronizarPassosAutomaticos({ duracaoMs = SYNC_SESSAO_MS, onPasso } = {}) {
  const suporte = suporteSensorPassos()
  if (!suporte.suportado) {
    return { disponivel: false, passosDetectados: 0, motivo: 'sem_sensor' }
  }

  // iOS 13+: pedir permissão (precisa ser chamado a partir de um gesto
  // do usuário — o botão "Sincronizar automaticamente" já é um).
  if (typeof window.DeviceMotionEvent?.requestPermission === 'function') {
    try {
      const resultado = await window.DeviceMotionEvent.requestPermission()
      if (resultado !== 'granted') {
        return { disponivel: false, passosDetectados: 0, motivo: 'permissao_negada' }
      }
    } catch (err) {
      console.error('Permissão do sensor de movimento negada:', err)
      return { disponivel: false, passosDetectados: 0, motivo: 'permissao_negada' }
    }
  }

  return new Promise((resolve) => {
    let passos = 0
    let ultimoPassoEm = 0
    let anteriorAbaixo = true

    // Limiar de detecção (m/s²) e intervalo mínimo entre passos.
    const LIMIAR = 1.3
    const INTERVALO_MIN_MS = 280

    // comGravidade=true: aceleração incluindo a gravidade (DeviceMotionEvent)
    // — o desvio é |magnitude - 9.81|. false: aceleração linear
    // (API Accelerometer) — o desvio é a própria magnitude.
    const processarAmostra = (x, y, z, comGravidade) => {
      const magnitude = Math.hypot(x, y, z)
      const desvio = comGravidade ? Math.abs(magnitude - 9.81) : magnitude
      const agora = Date.now()
      if (desvio > LIMIAR && anteriorAbaixo && agora - ultimoPassoEm > INTERVALO_MIN_MS) {
        passos += 1
        ultimoPassoEm = agora
        anteriorAbaixo = false
        onPasso?.(passos)
      } else if (desvio <= LIMIAR) {
        anteriorAbaixo = true
      }
    }

    const finalizar = () => {
      window.removeEventListener('devicemotion', onMotion)
      resolve({ disponivel: true, passosDetectados: passos })
    }

    const onMotion = (evento) => {
      const a = evento.accelerationIncludingGravity
      if (!a || a.x == null || a.y == null || a.z == null) return
      processarAmostra(a.x, a.y, a.z, true)
    }

    // Caminho preferido: DeviceMotionEvent (iOS e Android).
    if (typeof window.DeviceMotionEvent !== 'undefined') {
      window.addEventListener('devicemotion', onMotion)
      setTimeout(finalizar, duracaoMs)
      return
    }

    // Fallback: API Accelerometer (Chrome/Android).
    try {
      const sensor = new window.Accelerometer({ frequency: 30 })
      const onReading = () => processarAmostra(sensor.x, sensor.y, sensor.z, false)
      sensor.addEventListener('reading', onReading)
      sensor.addEventListener('error', () => {
        sensor.removeEventListener('reading', onReading)
        try { sensor.stop() } catch { /* sensor já parado */ }
        resolve({ disponivel: false, passosDetectados: 0, motivo: 'erro_sensor' })
      })
      sensor.start()
      setTimeout(() => {
        sensor.removeEventListener('reading', onReading)
        try { sensor.stop() } catch { /* sensor já parado */ }
        resolve({ disponivel: true, passosDetectados: passos })
      }, duracaoMs)
    } catch (err) {
      console.error('Erro ao iniciar o sensor de movimento:', err)
      resolve({ disponivel: false, passosDetectados: 0, motivo: 'erro_sensor' })
    }
  })
}
