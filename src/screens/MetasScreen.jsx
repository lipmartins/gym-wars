import React, { useEffect, useRef, useState } from 'react'
import { Target, Camera, Trash2, Plus, Calendar, Loader2, Sparkles, Image as ImageIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { METAS_DIARIAS } from '../constants'
import { dataLocalKey } from '../utils/rpg'
import { supabase } from '../lib/supabase'

// LISTA DE FALLBACK CASO O ARQUIVO DE CONSTANTES ESTEJA VAZIO OU COM ERRO
const LISTA_METAS_PADRAO = [
  {
    id: 'agua_2l',
    nome: 'Beber 2 litros de água',
    xp: 20,
    icon: 'fa-droplet',
    iconColor: 'text-blue-400',
    atributos: { resistencia: 1 }
  },
  {
    id: 'duas_frutas',
    nome: 'Comer duas frutas',
    xp: 20,
    icon: 'fa-apple-whole',
    iconColor: 'text-red-400',
    atributos: { resistencia: 1 }
  },
  {
    id: 'alongar',
    nome: 'Alongar',
    xp: 10,
    icon: 'fa-child-reaching',
    iconColor: 'text-green-400',
    atributos: { forca: 1 }
  },
  {
    id: 'meditar_5min',
    nome: 'Meditar por 5 min',
    xp: 5,
    icon: 'fa-brain',
    iconColor: 'text-purple-400',
    atributos: { disciplina: 1 }
  },
  {
    id: 'planejar_dia',
    nome: 'Planejar as tarefas diárias',
    xp: 5,
    icon: 'fa-list-check',
    iconColor: 'text-yellow-400',
    atributos: { disciplina: 1 }
  }
]

export default function MetasScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()

  const [subAba, setSubAba] = useState('metas') // 'metas' ou 'corporal'

  // Estados para a Evolução Corporal Privada
  const [dataRegistro, setDataRegistro] = useState(dataLocalKey())
  const [fotoFrente, setFotoFrente] = useState('')
  const [fotoLado, setFotoLado] = useState('')
  const [fotoCostas, setFotoCostas] = useState('')
  const [tipoAtual, setTipoAtual] = useState(null)
  const [busyEvolucao, setBusyEvolucao] = useState(false)
  const fileRef = useRef(null)

  const hojeStr = dataLocalKey()
  const mesAtualStr = hojeStr.substring(0, 7)

  // Gerenciamento seguro das metas concluídas hoje
  const [concluidasLocal, setConcluidasLocal] = useState(() => {
    try {
      const salvo = localStorage.getItem(`metas_concluidas_${hojeStr}`)
      return salvo ? JSON.parse(salvo) : []
    } catch {
      return []
    }
  })

  // Sincroniza com os dados do usuário
  useEffect(() => {
    if (!usuarioDados) return

    const rawMetas = usuarioDados.dataUltimaAtividade === hojeStr ? usuarioDados.metasConcluidasHoje : []
    const dadosBanco = Array.isArray(rawMetas) ? rawMetas : []

    if (dadosBanco.length > 0) {
      setConcluidasLocal(dadosBanco)
      localStorage.setItem(`metas_concluidas_${hojeStr}`, JSON.stringify(dadosBanco))
    } else if (concluidasLocal.length > 0 && usuarioDados.dataUltimaAtividade === hojeStr) {
      atualizarUsuario({ metasConcluidasHoje: concluidasLocal, dataUltimaAtividade: hojeStr })
    }

    if (usuarioDados.mesTemporada !== mesAtualStr) {
      atualizarUsuario({ xpTemporada: 0, mesTemporada: mesAtualStr })
    }
  }, [usuarioDados, hojeStr, mesAtualStr])

  if (!usuarioDados) return null

  // GARANTE QUE AS METAS VÃO APARECER MESMO SE O IMPORT DE CONSTANTS ESTIVER VAZIO
  const rawRegistros = usuarioDados.evolucao_corporal
  const registrosCorporais = Array.isArray(rawRegistros) ? rawRegistros : []
  const metasLista = Array.isArray(METAS_DIARIAS) && METAS_DIARIAS.length > 0 
    ? METAS_DIARIAS 
    : LISTA_METAS_PADRAO

  const cumprirMeta = async (meta) => {
    if (concluidasLocal.includes(meta.id)) return toast('Meta já concluída hoje!', 'info')

    const novasConcluidas = [...concluidasLocal, meta.id]
    setConcluidasLocal(novasConcluidas)
    localStorage.setItem(`metas_concluidas_${hojeStr}`, JSON.stringify(novasConcluidas))

    const novoXpTotal = (usuarioDados.xp || 0) + meta.xp
    const novoXpTemporada = (usuarioDados.xpTemporada || 0) + meta.xp

    const updates = {
      metasConcluidasHoje: novasConcluidas,
      xp: novoXpTotal,
      xpTemporada: novoXpTemporada,
      mesTemporada: usuarioDados.mesTemporada || mesAtualStr,
      dataUltimaAtividade: hojeStr,
    }

    if (meta.atributos?.disciplina) updates.disciplina = (usuarioDados.disciplina || 0) + meta.atributos.disciplina
    if (meta.atributos?.resistencia) updates.resistencia = (usuarioDados.resistencia || 0) + meta.atributos.resistencia
    if (meta.atributos?.forca) updates.forca = (usuarioDados.forca || 0) + meta.atributos.forca

    const historicoDias = { ...(usuarioDados.historicoDias || {}), [hojeStr]: 'metas' }
    updates.historicoDias = historicoDias

    await atualizarUsuario(updates)
    toast(`Meta concluída! +${meta.xp} XP`)
  }

  // Funções da Evolução Corporal
  function abrirSeletor(tipo) {
    setTipoAtual(tipo)
    fileRef.current?.click()
  }

  function processarArquivoEvolucao(e) {
    const file = e.target.files?.[0]
    if (!file || !tipoAtual) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result
      if (tipoAtual === 'frente') setFotoFrente(base64)
      if (tipoAtual === 'lado') setFotoLado(base64)
      if (tipoAtual === 'costas') setFotoCostas(base64)
      setTipoAtual(null)
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  async function salvarRegistroCorporal() {
    if (!usuarioDados.id) return
    if (!fotoFrente && !fotoLado && !fotoCostas) {
      toast('Adicione pelo menos uma foto para salvar o registro!', 'info')
      return
    }

    setBusyEvolucao(true)

    const novoRegistro = {
      id: Date.now().toString(),
      data: dataRegistro,
      frente: fotoFrente,
      lado: fotoLado,
      costas: fotoCostas,
    }

    const atualizado = [novoRegistro, ...registrosCorporais]

    const { error } = await supabase
      .from('profiles')
      .update({ evolucao_corporal: atualizado })
      .eq('id', usuarioDados.id)

    setBusyEvolucao(false)

    if (error) {
      toast('Erro ao salvar evolução corporal.', 'error')
    } else {
      toast('Evolução corporal salva com sucesso!')
      await atualizarUsuario({ evolucao_corporal: atualizado })
      setFotoFrente('')
      setFotoLado('')
      setFotoCostas('')
    }
  }

  async function excluirRegistroCorporal(idRegistro) {
    if (!usuarioDados.id) return
    if (!confirm('Deseja realmente excluir este registro de evolução?')) return

    setBusyEvolucao(true)
    const atualizado = registrosCorporais.filter((r) => r.id !== idRegistro)

    const { error } = await supabase
      .from('profiles')
      .update({ evolucao_corporal: atualizado })
      .eq('id', usuarioDados.id)

    setBusyEvolucao(false)

    if (error) {
      toast('Erro ao excluir registro.', 'error')
    } else {
      await atualizarUsuario({ evolucao_corporal: atualizado })
      toast('Registro removido com sucesso.')
    }
  }

  return (
    <section className="space-y-4 pb-10">
      {/* ABAS DO MENU EVOLUÇÃO (Metas vs Corporal) */}
      <div className="flex bg-cardBg p-1 rounded-2xl border border-gray-800">
        <button
          onClick={() => setSubAba('metas')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subAba === 'metas'
              ? 'bg-brand text-black shadow-lg shadow-brand/20'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Target className="w-4 h-4" /> Metas Diárias
        </button>
        <button
          onClick={() => setSubAba('corporal')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subAba === 'corporal'
              ? 'bg-brand text-black shadow-lg shadow-brand/20'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Camera className="w-4 h-4" /> Evolução Corporal
        </button>
      </div>

      {/* CONTEÚDO DA ABA: METAS DIÁRIAS */}
      {subAba === 'metas' && (
        <div className="space-y-4 animate-fade-in">
          <div>
            <h2 className="text-2xl font-bold text-brand">Metas Diárias</h2>
            <p className="text-xs text-gray-400">Complete suas missões diárias para ganhar XP e Atributos!</p>
          </div>

          <div className="space-y-3">
            {metasLista.map((meta) => {
              const feito = concluidasLocal.includes(meta.id)
              return (
                <div key={meta.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex justify-between items-center">
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <i className={`fa-solid ${meta.icon || 'fa-check'} ${meta.iconColor || 'text-brand'}`}></i> {meta.nome}
                    </p>
                    <p className="text-xs text-brand font-semibold mt-0.5">
                      +{meta.xp} XP
                      {meta.atributos?.forca ? ` | +${meta.atributos.forca} Força` : ''}
                      {meta.atributos?.resistencia ? ` | +${meta.atributos.resistencia} Resistência` : ''}
                      {meta.atributos?.disciplina ? ` | +${meta.atributos.disciplina} Disciplina` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => cumprirMeta(meta)}
                    disabled={feito}
                    className={`font-bold px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                      feito ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-brand text-black hover:opacity-90'
                    }`}
                  >
                    {feito ? '✓ Feito' : 'Concluir'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* CONTEÚDO DA ABA: EVOLUÇÃO CORPORAL (PRIVADA) */}
      {subAba === 'corporal' && (
        <div className="space-y-5 animate-fade-in">
          <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-2 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-brand/10 rounded-full blur-2xl" />
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand" /> Evolução Corporal Privada
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed">
              Acompanhe suas transformações físicas através de fotos de frente, lado e costas. 
              <span className="text-brand font-semibold block mt-1">🔒 Conteúdo 100% confidencial e visível apenas para você.</span>
            </p>
          </div>

          <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-brand uppercase tracking-wider">Novo Registro</span>
              <div className="flex items-center gap-2 bg-darkBg/60 px-3 py-1.5 rounded-lg border border-gray-800">
                <Calendar className="w-4 h-4 text-brand" />
                <input
                  type="date"
                  value={dataRegistro}
                  onChange={(e) => setDataRegistro(e.target.value)}
                  className="bg-transparent text-xs text-white font-medium outline-none cursor-pointer"
                />
              </div>
            </div>

            <input
              type="file"
              ref={fileRef}
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={processarArquivoEvolucao}
            />

            <div className="grid grid-cols-3 gap-2">
              <SlotFoto
                titulo="Frente"
                foto={fotoFrente}
                onClicar={() => abrirSeletor('frente')}
                onRemover={() => setFotoFrente('')}
              />
              <SlotFoto
                titulo="Lado"
                foto={fotoLado}
                onClicar={() => abrirSeletor('lado')}
                onRemover={() => setFotoLado('')}
              />
              <SlotFoto
                titulo="Costas"
                foto={fotoCostas}
                onClicar={() => abrirSeletor('costas')}
                onRemover={() => setFotoCostas('')}
              />
            </div>

            <button
              onClick={salvarRegistroCorporal}
              disabled={busyEvolucao || (!fotoFrente && !fotoLado && !fotoCostas)}
              className="w-full bg-brand text-black font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 shadow-lg shadow-brand/10 cursor-pointer"
            >
              {busyEvolucao ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              {busyEvolucao ? 'Salvando...' : 'Salvar Sequência de Fotos'}
            </button>
          </div>

          {/* HISTÓRICO DE FOTOS */}
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-brand" /> Histórico de Transformações ({registrosCorporais.length})
            </h3>

            {registrosCorporais.length === 0 ? (
              <div className="bg-cardBg p-6 rounded-2xl border border-gray-800 text-center text-gray-500 text-xs">
                Nenhum registro corporal salvo ainda. Tire ou envie sua primeira sequência acima!
              </div>
            ) : (
              <div className="space-y-4">
                {registrosCorporais.map((reg) => (
                  <div key={reg.id} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
                    <div className="flex justify-between items-center border-b border-gray-800/80 pb-2">
                      <span className="text-xs font-bold text-brand flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" /> Data: {reg.data ? reg.data.split('-').reverse().join('/') : ''}
                      </span>
                      <button
                        onClick={() => excluirRegistroCorporal(reg.id)}
                        className="text-red-400 hover:text-red-300 p-1.5 rounded-lg bg-red-500/10 transition-colors cursor-pointer"
                        title="Excluir registro"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <MiniFoto label="Frente" src={reg.frente} />
                      <MiniFoto label="Lado" src={reg.lado} />
                      <MiniFoto label="Costas" src={reg.costas} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function SlotFoto({ titulo, foto, onClicar, onRemover }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        onClick={onClicar}
        className={`w-full h-32 rounded-xl border border-dashed flex flex-col items-center justify-center relative overflow-hidden cursor-pointer transition-all ${
          foto ? 'border-brand bg-brand/5' : 'border-gray-700 bg-darkBg/50 hover:border-brand/50'
        }`}
      >
        {foto ? (
          <>
            <img src={foto} alt={titulo} className="w-full h-full object-cover" />
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRemover()
              }}
              className="absolute top-1 right-1 bg-black/70 text-red-400 p-1 rounded-full hover:bg-black cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </>
        ) : (
          <div className="text-center p-2">
            <Plus className="w-5 h-5 text-gray-400 mx-auto mb-1" />
            <span className="text-[10px] text-gray-400 block font-medium">Adicionar</span>
          </div>
        )}
      </div>
      <span className="text-[11px] font-semibold text-gray-300">{titulo}</span>
    </div>
  )
}

function MiniFoto({ label, src }) {
  return (
    <div className="space-y-1 text-center">
      <div className="w-full h-28 rounded-xl bg-darkBg border border-gray-800 overflow-hidden flex items-center justify-center">
        {src ? (
          <img src={src} alt={label} className="w-full h-full object-cover" />
        ) : (
          <span className="text-[10px] text-gray-600">Sem foto</span>
        )}
      </div>
      <span className="text-[10px] text-gray-400 font-medium">{label}</span>
    </div>
  )
}
