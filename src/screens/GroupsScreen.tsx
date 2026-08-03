import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, addDoc, query, where } from 'firebase/firestore';
import { Users, Plus, Shield } from 'lucide-react';

type Grupo = {
  id: string;
  nome: string;
  descricao: string;
  criadorUid: string;
};

export default function GroupsScreen({ onNavigate }: { onNavigate: (target: string) => void }) {
  const { firebaseUser } = useAuth();
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [nomeGrupo, setNomeGrupo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [criando, setCriando] = useState(false);

  useEffect(() => {
    async function carregarGrupos() {
      try {
        const querySnapshot = await getDocs(collection(db, 'grupos'));
        const lista: Grupo[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          lista.push({
            id: docSnap.id,
            nome: data.nome,
            descricao: data.descricao,
            criadorUid: data.criadorUid,
          });
        });
        setGrupos(lista);
      } catch (error) {
        console.error('Erro ao carregar grupos:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarGrupos();
  }, []);

  const handleCriarGrupo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !nomeGrupo.trim()) return;
    setCriando(true);

    try {
      const novoGrupo = {
        nome: nomeGrupo.trim(),
        descricao: descricao.trim(),
        criadorUid: firebaseUser.uid,
        criadoEm: Date.now(),
      };

      const docRef = await addDoc(collection(db, 'grupos'), novoGrupo);
      setGrupos([...grupos, { id: docRef.id, ...novoGrupo }]);
      setNomeGrupo('');
      setDescricao('');
    } catch (error) {
      console.error('Erro ao criar grupo:', error);
    } finally {
      setCriando(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-brand" /> Guildas e Grupos
        </h2>
        <p className="text-xs text-gray-400">Treine junto com seus amigos e evoluam em equipe</p>
      </div>

      <form onSubmit={handleCriarGrupo} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-brand" /> Criar Novo Grupo
        </h3>
        <div>
          <input
            type="text"
            placeholder="Nome do Grupo"
            value={nomeGrupo}
            onChange={(e) => setNomeGrupo(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
            required
          />
        </div>
        <div>
          <input
            type="text"
            placeholder="Descrição curta"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          />
        </div>
        <button
          type="submit"
          disabled={criando}
          className="w-full bg-brand text-darkBg font-bold py-2 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {criando ? 'Criando...' : 'Criar Grupo'}
        </button>
      </form>

      {carregando ? (
        <p className="text-center text-xs text-gray-400">Carregando grupos...</p>
      ) : grupos.length === 0 ? (
        <div className="bg-cardBg p-8 rounded-2xl border border-gray-800 text-center space-y-2">
          <Shield className="w-10 h-10 text-gray-600 mx-auto" />
          <p className="text-sm text-gray-400">Nenhum grupo encontrado.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {grupos.map((grupo) => (
            <div
              key={grupo.id}
              onClick={() => onNavigate(`chat:grupo:${grupo.id}:${encodeURIComponent(grupo.nome)}`)}
              className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center justify-between cursor-pointer hover:border-brand/50 transition-colors"
            >
              <div>
                <h4 className="font-bold text-white text-sm">{grupo.nome}</h4>
                <p className="text-xs text-gray-400 mt-0.5">{grupo.descricao || 'Sem descrição'}</p>
              </div>
              <span className="text-xs bg-brand/10 text-brand px-3 py-1.5 rounded-lg font-semibold">
                Abrir Chat
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
