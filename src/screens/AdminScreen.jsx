import React, { useEffect, useState } from 'react'
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { calcularProgressoRPG, diasAtrasISO, isAdminUid } from '../lib/constants'
import { ArrowLeft, ShieldCheck, ShieldHalf } from 'lucide-react'

// Painel do admin — SÓ para o dono do app (Filipe, @lipmartins).
// Mostra quem usa o app: total de usuários, ativos nos últimos 7 e 30
// dias, total de check-ins e a lista de usuários com nickname, nível,
// XP, check-ins e última atividade.
//
// Privacidade (LGPD): o painel NUNCA lê nem exibe dados privados —
// e-mail, peso, objetivo e fotos de evolução não entram aqui (nem no
// estado do componente: só os campos públicos listados abaixo são
// copiados do documento). Contas antigas ainda não migradas podem ter
// e-mail/objetivo no documento público — esses campos são ignorados.
//
// Acesso garantido em 3 camadas (não só esconder o botão):
// 1. Esta tela só busca os dados quando o usuário logado é o admin.
// 2. App.jsx bloqueia a navegação para a rota 'admin' de qualquer outro.
// 3. firestore.rules só permite a listagem completa da coleção `users`
//    ao admin — sem as regras publicadas, a consulta é negada e a tela
//    mostra o aviso de acesso negado.
function formatarDataISO(dataISO) {
  if (!dataISO || typeof dataISO !== 'string' || dataISO.length < 10) return '—'
  const [ano, mes, dia] = dataISO.slice(0, 10).split('-')
  if (!ano || !mes || !dia) return '—'
  return `${dia}/${mes}/${ano}`
}

export default function AdminScreen({ onNavigate }) {
  const { user } = useAuth()
  const ehAdmin = isAdminUid(user?.uid)
  const [usuarios, setUsuarios] = useState([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const [busca, setBusca] = useState('')

  useEffect(() => {
    // Não-admin nem chega a consultar o Firestore: sem esta checagem, a
    // consulta seria negada pelas regras — mas não há motivo para tentar.
    if (!ehAdmin) return
    let cancelado = false

    async function carregar() {
      setCarregando(true)
      setErro(null)
      try {
        // Só os 50 usuários com mais XP: baixar a coleção inteira não
        // escala. Os totais abaixo consideram apenas esses 50.
        const q = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(50))
        const snap = await getDocs(q)
        if (cancelado) return
        // Copia SÓ os campos exibidos no painel. Nada de e-mail, peso,
        // objetivo ou fotos — mesmo que existam no documento.
        const lista = snap.docs.map((docSnap) => {
          const d = docSnap.data()
          return {
            id: docSnap.id,
            nickname: d.nickname || 'atleta',
            xp: typeof d.xp === 'number' ? d.xp : 0,
            checkinsTotal: typeof d.checkinsTotal === 'number' ? d.checkinsTotal : 0,
            ultimaAtividade: d.dataUltimaAtividade || d.dataUltimoCheckin || '',
          }
        })
        // A ordem vem da query (mais XP primeiro); sem reordenação local.
        setUsuarios(lista)
      } catch (err) {
        console.error('Erro ao carregar painel do admin:', err)
        if (!cancelado) {
          setErro(
            'Não foi possível carregar os usuários. Se as regras do Firestore ainda não foram publicadas, publique o arquivo firestore.rules no console do Firebase e tente novamente.'
          )
        }
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }

    carregar()
    return () => { cancelado = true }
  }, [ehAdmin, tentativa])

  // Acesso negado: mesma cara de "página inexistente" para qualquer outro
  // usuário — sem botão, sem lista, sem dado algum.
  if (!ehAdmin) {
    return (
      <section className="space-y-5 fade-in">
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          <ShieldHalf className="icone text-3xl text-gray-600" aria-hidden="true" />
          <p className="text-sm text-gray-400 font-bold">Página não encontrada.</p>
          <button
            onClick={() => onNavigate && onNavigate('home')}
            className="mt-1 bg-brand text-black text-xs font-bold px-4 py-2 rounded-xl"
          >
            Voltar ao início
          </button>
        </div>
      </section>
    )
  }

  const limite7d = diasAtrasISO(7)
  const limite30d = diasAtrasISO(30)
  const ativos7d = usuarios.filter((u) => u.ultimaAtividade && u.ultimaAtividade >= limite7d).length
  const ativos30d = usuarios.filter((u) => u.ultimaAtividade && u.ultimaAtividade >= limite30d).length
  const totalCheckins = usuarios.reduce((soma, u) => soma + (u.checkinsTotal || 0), 0)
  const termo = busca.trim().toLowerCase()
  const filtrados = termo
    ? usuarios.filter((u) => u.nickname.toLowerCase().includes(termo))
    : usuarios

  return (
    <section className="space-y-5 fade-in">
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
        <h2 className="font-bold text-base text-brand flex items-center gap-2">
          <ShieldCheck className="icone" aria-hidden="true" /> Painel do Admin
        </h2>
        <p className="text-xs text-gray-400">
          Quem usa o Gym Wars. Só você vê estes números — nenhum outro usuário tem acesso a esta tela.
        </p>
      </div>

      {carregando ? (
        <p className="text-gray-500 text-sm text-center py-8 animate-pulse">A carregar usuários...</p>
      ) : erro ? (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center space-y-2">
          <p className="text-red-400 text-sm font-bold">{erro}</p>
          <button
            onClick={() => setTentativa((t) => t + 1)}
            className="text-xs text-brand font-bold underline"
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center">
              <p className="text-2xl font-black text-white">{usuarios.length}</p>
              <p className="text-[11px] text-gray-400 font-bold">Usuários cadastrados</p>
            </div>
            <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center">
              <p className="text-2xl font-black text-brand">{totalCheckins}</p>
              <p className="text-[11px] text-gray-400 font-bold">Check-ins no total</p>
            </div>
            <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center">
              <p className="text-2xl font-black text-white">{ativos7d}</p>
              <p className="text-[11px] text-gray-400 font-bold">Ativos nos últimos 7 dias</p>
            </div>
            <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center">
              <p className="text-2xl font-black text-white">{ativos30d}</p>
              <p className="text-[11px] text-gray-400 font-bold">Ativos nos últimos 30 dias</p>
            </div>
          </div>

          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nickname..."
              className="w-full bg-gray-900/60 border border-gray-800 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 outline-none focus:border-brand"
            />
            {filtrados.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6 font-bold">
                {usuarios.length === 0 ? 'Ainda não há usuários cadastrados.' : 'Nenhum usuário com esse nickname.'}
              </p>
            ) : (
              <div className="space-y-1">
                {filtrados.map((u) => {
                  const rpg = calcularProgressoRPG(u.xp || 0)
                  return (
                    <div
                      key={u.id}
                      className="flex items-center gap-3 p-2 rounded-lg border bg-gray-900/40 border-gray-800"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">@{u.nickname}</p>
                        <p className="text-[11px] text-gray-400">
                          Nível {rpg.nivel} <span className={rpg.titleColor}>• {rpg.titulo}</span>
                        </p>
                        <p className="text-[11px] text-gray-500">
                          Última atividade: {formatarDataISO(u.ultimaAtividade)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-brand font-bold text-sm whitespace-nowrap">{u.xp} XP</p>
                        <p className="text-[11px] text-gray-400 whitespace-nowrap">{u.checkinsTotal} check-in{(u.checkinsTotal || 0) === 1 ? '' : 's'}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <p className="text-[11px] text-gray-500 text-center">
              {filtrados.length} de {usuarios.length} usuários · lista limitada aos 50 com mais XP
            </p>
          </div>
        </>
      )}

      <button
        onClick={() => onNavigate && onNavigate('perfil')}
        className="w-full bg-gray-900/60 border border-gray-800 rounded-xl p-3 text-sm font-bold text-gray-200 hover:border-brand transition-colors"
      >
        <ArrowLeft className="icone text-brand" aria-hidden="true" /> Voltar ao perfil
      </button>
    </section>
  )
}
