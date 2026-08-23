import React, { useState } from 'react'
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

  if (!usuarioDados) return null

  // 1. COMPATIBILIZAÇÃO/PARSE DOS DADOS DE TREINO DA IA E DO SISTEMA
  const extrairTreinoFormatado = () => {
    let raw = usuarioDados.treinoMensal || usuarioDados.treinoAtual || usuarioDados.treino || usuarioDados.treino_semanal || {}

    // Caso a IA tenha retornado como String JSON
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw)
      } catch {
        raw = {}
      }
    }

    const resultado = {}

    // Se a IA salvou como Array [ { dia: 'seg', exercicios: [...] } ]
    if (Array.isArray(raw)) {
      raw.forEach((item) => {
        if (!item) return
        const key = item.dia || item.diaChave || 'seg'
        const exList = Array.isArray(item.exercicios)
          ? item.exercicios.map((e) => (typeof e === 'string' ? e : `${e.nome || 'Exercício'} ${e.series ? `(${e.series}x${e.repeticoes || ''})` : ''}`))
          : [String(item.descricao || item.nome || item)]
        resultado[key] = [...(resultado[key] || []), ...exList]
      })
      return resultado
    }

    // Se for Objeto { seg: [...], ter: [...] } ou Mapeamento de Dias em Português
    if (typeof raw === 'object' && raw !== null) {
      Object.keys(raw).forEach((key) => {
        const keyLower = key.toLowerCase()
        let chaveNormalizada = keyLower

        // Normalização de chaves como "Segunda", "Terça" para "seg", "ter"
        if (keyLower.includes('seg')) chaveNormalizada = 'seg'
        else if (keyLower.includes('ter')) chaveNormalizada = 'ter'
        else if (keyLower.includes('qua')) chaveNormalizada = 'qua'
        else if (keyLower.includes('qui')) chaveNormalizada = 'qui'
        else if (keyLower.includes('sex')) chaveNormalizada = 'sex'
        else if (keyLower.includes('sab') || keyLower.includes('sáb')) chaveNormalizada = 'sab'
        else if (keyLower.includes('dom')) chaveNormalizada = 'dom'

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
      })
    }

    return resultado
  }

  const treinoMensal = extrairTreinoFormatado()

  const planoAlimentar = usuarioDados.planoAlimentar || {
    cafeDaManha: '',
    almoco: '',
    lanche: '',
    jantar: '',
    dicaEspecial: ''
  }

  const adicionarExercicio = async (ex) => {
    const novo = { ...treinoMensal }
    const listaDia = Array.isArray(novo[diaSelecionado]) ? novo[diaSelecionado] : []
    novo[diaSelecionado] = [...listaDia, ex]
    await atualizarUsuario({ treinoMensal: novo, treinoAtual: novo })
    toast('Exercício adicionado!')
  }

  const removerExercicio = async (diaKey, idx) => {
    const novo = { ...treinoMensal }
    if (Array.isArray(novo[diaKey])) {
      novo[diaKey] = novo[diaKey].filter((_, i) => i !== idx)
      await atualizarUsuario({ treinoMensal: novo, treinoAtual: novo })
      toast('Exercício removido', 'info')
    }
  }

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

  return (
    <section className="space-y-4 pb-10">
      {/* Cabeçalho */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Planejamento</h2>
        <span className="text-xs text-gray-400">
          <i className="fa-solid fa-cloud-arrow-up text-brand"></i> Salvo automático
        </span>
      </div>

      {/* Seletor de Abas */}
      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => setAbaAtiva('treino')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'treino'
              ? 'bg-brand text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-dumbbell mr-2"></i> Treino
        </button>
        <button
          onClick={() => setAbaAtiva('dieta')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'dieta'
              ? 'bg-brand text-black shadow-md'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-utensils mr-2"></i> Alimentação
        </button>
      </div>

      {/* Aba Treino */}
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

      {/* Aba Alimentação */}
      {abaAtiva === 'dieta' && (
        <div className="space-y-3">
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <div 
              onClick={() => editarRefeicao('cafeDaManha', planoAlimentar.cafeDaManha)}
              className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-mug-hot mr-1"></i> Café da Manhã</span>
                <i className="fa-solid fa-pen text-[10px] text-gray-500"></i>
              </div>
              <p className="text-xs text-gray-200">{planoAlimentar.cafeDaManha || 'Toque para adicionar...'}</p>
            </div>

            <div 
              onClick={() => editarRefeicao('almoco', planoAlimentar.almoco)}
              className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-drumstick-bite mr-1"></i> Almoço</span>
                <i className="fa-solid fa-pen text-[10px] text-gray-500"></i>
              </div>
              <p className="text-xs text-gray-200">{planoAlimentar.almoco || 'Toque para adicionar...'}</p>
            </div>

            <div 
              onClick={() => editarRefeicao('lanche', planoAlimentar.lanche)}
              className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-cookie-bite mr-1"></i> Lanche da Tarde</span>
                <i className="fa-solid fa-pen text-[10px] text-gray-500"></i>
              </div>
              <p className="text-xs text-gray-200">{planoAlimentar.lanche || 'Toque para adicionar...'}</p>
            </div>

            <div 
              onClick={() => editarRefeicao('jantar', planoAlimentar.jantar)}
              className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-bowl-food mr-1"></i> Jantar</span>
                <i className="fa-solid fa-pen text-[10px] text-gray-500"></i>
              </div>
              <p className="text-xs text-gray-200">{planoAlimentar.jantar || 'Toque para adicionar...'}</p>
            </div>

            <div 
              onClick={() => editarRefeicao('dicaEspecial', planoAlimentar.dicaEspecial)}
              className="bg-brand/10 p-3 rounded-lg border border-brand/30 space-y-1 cursor-pointer hover:border-brand transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-lightbulb mr-1"></i> Dica do Mestre</span>
                <i className="fa-solid fa-pen text-[10px] text-brand/60"></i>
              </div>
              <p className="text-xs text-gray-300 italic">"{planoAlimentar.dicaEspecial || 'Toque para adicionar...'}"</p>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Escolha de Exercício */}
      <Modal open={!!diaSelecionado} onClose={() => setDiaSelecionado(null)} title={`Adicionar em ${diaSelecionado ? DIAS_SEMANA_NOMES[diaSelecionado] : ''}`}>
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

          <div className="border-t border-gray-800 pt-3">
            <button
              onClick={() => {
                const ex = window.prompt('Digite o nome do exercício personalizado:')
                if (ex && ex.trim()) {
                  adicionarExercicio(ex.trim())
                  setDiaSelecionado(null)
                }
              }}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-2 cursor-pointer"
            >
              <i className="fa-solid fa-pen"></i> Adicionar exercício personalizado
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
