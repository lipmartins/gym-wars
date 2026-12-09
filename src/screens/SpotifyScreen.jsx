import React, { useState } from 'react'
import { Radio, ExternalLink, CheckCircle, Disc, Volume2, LogOut } from 'lucide-react'
import { useToast } from '../context/ToastContext'

const PLAYLISTS_TREINO = [
  {
    id: '37i9dQZF1DX76Wlfd11S3M',
    nome: 'Beast Mode',
    subtitulo: 'Hip-Hop & Rock pesado para hipertrofia',
    iconColor: 'text-amber-400'
  },
  {
    id: '37i9dQZF1DWTl4233S4W3M',
    nome: 'Workout Motivation',
    subtitulo: 'Eletrônica e EDM de alta intensidade',
    iconColor: 'text-green-400'
  },
  {
    id: '37i9dQZF1DX70RN34C9Rxq',
    nome: 'Gym Rap',
    subtitulo: 'Flows pesados para manter o ritmo nas séries',
    iconColor: 'text-purple-400'
  }
]

export default function SpotifyScreen() {
  const toast = useToast()
  
  const [conectado, setConectado] = useState(() => {
    return localStorage.getItem('spotify_conectado') === 'true'
  })

  const [playlistAtiva, setPlaylistAtiva] = useState(PLAYLISTS_TREINO[0].id)

  const handleConectar = () => {
    setConectado(true)
    localStorage.setItem('spotify_conectado', 'true')
    toast.showToast('Playlists carregadas! Nenhuma conta do Spotify é conectada.', 'success')
  }

  const handleDesconectar = () => {
    setConectado(false)
    localStorage.removeItem('spotify_conectado')
    toast.showToast('Conta do Spotify desconectada.', 'info')
  }

  return (
    <section className="space-y-4 fade-in pb-10">
      {/* CABEÇALHO */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500">
            <i className="fa-brands fa-spotify text-xl" />
          </div>
          <div>
            <h2 className="font-bold text-base text-white flex items-center gap-2">
              Música & Treino
            </h2>
            <p className="text-xs text-gray-400">Suas playlists de alta intensidade no app</p>
          </div>
        </div>

        {conectado && (
          <button
            onClick={handleDesconectar}
            className="text-xs text-red-400 hover:text-red-300 p-2 rounded-lg bg-red-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Desconectar Spotify"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Desconectar</span>
          </button>
        )}
      </div>

      {/* PAINEL PRINCIPAL */}
      {!conectado ? (
        <div className="bg-cardBg p-6 rounded-2xl border border-gray-800 text-center space-y-4">
          <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto text-green-500">
            <i className="fa-brands fa-spotify text-3xl" />
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Aumente o Foco nos Treinos</h3>
            <p className="text-xs text-gray-400 max-w-xs mx-auto leading-relaxed">
              Ouça playlists públicas de treino diretamente aqui, sem conectar nenhuma conta do Spotify.
            </p>
          </div>

          <button
            onClick={handleConectar}
            className="w-full bg-green-500 hover:bg-green-400 text-black font-bold p-3.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-500/10 cursor-pointer active:scale-98"
          >
            <i className="fa-brands fa-spotify text-lg" /> Ouvir playlists de treino
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* PLAYER EMBEDDED */}
          <div className="bg-cardBg p-3 rounded-2xl border border-gray-800 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-green-500 flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" /> Playlists públicas
              </span>
              <span className="text-[10px] text-gray-400 flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-brand" /> Player Oficial
              </span>
            </div>

            <div className="rounded-xl overflow-hidden bg-black/40 border border-gray-800 min-h-[152px]">
              <iframe
                src={`https://open.spotify.com/embed/playlist/${playlistAtiva}?utm_source=generator&theme=0`}
                width="100%"
                height="152"
                frameBorder="0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                title="Spotify Player"
                className="rounded-xl"
              />
            </div>
          </div>

          {/* SELETOR DE PLAYLISTS */}
          <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
            <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center gap-2">
              <Radio className="w-4 h-4 text-brand" /> Playlists Recomendadas
            </h3>

            <div className="space-y-2">
              {PLAYLISTS_TREINO.map((pl) => {
                const ativa = playlistAtiva === pl.id
                return (
                  <div
                    key={pl.id}
                    onClick={() => {
                      setPlaylistAtiva(pl.id)
                      toast.showToast(`Playlist "${pl.nome}" selecionada!`, 'info')
                    }}
                    className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                      ativa
                        ? 'bg-green-500/10 border-green-500/40'
                        : 'bg-darkBg/50 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-lg bg-gray-800/80 flex items-center justify-center ${pl.iconColor}`}>
                        <Disc className={`w-5 h-5 ${ativa ? 'animate-spin' : ''}`} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">{pl.nome}</p>
                        <p className="text-[10px] text-gray-400">{pl.subtitulo}</p>
                      </div>
                    </div>

                    <a
                      href={`https://open.spotify.com/playlist/${pl.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 text-gray-400 hover:text-green-400 transition-colors"
                      title="Abrir no app do Spotify"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
