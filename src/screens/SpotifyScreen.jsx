import React, { useState } from 'react';
import { useToast } from '../context/ToastContext';

export default function SpotifyScreen() {
  const toast = useToast();
  const [conectadoSpotify, setConectadoSpotify] = useState(false);
  const [conectadoTotalPass, setConectadoTotalPass] = useState(false);
  const [tokenTotalPass, setTokenTotalPass] = useState('');

  return (
    <section className="space-y-4">
      {/* Seção do Spotify */}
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
          {!conectadoSpotify ? (
            <>
              <p className="text-xs text-gray-300">
                Aumente o foco nos treinos ouvindo suas playlists favoritas diretamente por aqui.
              </p>
              <button
                onClick={() => {
                  setConectadoSpotify(true);
                  toast('Spotify conectado com sucesso!');
                }}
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
                  onClick={() => toast('Reproduzindo playlist...')}
                  className="w-9 h-9 bg-green-500 text-black rounded-full flex items-center justify-center hover:scale-105 transition-all cursor-pointer"
                >
                  <i className="fa-solid fa-play text-xs"></i>
                </button>
              </div>
              <button
                onClick={() => setConectadoSpotify(false)}
                className="text-xs text-red-400 hover:underline pt-2 cursor-pointer"
              >
                Desconectar conta
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Seção do TotalPass */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-400 text-lg">
            <i className="fa-solid fa-id-card"></i>
          </div>
          <div>
            <h2 className="font-bold text-base text-white">TotalPass</h2>
            <p className="text-xs text-gray-400">Vincule sua conta para validar check-ins automaticamente</p>
          </div>
        </div>

        <div className="p-4 bg-gray-900/60 rounded-xl border border-gray-800 text-center space-y-3">
          {!conectadoTotalPass ? (
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Digite seu token ou ID TotalPass"
                value={tokenTotalPass}
                onChange={(e) => setTokenTotalPass(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-white p-2.5 rounded-lg text-xs outline-none focus:border-brand"
              />
              <button
                onClick={() => {
                  if (!tokenTotalPass.trim()) {
                    toast('Digite um token válido!', 'error');
                    return;
                  }
                  setConectadoTotalPass(true);
                  toast('TotalPass vinculado com sucesso!');
                }}
                className="w-full bg-blue-600 text-white font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-blue-500 transition-all cursor-pointer"
              >
                <i className="fa-solid fa-link"></i> Vincular TotalPass
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 text-blue-400 text-xs font-bold">
                <i className="fa-solid fa-circle-check"></i> TotalPass Vinculado
              </div>
              <p className="text-[11px] text-gray-400">
                Seu check-in diário na academia está pronto para ser validado pela sua assinatura TotalPass.
              </p>
              <button
                onClick={() => {
                  setConectadoTotalPass(false);
                  setTokenTotalPass('');
                }}
                className="text-xs text-red-400 hover:underline cursor-pointer"
              >
                Desvincular TotalPass
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
