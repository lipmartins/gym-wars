import React, { useState } from 'react'
import { Target, Camera, PersonWalking, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { METAS, todayISO } from '../lib/constants'
import { cumprirMeta, isMetaConcluida } from '../utils/metas'
import Modal from '../components/Modal'
import { semanaId } from '../utils/semana'
import MissaoDiaria from '../components/MissaoDiaria'
import {
  META_PASSOS_ID,
  META_PASSOS_TOTAL,
  obterPassosHoje,
  registrarPassos,
  sincronizarPassosAutomaticos,
} from '../utils/passos'
import Icone from '../components/Icone'

// Fonte de verdade das metas concluídas = Firestore (doc users/{uid}).
// A transação de cumprirMeta não tem compensação de latência: sem
// otimismo, o botão só virava "Feito" depois da ida e volta ao servidor
// + snapshot, o que o usuário percebia como demora. Agora a meta é
// marcada na tela no toque (estado otimista por período) e, se a escrita
// falhar, o otimismo é revertido com toast de erro — nada fica travado
// sem XP como no cache localStorage antigo, e dá para tentar de novo.
export default function MetasScreen({ onNavigate }) {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()

  const [subAba, setSubAba] = useState('metas') // 'metas' ou 'corporal'
  // Metas marcadas otimisticamente: { [metaId]: periodo } — periodo é o
  // dia (diárias) ou a semana (peso), para o otimismo expirar sozinho na
  // virada sem precisar limpar. O snapshot confirma em seguida.
  const [otimistas, setOtimistas] = useState({})
  const periodoMeta = (meta) => (meta.frequencia === 'semanal' ? semanaId() : todayISO())
  const metaFeita = (meta) =>
    isMetaConcluida(usuarioDados, meta) || otimistas[meta.id] === periodoMeta(meta)

  // Passos de hoje (item 1 da quarta rodada)
  const [passosInput, setPassosInput] = useState('')
  const [salvandoPassos, setSalvandoPassos] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [passosDetectados, setPassosDetectados] = useState(0)
  // Modal da meta semanal de peso (substitui o window.prompt, que em
  // PWA/automação é dispensado sem aparecer — o botão parecia morto).
  const [metaPesoAberta, setMetaPesoAberta] = useState(null)
  const [pesoInput, setPesoInput] = useState('')
  const [salvandoPeso, setSalvandoPeso] = useState(false)

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar suas metas...</p>
        </div>
      </section>
    )
  }

  const metasLista = Array.isArray(METAS) ? METAS : []

  // Passos de hoje (Firestore: passosHoje { data, total } — zera sozinho
  // quando a data muda) e status da meta passos_10k.
  const passosHoje = obterPassosHoje(usuarioDados)
  const metaPassos = metasLista.find((m) => m.id === META_PASSOS_ID)
  const metaPassosFeita = metaPassos ? isMetaConcluida(usuarioDados, metaPassos) : false
  const pctPassos = Math.min(100, Math.round((passosHoje / META_PASSOS_TOTAL) * 100))

  // Salvar o total de passos do dia (entrada manual). Ao atingir 10.000,
  // registrarPassos conclui a meta passos_10k (XP via cumprirMeta, que é
  // idempotente — nunca duplica o XP).
  const handleSalvarPassos = async () => {
    if (!user?.uid || salvandoPassos) return
    const valor = Math.floor(Number(String(passosInput).replace(',', '.').trim()))
    if (!Number.isFinite(valor) || valor < 0 || valor > 999999) {
      toast.showToast('Informe um número válido de passos (0 a 999.999).', 'error')
      return
    }
    setSalvandoPassos(true)
    const res = await registrarPassos(user.uid, valor, usuarioDados)
    setSalvandoPassos(false)
    if (!res.sucesso) {
      toast.showToast(res.erro || 'Erro ao salvar os passos.', 'error')
      return
    }
    setPassosInput('')
    if (res.erroMeta) {
      // Passos salvaram, mas concluir a meta (e o XP) falhou: avisar em
      // vez de mostrar só sucesso. Salvar de novo tenta concluir outra
      // vez (cumprirMeta é idempotente, não duplica XP).
      toast.showToast('Passos salvos, mas a meta de 10.000 passos não concluiu. Salve de novo para tentar concluir.', 'error')
    } else if (res.metaConcluida && res.xpGanho) {
      toast.showToast(`Meta de 10.000 passos concluída! +${res.xpGanho} XP`, 'success')
      if (res.bonus) toast.showToast('Dia perfeito! +15 XP de bônus', 'success')
    } else if (res.metaConcluida) {
      toast.showToast('Meta de 10.000 passos já estava concluída hoje!', 'info')
    } else {
      toast.showToast(`Passos de hoje atualizados: ${res.total.toLocaleString('pt-BR')}`, 'success')
    }
  }

  // Sincronização automática (BETA): conta passos com o sensor do aparelho
  // durante uma sessão curta com o app aberto. Sem sensor ou com permissão
  // negada, avisa e sugere a entrada manual — sem erro.
  const handleSincronizarPassos = async () => {
    if (!user?.uid || sincronizando) return
    setSincronizando(true)
    setPassosDetectados(0)
    const res = await sincronizarPassosAutomaticos({ onPasso: (n) => setPassosDetectados(n) })
    setSincronizando(false)
    if (!res.disponivel) {
      if (res.motivo === 'permissao_negada') {
        toast.showToast('Permissão do sensor de movimento negada. Libere nas configurações do navegador e tente de novo.', 'error')
      } else {
        toast.showToast('Sincronização automática não suportada neste aparelho/navegador. Digite os passos manualmente.', 'info')
      }
      return
    }
    if (res.passosDetectados <= 0) {
      toast.showToast('Nenhum passo detectado. Caminhe com o celular no bolso ou na mão e tente de novo.', 'info')
      return
    }
    const salvo = await registrarPassos(user.uid, passosHoje + res.passosDetectados, usuarioDados)
    if (!salvo.sucesso) {
      toast.showToast(salvo.erro || 'Erro ao salvar os passos.', 'error')
      return
    }
    toast.showToast(
      `Sincronização beta: +${res.passosDetectados} passos detectados. Total hoje: ${salvo.total.toLocaleString('pt-BR')}`,
      'success'
    )
    if (salvo.erroMeta) {
      toast.showToast('Passos salvos, mas a meta de 10.000 passos não concluiu. Salve os passos de novo para tentar concluir.', 'error')
    } else if (salvo.metaConcluida && salvo.xpGanho) {
      toast.showToast(`Meta de 10.000 passos concluída! +${salvo.xpGanho} XP`, 'success')
      if (salvo.bonus) toast.showToast('Dia perfeito! +15 XP de bônus', 'success')
    }
  }

  // Cumprir Meta (diária ou semanal) — mesma função do card da Home
  // (utils/metas.js): transação atômica + XP via concederXp.
  const handleCumprirMeta = async (meta, pesoInformado) => {
    if (!user?.uid) return

    if (isMetaConcluida(usuarioDados, meta)) {
      toast.showToast(
        meta.frequencia === 'semanal'
          ? `Peso já registrado esta semana! +${meta.xp} XP`
          : 'Meta já concluída hoje!',
        'info'
      )
      return
    }

    let pesoKg
    if (meta.frequencia === 'semanal') {
      if (pesoInformado === undefined) {
        // Abre o modal de peso; a conclusão acontece no confirmar.
        setPesoInput('')
        setMetaPesoAberta(meta)
        return
      }
      pesoKg = pesoInformado
    }

    // Otimista: marca "Feito" já no toque (também trava o duplo toque,
    // pois o botão desabilita). Se a escrita falhar, reverte abaixo.
    setOtimistas((prev) => ({ ...prev, [meta.id]: periodoMeta(meta) }))
    let res
    try {
      res = await cumprirMeta({ uid: user.uid, usuarioDados, meta, pesoKg })
    } catch (err) {
      // Exceção inesperada (não o retorno {sucesso:false}): sem este
      // catch, o otimismo ficava preso em "Feito" até sair da tela,
      // mesmo sem nada gravado no servidor.
      console.error('Erro ao cumprir meta:', err)
      res = { sucesso: false, erro: 'Erro ao salvar progresso da meta.' }
    }
    if (res.sucesso) {
      toast.showToast(`Meta concluída! +${res.xpGanho} XP`, 'success')
      if (res.bonus) toast.showToast('Dia perfeito! +15 XP de bônus', 'success')
    } else if (res.jaConcluida) {
      toast.showToast('Meta já concluída hoje!', 'info')
    } else if (!res.emAndamento) {
      // Reverte o otimismo: a meta volta a "Concluir" para tentar de novo.
      setOtimistas((prev) => {
        const next = { ...prev }
        delete next[meta.id]
        return next
      })
      toast.showToast(res.erro || 'Erro ao salvar progresso da meta.', 'error')
    }
  }

  return (
    <section className="space-y-4 pb-10 fade-in">
      {/* ABAS DE NAVEGAÇÃO */}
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

      {/* ABA: METAS DIÁRIAS */}
      {subAba === 'metas' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-brand">Metas Diárias</h2>
            <p className="text-xs text-gray-400">Complete suas missões diárias para ganhar XP e Atributos!</p>
          </div>

          {/* Missão surpresa do dia (4ª rodada): +10 XP, uma por dia */}
          <MissaoDiaria />

          {/* CARTÃO: PASSOS DE HOJE — alimenta a meta de 10.000 passos */}
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white flex items-center gap-2">
                <PersonWalking className="icone text-emerald-400" aria-hidden="true" /> Passos de hoje
              </p>
              <span className="text-[10px] font-bold bg-gray-800 text-gray-400 px-2 py-0.5 rounded-full">BETA</span>
            </div>

            <p className="text-2xl font-bold text-brand">
              {passosHoje.toLocaleString('pt-BR')}{' '}
              <span className="text-sm text-gray-400 font-normal">/ {META_PASSOS_TOTAL.toLocaleString('pt-BR')} passos</span>
            </p>
            <div className="h-2.5 bg-gray-800 rounded-full overflow-hidden">
              <div className="h-full bg-brand rounded-full transition-all" style={{ width: `${pctPassos}%` }} />
            </div>
            {metaPassosFeita ? (
              <p className="text-xs text-brand font-semibold">✓ Meta de 10.000 passos concluída hoje! +10 XP</p>
            ) : (
              <p className="text-xs text-gray-400">
                Faltam {(META_PASSOS_TOTAL - passosHoje).toLocaleString('pt-BR')} passos para concluir a meta e ganhar +10 XP.
              </p>
            )}

            {/* Entrada manual do total do dia */}
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                max="999999"
                inputMode="numeric"
                value={passosInput}
                onChange={(e) => setPassosInput(e.target.value)}
                placeholder={`Ex.: ${passosHoje > 0 ? passosHoje : 8500}`}
                className="flex-1 min-w-0 bg-gray-900 border border-gray-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-brand"
              />
              <button
                onClick={handleSalvarPassos}
                disabled={salvandoPassos}
                className="bg-brand text-black font-bold px-4 rounded-xl text-sm hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer"
              >
                {salvandoPassos ? 'Salvando...' : 'Salvar'}
              </button>
            </div>

            {/* Sincronização automática via sensor (beta) */}
            <button
              onClick={handleSincronizarPassos}
              disabled={sincronizando}
              className="w-full bg-gray-800 text-white font-bold p-2.5 rounded-xl text-xs flex items-center justify-center gap-2 hover:bg-gray-700 disabled:opacity-50 transition-all cursor-pointer"
            >
              <RefreshCw className="icone" aria-hidden="true" />
              {sincronizando
                ? `Sincronizando... caminhe agora (${passosDetectados} detectados)`
                : 'Sincronizar automaticamente'}
            </button>
            <p className="text-[11px] text-gray-500 leading-relaxed">
              A sincronização automática é beta: conta passos só enquanto o app está aberto e depende do sensor do
              aparelho. Para o total do dia, veja o app Saúde do celular e digite aqui.
            </p>
          </div>

          <div className="space-y-3">
            {metasLista.map((meta) => {
              const feito = metaFeita(meta)
              return (
                <div key={meta.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex justify-between items-center">
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <Icone nome={meta.icon || 'check'} className={meta.iconColor || 'text-brand'} /> {meta.nome}
                    </p>
                    <p className="text-xs text-brand font-semibold mt-0.5">
                      +{meta.xp} XP
                      {meta.attrs?.forca ? ` | +${meta.attrs.forca} Força` : ''}
                      {meta.attrs?.resistencia ? ` | +${meta.attrs.resistencia} Resistência` : ''}
                      {meta.attrs?.disciplina ? ` | +${meta.attrs.disciplina} Disciplina` : ''}
                      {meta.frequencia === 'semanal' ? ' | 1x por semana' : ''}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      meta.id === META_PASSOS_ID && !feito
                        ? toast.showToast('Registre seus passos no cartão acima: a meta conclui ao atingir 10.000.', 'info')
                        : handleCumprirMeta(meta)
                    }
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

      {/* ABA: EVOLUÇÃO CORPORAL — agora é um atalho para a tela "Minha Evolução" */}
      {subAba === 'corporal' && (
        <div className="space-y-4">
          <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-brand/10 rounded-full blur-2xl" />
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-brand" /> Minha Evolução
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed">
              Acompanhe sua evolução corporal com fotos privadas (frente, lado e costas),
              registro de peso e comparação entre datas.
              <span className="text-brand font-semibold block mt-1">🔒 Conteúdo 100% confidencial e visível apenas para você.</span>
            </p>
            <button
              onClick={() => onNavigate?.('evolucao')}
              className="w-full bg-brand text-black font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-brand/10 cursor-pointer"
            >
              <Camera className="w-4 h-4" /> Abrir Minha Evolução
            </button>
          </div>
        </div>
      )}
    
      {/* Modal da meta semanal de peso */}
      <Modal
        open={!!metaPesoAberta}
        onClose={() => !salvandoPeso && setMetaPesoAberta(null)}
        title="Registrar o peso da semana"
      >
        <div className="space-y-3">
          <p className="text-xs text-gray-400">
            Qual o seu peso hoje (kg)? Fica só no seu registro privado e conclui a meta semanal.
          </p>
          <input
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            autoFocus
            value={pesoInput}
            onChange={(e) => setPesoInput(e.target.value)}
            placeholder="Ex.: 82,5"
            className="w-full bg-gray-900 border border-gray-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-brand"
          />
          <button
            disabled={salvandoPeso}
            onClick={async () => {
              const pesoKg = Number(String(pesoInput).replace(',', '.').trim())
              if (!Number.isFinite(pesoKg) || pesoKg <= 0 || pesoKg > 500) {
                toast.showToast('Informe um peso válido em kg (ex.: 82,5).', 'error')
                return
              }
              setSalvandoPeso(true)
              await handleCumprirMeta(metaPesoAberta, pesoKg)
              setSalvandoPeso(false)
              setMetaPesoAberta(null)
            }}
            className="w-full bg-brand text-black font-bold p-3 rounded-xl text-sm hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer"
          >
            {salvandoPeso ? 'Salvando...' : 'Salvar peso e concluir meta'}
          </button>
        </div>
      </Modal>
    </section>
  )
}
