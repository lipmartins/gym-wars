import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  Trash2,
  Plus,
  Calendar,
  Loader2,
  Sparkles,
  Image as ImageIcon,
  Scale,
  X,
  Check,
  ArrowLeft,
  Lock,
  GitCompareArrows,
  ChartLine,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { todayISO } from '../lib/constants'
import {
  ANGULOS_EVOLUCAO,
  formatarDataEvolucao,
  ouvirRegistrosEvolucao,
  salvarRegistroEvolucao,
  excluirRegistroEvolucao,
  migrarEvolucaoLegada,
  posesDoRegistro,
} from '../utils/evolucao'
import { mesclarHistoricoPeso, resumirPeso, formatarPeso, formatarVariacaoPeso } from '../utils/peso'
import GraficoPeso from '../components/GraficoPeso'
import EstadoVazio from '../components/EstadoVazio'

export default function EvolucaoScreen({ onNavigate, embutida = false }) {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()

  const hojeStr = todayISO()

  // Formulário de novo registro
  const [dataRegistro, setDataRegistro] = useState(hojeStr)
  const [peso, setPeso] = useState('')
  const [files, setFiles] = useState({ frente: null, lado: null, costas: null })
  const [previews, setPreviews] = useState({ frente: '', lado: '', costas: '' })
  const [tipoAtual, setTipoAtual] = useState(null)
  // Pose escolhida para a próxima foto (Frente/Costas/Lado).
  const [poseSelecionada, setPoseSelecionada] = useState('frente')
  // Filtro do histórico por pose ('todas' ou id do ângulo).
  const [filtroPose, setFiltroPose] = useState('todas')
  const [busySalvar, setBusySalvar] = useState(false)
  const fileRef = useRef(null)

  // Histórico (subcoleção privada do usuário logado)
  const [registros, setRegistros] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [expandidoId, setExpandidoId] = useState(null)
  const [excluindoId, setExcluindoId] = useState(null)
  // O histórico inteiro não é renderizado de uma vez: 20 por vez, com
  // "carregar mais". (O limite na query exigiria mudar
  // ouvirRegistrosEvolucao em utils/evolucao.js, fora do escopo aqui.)
  const LIMITE_PAGINA = 20
  const [qtdVisivel, setQtdVisivel] = useState(LIMITE_PAGINA)
  const registrosFiltrados = useMemo(
    () => (filtroPose === 'todas' ? registros : registros.filter((r) => posesDoRegistro(r).includes(filtroPose))),
    [registros, filtroPose]
  )
  const registrosVisiveis = useMemo(() => registrosFiltrados.slice(0, qtdVisivel), [registrosFiltrados, qtdVisivel])

  // Comparação entre 2 registros
  const [modoComparar, setModoComparar] = useState(false)
  const [selecionados, setSelecionados] = useState([])

  // Migração do legado roda no máximo uma vez por abertura da tela.
  const migracaoTentada = useRef(false)

  // Escuta os registros da subcoleção privada do usuário logado.
  useEffect(() => {
    if (!user?.uid) return undefined
    const unsubscribe = ouvirRegistrosEvolucao(
      user.uid,
      (lista) => {
        setRegistros(lista)
        setCarregando(false)
      },
      () => setCarregando(false)
    )
    return unsubscribe
  }, [user?.uid])

  // Migração idempotente do array legado `evolucaoCorporal`.
  useEffect(() => {
    if (!user?.uid || migracaoTentada.current) return
    migracaoTentada.current = true
    migrarEvolucaoLegada(user.uid)
      .then((qtd) => {
        if (qtd > 0) {
          toast.showToast(`${qtd} registro(s) antigo(s) de evolução importado(s) para a nova área privada.`, 'success')
        }
      })
      .catch((err) => console.error('Erro na migração da evolução legada:', err))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roda uma única vez por abertura, quando o uid fica disponível
  }, [user?.uid])

  // Histórico de peso para o gráfico: mescla o `historicoPeso` da meta
  // semanal com o peso informado nos registros de evolução desta tela.
  // (Antes do early return abaixo: Hooks não podem ser condicionais.)
  const pontosPeso = useMemo(
    () => mesclarHistoricoPeso(usuarioDados?.historicoPeso, registros),
    [usuarioDados?.historicoPeso, registros]
  )
  const resumoPeso = useMemo(() => resumirPeso(pontosPeso), [pontosPeso])

  // A cor da variação depende do objetivo: perder peso é bom para quem
  // quer emagrecer, ganhar peso é bom para quem quer massa muscular.
  const objetivo = usuarioDados?.objetivo || ''
  const variacaoBoa =
    !resumoPeso || resumoPeso.variacao === 0
      ? null
      : objetivo.includes('Emagrecer')
        ? resumoPeso.variacao < 0
        : objetivo.includes('Ganhar Massa')
          ? resumoPeso.variacao > 0
          : null
  const corVariacao =
    variacaoBoa === null ? 'text-gray-300' : variacaoBoa ? 'text-brand' : 'text-red-400'
  const IconeVariacao =
    !resumoPeso || resumoPeso.variacao === 0 ? Minus : resumoPeso.variacao < 0 ? TrendingDown : TrendingUp

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar sua evolução...</p>
        </div>
      </section>
    )
  }

  const temFoto = ANGULOS_EVOLUCAO.some((a) => files[a.id])
  const registrosComparacao = selecionados
    .map((id) => registros.find((r) => r.id === id))
    .filter(Boolean)

  // Seletor de arquivos (um input oculto compartilhado, como em MetasScreen)
  function abrirSeletor(tipo) {
    setPoseSelecionada(tipo)
    setTipoAtual(tipo)
    fileRef.current?.click()
  }

  function processarArquivo(e) {
    const file = e.target.files?.[0]
    if (!file || !tipoAtual) return
    const objectUrl = URL.createObjectURL(file)
    setFiles((prev) => ({ ...prev, [tipoAtual]: file }))
    setPreviews((prev) => {
      if (prev[tipoAtual]) URL.revokeObjectURL(prev[tipoAtual])
      return { ...prev, [tipoAtual]: objectUrl }
    })
    // Avança para a próxima pose ainda sem foto (fluxo frente →
    // costas → lado sem precisar escolher de novo).
    const proxima = ANGULOS_EVOLUCAO.find((a) => a.id !== tipoAtual && !files[a.id])
    if (proxima) setPoseSelecionada(proxima.id)
    setTipoAtual(null)
    e.target.value = ''
  }

  function removerFoto(tipo) {
    setFiles((prev) => ({ ...prev, [tipo]: null }))
    setPreviews((prev) => {
      if (prev[tipo]) URL.revokeObjectURL(prev[tipo])
      return { ...prev, [tipo]: '' }
    })
  }

  function limparFormulario() {
    Object.values(previews).forEach((url) => {
      if (url) URL.revokeObjectURL(url)
    })
    setFiles({ frente: null, lado: null, costas: null })
    setPreviews({ frente: '', lado: '', costas: '' })
    setDataRegistro(hojeStr)
    setPeso('')
  }

  async function salvarRegistro() {
    if (!user?.uid) return
    const pesoNumPrevio = peso === '' ? null : parseFloat(String(peso).replace(',', '.'))
    if (!temFoto && !(Number.isFinite(pesoNumPrevio) && pesoNumPrevio > 0)) {
      toast.showToast('Informe o peso ou adicione pelo menos uma foto para salvar o registro!', 'info')
      return
    }
    if (!dataRegistro) {
      toast.showToast('Escolha a data do registro.', 'info')
      return
    }

    setBusySalvar(true)
    try {
      const pesoNum = peso === '' ? null : parseFloat(String(peso).replace(',', '.'))
      await salvarRegistroEvolucao(user.uid, {
        data: dataRegistro,
        peso: Number.isFinite(pesoNum) && pesoNum > 0 ? pesoNum : null,
        files,
      })
      toast.showToast('Registro de evolução salvo com sucesso!', 'success')
      limparFormulario()
    } catch (err) {
      console.error('Erro ao salvar registro de evolução:', err)
      toast.showToast('Erro ao salvar registro de evolução.', 'error')
    } finally {
      setBusySalvar(false)
    }
  }

  async function excluirRegistro(registro) {
    if (!user?.uid) return
    if (!window.confirm(`Excluir o registro de ${formatarDataEvolucao(registro.data)}? As fotos serão apagadas.`)) return

    setExcluindoId(registro.id)
    try {
      await excluirRegistroEvolucao(user.uid, registro)
      setSelecionados((prev) => prev.filter((id) => id !== registro.id))
      if (expandidoId === registro.id) setExpandidoId(null)
      toast.showToast('Registro removido com sucesso.', 'info')
    } catch (err) {
      console.error('Erro ao excluir registro de evolução:', err)
      toast.showToast('Erro ao excluir registro.', 'error')
    } finally {
      setExcluindoId(null)
    }
  }

  function alternarSelecaoComparacao(id) {
    setSelecionados((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) {
        toast.showToast('Escolha no máximo 2 registros para comparar.', 'info')
        return prev
      }
      return [...prev, id]
    })
  }

  function sairModoComparar() {
    setModoComparar(false)
    setSelecionados([])
  }

  return (
    <section className="space-y-4 pb-10 fade-in">
      {/* Voltar (some quando embutida na aba Evolução do Treino) */}
      {!embutida && (
        <button
          onClick={() => onNavigate && onNavigate('perfil')}
          className="text-xs text-gray-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar para o perfil
        </button>
      )}

      {/* Cabeçalho + aviso de privacidade */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-2 relative overflow-hidden">
        <div className="absolute -right-6 -top-6 w-24 h-24 bg-brand/10 rounded-full blur-2xl" />
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-brand" /> Minha Evolução
        </h2>
        <p className="text-xs text-gray-400 leading-relaxed">
          Acompanhe sua transformação com fotos de frente, costas e lado, e compare registros de datas diferentes.
        </p>
        <p className="text-xs text-brand font-semibold flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" /> 🔒 Privado: só você vê estas fotos.
        </p>
      </div>

      {/* NOVO REGISTRO */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-4">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <span className="text-xs font-bold text-brand uppercase tracking-wider">Novo Registro</span>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-darkBg/60 px-3 py-1.5 rounded-lg border border-gray-800">
              <Scale className="w-4 h-4 text-brand" />
              <input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={peso}
                onChange={(e) => setPeso(e.target.value)}
                placeholder="Peso (kg)"
                className="bg-transparent text-xs text-white font-medium outline-none w-20 placeholder:text-gray-500"
              />
            </div>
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
        </div>

        <input
          type="file"
          ref={fileRef}
          accept="image/*"
          className="hidden"
          onChange={processarArquivo}
        />

        {/* Seletor de pose: a pessoa escolhe o modelo da foto
            (frente, costas ou lado) e toca para enviar naquela pose. */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-gray-300">Qual é a pose da foto?</p>
          <div className="flex gap-2">
            {ANGULOS_EVOLUCAO.map((angulo) => (
              <button
                key={angulo.id}
                type="button"
                onClick={() => abrirSeletor(angulo.id)}
                className={`flex-1 px-3 py-2.5 min-h-[40px] rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  poseSelecionada === angulo.id
                    ? 'bg-brand text-black border-brand'
                    : 'bg-darkBg/60 text-gray-300 border-gray-800 hover:border-brand'
                }`}
              >
                {angulo.label}{files[angulo.id] ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500">
            Toque na pose para enviar a foto dela. A marcação fica salva com a foto e aparece no histórico.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {ANGULOS_EVOLUCAO.map((angulo) => (
            <SlotFoto
              key={angulo.id}
              titulo={angulo.label}
              foto={previews[angulo.id]}
              selecionado={poseSelecionada === angulo.id}
              onClicar={() => abrirSeletor(angulo.id)}
              onRemover={() => removerFoto(angulo.id)}
            />
          ))}
        </div>

        <button
          onClick={salvarRegistro}
          disabled={busySalvar || (!temFoto && !(parseFloat(String(peso).replace(',', '.')) > 0))}
          className="w-full bg-brand text-black font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 shadow-lg shadow-brand/10 cursor-pointer"
        >
          {busySalvar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
          {busySalvar ? 'Salvando...' : 'Salvar Registro de Evolução'}
        </button>
      </div>

      {/* EVOLUÇÃO DO PESO — gráfico de linha do peso ao longo do tempo */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-4">
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <ChartLine className="w-4 h-4 text-brand" /> Evolução do Peso
          </h3>
          <p className="text-xs text-gray-400">
            Seu peso ao longo do tempo, com base nos registros semanais e nos registros de evolução.
          </p>
        </div>

        {!resumoPeso ? (
          <div className="bg-darkBg/60 p-6 rounded-xl border border-gray-800 text-center space-y-2">
            <Scale className="w-8 h-8 text-gray-600 mx-auto" />
            <p className="text-sm text-gray-400 font-bold">Ainda não há registros de peso suficientes para o gráfico.</p>
            <p className="text-xs text-gray-500 leading-relaxed">
              Registre seu peso toda semana na meta &ldquo;Registrar o peso da semana&rdquo; (vale 5 XP) ou informe o
              peso ao salvar um registro de evolução acima. Com 2 ou mais registros, o gráfico aparece aqui.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-darkBg/60 rounded-xl border border-gray-800 px-2 py-3 space-y-0.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Peso atual</p>
                <p className="text-base font-bold text-white">{formatarPeso(resumoPeso.atual)} kg</p>
                <p className="text-[10px] text-gray-500">{formatarDataEvolucao(resumoPeso.ultimaData)}</p>
              </div>
              <div className="bg-darkBg/60 rounded-xl border border-gray-800 px-2 py-3 space-y-0.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Peso inicial</p>
                <p className="text-base font-bold text-white">{formatarPeso(resumoPeso.inicial)} kg</p>
                <p className="text-[10px] text-gray-500">{formatarDataEvolucao(resumoPeso.primeiraData)}</p>
              </div>
              <div className="bg-darkBg/60 rounded-xl border border-gray-800 px-2 py-3 space-y-0.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Variação</p>
                <p className={`text-base font-bold flex items-center justify-center gap-1 ${corVariacao}`}>
                  <IconeVariacao className="w-4 h-4" />
                  {formatarVariacaoPeso(resumoPeso.variacao)}
                </p>
                <p className="text-[10px] text-gray-500">{resumoPeso.total} registros</p>
              </div>
            </div>

            <GraficoPeso pontos={pontosPeso} />
          </>
        )}
      </div>

      {/* COMPARAÇÃO */}
      {modoComparar && registrosComparacao.length === 2 && (
        <div className="bg-cardBg p-4 rounded-2xl border border-brand/60 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-brand" /> Comparação
            </h3>
            <button
              onClick={sairModoComparar}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Sair da comparação
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center">
            {registrosComparacao.map((reg) => (
              <div key={reg.id} className="bg-darkBg/60 rounded-xl border border-gray-800 px-2 py-2">
                <p className="text-xs font-bold text-brand">{formatarDataEvolucao(reg.data)}</p>
                <p className="text-[11px] text-gray-400">{reg.peso ? `${reg.peso} kg` : 'Peso não informado'}</p>
              </div>
            ))}
          </div>

          {ANGULOS_EVOLUCAO.filter((a) => filtroPose === 'todas' || a.id === filtroPose).map((angulo) => (
            <div key={angulo.id} className="space-y-1.5">
              <p className="text-[11px] font-bold text-gray-300 uppercase tracking-wider text-center">{angulo.label}</p>
              <div className="grid grid-cols-2 gap-2">
                {registrosComparacao.map((reg) => (
                  <div key={reg.id} className="w-full h-56 rounded-xl bg-darkBg border border-gray-800 overflow-hidden flex items-center justify-center">
                    {reg[angulo.id] ? (
                      <img src={reg[angulo.id]} alt={`${angulo.label} — ${formatarDataEvolucao(reg.data)}`} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] text-gray-600">Sem foto</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* HISTÓRICO */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-brand" /> Histórico ({registrosFiltrados.length})
          </h3>
          {registros.length >= 2 && (
            <button
              onClick={() => (modoComparar ? sairModoComparar() : setModoComparar(true))}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                modoComparar ? 'bg-gray-800 text-gray-300' : 'bg-brand text-black hover:opacity-90'
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              {modoComparar ? 'Cancelar' : 'Comparar'}
            </button>
          )}
        </div>

        {modoComparar && (
          <p className="text-xs text-gray-400">
            Toque em 2 registros para compará-los lado a lado ({selecionados.length}/2 selecionados).
          </p>
        )}

        {/* Filtro por pose: ver só frente, só costas ou só lado. */}
        <div className="flex gap-2 flex-wrap">
          {[{ id: 'todas', label: 'Todas as poses' }, ...ANGULOS_EVOLUCAO].map((opcao) => (
            <button
              key={opcao.id}
              type="button"
              onClick={() => { setFiltroPose(opcao.id); setQtdVisivel(LIMITE_PAGINA) }}
              className={`px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                filtroPose === opcao.id
                  ? 'bg-brand text-black border-brand'
                  : 'bg-cardBg text-gray-300 border-gray-800 hover:border-brand'
              }`}
            >
              {opcao.label}
            </button>
          ))}
        </div>

        {carregando ? (
          <div className="bg-cardBg p-6 rounded-2xl border border-gray-800 text-center text-gray-500 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Carregando seus registros...
          </div>
        ) : registrosFiltrados.length === 0 ? (
          <EstadoVazio
            icone="chart-line"
            titulo={registros.length === 0 ? 'Nenhum registro de evolução ainda.' : 'Nenhuma foto nesta pose ainda.'}
            texto={registros.length === 0
              ? 'Tire ou envie sua primeira sequência de fotos acima. Os registros aparecem aqui, com data e peso, para você comparar sua evolução ao longo do tempo.'
              : 'Envie uma foto marcando esta pose no novo registro acima, ou veja todas as poses.'}
          />
        ) : (
          <div className="space-y-4">
            {registrosVisiveis.map((reg) => {
              const expandido = expandidoId === reg.id
              const selecionado = selecionados.includes(reg.id)
              return (
                <div
                  key={reg.id}
                  className={`bg-cardBg p-4 rounded-2xl border space-y-3 transition-all ${
                    selecionado ? 'border-brand' : 'border-gray-800'
                  }`}
                >
                  <div className="flex justify-between items-center border-b border-gray-800/80 pb-2">
                    <button
                      onClick={() => (modoComparar ? alternarSelecaoComparacao(reg.id) : setExpandidoId(expandido ? null : reg.id))}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      {modoComparar && (
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            selecionado ? 'bg-brand border-brand text-black' : 'border-gray-600 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <span className="text-xs font-bold text-brand flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" /> {formatarDataEvolucao(reg.data)}
                      </span>
                      {reg.peso ? (
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <Scale className="w-3.5 h-3.5" /> {reg.peso} kg
                        </span>
                      ) : null}
                    </button>
                    <button
                      onClick={() => excluirRegistro(reg)}
                      disabled={excluindoId === reg.id}
                      className="text-red-400 hover:text-red-300 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                      title="Excluir registro"
                    >
                      {excluindoId === reg.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className={filtroPose === 'todas' ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-1 gap-2'}>
                    {ANGULOS_EVOLUCAO.filter((a) => filtroPose === 'todas' || a.id === filtroPose).map((angulo) => (
                      <MiniFoto
                        key={angulo.id}
                        label={angulo.label}
                        src={reg[angulo.id]}
                        grande={expandido || filtroPose !== 'todas'}
                      />
                    ))}
                  </div>
                  {!modoComparar && (
                    <p className="text-[11px] text-gray-500 text-center">
                      {expandido ? 'Toque na data para recolher.' : 'Toque na data para ver as fotos em tamanho maior.'}
                    </p>
                  )}
                </div>
              )
            })}
            {registrosFiltrados.length > qtdVisivel && (
              <button
                onClick={() => setQtdVisivel((q) => q + LIMITE_PAGINA)}
                className="w-full bg-gray-900/60 border border-gray-800 rounded-xl p-3 text-sm font-bold text-gray-200 hover:border-brand transition-colors cursor-pointer"
              >
                Carregar mais ({registrosFiltrados.length - qtdVisivel} restantes)
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function SlotFoto({ titulo, foto, selecionado, onClicar, onRemover }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        onClick={onClicar}
        className={`w-full h-32 rounded-xl border border-dashed flex flex-col items-center justify-center relative overflow-hidden cursor-pointer transition-all ${
          foto ? 'border-brand bg-brand/5' : selecionado ? 'border-brand border-solid bg-brand/5' : 'border-gray-700 bg-darkBg/50 hover:border-brand/50'
        }`}
      >
        {foto ? (
          <>
            <img src={foto} alt={titulo} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRemover()
              }}
              className="absolute top-1 right-1 bg-black/70 text-red-400 h-11 w-11 flex items-center justify-center rounded-full hover:bg-black cursor-pointer"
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

function MiniFoto({ label, src, grande }) {
  return (
    <div className="space-y-1 text-center">
      <div
        className={`relative w-full rounded-xl bg-darkBg border border-gray-800 overflow-hidden flex items-center justify-center transition-all ${
          grande ? 'h-56' : 'h-28'
        }`}
      >
        {src ? (
          <>
            <img src={src} alt={label} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            <span className="absolute bottom-1 left-1 text-[10px] font-bold text-white bg-black/70 rounded-full px-2 py-0.5">
              {label}
            </span>
          </>
        ) : (
          <span className="text-[10px] text-gray-600">Sem foto</span>
        )}
      </div>
      <span className="text-[10px] text-gray-400 font-medium">{label}</span>
    </div>
  )
}
