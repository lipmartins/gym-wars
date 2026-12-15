import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { EXERCICIO_CATEGORIAS } from '../lib/constants'
import { listarRecordes, formatarCarga, formatarDataRecorde } from '../utils/recordes'
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react'
import Icone from '../components/Icone'

// Tela "Meus Recordes": lista os recordes pessoais agrupados por
// categoria. Os recordes vivem na subcoleção `users/{uid}/recordes`
// (um documento por exercício, sempre com o melhor desempenho).
// Não há XP aqui — é só comemoração do melhor de cada um.
export default function RecordesScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toastObj = useToast()

  const notify = useCallback((msg, type = 'success') => {
    if (typeof toastObj === 'function') toastObj(msg)
    else if (toastObj?.showToast) toastObj.showToast(msg, type)
  }, [toastObj])

  const [recordes, setRecordes] = useState([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let ativo = true

    async function carregar() {
      if (!user?.uid) {
        setCarregando(false)
        return
      }
      setCarregando(true)
      try {
        const lista = await listarRecordes(user.uid)
        if (ativo) setRecordes(lista)
      } catch (err) {
        console.error('Erro ao carregar recordes:', err)
        if (ativo) notify('Não foi possível carregar seus recordes.', 'error')
      } finally {
        if (ativo) setCarregando(false)
      }
    }

    carregar()
    return () => {
      ativo = false
    }
  }, [user?.uid, notify])

  const categorias = useMemo(() => EXERCICIO_CATEGORIAS || {}, [])

  // Agrupa por categoria, mantendo a ordem das categorias da biblioteca.
  const grupos = useMemo(() => {
    const ordem = Object.keys(categorias)
    const porCategoria = {}
    recordes.forEach((rec) => {
      const cat = rec.categoria && categorias[rec.categoria] ? rec.categoria : 'outros'
      if (!porCategoria[cat]) porCategoria[cat] = []
      porCategoria[cat].push(rec)
    })
    const chaves = [
      ...ordem.filter((c) => porCategoria[c]),
      ...Object.keys(porCategoria).filter((c) => !ordem.includes(c)),
    ]
    return chaves.map((cat) => ({ categoria: cat, lista: porCategoria[cat] }))
  }, [recordes, categorias])

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar seus recordes...</p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-4 pb-10 fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">
          <Trophy className="icone mr-2" aria-hidden="true" /> Meus Recordes
        </h2>
        <span className="text-xs text-gray-400">{recordes.length} {recordes.length === 1 ? 'recorde' : 'recordes'}</span>
      </div>

      <p className="text-xs text-gray-400">
        Seu melhor em cada exercício. Registre a carga no treino do dia e, quando superar, o recorde é atualizado aqui.
      </p>

      {carregando ? (
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center">
          <p className="text-sm text-gray-400">
            <LoaderCircle className="icone mr-2 animate-spin" aria-hidden="true" /> Carregando recordes...
          </p>
        </div>
      ) : recordes.length === 0 ? (
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          <p className="text-3xl text-brand"><Trophy className="icone" aria-hidden="true" /></p>
          <p className="text-sm font-bold text-white">Nenhum recorde ainda</p>
          <p className="text-xs text-gray-400">
            Vá até o treino do dia, toque em "Registrar carga" num exercício e salve sua carga.
            A primeira carga registrada já vira seu recorde inicial!
          </p>
          <button
            onClick={() => onNavigate && onNavigate('treino')}
            className="bg-brand text-black font-bold text-xs px-4 py-2 rounded-lg cursor-pointer hover:opacity-90 mt-2"
          >
            Ir para o treino
          </button>
        </div>
      ) : (
        grupos.map(({ categoria, lista }) => {
          const cat = categorias[categoria] || { label: 'Outros', icon: 'dumbbell', color: 'text-gray-400' }
          return (
            <div key={categoria} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
              <h3 className="font-bold text-sm text-brand">
                <Icone nome={cat.icon} className={`${cat.color} mr-2`} /> {cat.label}
              </h3>
              <div className="space-y-1">
                {lista.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 bg-gray-900 p-3 rounded-lg border border-gray-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-200 truncate">{rec.exercicio}</p>
                      <p className="text-[11px] text-gray-500">
                        {rec.series}x{rec.repeticoes} reps
                        {rec.data ? ` • ${formatarDataRecorde(rec.data)}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-brand">{formatarCarga(rec.carga)} kg</p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-wide">recorde</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })
      )}

      <button
        onClick={() => onNavigate && onNavigate('treino')}
        className="w-full bg-gray-900/50 border border-gray-800 font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 text-gray-200 hover:border-brand transition-colors cursor-pointer"
      >
        <ArrowLeft className="icone text-brand" aria-hidden="true" /> Voltar para o treino
      </button>
    </section>
  )
}
