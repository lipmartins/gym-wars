import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { calcularProgressoRPG } from '../lib/constants'
import Avatar from '../components/Avatar'

// Tela de perfil do usuário logado. O fragmento anterior deste arquivo
// era apenas o JSX de um modal de recorte de foto, sem imports,
// componente ou exports — irrecuperável — e foi substituído por uma
// tela completa. O modal de foto não foi recriado (lógica perdida).
export default function PerfilScreen({ onNavigate }) {
  const { user, usuarioDados, logout } = useAuth()
  const [saindo, setSaindo] = useState(false)
  const [erroLogout, setErroLogout] = useState(null)

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)
  const xp = usuarioDados?.xp || 0

  const handleLogout = async () => {
    setErroLogout(null)
    setSaindo(true)
    try {
      await logout()
      // O onAuthStateChanged do App.jsx detecta a saída e volta ao AuthScreen
    } catch (err) {
      console.error('Erro ao sair:', err)
      setErroLogout('Não foi possível sair. Tente novamente.')
      setSaindo(false)
    }
  }

  const atributos = [
    { nome: 'Força', valor: usuarioDados?.forca || 0, icone: 'fa-dumbbell', cor: 'text-red-400' },
    { nome: 'Resistência', valor: usuarioDados?.resistencia || 0, icone: 'fa-heart-pulse', cor: 'text-blue-400' },
    { nome: 'Disciplina', valor: usuarioDados?.disciplina || 0, icone: 'fa-brain', cor: 'text-purple-400' },
  ]

  return (
    <section className="space-y-5 fade-in">
      {/* Cartão do usuário */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-4">
        <div className="flex items-center gap-4">
          <Avatar photoURL={usuarioDados?.photoURL} nome={usuarioDados?.nome} size="lg" />
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-lg text-white truncate">{usuarioDados?.nome || user?.displayName || 'Atleta'}</h2>
            <p className="text-xs text-gray-400 truncate">@{usuarioDados?.nickname || 'atleta'}</p>
            <p className="text-xs text-gray-500 truncate">{usuarioDados?.email || user?.email || ''}</p>
            <span className={`text-xs font-semibold ${rpg.titleColor}`}>{rpg.titulo}</span>
          </div>
        </div>

        {/* Nível / XP */}
        <div>
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span className="font-bold text-white">Nível {rpg.nivel}</span>
            <span>{rpg.xpAtualNivel || 0}/100 XP</span>
          </div>
          <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-brand h-full transition-all duration-500"
              style={{ width: `${Math.min(100, rpg.xpAtualNivel || 0)}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">{xp} XP no total</p>
        </div>

        {/* Atributos */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          {atributos.map((a) => (
            <div key={a.nome} className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
              <span className={`${a.cor} font-bold block`}>
                <i className={`fa-solid ${a.icone}`}></i> {a.valor}
              </span>
              <span className="text-[9px] text-gray-500 uppercase">{a.nome}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Estatísticas */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <i className="fa-solid fa-chart-simple"></i> Estatísticas
        </h3>
        <div className="flex justify-between text-gray-300">
          <span>Objetivo</span>
          <span className="font-bold text-white">{usuarioDados?.objetivo || 'Não definido'}</span>
        </div>
        <div className="flex justify-between text-gray-300">
          <span>Check-ins realizados</span>
          <span className="font-bold text-white">{usuarioDados?.checkinsTotal || 0}</span>
        </div>
        <div className="flex justify-between text-gray-300">
          <span>Sequência atual</span>
          <span className="font-bold text-white">{usuarioDados?.streak || 0} dias</span>
        </div>
        <div className="flex justify-between text-gray-300">
          <span>Moedas</span>
          <span className="font-bold text-white">{usuarioDados?.moedas || 0}</span>
        </div>
        {usuarioDados?.criadoEm && (
          <div className="flex justify-between text-gray-300">
            <span>Membro desde</span>
            <span className="font-bold text-white">
              {new Date(usuarioDados.criadoEm).toLocaleDateString('pt-BR')}
            </span>
          </div>
        )}
      </div>

      {/* Menu — acesso às demais telas do app */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <i className="fa-solid fa-bars"></i> Menu
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'amigos', label: 'Amigos', icon: 'fa-user-group' },
            { id: 'grupos', label: 'Clãs', icon: 'fa-shield-halved' },
            { id: 'assistente', label: 'Assistente IA', icon: 'fa-robot' },
            { id: 'metas', label: 'Metas', icon: 'fa-list-check' },
            { id: 'conquistas', label: 'Conquistas', icon: 'fa-medal' },
            { id: 'desafios', label: 'Desafios', icon: 'fa-calendar-week' },
            { id: 'fotos', label: 'Fotos de Evolução', icon: 'fa-camera' },
            { id: 'calendario', label: 'Calendário', icon: 'fa-calendar' },
            { id: 'spotify', label: 'Música', icon: 'fa-music' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => onNavigate && onNavigate(item.id)}
              className="flex items-center gap-2 bg-gray-900/50 border border-gray-800 rounded-lg p-3 text-left text-gray-200 font-bold text-xs hover:border-brand transition-colors"
            >
              <i className={`fa-solid ${item.icon} text-brand`}></i> {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sair */}
      <div className="space-y-2">
        {erroLogout && <p className="text-red-400 text-xs text-center">{erroLogout}</p>}
        <button
          onClick={handleLogout}
          disabled={saindo}
          className="w-full bg-red-500/10 border border-red-500 text-red-400 font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-red-500 hover:text-white transition-all disabled:opacity-50"
        >
          {saindo ? (
            <><i className="fa-solid fa-spinner fa-spin"></i> A sair...</>
          ) : (
            <><i className="fa-solid fa-right-from-bracket"></i> Sair da conta</>
          )}
        </button>
      </div>
    </section>
  )
}
