import React, { useState } from 'react'
import { Target, Camera } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { METAS } from '../lib/constants'
import { cumprirMeta, isMetaConcluida, pedirPesoKg } from '../utils/metas'

// Fonte de verdade das metas concluídas = Firestore (doc users/{uid}).
// Não há mais cache localStorage: a UI otimista anterior marcava a meta
// como feita ANTES do write e, se o write falhasse, o usuário ficava com
// a meta travada sem XP e sem poder tentar de novo. Agora a meta só
// aparece como feita depois do write bem-sucedido (o snapshot atualiza
// sozinho) e, em caso de erro, nada fica marcado e dá para tentar de novo.
export default function MetasScreen({ onNavigate }) {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()

  const [subAba, setSubAba] = useState('metas') // 'metas' ou 'corporal'

  if (!usuarioDados) return null

  const metasLista = Array.isArray(METAS) ? METAS : []

  // Cumprir Meta (diária ou semanal) — mesma função do card da Home
  // (utils/metas.js): transação atômica + XP via concederXp.
  const handleCumprirMeta = async (meta) => {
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
      const resposta = pedirPesoKg()
      if (resposta.cancelado) return
      if (!resposta.valido) {
        toast.showToast('Informe um peso válido em kg (ex.: 82,5).', 'error')
        return
      }
      pesoKg = resposta.pesoKg
    }

    const res = await cumprirMeta({ uid: user.uid, usuarioDados, meta, pesoKg })
    if (res.sucesso) {
      toast.showToast(`Meta concluída! +${res.xpGanho} XP`, 'success')
      if (res.bonus) toast.showToast('Dia perfeito! +15 XP de bônus', 'success')
    } else if (res.jaConcluida) {
      toast.showToast('Meta já concluída hoje!', 'info')
    } else if (!res.emAndamento) {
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

          <div className="space-y-3">
            {metasLista.map((meta) => {
              const feito = isMetaConcluida(usuarioDados, meta)
              return (
                <div key={meta.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex justify-between items-center">
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <i className={`fa-solid ${meta.icon || 'fa-check'} ${meta.iconColor || 'text-brand'}`}></i> {meta.nome}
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
                    onClick={() => handleCumprirMeta(meta)}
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
    </section>
  )
}
