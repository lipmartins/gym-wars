import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, addDoc, query, where, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { Target, Plus, Trash2, CheckCircle2, Circle } from 'lucide-react';

type Meta = {
  id: string;
  titulo: string;
  concluida: boolean;
};

export default function GoalsScreen() {
  const { firebaseUser } = useAuth();
  const [metas, setMetas] = useState<Meta[]>([]);
  const [novaMeta, setNovaMeta] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    async function carregarMetas() {
      if (!firebaseUser) return;
      try {
        const q = query(collection(db, 'metas'), where('uid', '==', firebaseUser.uid));
        const querySnapshot = await getDocs(q);
        const lista: Meta[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          lista.push({
            id: docSnap.id,
            titulo: data.titulo,
            concluida: data.concluida || false,
          });
        });
        setMetas(lista);
      } catch (error) {
        console.error('Erro ao carregar metas:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarMetas();
  }, [firebaseUser]);

  const handleAddMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !novaMeta.trim()) return;
    setEnviando(true);

    try {
      const metaObj = {
        uid: firebaseUser.uid,
        titulo: novaMeta.trim(),
        concluida: false,
        criadoEm: Date.now(),
      };

      const docRef = await addDoc(collection(db, 'metas'), metaObj);
      setMetas([...metas, { id: docRef.id, titulo: metaObj.titulo, concluida: false }]);
      setNovaMeta('');
    } catch (error) {
      console.error('Erro ao adicionar meta:', error);
    } finally {
      setEnviando(false);
    }
  };

  const handleToggleConcluida = async (id: string, concluidaAtual: boolean) => {
    try {
      const metaRef = doc(db, 'metas', id);
      await updateDoc(metaRef, { concluida: !concluidaAtual });
      setMetas(metas.map((m) => (m.id === id ? { ...m, concluida: !concluidaAtual } : m)));
    } catch (error) {
      console.error('Erro ao atualizar meta:', error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'metas', id));
      setMetas(metas.filter((m) => m.id !== id));
    } catch (error) {
      console.error('Erro ao deletar meta:', error);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Target className="w-5 h-5 text-brand" /> Metas e Desafios
        </h2>
        <p className="text-xs text-gray-400">Defina seus objetivos e conquiste-os um a um</p>
      </div>

      <form onSubmit={handleAddMeta} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-brand" /> Nova Meta
        </h3>
        <div>
          <input
            type="text"
            placeholder="Ex: Treinar 4 vezes na semana"
            value={novaMeta}
            onChange={(e) => setNovaMeta(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
            required
          />
        </div>
        <button
          type="submit"
          disabled={enviando}
          className="w-full bg-brand text-darkBg font-bold py-2 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {enviando ? 'Adicionando...' : 'Adicionar Meta'}
        </button>
      </form>

      {carregando ? (
        <p className="text-center text-xs text-gray-400">Carregando metas...</p>
      ) : metas.length === 0 ? (
        <div className="bg-cardBg p-8 rounded-2xl border border-gray-800 text-center space-y-2">
          <Target className="w-10 h-10 text-gray-600 mx-auto" />
          <p className="text-sm text-gray-400">Nenhuma meta cadastrada.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {metas.map((meta) => (
            <div
              key={meta.id}
              className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center justify-between"
            >
              <div
                onClick={() => handleToggleConcluida(meta.id, meta.concluida)}
                className="flex items-center gap-3 cursor-pointer flex-1"
              >
                {meta.concluida ? (
                  <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-gray-500 shrink-0" />
                )}
                <span className={`text-sm ${meta.concluida ? 'line-through text-gray-500' : 'text-white'}`}>
                  {meta.titulo}
                </span>
              </div>
              <button
                onClick={() => handleDelete(meta.id)}
                className="text-gray-500 hover:text-red-400 p-1 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
