import React, { useState } from 'react'

import { useAuth } from '../context/AuthContext'

import { useToast } from '../context/ToastContext'

import Modal from '../components/Modal'

import { DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES, BANCO_EXERCICIOS, EXERCICIO_CATEGORIAS } from '../constants'



export default function TreinoScreen() {

  const { usuarioDados, atualizarUsuario } = useAuth()

  const toast = useToast()

  

  const [abaAtiva, setAbaAtiva] = useState('treino') // 'treino' ou 'dieta'

  const [diaSelecionado, setDiaSelecionado] = useState(null)

  const [categoriaSel, setCategoriaSel] = useState('cardio')



  if (!usuarioDados) return null

  const treinoMensal = usuarioDados.treinoMensal || {}

  const planoAlimentar = usuarioDados.planoAlimentar



  const adicionarExercicio = async (ex) => {

    const novo = { ...treinoMensal }

    if (!novo[diaSelecionado]) novo[diaSelecionado] = []

    novo[diaSelecionado] = [...novo[diaSelecionado], ex]

    await atualizarUsuario({ treinoMensal: novo })

    toast('Exercício adicionado!')

  }



  const removerExercicio = async (diaKey, idx) => {

    const novo = { ...treinoMensal }

    if (novo[diaKey]) {

      novo[diaKey] = novo[diaKey].filter((_, i) => i !== idx)

      await atualizarUsuario({ treinoMensal: novo })

      toast('Exercício removido', 'info')

    }

  }



  return (

    <section className="space-y-4">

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

          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${

            abaAtiva === 'treino'

              ? 'bg-brand text-black shadow-md'

              : 'text-gray-400 hover:text-white'

          }`}

        >

          <i className="fa-solid fa-dumbbell mr-2"></i> Treino

        </button>

        <button

          onClick={() => setAbaAtiva('dieta')}

          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${

            abaAtiva === 'dieta'

              ? 'bg-brand text-black shadow-md'

              : 'text-gray-400 hover:text-white'

          }`}

        >

          <i className="fa-solid fa-utensils mr-2"></i> Alimentação

        </button>

      </div>



      {/* Conteúdo da Aba Treino */}

      {abaAtiva === 'treino' && (

        <div className="space-y-4">

          {DIAS_SEMANA_CHAVES.map((diaKey) => {

            const lista = treinoMensal[diaKey] || []

            return (

              <div key={diaKey} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">

                <h3 className="font-bold text-sm text-brand">{DIAS_SEMANA_NOMES[diaKey]}</h3>

                <div className="space-y-1 text-xs">

                  {lista.length === 0 ? (

                    <p className="text-gray-500 italic">Nenhum exercício. Toque em "+ Adicionar".</p>

                  ) : (

                    lista.map((ex, idx) => (

                      <div key={idx} className="flex justify-between items-center bg-gray-900 p-2 rounded border border-gray-800/50">

                        <span className="text-gray-200">{ex}</span>

                        <button onClick={() => removerExercicio(diaKey, idx)} className="text-red-400 text-xs hover:text-red-300">

                          <i className="fa-solid fa-trash"></i>

                        </button>

                      </div>

                    ))

                  )}

                </div>

                <button

                  onClick={() => setDiaSelecionado(diaKey)}

                  className="text-xs text-brand font-bold mt-2 inline-block hover:underline"

                >

                  + Adicionar Exercício

                </button>

              </div>

            )

          })}

        </div>

      )}



      {/* Conteúdo da Aba Alimentação */}

      {abaAtiva === 'dieta' && (

        <div className="space-y-3">

          {!planoAlimentar ? (

            <div className="bg-cardBg p-8 rounded-xl border border-gray-800 text-center space-y-2">

              <i className="fa-solid fa-apple-whole text-gray-600 text-3xl mb-2 block"></i>

              <p className="text-xs text-gray-400">Nenhum plano alimentar gerado até o momento.</p>

              <p className="text-xs text-brand">Converse com o Mestre da IA no Assistente para criar a sua dieta!</p>

            </div>

          ) : (

            <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">

              <div className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1">

                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-mug-hot mr-1"></i> Café da Manhã</span>

                <p className="text-xs text-gray-200">{planoAlimentar.cafeDaManha}</p>

              </div>



              <div className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1">

                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-drumstick-bite mr-1"></i> Almoço</span>

                <p className="text-xs text-gray-200">{planoAlimentar.almoco}</p>

              </div>



              <div className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1">

                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-cookie-bite mr-1"></i> Lanche da Tarde</span>

                <p className="text-xs text-gray-200">{planoAlimentar.lanche}</p>

              </div>



              <div className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1">

                <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-bowl-food mr-1"></i> Jantar</span>

                <p className="text-xs text-gray-200">{planoAlimentar.jantar}</p>

              </div>



              {planoAlimentar.dicaEspecial && (

                <div className="bg-brand/10 p-3 rounded-lg border border-brand/30 space-y-1 mt-2">

                  <span className="text-xs font-bold text-brand block"><i className="fa-solid fa-lightbulb mr-1"></i> Dica do Mestre</span>

                  <p className="text-xs text-gray-300 italic">"{planoAlimentar.dicaEspecial}"</p>

                </div>

              )}

            </div>

          )}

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

                  className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${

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

                className="w-full text-left text-xs bg-gray-900 hover:bg-gray-800 border border-gray-800 p-3 rounded-lg flex items-center justify-between text-gray-200"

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

              className="text-xs text-gray-400 hover:text-white flex items-center gap-2"

            >

              <i className="fa-solid fa-pen"></i> Adicionar exercício personalizado

            </button>

          </div>

        </div>

      </Modal>

    </section>

  )

} 

