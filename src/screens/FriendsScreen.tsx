import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, query, where, addDoc } from 'firebase/firestore';
import { UserPlus, Users, Search, MessageSquare } from 'lucide-react';

type Usuario = {
  uid: string;
  nome: string;
  nickname: string;
  xp: number;
};

export default function FriendsScreen({ onNavigate }: { onNavigate: (target: string) => void }) {
  const { firebaseUser } = useAuth();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    async function carregarUsuarios() {
      try {
        const querySnapshot = await getDocs(collection(db, 'usuarios'));
        const lista: Usuario[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (docSnap.id !== firebaseUser?.uid) {
            lista.push({
              uid: docSnap.id,
              nome: data.nome || 'Atleta',
              nickname: data.nickname || 'usuario',
              xp: data.xp || 0,
            });
          }
        });
        setUsuarios(lista);
      } catch (error) {
        console.error('Erro ao carregar usuários:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarUsuarios();
  }, [firebaseUser]);

  const usuariosFiltrados = usuarios.filter(
    (u) =>
      u.nome.toLowerCase().includes(busca.toLowerCase()) ||
      u.nickname.toLowerCase().includes(busca.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-brand" /> Atletas e Amigos
        </h2>
        <p className="text-xs text-gray-400">Encontre outros guerreiros para interagir e competir</p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Buscar por nome ou nickname..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full bg-cardBg border border-gray-800 rounded-xl pl-9 pr-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
        />
      </div>

      {carregando ? (
        <p className="text-center text-xs text-gray-400">Carregando atletas...</p>
      ) : usuariosFiltrados.length === 0 ? (
        <div className="bg-cardBg p-8 rounded-2xl border border-gray-800 text-center space-y-2">
          <UserPlus className="w-10 h-10 text-gray-600 mx-auto" />
          <p className="text-sm text-gray-400">Nenhum atleta encontrado.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {usuariosFiltrados.map((usuario) => (
            <div
              key={usuario.uid}
              className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center justify-between"
            >
              <div>
                <h4 className="font-bold text-white text-sm">{usuario.nome}</h4>
                <p className="text-xs text-gray-400">@{usuario.nickname} • {usuario.xp} XP</p>
              </div>
              <button
                onClick={() => onNavigate(`chat:amigo:${usuario.nickname}`)}
                className="bg-brand/10 hover:bg-brand/20 text-brand px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Chat
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
