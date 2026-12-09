import React, { useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { ITENS_LOJA, TIPOS_ITEM, buscarItemPorId, comprarItem, equiparItem } from '../utils/loja'
import { calcularProgressoRPG } from '../lib/constants'
import { nomeExibicao } from '../utils/firestoreHelpers'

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
  // Prévia: item sendo visualizado no modal (só estado local — ver a
  // prévia nunca compra, nunca equipa e nunca gasta moedas).
  const [previaItem, setPreviaItem] = useState(null)

  const moedas = usuarioDados?.moedas || 0
  const comprados = useMemo(
    () => new Set(Array.isArray(usuarioDados?.itensComprados) ? usuarioDados.itensComprados : []),
    [usuarioDados]
  )
  const equipado = usuarioDados?.itemEquipado || null
  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)
  const equipadoCatalogo = equipado ? buscarItemPorId(equipado.id) : null
  // Título/moldura atualmente equipados (base da prévia: só um item fica
  // equipado por vez, então prévia de título remove a moldura e vice-versa).
  const tituloAtual = equipado?.tipo === 'titulo' && equipadoCatalogo ? equipadoCatalogo.nome : rpg.titulo
  const corTituloAtual = equipado?.tipo === 'titulo' && equipadoCatalogo ? equipadoCatalogo.cor : null
  const molduraAtual = equipado?.tipo === 'moldura' ? equipadoCatalogo : null

  const itensFiltrados = useMemo(
    () => (filtro === 'todos' ? ITENS_LOJA : ITENS_LOJA.filter((item) => item.tipo === filtro)),
    [filtro]
  )

  if (!usuarioDados) return null

  const handleComprar = async (item) => {
    if (!user?.uid || comprandoId) return false
    setComprandoId(item.id)
    try {
      const resultado = await comprarItem(user.uid, item)
      if (resultado.sucesso) {
        showToast(`Você comprou: ${item.nome}!`, 'success')
        return true
      } else if (resultado.jaComprado) {
        showToast('Você já comprou este item.', 'error')
      } else {
        showToast(resultado.erro || 'Não foi possível comprar.', 'error')
      }
      return false
    } finally {
      setComprandoId(null)
    }
  }

  const handleEquipar = async (item) => {
    if (!user?.uid || equipandoId) return false
    setEquipandoId(item.id)
    try {
      const resultado = await equiparItem(user.uid, item)
      if (resultado.sucesso) {
        showToast(`${item.nome} equipado!`, 'success')
        return true
      } else {
        showToast(resultado.erro || 'Não foi possível equipar.', 'error')
      }
      return false
    } finally {
      setEquipandoId(null)
    }
  }

  // Comprar/equipar a partir da prévia: fecha o modal só quando dá certo.
  const handleComprarDaPrevia = async (item) => {
    const ok = await handleComprar(item)
    if (ok) setPreviaItem(null)
  }

  const handleEquiparDaPrevia = async (item) => {
    const ok = await handleEquipar(item)
    if (ok) setPreviaItem(null)
  }

  const renderBotao = (item) => {
    const jaComprado = comprados.has(item.id)
    const estaEquipado = equipado?.id === item.id

    if (estaEquipado) {
      return (
        <span className="flex-1 bg-brand/15 border border-brand text-brand font-bold px-3 py-2 rounded-lg text-xs flex items-center justify-center gap-2">
          <i className="fa-solid fa-check"></i> Equipado
        </span>
      )
    }

    if (jaComprado) {
      return (
        <button
          onClick={() => handleEquipar(item)}
          disabled={equipandoId === item.id}
          className="flex-1 bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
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
        className="flex-1 bg-gray-900 border border-gray-700 font-bold px-3 py-2 rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50"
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
                <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="md" frame={item} />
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
            <div className="flex gap-2">
              {renderBotao(item)}
              <button
                type="button"
                onClick={() => setPreviaItem(item)}
                aria-label={`Ver prévia de ${item.nome}`}
                className="shrink-0 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-2 rounded-lg text-xs hover:border-brand transition-colors"
              >
                <i className="fa-solid fa-eye"></i> Prévia
              </button>
            </div>
          </div>
        ))}
      </div>

      {itensFiltrados.length === 0 && (
        <p className="text-sm text-gray-400 text-center">Nenhum item nesta categoria.</p>
      )}

      {/* Modal de prévia: mostra como o perfil ficaria com o item equipado.
          Só estado local — não compra, não equipa e não gasta moedas. */}
      {previaItem && (
        <PreviaItem
          item={previaItem}
          usuarioDados={usuarioDados}
          rpg={rpg}
          tituloAtual={tituloAtual}
          corTituloAtual={corTituloAtual}
          molduraAtual={molduraAtual}
          moedas={moedas}
          jaComprado={comprados.has(previaItem.id)}
          estaEquipado={equipado?.id === previaItem.id}
          comprando={comprandoId === previaItem.id}
          equipando={equipandoId === previaItem.id}
          onFechar={() => setPreviaItem(null)}
          onComprar={() => handleComprarDaPrevia(previaItem)}
          onEquipar={() => handleEquiparDaPrevia(previaItem)}
        />
      )}
    </section>
  )
}

// Prévia de um item da loja: mock do cabeçalho do Perfil como ele ficaria
// com o item equipado.
// - Título: o selo do título aparece sob o nickname, na cor do item, e a
//   moldura some (só um item fica equipado por vez).
// - Moldura: o avatar aparece com o anel do item; o título segue o atual.
// - Tema: o mock usa a cor do tema como destaque (borda do card, título,
//   barra de XP e botão) — a aplicação visual de temas no app ainda não
//   existe, então a prévia é só um mock, sem mudar nada fora do modal.
function PreviaItem({
  item,
  usuarioDados,
  rpg,
  tituloAtual,
  corTituloAtual,
  molduraAtual,
  moedas,
  jaComprado,
  estaEquipado,
  comprando,
  equipando,
  onFechar,
  onComprar,
  onEquipar,
}) {
  const ehTitulo = item.tipo === 'titulo'
  const ehMoldura = item.tipo === 'moldura'
  const ehTema = item.tipo === 'tema'

  const tituloPrevia = ehTitulo ? item.nome : tituloAtual
  const corTituloPrevia = ehTitulo ? item.cor : (ehTema ? item.cor : corTituloAtual)
  const molduraPrevia = ehMoldura ? item : (ehTitulo ? null : molduraAtual)
  // Cor de destaque do mock: a do tema na prévia de tema, verde padrão no
  // resto (o verde é o `brand` do app).
  const corDestaque = ehTema ? item.cor : '#22c55e'
  const semMoedas = moedas < item.preco

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onFechar}
    >
      <div
        className="bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold text-white text-sm">Prévia — {item.nome}</h3>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar prévia"
            className="text-gray-400 hover:text-white text-xl leading-none px-1"
          >
            ×
          </button>
        </div>

        <p className="text-xs text-gray-400">
          Assim ficaria o seu perfil com este item equipado. Ver a prévia não gasta moedas nem muda o item atual.
        </p>

        {/* Mock do cabeçalho do Perfil */}
        <div
          className="rounded-xl border p-4 flex items-center gap-3"
          style={{ borderColor: `${corDestaque}66`, backgroundColor: '#111827' }}
        >
          <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="lg" frame={molduraPrevia} />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-lg text-white truncate">@{nomeExibicao(usuarioDados)}</p>
            <span
              className={`text-xs font-semibold ${corTituloPrevia ? '' : rpg.titleColor}`}
              style={corTituloPrevia ? { color: corTituloPrevia } : undefined}
            >
              {tituloPrevia}
            </span>
            <p className="text-[11px] text-gray-400 mt-0.5">Nível {rpg.nivel}</p>
            <div className="flex justify-between text-[10px] text-gray-500 mt-2">
              <span>XP no nível</span>
              <span>{rpg.xpAtualNivel || 0}/100 XP</span>
            </div>
            <div className="w-full bg-gray-800 rounded-full h-2 mt-1 overflow-hidden">
              <div
                className="h-full transition-all"
                style={{ width: `${Math.min(100, rpg.xpAtualNivel || 0)}%`, backgroundColor: corDestaque }}
              ></div>
            </div>
          </div>
        </div>

        {ehTema && (
          <p className="text-[11px] text-gray-500">
            Os temas mudam as cores do perfil. A aplicação visual ainda está em desenvolvimento — esta prévia mostra as cores que seriam aplicadas, sem mudar o app.
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onFechar}
            className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-2.5 rounded-lg text-xs hover:border-gray-500"
          >
            Fechar
          </button>
          {estaEquipado ? (
            <span className="flex-1 bg-brand/15 border border-brand text-brand font-bold px-3 py-2.5 rounded-lg text-xs flex items-center justify-center gap-2">
              <i className="fa-solid fa-check"></i> Equipado
            </span>
          ) : jaComprado ? (
            <button
              type="button"
              onClick={onEquipar}
              disabled={equipando}
              className="flex-1 font-bold px-3 py-2.5 rounded-lg text-xs text-black hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: corDestaque }}
            >
              {equipando ? 'Equipando...' : 'Equipar'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onComprar}
              disabled={semMoedas || comprando}
              className="flex-1 font-bold px-3 py-2.5 rounded-lg text-xs text-black hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: corDestaque }}
            >
              {comprando
                ? 'Comprando...'
                : (
                  <>
                    <i className="fa-solid fa-coins"></i> Comprar • {item.preco} moedas
                  </>
                )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
