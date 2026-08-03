import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, collection, addDocs, getDocs, query, orderBy } from 'firebase/firestore';
import { Users, Send, MessageSquare } from 'lucide-react';

type Mensagem = {
  id: string;
  autorNome: string;
  texto: string;
  criadoEm: number;
};

export default function GroupScreen({ grupoId }: { grupoId: string }) {
  const { firebaseUser } = useAuth();
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [novoTexto, setNovoTexto] = useState('');
  const [grupoNome, setGrupoNome] = useState('Guilda');
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    async function carregarDadosGrupo() {
      try {
        const docRef = doc(db, 'grupos', grupoId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setGrupoNome(docSnap.data().nome || 'Guilda');
        }

        const q = query(collection(db, 'grupos', grupoId, 'mensagens'), orderBy('criadoEm', 'asc'));
        const querySnapshot = await getDocs(q);
        const lista: Mensagem[] = [];
        querySnapshot.forEach((d) => {
          const data = d.data();
          lista.push({
            id: d.id,
            autorNome: data.autorNome || 'Atleta',
            texto: data.texto,
            criadoEm: data.criadoEm || Date.now(),
          });
        });
        setMensagens(lista);
      } catch (error) {
        console.error('Erro ao carregar chat do grupo:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarDadosGrupo();
  }, [grupoId]);

  const handleEnviarMensagem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !novoTexto.trim()) return;
    setEnviando(true);

    try {
      const msgObj = {
        autorUid: firebaseUser.uid,
        autorNome: firebaseUser.displayName || 'Atleta',
        texto: novoTexto.trim(),
        criadoEm: Date.now(),
      };

      const docRef = await addDocs(collection(db, 'grupos', grupoId, 'mensagens'), msgObj);
      setMensagens([...mensagens, { id: docRef.id, ...msgObj }]);
      setNovoTexto('');
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-4 pb-10 flex flex-col h-[calc(100vh-120px)]">
      <div className="flex items-center gap-2 border-b border-gray-800 pb-3">
        <Users className="w-5 h-5 text-brand" />
        <h2 className="text-lg font-bold text-white">{grupoNome}</h2>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-2">
        {carregando ? (
          <p className="text-center text-xs text-gray-400">Carregando mensagens...</p>
        ) : mensagens.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <MessageSquare className="w-8 h-8 text-gray-600 mx-auto" />
            <p className="text-xs text-gray-400">Nenhuma mensagem ainda. Inicie a conversa!</p>
          </div>
        ) : (
          mensagens.map((msg) => (
            <div key={msg.id} className="bg-cardBg p-3 rounded-xl border border-gray-800 space-y-1">
              <span className="text-[10px] font-bold text-brand">{msg.autorNome}</span>
              <p className="text-xs text-white">{msg.texto}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleEnviarMensagem} className="flex gap-2 pt-2">
        <input
          type="text"
          placeholder="Digite sua mensagem..."
          value={novoTexto}
          onChange={(e) => setNovoTexto(e.target.value)}
          className="flex-1 bg-cardBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          required
        />
        <button
          type="submit"
          disabled={enviando}
          className="bg-brand text-darkBg px-4 py-2 rounded-xl font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
