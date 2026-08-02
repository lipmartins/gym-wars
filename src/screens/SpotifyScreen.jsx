import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';

export default function SpotifyScreen() {
  const toast = useToast();
  const [conectado, setConectado] = useState(false);
  const [token, setToken] = useState(null);

  const CLIENT_ID = '5e49de170d9b412698432069bd1e686f';
  const REDIRECT_URI = window.location.origin + window.location.pathname;
  const SCOPES = 'user-read-playback-state user-modify-playback-state streaming user-read-email user-read-private';

  useEffect(() => {
    const hash = window.location.hash;
    let localToken = window.localStorage.getItem('spotify_token');

    if (!localToken && hash) {
      localToken = hash.substring(1).split('&').find(elem => elem.startsWith('access_token'))?.split('=')[1];
      if (localToken) {
        window.location.hash = '';
        window.localStorage.setItem('spotify_token', localToken);
      }
    }

    if (localToken) {
      setToken(localToken);
      setConectado(true);
    }
  }, []);

  const handleLogin = () => {
    const authUrl = `https://accounts.spotify.com/authorize?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&scope=${encodeURIComponent(SCOPES)}&response_type=token&show_dialog=true`;
    window.location.href = authUrl;
  };

  const handleLogout = () => {
    window.localStorage.removeItem('spotify_token');
    setToken(null);
    setConectado(false);
    toast('Conta desconectada do Spotify');
  };

  const playPlaylist = () => {
    toast('Abrindo playlist no Spotify...');
    // Abre a busca ou player oficial do Spotify na web/app
    window.open('https://open.spotify.com', '_blank');
  };

  return (
    <section className="space-y-4">
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center text-green-500 text-lg">
            <i className="fa-brands fa-spotify"></i>
          </div>
          <div>
            <h2 className="font-bold text-base text-white">Música & Treino</h2>
            <p className="text-xs text-gray-400">Conecte o Spotify para controlar suas músicas</p>
          </div>
        </div>

        <div className="p-4 bg-gray-900/60 rounded-xl border border-gray-800 text-center space-y-3">
          {!conectado ? (
            <>
              <p className="text-xs text-gray-300">
                Aumente o foco nos treinos ouvindo suas playlists favoritas diretamente por aqui.
              </p>
              <button
                onClick={handleLogin}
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
              <div className="p-3 bg-gray-800/50 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-3 text-left">
                  <div className="w-10 h-10 bg-gray-700 rounded flex items-center justify-center text-gray-400">
                    <i className="fa-solid fa-music"></i>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Foco Total - Academia</p>
                    <p className="text-[10px] text-gray-400">Playlist recomendada</p>
                  </div>
                </div>
                <button
                  onClick={playPlaylist}
                  className="w-9 h-9 bg-green-500 text-black rounded-full flex items-center justify-center hover:scale-105 transition-all cursor-pointer shadow-lg shadow-green-500/20"
                >
                  <i className="fa-solid fa-play text-xs"></i>
                </button>
              </div>
              <button
                onClick={handleLogout}
                className="text-xs text-red-400 hover:underline pt-2 cursor-pointer"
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
