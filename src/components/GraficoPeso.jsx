import React, { useId } from 'react'
import { formatarPeso } from '../utils/peso'
import { formatarDataEvolucao } from '../utils/evolucao'

// Gráfico de linha do peso ao longo do tempo, em SVG puro (sem nenhuma
// biblioteca nova — o package.json não tem lib de gráficos e a tarefa
// proíbe dependências pesadas).
//
// Recebe `pontos` já ordenados por data crescente:
//   [{ data: 'YYYY-MM-DD', peso: 82.5 }, ...]  (mínimo 2 pontos)
//
// O eixo X usa a posição real no tempo (não o índice), então intervalos
// maiores entre pesagens aparecem como trechos mais longos da linha.
// O eixo Y é dimensionado aos valores, com margem, para a variação ficar
// visível mesmo quando é pequena (ex.: 82,5 → 80,0 não vira uma linha
// reta por causa da escala 0–100).

const LARGURA = 600
const ALTURA = 240
const PAD_ESQ = 46
const PAD_DIR = 14
const PAD_TOPO = 18
const PAD_BASE = 30
const LINHAS_GRADE = 4

function dataParaMs(dataISO) {
  return new Date(`${dataISO}T00:00:00`).getTime()
}

function rotuloDataCurto(dataISO) {
  const partes = String(dataISO).split('-')
  if (partes.length !== 3) return dataISO
  return `${partes[2]}/${partes[1]}`
}

export default function GraficoPeso({ pontos }) {
  const idGradiente = useId()

  if (!Array.isArray(pontos) || pontos.length < 2) return null

  const pesos = pontos.map((p) => p.peso)
  let min = Math.min(...pesos)
  let max = Math.max(...pesos)
  // Margem para a linha não encostar nas bordas; com peso constante,
  // garante escala mínima de 2 kg para não dividir por zero.
  const margem = Math.max((max - min) * 0.25, 1)
  min -= margem
  max += margem

  const t0 = dataParaMs(pontos[0].data)
  const t1 = dataParaMs(pontos[pontos.length - 1].data)
  const spanTempo = Math.max(t1 - t0, 1)

  const x = (p) =>
    PAD_ESQ + ((dataParaMs(p.data) - t0) / spanTempo) * (LARGURA - PAD_ESQ - PAD_DIR)
  const y = (valor) =>
    PAD_TOPO + (1 - (valor - min) / (max - min)) * (ALTURA - PAD_TOPO - PAD_BASE)

  const linha = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p).toFixed(1)},${y(p.peso).toFixed(1)}`).join(' ')
  const area = `${linha} L${x(pontos[pontos.length - 1]).toFixed(1)},${ALTURA - PAD_BASE} L${x(pontos[0]).toFixed(1)},${ALTURA - PAD_BASE} Z`

  const ticksY = Array.from({ length: LINHAS_GRADE }, (_, i) => min + ((max - min) * i) / (LINHAS_GRADE - 1))

  // Rótulos do eixo X: no máximo 5 datas, espaçadas uniformemente.
  const maxRotulosX = 5
  const passoX = Math.max(1, Math.ceil(pontos.length / maxRotulosX))
  const rotulosX = pontos.filter((_, i) => i % passoX === 0 || i === pontos.length - 1)

  const primeiro = pontos[0]
  const ultimo = pontos[pontos.length - 1]

  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      className="w-full h-auto"
      role="img"
      aria-label={`Gráfico de peso de ${formatarDataEvolucao(primeiro.data)} a ${formatarDataEvolucao(ultimo.data)}`}
    >
      <defs>
        <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#00FF87" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#00FF87" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Grade horizontal + valores do eixo Y */}
      {ticksY.map((valor) => (
        <g key={valor.toFixed(2)}>
          <line
            x1={PAD_ESQ}
            x2={LARGURA - PAD_DIR}
            y1={y(valor)}
            y2={y(valor)}
            stroke="#262836"
            strokeWidth="1"
          />
          <text
            x={PAD_ESQ - 8}
            y={y(valor) + 4}
            textAnchor="end"
            fontSize="11"
            fill="#9CA3AF"
          >
            {formatarPeso(valor)}
          </text>
        </g>
      ))}

      {/* Área sob a linha */}
      <path d={area} fill={`url(#${idGradiente})`} />

      {/* Linha do peso */}
      <path
        d={linha}
        fill="none"
        stroke="#00FF87"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Rótulos do eixo X */}
      {rotulosX.map((p) => (
        <text
          key={p.data}
          x={x(p)}
          y={ALTURA - 8}
          textAnchor="middle"
          fontSize="11"
          fill="#9CA3AF"
        >
          {rotuloDataCurto(p.data)}
        </text>
      ))}

      {/* Pontos + valores inicial e final */}
      {pontos.map((p) => (
        <circle
          key={p.data}
          cx={x(p)}
          cy={y(p.peso)}
          r={p === ultimo ? 5 : 3.5}
          fill={p === ultimo ? '#00FF87' : '#0D0E15'}
          stroke="#00FF87"
          strokeWidth="2"
        >
          <title>{`${formatarDataEvolucao(p.data)} — ${formatarPeso(p.peso)} kg`}</title>
        </circle>
      ))}
      <text x={x(primeiro)} y={y(primeiro.peso) - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill="#FFFFFF">
        {formatarPeso(primeiro.peso)} kg
      </text>
      {ultimo !== primeiro && (
        <text x={x(ultimo)} y={y(ultimo.peso) - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill="#00FF87">
          {formatarPeso(ultimo.peso)} kg
        </text>
      )}
    </svg>
  )
}
