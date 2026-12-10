// Utilidades de localização para o check-in (item 3, 4ª rodada).
//
// Filosofia desta rodada: confirmar que o check-in foi feito na academia
// de verdade, SEM travar ninguém no teste. Por isso obterPosicaoAtual()
// nunca lança exceção — quando a geolocalização está indisponível, negada
// ou expira, devolve { erro } e o fluxo do check-in segue normalmente,
// apenas sem a verificação (verificado: false em ultimoCheckinLocalizacao).

// Raio fixo de verificação do check-in (em metros). Exibido no modal
// "Minha Academia" e usado como padrão quando a academia não tem raio.
export const RAIO_VERIFICACAO_PADRAO_M = 500

// AL-8 (scan 10/12/2026): teto do raio da academia cadastrada. Antes,
// por escrita direta no documento, o usuário podia pôr
// `academia.raioM: 100000000` e "verificar" o check-in de qualquer lugar.
// O raio usado na verificação nunca passa de 1.000 m — mesmo que o
// documento traga um valor maior (legado ou forjado).

/**
 * Tenta obter a posição atual do aparelho.
 * @param {number} timeoutMs - tempo máximo de espera (padrão ~8 s)
 * @returns {Promise<{lat:number,lng:number}|{erro:string}>}
 *   Sucesso: { lat, lng }. Falha: { erro } com um dos códigos:
 *   'geolocalizacao_indisponivel' | 'permissao_negada' |
 *   'posicao_indisponivel' | 'tempo_esgotado'. Nunca rejeita.
 */
export function obterPosicaoAtual(timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ erro: 'geolocalizacao_indisponivel' })
      return
    }

    let resolvido = false
    const resolverUmaVez = (valor) => {
      if (resolvido) return
      resolvido = true
      resolve(valor)
    }

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolverUmaVez({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => {
          // PERMISSION_DENIED = 1, POSITION_UNAVAILABLE = 2, TIMEOUT = 3
          const codigo =
            err?.code === 1 ? 'permissao_negada' : err?.code === 3 ? 'tempo_esgotado' : 'posicao_indisponivel'
          resolverUmaVez({ erro: codigo })
        },
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 }
      )
      // Segurança extra: alguns navegadores não disparam o callback de
      // erro no timeout — garante que a promise sempre resolve.
      setTimeout(() => resolverUmaVez({ erro: 'tempo_esgotado' }), timeoutMs + 1000)
    } catch {
      resolverUmaVez({ erro: 'geolocalizacao_indisponivel' })
    }
  })
}

export const RAIO_MAXIMO_M = 1000

/**
 * Raio efetivo da academia, limitado ao teto (AL-8): um raio cadastrado
 * maior que o máximo é cortado para 1.000 m; valor inválido usa o padrão.
 * @param {Object} academia
 * @returns {number}
 */
export function raioEfetivoM(academia) {
  const raio =
    academia && typeof academia.raioM === 'number'
      ? academia.raioM
      : RAIO_VERIFICACAO_PADRAO_M
  if (!Number.isFinite(raio) || raio <= 0) return RAIO_VERIFICACAO_PADRAO_M
  return Math.min(raio, RAIO_MAXIMO_M)
}

/**
 * Distância em metros entre dois pontos (lat/lng em graus),
 * pela fórmula de Haversine (Terra ≈ esfera de 6.371 km).
 */
export function calcularDistanciaM(lat1, lng1, lat2, lng2) {
  const R = 6371000 // raio da Terra em metros
  const paraRad = (graus) => (graus * Math.PI) / 180
  const dLat = paraRad(lat2 - lat1)
  const dLng = paraRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(paraRad(lat1)) * Math.cos(paraRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/**
 * Verdadeiro quando a posição está dentro do raio da academia cadastrada.
 * Devolve false para qualquer dado ausente/inválido (sem academia, sem
 * posição, sem coordenadas) — nunca lança.
 */
export function estaDentroDoRaio(pos, academia) {
  if (
    !pos ||
    pos.erro ||
    typeof pos.lat !== 'number' ||
    typeof pos.lng !== 'number' ||
    !academia ||
    typeof academia.lat !== 'number' ||
    typeof academia.lng !== 'number'
  ) {
    return false
  }
  // AL-8: o raio usado nunca passa do teto (1.000 m), mesmo que o
  // documento da academia traga um valor maior (legado ou forjado).
  const raio = raioEfetivoM(academia)
  return calcularDistanciaM(pos.lat, pos.lng, academia.lat, academia.lng) <= raio
}
