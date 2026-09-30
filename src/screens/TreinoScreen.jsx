import React, { useState, useMemo, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Modal from '../components/Modal'
import { DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES, BANCO_EXERCICIOS, EXERCICIO_CATEGORIAS } from '../constants'

export default function TreinoScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()

  const [abaAtiva, setAbaAtiva] = useState('treino')
  const [diaSelecionado, setDiaSelecionado] = useState(null)
  const [categoriaSel, setCategoriaSel] = useState('cardio')
  const [exercicioCustom, setExercicioCustom] = useState('')

  if (!usuarioDados) return null

  // Normalizador de chaves de dias da semana
  const normalizarChaveDia = (str = '') => {
    const keyLower = str.toLowerCase()
    if (keyLower.includes('seg')) return 'seg'
    if (keyLower.includes('ter')) return 'ter'
    if (keyLower.includes('qua')) return 'qua'
    if (keyLower.includes('qui')) return 'qui'
    if (keyLower.includes('sex')) return 'sex'
    if (keyLower.includes('sab') || keyLower.includes('sáb')) return 'sab'
    if (keyLower.includes('dom')) return 'dom'
    return null
  }

  // Memoização do cálculo de treino formatado para evitar re-computações
  const treinoMensal = useMemo(() => {
    let raw = usuarioDados.treinoMensal || usuarioDados.treinoAtual || usuarioDados.treino || usuarioDados.treino_semanal || {}

    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw)
      } catch {
        raw = {}
      }
    }

    const resultado = { seg: [], ter: [], qua: [], qui: [], sex: [], sab: [], dom: [] }

    if (Array.isArray(raw)) {
      raw.forEach((item) => {
        if (!item) return
        const key = normalizarChaveDia(item.dia || item.diaChave || 'seg')
        const exList = Array.isArray(item.exercicios)
          ? item.exercicios.map((e) => (typeof e === 'string' ? e : `${e.nome || 'Exercício'} ${e.series ? `(${e.series}x${e.repeticoes || ''})` : ''}`))
          : [String(item.descricao || item.nome || item)]

        if (key && resultado[key]) {
          resultado[key] = [...resultado[key], ...exList]
        }
      })
      return resultado
    }

    if (typeof raw === 'object' && raw !== null) {
      Object.keys(raw).forEach((key) => {
        const chaveNormalizada = normalizarChaveDia(key)

        if (chaveNormalizada) {
          const valor = raw[key]
          if (Array.isArray(valor)) {
            resultado[chaveNormalizada] = valor.map((ex) => {
              if (typeof ex === 'string') return ex
              if (typeof ex === 'object' && ex !== null) {
                return `${ex.nome || 'Exercício'} ${ex.series ? `(${ex.series}x${ex.repeticoes || ''})` : ''}`
              }
              return String(ex)
            })
          } else if (typeof valor === 'string') {
            resultado[chaveNormalizada] = [valor]
          }
        }
      })
    }

    return resultado
  }, [usuarioDados])

  const planoAlimentar = useMemo(() => {
    return usuarioDados.planoAlimentar || {
      cafeDaManha: '',
      almoco: '',
      lanche: '',
      jantar: '',
      dicaEspecial: ''
    }
  }, [usuarioDados.planoAlimentar])

  const adicionarExercicio = useCallback(async (ex) => {
    if (!diaSelecionado || !ex) return
    const novo = { ...treinoMensal }
    const listaDia = Array.isArray(novo[diaSelecionado]) ? novo[diaSelecionado] : []
    novo[diaSelecionado] = [...listaDia, ex]

    await atualizarUsuario({ treinoMensal: novo, treinoAtual: novo })
    toast('Exercício adicionado!')
  }, [diaSelecionado, treinoMensal, atualizarUsuario, toast])

  const removerExercicio = useCallback(async (diaKey, idx) => {
    const novo = { ...treinoMensal }
    if (Array.isArray(novo[diaKey])) {
      novo[diaKey] = novo[diaKey].filter((_, i) => i !== idx)
      await atualizarUsuario({ treinoMensal: novo, treinoAtual: novo })
      toast('Exercício removido', 'info')
    }
  }, [treinoMensal, atualizarUsuario, toast])

  const editarRefeicao = async (campo, valorAtual) => {
    const novoTexto = window.prompt(`Editar ${campo}:`, valorAtual || '')
    if (novoTexto !== null) {
      const novaDieta = {
        ...planoAlimentar,
        [campo]: novoTexto
      }
      await atualizarUsuario({ planoAlimentar: novaDieta })
      toast('Alimentação atualizada!')
    }
  }

  const handleAdicionarCustomizado = () => {
    if (exercicioCustom.trim()) {
      adicionarExercicio(exercicioCustom.trim())
      setExercicioCustom('')
      setDiaSelecionado(null)
    }
  }

  return (
    <section className="space-y-4 pb-10">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Planejamento</h2>
        <span className="text-xs text-gray-400 flex items-center gap-1">
          <i className="fa-solid fa-cloud-arrow-up text-brand"></i> Salvo automático
        </span>
      </div>

      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => setAbaAtiva('treino')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'treino' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-dumbbell mr-2"></i> Treino
        </button>
        <button
          onClick={() => setAbaAtiva('dieta')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'dieta' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-utensils mr-2"></i> Alimentação
        </button>
      </div>

      {abaAtiva === 'treino' && (
        <div className="space-y-4">
          {DIAS_SEMANA_CHAVES.map((diaKey) => {
            const rawLista = treinoMensal[diaKey]
            const lista = Array.isArray(rawLista) ? rawLista : []

            return (
              <div key={diaKey} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
                <h3 className="font-bold text-sm text-brand">{DIAS_SEMANA_NOMES[diaKey]}</h3>
                <div className="space-y-1 text-xs">
                  {lista.length === 0 ? (
                    <p className="text-gray-500 italic">Nenhum exercício. Toque em "+ Adicionar" ou peça à IA no Assistente.</p>
                  ) : (
                    lista.map((ex, idx) => (
                      <div key={idx} className="flex justify-between items-center bg-gray-900 p-2 rounded border border-gray-800/50">
                        <span className="text-gray-200 font-medium">{ex}</span>
                        <button onClick={() => removerExercicio(diaKey, idx)} className="text-red-400 text-xs hover:text-red-300 p-1 cursor-pointer">
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <button
                  onClick={() => setDiaSelecionado(diaKey)}
                  className="text-xs text-brand font-bold mt-2 inline-block hover:underline cursor-pointer"
                >
                  + Adicionar Exercício
                </button>
              </div>
            )
          })}
        </div>
      )}

      {abaAtiva === 'dieta' && (
        <div className="space-y-3">
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            {[
              { id: 'cafeDaManha', label: 'Café da Manhã', icon: 'fa-mug-hot' },
              { id: 'almoco', label: 'Almoço', icon: 'fa-drumstick-bite' },
              { id: 'lanche', label: 'Lanche da Tarde', icon: 'fa-cookie-bite' },
              { id: 'jantar', label: 'Jantar', icon: 'fa-bowl-food' },
            ].map(({ id, label, icon }) => (
              <div
                key={id}
                onClick={() => editarRefeicao(id, planoAlimentar[id])}
                className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-brand block">
                    <i className={`fa-solid ${icon} mr-1`}></i> {label}
                  </span>
                  <i className="fa-solid fa-pen text-[10px] text-gray-500"></i>
                </div>
                <p className="text-xs text-gray-200">{planoAlimentar[id] || 'Toque para adicionar...'}</p>
              </div>
            ))}

            <div
              onClick={() => editarRefeicao('dicaEspecial', planoAlimentar.dicaEspecial)}
              className="bg-brand/10 p-3 rounded-lg border border-brand/30 space-y-1 cursor-pointer hover:border-brand transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block">
                  <i className="fa-solid fa-lightbulb mr-1"></i> Dica do Mestre
                </span>
                <i className="fa-solid fa-pen text-[10px] text-brand/60"></i>
              </div>
              <p className="text-xs text-gray-300 italic">"{planoAlimentar.dicaEspecial || 'Toque para adicionar...'}"</p>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={!!diaSelecionado}
        onClose={() => {
          setDiaSelecionado(null)
          setExercicioCustom('')
        }}
        title={`Adicionar em ${diaSelecionado ? DIAS_SEMANA_NOMES[diaSelecionado] : ''}`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.keys(EXERCICIO_CATEGORIAS).map((catKey) => {
              const cat = EXERCICIO_CATEGORIAS[catKey]
              return (
                <button
                  key={catKey}
                  onClick={() => setCategoriaSel(catKey)}
                  className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer ${
                    categoriaSel === catKey ? 'bg-brand/10 border-brand text-brand' : 'bg-gray-900 border-gray-800 text-gray-400'
                  }`}
                >
                  <i className={`fa-solid ${cat.icon} ${cat.color}`}></i> {cat.label}
                </button>
              )
            })}
          </div>

          <div className="space-y-1 max-h-60 overflow-y-auto">
            {(BANCO_EXERCICIOS[categoriaSel] || []).map((ex) => (
              <button
                key={ex}
                onClick={() => {
                  adicionarExercicio(ex)
                  setDiaSelecionado(null)
                }}
                className="w-full text-left text-xs bg-gray-900 hover:bg-gray-800 border border-gray-800 p-3 rounded-lg flex items-center justify-between text-gray-200 cursor-pointer"
              >
                <span>{ex}</span>
                <i className="fa-solid fa-plus text-brand"></i>
              </button>
            ))}
          </div>

          <div className="border-t border-gray-800 pt-3 flex gap-2">
            <input
              type="text"
              placeholder="Exercício personalizado..."
              value={exercicioCustom}
              onChange={(e) => setExercicioCustom(e.target.value)}
              className="flex-1 bg-gray-900 border border-gray-800 text-xs text-white p-2 rounded-lg focus:outline-none focus:border-brand"
            />
            <button
              onClick={handleAdicionarCustomizado}
              className="bg-brand text-black font-bold text-xs px-3 py-2 rounded-lg cursor-pointer hover:opacity-90"
            >
              Adicionar
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
