import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';

export default function SpotifyScreen() {
  const toast = useToast();
  const [conectado, setConectado] = useState(false);
  const [playlistInput, setPlaylistInput] = useState('');
  const [playlistUrl, setPlaylistUrl] = useState('https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP'); // Padrão inicial

  // Transforma o link normal ou compartilhado do Spotify no formato embed correto
  const getEmbedUrl = (url) => {
    try {
      const match = url.match(/playlist\/([a-zA-Z0-9]+)/);
      if (match && match[1]) {
        return `https://open.spotify.com/embed/playlist/${match[1]}?utm_source=generator&theme=0`;
      }
    } catch (e) {
      // Ignora erro e usa padrão
    }
    return 'https://open.spotify.com/embed/playlist/37i9dQZF1DX76Wlfdnj7AP?utm_source=generator&theme=0';
  };

  useEffect(() => {
    const localConnected = window.localStorage.getItem('spotify_connected');
    const savedPlaylist = window.localStorage.getItem('spotify_user_playlist');

    if (localConnected === 'true') {
      setConectado(true);
    }
    if (savedPlaylist) {
      setPlaylistUrl(savedPlaylist);
      setPlaylistInput(savedPlaylist);
    }
  }, []);

  const handleConnect = () => {
    window.localStorage.setItem('spotify_connected', 'true');
    setConectado(true);
    toast('Spotify conectado com sucesso!');
  };

  const handleLogout = () => {
    window.localStorage.removeItem('spotify_connected');
    setConectado(false);
    toast('Conta desconectada do Spotify');
  };

  const handleSavePlaylist = (e) => {
    e.preventDefault();
    if (!playlistInput.includes('spotify.com/playlist/')) {
      toast('Insira um link de playlist válido do Spotify!');
      return;
    }
    window.localStorage.setItem('spotify_user_playlist', playlistInput);
    setPlaylistUrl(playlistInput);
    toast('Playlist atualizada com sucesso!');
  };

  return (
    <section className="space-y-4 p-4">
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center text-green-500 text-lg">
            <i className="fa-brands fa-spotify"></i>
          </div>
          <div>
            <h2 className="font-bold text-base text-white">Música & Treino</h2>
            <p className="text-xs text-gray-400">Ouça suas playlists sem sair do app</p>
          </div>
        </div>

        <div className="p-4 bg-gray-900/60 rounded-xl border border-gray-800 text-center space-y-3">
          {!conectado ? (
            <>
              <p className="text-xs text-gray-300">
                Conecte para liberar o player integrado de músicas para o seu treino.
              </p>
              <button
                onClick={handleConnect}
                className="w-full bg-green-500 text-black font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-green-400 transition-all cursor-pointer"
              >
                <i className="fa-brands fa-spotify"></i> Conectar com Spotify
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 text-green-500 text-xs font-bold">
                <i className="fa-solid fa-circle-check"></i> Conta Conectada
              </div>

              {/* Input para o usuário colar a própria playlist */}
              <form onSubmit={handleSavePlaylist} className="space-y-2 text-left">
                <label className="text-[11px] text-gray-300 font-medium block">
                  Cole o link da sua playlist do Spotify:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={playlistInput}
                    onChange={(e) => setPlaylistInput(e.target.value)}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-green-500"
                  />
                  <button
                    type="submit"
                    className="bg-gray-700 hover:bg-gray-600 text-white font-bold px-3 py-2 rounded-lg text-xs transition-all cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </form>
              
              {/* Player embutido dinâmico baseado na playlist salva do usuário */}
              <div className="rounded-xl overflow-hidden border border-gray-800 pt-1">
                <iframe
                  style={{ borderRadius: '12px' }}
                  src={getEmbedUrl(playlistUrl)}
                  width="100%"
                  height="152"
                  frameBorder="0"
                  allowFullScreen=""
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  title="Spotify Player"
                ></iframe>
              </div>

              <button
                onClick={handleLogout}
                className="text-xs text-red-400 hover:underline pt-1 cursor-pointer block mx-auto"
              >
                Desconectar conta
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
