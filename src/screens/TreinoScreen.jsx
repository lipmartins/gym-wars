import React, { Suspense, lazy, useState, useMemo, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Modal from '../components/Modal'
// Garante o caminho correto das constantes (lib/constants ou constants dependendo da tua estrutura)
import { DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES, BANCO_EXERCICIOS, EXERCICIO_CATEGORIAS } from '../lib/constants'
import { registrarCarga, formatarCarga } from '../utils/recordes'
import { buscarVideoExercicio } from '../utils/exerciciosVideos'
import { normalizarPlanoAlimentar, planoAlimentarVazio } from '../utils/planoAlimentar'
import { normalizarChaveDia, normalizarTreinoSemanal } from '../utils/treinoSemanal'
import { CirclePlay, CloudUpload, Coffee, Cookie, Drumstick, Dumbbell, Lightbulb, Moon, Pencil, Plus, Soup, Target, Trash2, Trophy, Utensils } from 'lucide-react'
import Icone from '../components/Icone'

// Evolução virou aba dentro do Treino (17 dez 2026, pedido de Filipe:
// Loja no menu inferior, Evolução aqui). Carrega sob demanda para não
// pesar a abertura da aba Treino.
const EvolucaoScreen = lazy(() => import('./EvolucaoScreen'))

export default function TreinoScreen({ onNavigate, context }) {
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

  // Aba inicial vem da rota (/treino?aba=evolucao, link antigo
  // /evolucao redirecionado); sem contexto, abre no Treino.
  const [abaAtiva, setAbaAtiva] = useState(
    ['treino', 'dieta', 'evolucao'].includes(context?.abaTreino)
      ? context.abaTreino
      : 'treino'
  )
  // Link direto com a tela já montada (ex.: "Minha Evolução" no Perfil
  // ou botão em Metas): quando a rota pede outra aba, troca junto —
  // ajuste durante a renderização, sem efeito (padrão do React para
  // estado derivado de prop que muda).
  const [abaDaRota, setAbaDaRota] = useState(context?.abaTreino)
  if (context?.abaTreino !== abaDaRota) {
    setAbaDaRota(context?.abaTreino)
    if (['treino', 'dieta', 'evolucao'].includes(context?.abaTreino)) {
      setAbaAtiva(context.abaTreino)
    }
  }
  const [diaSelecionado, setDiaSelecionado] = useState(null)
  const [categoriaSel, setCategoriaSel] = useState('cardio')
  const [exercicioCustom, setExercicioCustom] = useState('')
  // Editor de refeição em modal (substitui o window.prompt, que em
  // PWA/automação é dispensado sem aparecer — clicar não fazia nada).
  const [refeicaoEditando, setRefeicaoEditando] = useState(null) // { campo, rotulo }
  const [refeicaoTexto, setRefeicaoTexto] = useState('')
  const [salvandoRefeicao, setSalvandoRefeicao] = useState(false)
  // Exclusão de refeição (18 dez 2026, pedido de Filipe: botão Excluir
  // ao lado do Editar na aba Alimentação). refeicaoExcluindo guarda a
  // refeição aguardando confirmação; refeicoesExcluidasLocais guarda
  // { campo: valorAnterior } para a tela responder na hora enquanto
  // grava — se a gravação falhar, a entrada sai e o item volta.
  const [refeicaoExcluindo, setRefeicaoExcluindo] = useState(null) // { campo, rotulo }
  const [excluindoRefeicao, setExcluindoRefeicao] = useState(false)
  const [refeicoesExcluidasLocais, setRefeicoesExcluidasLocais] = useState({})

  // Recordes pessoais: exercício selecionado para registrar a carga
  const [exercicioRecorde, setExercicioRecorde] = useState(null)
  const [cargaInput, setCargaInput] = useState('')
  const [seriesInput, setSeriesInput] = useState('')
  const [repeticoesInput, setRepeticoesInput] = useState('')
  const [salvandoCarga, setSalvandoCarga] = useState(false)

  // Animação do exercício (biblioteca de vídeos): entrada aberta no modal
  const [videoExercicio, setVideoExercicio] = useState(null)

  // Plano semanal normalizado (utils/treinoSemanal, compartilhado com
  // a Home para as duas telas lerem o plano do mesmo jeito).
  const treinoMensal = useMemo(() => normalizarTreinoSemanal(usuarioDados), [usuarioDados])

  const planoAlimentar = useMemo(() => {
    // Normaliza na exibição: planos JÁ SALVOS com as chaves antigas da IA
    // (refeicao1..refeicao5) passam a aparecer sem precisar pedir o plano
    // de novo. O documento no Firestore não é alterado aqui.
    const normalizado = normalizarPlanoAlimentar(usuarioDados?.planoAlimentar)
    return { ...planoAlimentarVazio(), ...(normalizado || {}) }
  }, [usuarioDados?.planoAlimentar])

  // Plano como aparece na tela: refeição recém-excluída some na hora,
  // antes de o servidor confirmar. A entrada local só esconde o campo
  // enquanto o servidor ainda mostra o valor antigo — quando o
  // snapshot chega com o campo vazio (exclusão confirmada) ou com um
  // texto novo (plano refeito), a entrada deixa de valer sozinha.
  const planoAlimentarExibido = useMemo(() => {
    const exibido = { ...planoAlimentar }
    for (const [campo, valorAnterior] of Object.entries(refeicoesExcluidasLocais)) {
      if (planoAlimentar[campo] === valorAnterior) exibido[campo] = ''
    }
    return exibido
  }, [planoAlimentar, refeicoesExcluidasLocais])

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

  const ROTULOS_REFEICAO = {
    cafeDaManha: 'Café da Manhã',
    almoco: 'Almoço',
    lanche: 'Lanche da Tarde',
    jantar: 'Jantar',
    ceia: 'Ceia',
    dicaEspecial: 'Dica do Mestre',
  }

  const editarRefeicao = (campo, valorAtual) => {
    setRefeicaoTexto(valorAtual || '')
    setRefeicaoEditando({ campo, rotulo: ROTULOS_REFEICAO[campo] || campo })
  }

  const salvarRefeicao = async () => {
    if (!refeicaoEditando || !atualizarUsuario || salvandoRefeicao) return
    setSalvandoRefeicao(true)
    const novaDieta = {
      ...planoAlimentarExibido,
      [refeicaoEditando.campo]: refeicaoTexto,
    }
    const resultado = await atualizarUsuario({ planoAlimentar: novaDieta })
    setSalvandoRefeicao(false)
    if (resultado?.sucesso) {
      notify('Alimentação atualizada!', 'success')
      setRefeicaoEditando(null)
    } else {
      notify('Não foi possível salvar a alimentação. Tente novamente.', 'error')
    }
  }

  // Exclui o conteúdo de uma refeição: grava o plano inteiro com o
  // campo vazio (mesmo caminho do Editar, que as regras já permitem
  // para o dono). Some da tela na hora; se a gravação falhar, o item
  // volta e aparece aviso — nunca exclusão falsa.
  const confirmarExclusaoRefeicao = async () => {
    if (!refeicaoExcluindo || !atualizarUsuario || excluindoRefeicao) return
    const { campo, rotulo } = refeicaoExcluindo
    const valorAnterior = planoAlimentarExibido[campo] || ''
    setExcluindoRefeicao(true)
    setRefeicoesExcluidasLocais((atual) => ({ ...atual, [campo]: valorAnterior }))
    const novaDieta = { ...planoAlimentarExibido, [campo]: '' }
    const resultado = await atualizarUsuario({ planoAlimentar: novaDieta })
    setExcluindoRefeicao(false)
    if (resultado?.sucesso) {
      notify(`Conteúdo de ${rotulo} excluído`, 'info')
      setRefeicaoExcluindo(null)
    } else {
      setRefeicoesExcluidasLocais((atual) => {
        const copia = { ...atual }
        delete copia[campo]
        return copia
      })
      notify('Não foi possível excluir. Tente novamente.', 'error')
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

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar seu treino...</p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-4 pb-10">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Plano de Treino</h2>
        <span className="text-xs text-gray-400 flex items-center gap-1">
          <CloudUpload className="icone text-brand" aria-hidden="true" /> Salvo automático
        </span>
      </div>

      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => setAbaAtiva('treino')}
          className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'treino' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Dumbbell className="icone mr-2" aria-hidden="true" /> Treino
        </button>
        <button
          onClick={() => setAbaAtiva('dieta')}
          className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'dieta' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Utensils className="icone mr-2" aria-hidden="true" /> Alimentação
        </button>
        <button
          onClick={() => setAbaAtiva('evolucao')}
          className={`flex-1 min-h-[44px] py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            abaAtiva === 'evolucao' ? 'bg-brand text-black shadow-md' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Target className="icone mr-2" aria-hidden="true" /> Evolução
        </button>
      </div>

      {abaAtiva === 'treino' && (
        <div className="space-y-4">
          <button
            onClick={() => onNavigate && onNavigate('recordes')}
            className="w-full bg-cardBg p-3 rounded-xl border border-gray-800 text-xs font-bold text-brand flex items-center justify-center gap-2 hover:border-brand/60 transition-colors cursor-pointer"
          >
            <Trophy className="icone" aria-hidden="true" /> Meus Recordes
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
                        <span className="text-gray-200 font-medium flex-1 min-w-0 break-words pr-2">{ex}</span>
                        {/* Animação de como executar (só quando há vídeo na biblioteca). */}
                        {buscarVideoExercicio(ex) && (
                          <button
                            onClick={() => setVideoExercicio(buscarVideoExercicio(ex))}
                            title="Ver como executar"
                            aria-label={`Ver como executar ${ex}`}
                            className="text-brand text-xs hover:text-white min-h-[44px] min-w-[44px] px-2 cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          >
                            <CirclePlay className="icone text-base" aria-hidden="true" />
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
                            <Trophy className="icone" aria-hidden="true" />
                            <span className="hidden sm:inline">Registrar carga</span>
                          </button>
                        )}
                        <button onClick={() => removerExercicio(diaKey, idx)} aria-label={`Remover ${ex} de ${diasNomes[diaKey] || diaKey}`} className="text-red-400 text-xs hover:text-red-300 min-h-[44px] min-w-[44px] cursor-pointer shrink-0 flex items-center justify-center">
                          <Trash2 className="icone" aria-hidden="true" />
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
              { id: 'cafeDaManha', label: 'Café da Manhã', icon: Coffee },
              { id: 'almoco', label: 'Almoço', icon: Drumstick },
              { id: 'lanche', label: 'Lanche da Tarde', icon: Cookie },
              { id: 'jantar', label: 'Jantar', icon: Soup },
              { id: 'ceia', label: 'Ceia', icon: Moon },
            ].map(({ id, label, icon: IconeRefeicao }) => (
              <div
                key={id}
                onClick={() => editarRefeicao(id, planoAlimentarExibido[id])}
                className="bg-gray-900/60 p-3 rounded-lg border border-gray-800 space-y-1 cursor-pointer hover:border-brand/40 transition-all"
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-brand block">
                    <IconeRefeicao className="icone mr-1" aria-hidden="true" /> {label}
                  </span>
                  <span className="flex items-center shrink-0 -my-2 -mr-2">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); editarRefeicao(id, planoAlimentarExibido[id]) }}
                      aria-label={`Editar ${label}`}
                      className="text-gray-400 hover:text-white min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center"
                    >
                      <Pencil className="icone" aria-hidden="true" />
                    </button>
                    {planoAlimentarExibido[id] && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setRefeicaoExcluindo({ campo: id, rotulo: label }) }}
                        aria-label={`Excluir ${label}`}
                        className="text-red-400 hover:text-red-300 min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center"
                      >
                        <Trash2 className="icone" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </div>
                <p className="text-xs text-gray-200">{planoAlimentarExibido[id] || 'Toque para adicionar...'}</p>
              </div>
            ))}

            <div
              onClick={() => editarRefeicao('dicaEspecial', planoAlimentarExibido.dicaEspecial)}
              className="bg-brand/10 p-3 rounded-lg border border-brand/30 space-y-1 cursor-pointer hover:border-brand transition-all"
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-brand block">
                  <Lightbulb className="icone mr-1" aria-hidden="true" /> Dica do Mestre
                </span>
                <span className="flex items-center shrink-0 -my-2 -mr-2">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); editarRefeicao('dicaEspecial', planoAlimentarExibido.dicaEspecial) }}
                    aria-label="Editar Dica do Mestre"
                    className="text-brand/60 hover:text-brand min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center"
                  >
                    <Pencil className="icone" aria-hidden="true" />
                  </button>
                  {planoAlimentarExibido.dicaEspecial && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setRefeicaoExcluindo({ campo: 'dicaEspecial', rotulo: 'Dica do Mestre' }) }}
                      aria-label="Excluir Dica do Mestre"
                      className="text-red-400 hover:text-red-300 min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="icone" aria-hidden="true" />
                    </button>
                  )}
                </span>
              </div>
              <p className="text-xs text-gray-300 italic">"{planoAlimentarExibido.dicaEspecial || 'Toque para adicionar...'}"</p>
            </div>
          </div>
        </div>
      )}

      {abaAtiva === 'evolucao' && (
        <Suspense
          fallback={
            <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
              <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar sua evolução...</p>
            </div>
          }
        >
          <EvolucaoScreen onNavigate={onNavigate} embutida />
        </Suspense>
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
                  <Icone nome={cat.icon} className={cat.color} /> {cat.label}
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
                  <Plus className="icone text-brand" aria-hidden="true" />
                </button>
                {buscarVideoExercicio(ex) && (
                  <button
                    onClick={() => setVideoExercicio(buscarVideoExercicio(ex))}
                    title="Ver como executar"
                    aria-label={`Ver como executar ${ex}`}
                    className="text-brand hover:text-white min-h-[44px] min-w-[44px] cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <CirclePlay className="icone text-base" aria-hidden="true" />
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
              <Lightbulb className="icone text-brand mr-1" aria-hidden="true" /> {videoExercicio.dica}
            </p>
          </div>
        )}
      </Modal>
    
      <Modal
        open={!!refeicaoEditando}
        onClose={() => !salvandoRefeicao && setRefeicaoEditando(null)}
        title={refeicaoEditando ? `Editar ${refeicaoEditando.rotulo}` : 'Editar refeição'}
      >
        <div className="space-y-3">
          <textarea
            autoFocus
            rows={4}
            value={refeicaoTexto}
            onChange={(e) => setRefeicaoTexto(e.target.value)}
            placeholder="Ex.: 2 ovos mexidos, 1 fatia de pão integral e café sem açúcar"
            className="w-full bg-gray-900 border border-gray-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-brand resize-y"
          />
          <button
            onClick={salvarRefeicao}
            disabled={salvandoRefeicao}
            className="w-full bg-brand text-black font-bold p-3 rounded-xl text-sm hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer"
          >
            {salvandoRefeicao ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </Modal>

      <Modal
        open={!!refeicaoExcluindo}
        onClose={() => !excluindoRefeicao && setRefeicaoExcluindo(null)}
        title={refeicaoExcluindo ? `Excluir ${refeicaoExcluindo.rotulo}?` : 'Excluir refeição?'}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-300">
            O conteúdo de {refeicaoExcluindo?.rotulo} será apagado do seu plano alimentar. Você pode adicionar de novo quando quiser.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setRefeicaoExcluindo(null)}
              disabled={excluindoRefeicao}
              className="flex-1 bg-gray-800 text-white font-bold p-3 rounded-xl text-sm hover:bg-gray-700 disabled:opacity-50 transition-all cursor-pointer min-h-[44px]"
            >
              Cancelar
            </button>
            <button
              onClick={confirmarExclusaoRefeicao}
              disabled={excluindoRefeicao}
              className="flex-1 bg-red-500 text-white font-bold p-3 rounded-xl text-sm hover:bg-red-400 disabled:opacity-50 transition-all cursor-pointer min-h-[44px]"
            >
              {excluindoRefeicao ? 'Excluindo...' : 'Excluir'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
