import React, { useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { ITENS_LOJA, TIPOS_ITEM, comprarItem, equiparItem } from '../utils/loja'

// Loja com XP: cosméticos (títulos, molduras de avatar e temas) comprados
// com moedas. As moedas são ganhas 1:1 com o XP — comprar NUNCA gasta
// o XP do ranking, só as moedas.
const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'titulo', label: 'Títulos' },
  { id: 'moldura', label: 'Molduras' },
  { id: 'tema', label: 'Temas' },
]

export default function LojaScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const { showToast } = useToast()
  const [filtro, setFiltro] = useState('todos')
  const [comprandoId, setComprandoId] = useState(null)
  const [equipandoId, setEquipandoId] = useState(null)

  const moedas = usuarioDados?.moedas || 0
  const comprados = useMemo(
    () => new Set(Array.isArray(usuarioDados?.itensComprados) ? usuarioDados.itensComprados : []),
    [usuarioDados]
  )
  const equipado = usuarioDados?.itemEquipado || null

  const itensFiltrados = useMemo(
    () => (filtro === 'todos' ? ITENS_LOJA : ITENS_LOJA.filter((item) => item.tipo === filtro)),
    [filtro]
  )

  if (!usuarioDados) return null

  const handleComprar = async (item) => {
    if (!user?.uid || comprandoId) return
    setComprandoId(item.id)
    try {
      const resultado = await comprarItem(user.uid, item)
      if (resultado.sucesso) {
        showToast(`Você comprou: ${item.nome}!`, 'success')
      } else if (resultado.jaComprado) {
        showToast('Você já comprou este item.', 'error')
      } else {
        showToast(resultado.erro || 'Não foi possível comprar.', 'error')
      }
    } finally {
      setComprandoId(null)
    }
  }

  const handleEquipar = async (item) => {
    if (!user?.uid || equipandoId) return
    setEquipandoId(item.id)
    try {
      const resultado = await equiparItem(user.uid, item)
      if (resultado.sucesso) {
        showToast(`${item.nome} equipado!`, 'success')
      } else {
        showToast(resultado.erro || 'Não foi possível equipar.', 'error')
      }
    } finally {
      setEquipandoId(null)
    }
  }

  const renderBotao = (item) => {
    const jaComprado = comprados.has(item.id)
    const estaEquipado = equipado?.id === item.id

    if (estaEquipado) {
      return (
        <span className="w-full bg-brand/15 border border-brand text-brand font-bold px-3 py-2 rounded-lg text-xs flex items-center justify-center gap-2">
          <i className="fa-solid fa-check"></i> Equipado
        </span>
      )
    }

    if (jaComprado) {
      return (
        <button
          onClick={() => handleEquipar(item)}
          disabled={equipandoId === item.id}
          className="w-full bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
        >
          {equipandoId === item.id ? 'Equipando...' : 'Equipar'}
        </button>
      )
    }

    const semMoedas = moedas < item.preco
    return (
      <button
        onClick={() => handleComprar(item)}
        disabled={semMoedas || comprandoId === item.id}
        className="w-full bg-gray-900 border border-gray-700 font-bold px-3 py-2 rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50"
      >
        {comprandoId === item.id
          ? 'Comprando...'
          : (
            <>
              <i className="fa-solid fa-coins text-brand"></i> Comprar • {item.preco} moedas
            </>
          )}
      </button>
    )
  }

  return (
    <section className="space-y-5 fade-in">
      {/* Cabeçalho + saldo */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-lg text-white flex items-center gap-2">
            <i className="fa-solid fa-store text-brand"></i> Loja
          </h2>
          {onNavigate && (
            <button
              onClick={() => onNavigate('perfil')}
              className="text-xs text-gray-400 underline hover:text-white"
            >
              Voltar ao Perfil
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-brand">
            <i className="fa-solid fa-coins"></i> {moedas}
          </span>
          <span className="text-sm text-gray-400">moedas</span>
        </div>
        <p className="text-xs text-gray-400">
          Você ganha 1 moeda para cada 1 XP conquistado (treinos, metas e desafios).
        </p>
        <p className="text-xs text-brand font-bold flex items-center gap-2">
          <i className="fa-solid fa-shield-halved"></i>
          Comprar aqui NÃO gasta o seu XP — o ranking continua intacto. Só as moedas são gastas.
        </p>
      </div>

      {/* Filtros por tipo */}
      <div className="flex gap-2 flex-wrap">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltro(f.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
              filtro === f.id
                ? 'bg-brand text-black border-brand'
                : 'bg-cardBg text-gray-300 border-gray-800 hover:border-brand'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Grade de itens */}
      <div className="grid grid-cols-2 gap-3">
        {itensFiltrados.map((item) => (
          <div
            key={item.id}
            className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3 flex flex-col"
          >
            <div className="flex items-center gap-3">
              {item.tipo === 'moldura' ? (
                <Avatar photoURL={usuarioDados?.photoURL} nome={usuarioDados?.nome} size="md" frame={item} />
              ) : (
                <span
                  className="w-14 h-14 rounded-full flex items-center justify-center text-xl shrink-0"
                  style={{ backgroundColor: `${item.cor}22`, color: item.cor }}
                >
                  <i className={`fa-solid ${item.icone}`}></i>
                </span>
              )}
              <div className="min-w-0">
                <p className="font-bold text-white text-sm leading-tight">{item.nome}</p>
                <p className="text-[11px] text-gray-500">{TIPOS_ITEM[item.tipo]}</p>
              </div>
            </div>
            <p className="text-xs text-gray-400 flex-1">{item.descricao}</p>
            <p className="text-xs font-bold text-brand">
              <i className="fa-solid fa-coins"></i> {item.preco} moedas
            </p>
            {renderBotao(item)}
          </div>
        ))}
      </div>

      {itensFiltrados.length === 0 && (
        <p className="text-sm text-gray-400 text-center">Nenhum item nesta categoria.</p>
      )}
    </section>
  )
}
