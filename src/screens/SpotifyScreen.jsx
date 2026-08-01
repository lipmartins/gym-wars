import React, { useState } from 'react'
import { Music, Play, Pause, SkipForward, SkipBack, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react'
import { useToast } from '../context/ToastContext'

export default function SpotifyScreen() {
  const toast = useToast()
  const [conectado, setConectado] = useState(false)
  const [tocando, setTocando] = useState(false)
  const [musicaAtual, setMusicaAtual] = useState({
    nome: 'Nenhuma música selecionada',
    artista: 'Conecte sua conta do Spotify',
    capa: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80'
  })

  // Exemplo de playlists focadas em treino para a academia
  const playlistsTreino = [
    { id: '1', nome: 'Foco Total / Heavy Workout', faixaCount: '35 músicas', img: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=300&auto=format&fit=crop&q=80' },
    { id: '2', nome: 'Cardio & Ritmo Intenso', faixaCount: '50 músicas', img: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=300&auto=format&fit=crop&q=80' },
    { id: '3', nome: 'Pump / Musculação Pesada', faixaCount: '40 músicas', img: 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=300&auto=format&fit=crop&q=80' }
  ]

  const conectarSpotify = () => {
    // Aqui no futuro você colocará a lógica de autenticação OAuth do Spotify com o Client ID
    setConectado(true)
    toast('Conta do Spotify vinculada com sucesso!', 'success')
  }

  const selecionarPlaylist = (playlist) => {
    if (!conectado) {
      toast('Conecte sua conta do Spotify primeiro!', 'info')
      return
    }
    setTocando(true)
    setMusicaAtual({
      nome: 'Monsters (Workout Remix)',
      artista: playlist.nome,
      capa: playlist.img
    })
    toast(`Reproduzindo playlist: ${playlist.nome}`)
  }

  return (
    <section className="space-y-5 pb-20 animate-fade-in">
      {/* CABEÇALHO DA ABA */}
      <div className="bg-cardBg p-5 rounded-2xl border border-gray-800 space-y-3 relative overflow-hidden shadow-lg">
        <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-green-500/10 rounded-full blur-3xl" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center text-green-400">
              <Music className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Spotify Training</h2>
              <p className="text-xs text-gray-400">Sua trilha sonora oficial de alta performance</p>
            </div>
          </div>

          {!conectado ? (
            <button
              onClick={conectarSpotify}
              className="bg-green-500 hover:bg-green-400 text-black font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md shadow-green-500/20 cursor-pointer flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" /> Conectar
            </button>
          ) : (
            <div className="flex items-center gap-1 bg-green-500/10 border border-green-500/30 text-green-400 px-3 py-1.5 rounded-xl text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" /> Conectado
            </div>
          )}
        </div>
      </div>

      {/* MINI PLAYER DE CONTROLE */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 flex items-center gap-4 shadow-xl">
        <img
          src={musicaAtual.capa}
          alt="Capa"
          className="w-16 h-16 rounded-xl object-cover border border-gray-700 shadow"
        />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-green-400 uppercase tracking-wide">Tocando agora</p>
          <h4 className="text-sm font-bold text-white truncate">{musicaAtual.nome}</h4>
          <p className="text-xs text-gray-400 truncate">{musicaAtual.artista}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => toast('Função anterior')}
            className="p-2 rounded-xl bg-darkBg border border-gray-800 text-gray-300 hover:text-white cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              if (!conectado) return toast('Conecte o Spotify primeiro!', 'info')
              setTocando(!tocando)
            }}
            className="p-3 rounded-xl bg-green-500 text-black hover:bg-green-400 transition-all cursor-pointer shadow-lg shadow-green-500/20"
          >
            {tocando ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>
          <button
            onClick={() => toast('Próxima faixa')}
            className="p-2 rounded-xl bg-darkBg border border-gray-800 text-gray-300 hover:text-white cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* LISTA DE PLAYLISTS DE TREINO */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-green-400" /> Playlists Recomendadas para o Treino
        </h3>

        <div className="grid grid-cols-1 gap-3">
          {playlistsTreino.map((playlist) => (
            <div
              key={playlist.id}
              onClick={() => selecionarPlaylist(playlist)}
              className="bg-cardBg p-3 rounded-2xl border border-gray-800 flex items-center justify-between hover:border-green-500/50 transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <img src={playlist.img} alt={playlist.nome} className="w-12 h-12 rounded-xl object-cover" />
                <div>
                  <h4 className="text-sm font-bold text-white group-hover:text-green-400 transition-colors">
                    {playlist.nome}
                  </h4>
                  <p className="text-xs text-gray-400">{playlist.faixaCount}</p>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-darkBg border border-gray-800 flex items-center justify-center text-gray-400 group-hover:bg-green-500 group-hover:text-black group-hover:border-green-500 transition-all">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
