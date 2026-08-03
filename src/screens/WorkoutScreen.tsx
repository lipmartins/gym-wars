import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, addDoc, doc, updateDoc, increment } from 'firebase/firestore';
import { Dumbbell, CheckCircle2, Flame, Trophy } from 'lucide-react';

export default function WorkoutScreen({ onNavigate }: { onNavigate: (target: string) => void }) {
  const { firebaseUser, usuarioDados, atualizarUsuario } = useAuth();
  const [tipoTreino, setTipoTreino] = useState('Musculação');
  const [duracao, setDuracao] = useState('45');
  const [salvando, setSalvando] = useState(false);
  const [sucesso, setSucesso] = useState(false);

  const handleSalvarTreino = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSalvando(true);
    setSucesso(false);

    try {
      const xpGanho = 100;
      const novoXp = (usuarioDados?.xp || 0) + xpGanho;
      const novoTreinosTotal = (usuarioDados?.treinosTotal || 0) + 1;
      const novoStreak = (usuarioDados?.streak || 0) + 1;

      // Salvar histórico de treino
      await addDoc(collection(db, 'treinos'), {
        uid: firebaseUser.uid,
        tipo: tipoTreino,
        duracao: Number(duracao),
        xpGanho,
        criadoEm: Date.now(),
      });

      // Atualizar dados do usuário
      const userRef = doc(db, 'usuarios', firebaseUser.uid);
      await updateDoc(userRef, {
        xp: novoXp,
        treinosTotal: novoTreinosTotal,
        streak: novoStreak,
      });

      atualizarUsuario({
        xp: novoXp,
        treinosTotal: novoTreinosTotal,
        streak: novoStreak,
      });

      setSucesso(true);
    } catch (error) {
      console.error('Erro ao salvar treino:', error);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Dumbbell className="w-5 h-5 text-brand" /> Registrar Treino
        </h2>
        <p className="text-xs text-gray-400">Conclua seu treino para ganhar XP e subir de nível</p>
      </div>

      {sucesso && (
        <div className="bg-green-500/20 border border-green-500/40 p-4 rounded-2xl flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-green-400 shrink-0" />
          <div>
            <h4 className="font-bold text-green-400 text-sm">Treino Registrado com Sucesso!</h4>
            <p className="text-xs text-green-300/80">+100 XP adicionados ao seu perfil.</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSalvarTreino} className="bg-cardBg p-5 rounded-2xl border border-gray-800 space-y-4">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Tipo de Treino</label>
          <select
            value={tipoTreino}
            onChange={(e) => setTipoTreino(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          >
            <option value="Musculação">Musculação</option>
            <option value="Cardio">Cardio / Corrida</option>
            <option value="Crossfit">Crossfit</option>
            <option value="Funcional">Funcional</option>
            <option value="Artes Marciais">Artes Marciais</option>
          </select>
        </div>

        <div>
          <label className="block text-xs text-gray-400 mb-1">Duração (minutos)</label>
          <input
            type="number"
            value={duracao}
            onChange={(e) => setDuracao(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
            required
            min="1"
          />
        </div>

        <div className="bg-darkBg p-4 rounded-xl border border-gray-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-yellow-500" />
            <span className="text-xs text-gray-300">Recompensa estimada:</span>
          </div>
          <span className="text-xs font-bold text-brand">+100 XP</span>
        </div>

        <button
          type="submit"
          disabled={salvando}
          className="w-full bg-brand text-darkBg font-bold py-2.5 rounded-xl hover:opacity-90 transition-opacity text-sm"
        >
          {salvando ? 'Registrando...' : 'Concluir e Salvar Treino'}
        </button>
      </form>
    </div>
  );
}
