import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';

export default function SpotifyScreen() {
  const toast = useToast();
  const [conectado, setConectado] = useState(false);

  const CLIENT_ID = '3e9e383c03644ecd8e0f7e8dae464221';
  const REDIRECT_URI = 'https://gym-wars-theta.vercel.app';
  const SCOPES = 'user-read-playback-state user-modify-playback-state streaming user-read-email user-read-private';

  useEffect(() => {
    // 1. Verifica se a página atual é o pop-up de retorno com o código do Spotify
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');

    if (code) {
      // Se abriu como pop-up, envia o código para a aba principal (pai) e fecha o pop-up sozinho
      if (window.opener) {
        window.opener.postMessage({ type: 'SPOTIFY_AUTH_CODE', code }, window.location.origin);
        window.close();
      }
    }

    // 2. Verifica se já está conectado via localStorage
    const localConnected = window.localStorage.getItem('spotify_connected');
    if (localConnected === 'true') {
      setConectado(true);
    }

    // 3. Escuta a mensagem enviada pelo pop-up na aba principal
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === 'SPOTIFY_AUTH_CODE') {
        window.localStorage.setItem('spotify_connected', 'true');
        setConectado(true);
        toast('Spotify conectado com sucesso!');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleLogin = () => {
    const state = Math.random().toString(36).substring(2);
    const authUrl = `https://accounts.spotify.com/authorize?client_id=${CLIENT_ID}&response_type=code&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&scope=${encodeURIComponent(SCOPES)}&state=${state}&show_dialog=true`;

    // Abre a tela de login do Spotify em um pop-up centralizado sem sair da página atual
    const width = 450;
    const height = 700;
    const left = window.screen.width / 2 - width / 2;
    const top = window.screen.height / 2 - height / 2;

    window.open(
      authUrl,
      'SpotifyAuth',
      `toolbar=no,location=no,directories=no,status=no,menubar=no,scrollbars=yes,resizable=no,copyhistory=no,width=${width},height=${height},top=${top},left=${left}`
    );
  };

  const handleLogout = () => {
    window.localStorage.removeItem('spotify_connected');
    setConectado(false);
    toast('Conta desconectada do Spotify');
  };

  const playPlaylist = () => {
    toast('Abrindo player no Spotify...');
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
