import React, { useState, useMemo, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Modal from '../components/Modal'
// Garante o caminho correto das constantes (lib/constants ou constants dependendo da tua estrutura)
import { DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES, BANCO_EXERCICIOS, EXERCICIO_CATEGORIAS } from '../lib/constants'
import { registrarCarga, formatarCarga } from '../utils/recordes'
import { buscarVideoExercicio } from '../utils/exerciciosVideos'
import { normalizarPlanoAlimentar, planoAlimentarVazio } from '../utils/planoAlimentar'

export default function TreinoScreen({ onNavigate }) {
  const { user, usuarioDados, atualizarUsuario } = useAuth()
  const toastObj = useToast()

  // Função auxiliar para disparar toasts com segurança (seja objeto ou função)
  const notify = useCallback((msg, type = 'success') => {
    if (typeof toastObj === 'function') {
      toastObj(msg)
    } else if (toastObj?.showToast) {
      toastObj.showToast(msg, type)
    }
  }, [toastObj])

  const [abaAtiva, setAbaAtiva] = useState('treino')
  const [diaSelecionado, setDiaSelecionado] = useState(null)
  const [categoriaSel, setCategoriaSel] = useState('cardio')
  const [exercicioCustom, setExercicioCustom] = useState('')

  // Recordes pessoais: exercício selecionado para registrar a carga
  const [exercicioRecorde, setExercicioRecorde] = useState(null)
  const [cargaInput, setCargaInput] = useState('')
  const [seriesInput, setSeriesInput] = useState('')
  const [repeticoesInput, setRepeticoesInput] = useState('')
  const [salvandoCarga, setSalvandoCarga] = useState(false)

  // Animação do exercício (biblioteca de vídeos): entrada aberta no modal
  const [videoExercicio, setVideoExercicio] = useState(null)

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

  // Memoização do cálculo de treino formatado
  const treinoMensal = useMemo(() => {
    let raw = usuarioDados?.treinoMensal || usuarioDados?.treinoAtual || usuarioDados?.treino || usuarioDados?.treino_semanal || {}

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
    // Normaliza na exibição: planos JÁ SALVOS com as chaves antigas da IA
    // (refeicao1..refeicao5) passam a aparecer sem precisar pedir o plano
    // de novo. O documento no Firestore não é alterado aqui.
    const normalizado = normalizarPlanoAlimentar(usuarioDados?.planoAlimentar)
    return { ...planoAlimentarVazio(), ...(normalizado || {}) }
  }, [usuarioDados?.planoAlimentar])

  // Salva o treino campo a campo (treinoMensal e treinoAtual em
  // escritas separadas, como o Assistente IA): as regras do Firestore
  // negam a escrita quando os dois campos mudam juntos, então o
  // update combinado falhava e o toast de sucesso era falso.
  // Devolve true só se o campo principal (treinoMensal) salvou.
  const salvarTreino = useCallback(async (novo) => {
    if (!atualizarUsuario) return false
    const principal = await atualizarUsuario({ treinoMensal: novo })
    if (!principal?.sucesso) return false
    const secundario = await atualizarUsuario({ treinoAtual: novo })
    if (!secundario?.sucesso) {
      console.error('Treino salvo em treinoMensal, mas treinoAtual falhou:', secundario?.erro)
    }
    return true
  }, [atualizarUsuario])

  const adicionarExercicio = useCallback(async (ex) => {
    if (!diaSelecionado || !ex) return
    const chaveDia = normalizarChaveDia(diaSelecionado) || 'seg'
    const novo = { ...treinoMensal }
    const listaDia = Array.isArray(novo[chaveDia]) ? novo[chaveDia] : []
    novo[chaveDia] = [...listaDia, ex]

    const salvou = await salvarTreino(novo)
    if (salvou) {
      notify('Exercício adicionado!', 'success')
    } else {
      notify('Não foi possível salvar o exercício. Tente novamente.', 'error')
    }
  }, [diaSelecionado, treinoMensal, salvarTreino, notify])

  const removerExercicio = useCallback(async (diaKey, idx) => {
    const chaveDia = normalizarChaveDia(diaKey) || diaKey
    const novo = { ...treinoMensal }
    if (Array.isArray(novo[chaveDia])) {
      novo[chaveDia] = novo[chaveDia].filter((_, i) => i !== idx)
      const salvou = await salvarTreino(novo)
      if (salvou) {
        notify('Exercício removido', 'info')
      } else {
        notify('Não foi possível remover o exercício. Tente novamente.', 'error')
      }
    }
  }, [treinoMensal, salvarTreino, notify])

  const editarRefeicao = async (campo, valorAtual) => {
    const novoTexto = window.prompt(`Editar ${campo}:`, valorAtual || '')
    if (novoTexto !== null && atualizarUsuario) {
      const novaDieta = {
        ...planoAlimentar,
        [campo]: novoTexto
      }
      const resultado = await atualizarUsuario({ planoAlimentar: novaDieta })
      if (resultado?.sucesso) {
        notify('Alimentação atualizada!', 'success')
      } else {
        notify('Não foi possível salvar a alimentação. Tente novamente.', 'error')
      }
    }
  }

  const handleAdicionarCustomizado = () => {
    if (exercicioCustom.trim()) {
      adicionarExercicio(exercicioCustom.trim())
      setExercicioCustom('')
      setDiaSelecionado(null)
    }
  }

  // --- Recordes pessoais ---
  // Os itens do treino são strings como "Supino Reto com Barra (3x10)":
  // extrai o nome e as séries/repetições do plano para pré-preencher o form.
  const extrairDadosExercicio = (texto) => {
    const str = String(texto || '')
    const match = str.match(/^(.*?)\s*\((\d+)\s*x\s*(\d*)\)\s*$/)
    if (match) {
      return {
        nome: match[1].trim(),
        series: match[2] || '',
        repeticoes: match[3] || '',
      }
    }
    return { nome: str.trim(), series: '', repeticoes: '' }
  }

  // Descobre a categoria do exercício na biblioteca (para agrupar na tela
  // de recordes). Exercícios personalizados caem em "outros".
  const encontrarCategoriaExercicio = (nome) => {
    const banco = BANCO_EXERCICIOS || {}
    const alvo = String(nome || '').trim().toLowerCase()
    for (const catKey of Object.keys(banco)) {
      if ((banco[catKey] || []).some((ex) => String(ex).trim().toLowerCase() === alvo)) {
        return catKey
      }
    }
    return 'outros'
  }

  const abrirModalRecorde = (textoExercicio) => {
    const { nome, series, repeticoes } = extrairDadosExercicio(textoExercicio)
    if (!nome) return
    setExercicioRecorde({ nome, categoria: encontrarCategoriaExercicio(nome) })
    setCargaInput('')
    setSeriesInput(series)
    setRepeticoesInput(repeticoes)
  }

  const fecharModalRecorde = () => {
    setExercicioRecorde(null)
    setCargaInput('')
    setSeriesInput('')
    setRepeticoesInput('')
  }

  const salvarCarga = async () => {
    if (!exercicioRecorde || !user?.uid || salvandoCarga) return
    setSalvandoCarga(true)
    try {
      const resultado = await registrarCarga(user.uid, {
        exercicio: exercicioRecorde.nome,
        categoria: exercicioRecorde.categoria,
        carga: Number(String(cargaInput).replace(',', '.')),
        series: Number(seriesInput),
        repeticoes: Number(repeticoesInput),
      })
      if (resultado.recorde) {
        notify(`🏆 Novo recorde! ${exercicioRecorde.nome} — ${formatarCarga(resultado.atual.carga)} kg`, 'success')
      } else if (resultado.anterior) {
        notify(
          `Sem recorde desta vez. Recorde atual: ${formatarCarga(resultado.anterior.carga)} kg x ${resultado.anterior.repeticoes} reps.`,
          'info'
        )
      }
      fecharModalRecorde()
    } catch (err) {
      console.error('Erro ao registrar carga:', err)
      notify(err?.message || 'Não foi possível registrar a carga.', 'error')
    } finally {
      setSalvandoCarga(false)
    }
  }

  const categorias = EXERCICIO_CATEGORIAS || {}
  const bancoExercicios = BANCO_EXERCICIOS || {}
  const diasChaves = DIAS_SEMANA_CHAVES || ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']
  const diasNomes = DIAS_SEMANA_NOMES || {}

  if (!usuarioDados) return null

  return (
    <section className="space-y-4 pb-10">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Plano de Treino</h2>
        <span className="text-xs text-gray-400 flex items-center gap-1">
          <i className="fa-solid fa-cloud-arrow-up text-brand"></i> Salvo automático
        </span>
      </div>

      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => setAbaAtiva('treino')}
          className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'treino' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-dumbbell mr-2"></i> Treino
        </button>
        <button
          onClick={() => setAbaAtiva('dieta')}
          className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'dieta' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-utensils mr-2"></i> Alimentação
        </button>
      </div>

      {abaAtiva === 'treino' && (
        <div className="space-y-4">
          <button
            onClick={() => onNavigate && onNavigate('recordes')}
            className="w-full bg-cardBg p-3 rounded-xl border border-gray-800 text-xs font-bold text-brand flex items-center justify-center gap-2 hover:border-brand/60 transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-trophy"></i> Meus Recordes
          </button>
          {diasChaves.map((diaKey) => {
            const rawLista = treinoMensal[normalizarChaveDia(diaKey)]
            const lista = Array.isArray(rawLista) ? rawLista : []

            return (
              <div key={diaKey} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
                <h3 className="font-bold text-sm text-brand">{diasNomes[diaKey] || diaKey}</h3>
                <div className="space-y-1 text-xs">
                  {lista.length === 0 ? (
                    <p className="text-gray-500 italic">Nenhum exercício. Toque em "+ Adicionar".</p>
                  ) : (
                    lista.map((ex, idx) => (
                      <div key={idx} className="flex justify-between items-center bg-gray-900 p-2 rounded border border-gray-800/50">
                        <span className="text-gray-200 font-medium flex-1 min-w-0">{ex}</span>
                        {/* Animação de como executar (só quando há vídeo na biblioteca). */}
                        {buscarVideoExercicio(ex) && (
                          <button
                            onClick={() => setVideoExercicio(buscarVideoExercicio(ex))}
                            title="Ver como executar"
                            aria-label={`Ver como executar ${ex}`}
                            className="text-brand text-xs hover:text-white min-h-[44px] min-w-[44px] px-2 cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          >
                            <i className="fa-solid fa-circle-play text-base"></i>
                            <span className="hidden sm:inline">Como executar</span>
                          </button>
                        )}
                        {/* Sem "Registrar carga" em dia de descanso. */}
                        {!ex.trim().toLowerCase().startsWith('descanso') && (
                          <button
                            onClick={() => abrirModalRecorde(ex)}
                            title="Registrar carga"
                            aria-label={`Registrar carga de ${ex}`}
                            className="text-brand text-xs hover:text-white min-h-[44px] min-w-[44px] px-2 cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          >
                            <i className="fa-solid fa-trophy"></i>
                            <span className="hidden sm:inline">Registrar carga</span>
                          </button>
                        )}
                        <button onClick={() => removerExercicio(diaKey, idx)} aria-label={`Remover ${ex} de ${diasNomes[diaKey] || diaKey}`} className="text-red-400 text-xs hover:text-red-300 min-h-[44px] min-w-[44px] cursor-pointer shrink-0 flex items-center justify-center">
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <button
                  onClick={() => setDiaSelecionado(diaKey)}
                  aria-label={`Adicionar exercício em ${diasNomes[diaKey] || diaKey}`}
                  className="text-xs text-brand font-bold mt-1 min-h-[44px] px-1 inline-flex items-center hover:underline cursor-pointer"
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
              { id: 'ceia', label: 'Ceia', icon: 'fa-moon' },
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
        title={`Adicionar em ${diaSelecionado ? diasNomes[diaSelecionado] : ''}`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.keys(categorias).map((catKey) => {
              const cat = categorias[catKey]
              return (
                <button
                  key={catKey}
                  onClick={() => setCategoriaSel(catKey)}
                  className={`text-xs px-3 min-h-[44px] rounded-lg border flex items-center gap-1.5 cursor-pointer ${
                    categoriaSel === catKey ? 'bg-brand/10 border-brand text-brand' : 'bg-gray-900 border-gray-800 text-gray-400'
                  }`}
                >
                  <i className={`fa-solid ${cat.icon} ${cat.color}`}></i> {cat.label}
                </button>
              )
            })}
          </div>

          <div className="space-y-1 max-h-60 overflow-y-auto">
            {(bancoExercicios[categoriaSel] || []).map((ex) => (
              <div
                key={ex}
                className="w-full text-xs bg-gray-900 border border-gray-800 rounded-lg flex items-center text-gray-200"
              >
                <button
                  onClick={() => {
                    adicionarExercicio(ex)
                    setDiaSelecionado(null)
                  }}
                  className="flex-1 text-left p-3 min-h-[44px] flex items-center justify-between hover:bg-gray-800 rounded-lg cursor-pointer"
                >
                  <span>{ex}</span>
                  <i className="fa-solid fa-plus text-brand"></i>
                </button>
                {buscarVideoExercicio(ex) && (
                  <button
                    onClick={() => setVideoExercicio(buscarVideoExercicio(ex))}
                    title="Ver como executar"
                    aria-label={`Ver como executar ${ex}`}
                    className="text-brand hover:text-white min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <i className="fa-solid fa-circle-play text-base"></i>
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-gray-800 pt-3 flex gap-2">
            <input
              type="text"
              placeholder="Exercício personalizado..."
              value={exercicioCustom}
              onChange={(e) => setExercicioCustom(e.target.value)}
              className="flex-1 min-h-[44px] bg-gray-900 border border-gray-800 text-xs text-white p-2 rounded-lg focus:outline-none focus:border-brand"
            />
            <button
              onClick={handleAdicionarCustomizado}
              className="bg-brand text-black font-bold text-xs px-3 min-h-[44px] rounded-lg cursor-pointer hover:opacity-90"
            >
              Adicionar
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!exercicioRecorde}
        onClose={fecharModalRecorde}
        title={`Registrar carga — ${exercicioRecorde?.nome || ''}`}
      >
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            Informe a carga que você usou neste exercício. Se superar seu recorde, ele é atualizado automaticamente.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-xs font-bold text-brand block">Carga (kg)</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.5"
                placeholder="Ex.: 40"
                value={cargaInput}
                onChange={(e) => setCargaInput(e.target.value)}
                className="w-full min-h-[44px] bg-gray-900 border border-gray-800 text-xs text-white p-2 rounded-lg focus:outline-none focus:border-brand"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-brand block">Séries</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                placeholder="Ex.: 3"
                value={seriesInput}
                onChange={(e) => setSeriesInput(e.target.value)}
                className="w-full min-h-[44px] bg-gray-900 border border-gray-800 text-xs text-white p-2 rounded-lg focus:outline-none focus:border-brand"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-brand block">Repetições</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                placeholder="Ex.: 10"
                value={repeticoesInput}
                onChange={(e) => setRepeticoesInput(e.target.value)}
                className="w-full min-h-[44px] bg-gray-900 border border-gray-800 text-xs text-white p-2 rounded-lg focus:outline-none focus:border-brand"
              />
            </label>
          </div>
          <button
            onClick={salvarCarga}
            disabled={salvandoCarga}
            className="w-full bg-brand text-black font-bold text-xs px-3 min-h-[44px] rounded-lg cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            {salvandoCarga ? 'Salvando...' : 'Salvar carga'}
          </button>
        </div>
      </Modal>

      <Modal
        open={!!videoExercicio}
        onClose={() => setVideoExercicio(null)}
        title={videoExercicio?.nome || 'Como executar'}
      >
        {videoExercicio && (
          <div className="space-y-3">
            <video
              key={videoExercicio.video}
              src={videoExercicio.video}
              autoPlay
              loop
              muted
              playsInline
              className="w-full max-h-[55vh] object-cover rounded-xl border border-gray-800 bg-black"
            />
            <p className="text-xs text-gray-300">
              <span className="font-bold text-brand">Músculo trabalhado:</span> {videoExercicio.musculo}
              <span className="text-gray-500"> (em vermelho na animação)</span>
            </p>
            <ol className="space-y-1.5 text-xs text-gray-200 list-decimal list-inside">
              {videoExercicio.comoFazer.map((passo, i) => (
                <li key={i}>{passo}</li>
              ))}
            </ol>
            <p className="text-xs text-gray-300 bg-brand/10 border border-brand/30 rounded-lg p-2.5">
              <i className="fa-solid fa-lightbulb text-brand mr-1"></i> {videoExercicio.dica}
            </p>
          </div>
        )}
      </Modal>
    </section>
  )
}
