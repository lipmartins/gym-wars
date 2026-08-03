import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, addDoc, query, where, deleteDoc, doc } from 'firebase/firestore';
import { UserPlus, Check, X, Send } from 'lucide-react';

type Convite = {
  id: string;
  remetenteUid: string;
  remetenteNome?: string;
  status: string;
};

export default function InvitesScreen() {
  const { firebaseUser } = useAuth();
  const [convites, setConvites] = useState<Convite[]>([]);
  const [destinatarioNickname, setDestinatarioNickname] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    async function carregarConvites() {
      if (!firebaseUser) return;
      try {
        const q = query(
          collection(db, 'convites'),
          where('destinatarioUid', '==', firebaseUser.uid),
          where('status', '==', 'pendente')
        );
        const querySnapshot = await getDocs(q);
        const lista: Convite[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          lista.push({
            id: docSnap.id,
            remetenteUid: data.remetenteUid,
            remetenteNome: data.remetenteNome || 'Atleta',
            status: data.status,
          });
        });
        setConvites(lista);
      } catch (error) {
        console.error('Erro ao carregar convites:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarConvites();
  }, [firebaseUser]);

  const handleEnviarConvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !destinatarioNickname.trim()) return;
    setEnviando(true);
    setMensagem('');

    try {
      // Buscar usuário pelo nickname
      const q = query(collection(db, 'usuarios'), where('nickname', '==', destinatarioNickname.trim().toLowerCase()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setMensagem('Usuário não encontrado.');
        setEnviando(false);
        return;
      }

      const destinatarioDoc = querySnapshot.docs[0];
      const destinatarioUid = destinatarioDoc.id;

      if (destinatarioUid === firebaseUser.uid) {
        setMensagem('Você não pode se convidar.');
        setEnviando(false);
        return;
      }

      await addDoc(collection(db, 'convites'), {
        remetenteUid: firebaseUser.uid,
        remetenteNome: firebaseUser.displayName || 'Atleta',
        destinatarioUid,
        status: 'pendente',
        criadoEm: Date.now(),
      });

      setMensagem('Convite enviado com sucesso!');
      setDestinatarioNickname('');
    } catch (error) {
      console.error('Erro ao enviar convite:', error);
      setMensagem('Erro ao enviar convite.');
    } finally {
      setEnviando(false);
    }
  };

  const handleDeletarConvite = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'convites', id));
      setConvites(convites.filter((c) => c.id !== id));
    } catch (error) {
      console.error('Erro ao remover convite:', error);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-brand" /> Convites de Amizade
        </h2>
        <p className="text-xs text-gray-400">Adicione amigos pelo nickname</p>
      </div>

      <form onSubmit={handleEnviarConvite} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
          <Send className="w-4 h-4 text-brand" /> Enviar Convite
        </h3>

        {mensagem && (
          <p className={`text-xs p-2 rounded-lg ${mensagem.includes('sucesso') ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
            {mensagem}
          </p>
        )}

        <div>
          <input
            type="text"
            placeholder="Nickname do atleta (ex: joao123)"
            value={destinatarioNickname}
            onChange={(e) => setDestinatarioNickname(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
            required
          />
        </div>
        <button
          type="submit"
          disabled={enviando}
          className="w-full bg-brand text-darkBg font-bold py-2 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {enviando ? 'Enviando...' : 'Enviar Convite'}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white">Convites Recebidos</h3>
        {carregando ? (
          <p className="text-center text-xs text-gray-400">Carregando convites...</p>
        ) : convites.length === 0 ? (
          <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center">
            <p className="text-xs text-gray-400">Nenhum convite pendente.</p>
          </div>
        ) : (
          convites.map((convite) => (
            <div key={convite.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-white">{convite.remetenteNome}</p>
                <p className="text-xs text-gray-400">Quer ser seu amigo no app</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDeletarConvite(convite.id)}
                  className="bg-green-500/20 hover:bg-green-500/30 text-green-400 p-2 rounded-xl transition-colors"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDeletarConvite(convite.id)}
                  className="bg-red-500/20 hover:bg-red-500/30 text-red-400 p-2 rounded-xl transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
