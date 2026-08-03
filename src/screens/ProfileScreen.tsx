import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Shield, Award, Flame, User, Save } from 'lucide-react';
import { calcularProgressoRPG } from '../lib/constants';

export default function ProfileScreen() {
  const { firebaseUser, usuarioDados, atualizarUsuario } = useAuth();
  const [nome, setNome] = useState(usuarioDados?.nome || '');
  const [nickname, setNickname] = useState(usuarioDados?.nickname || '');
  const [objetivo, setObjetivo] = useState(usuarioDados?.objetivo || 'Emagrecer');
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    if (usuarioDados) {
      setNome(usuarioDados.nome || '');
      setNickname(usuarioDados.nickname || '');
      setObjetivo(usuarioDados.objetivo || 'Emagrecer');
    }
  }, [usuarioDados]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSalvando(true);
    setMensagem('');

    try {
      const userRef = doc(db, 'usuarios', firebaseUser.uid);
      const novosDados = { nome, nickname, objetivo };
      await updateDoc(userRef, novosDados);
      atualizarUsuario(novosDados);
      setMensagem('Perfil atualizado com sucesso!');
    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      setMensagem('Erro ao salvar alterações.');
    } finally {
      setSalvando(false);
    }
  };

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0);

  return (
    <div className="space-y-6 pb-10">
      <div className="bg-cardBg p-5 rounded-2xl border border-gray-800 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-brand/20 border border-brand/40 flex items-center justify-center text-brand font-bold text-2xl">
          {nome ? nome.charAt(0).toUpperCase() : <User className="w-8 h-8" />}
        </div>
        <div>
          <h2 className="text-xl font-bold text-white">{nome || 'Atleta'}</h2>
          <p className="text-sm text-gray-400">@{nickname || 'usuario'}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs bg-brand/20 text-brand px-2 py-0.5 rounded-md font-semibold">
              Nível {rpg.nivel}
            </span>
            <span className="text-xs text-gray-400">{usuarioDados?.xp || 0} XP</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-3">
          <Flame className="w-6 h-6 text-orange-500" />
          <div>
            <p className="text-xs text-gray-400">Streak Atual</p>
            <p className="text-lg font-bold text-white">{usuarioDados?.streak || 0} dias</p>
          </div>
        </div>
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-3">
          <Award className="w-6 h-6 text-yellow-500" />
          <div>
            <p className="text-xs text-gray-400">Treinos Totais</p>
            <p className="text-lg font-bold text-white">{usuarioDados?.treinosTotal || 0}</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-cardBg p-5 rounded-2xl border border-gray-800 space-y-4">
        <h3 className="font-bold text-white text-md flex items-center gap-2">
          <Shield className="w-4 h-4 text-brand" /> Editar Perfil
        </h3>

        {mensagem && (
          <p className={`text-xs p-2 rounded-lg ${mensagem.includes('sucesso') ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            {mensagem}
          </p>
        )}

        <div>
          <label className="block text-xs text-gray-400 mb-1">Nome</label>
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">Nickname</label>
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">Objetivo</label>
          <select
            value={objetivo}
            onChange={(e) => setObjetivo(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          >
            <option value="Emagrecer">Emagrecer</option>
            <option value="Hipertrofia">Hipertrofia</option>
            <option value="Resistência">Resistência</option>
            <option value="Saúde Geral">Saúde Geral</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={salvando}
          className="w-full bg-brand text-darkBg font-bold py-2.5 rounded-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2 text-sm"
        >
          <Save className="w-4 h-4" /> {salvando ? 'Salvando...' : 'Salvar Alterações'}
        </button>
      </form>
    </div>
  );
}
