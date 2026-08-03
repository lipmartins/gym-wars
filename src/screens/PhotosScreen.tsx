import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { collection, addViewHolder, getDocs, query, where, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { Camera, Trash2, Upload, Image as ImageIcon } from 'lucide-react';

type Foto = {
  id: string;
  url: string;
  data: string;
  legenda?: string;
};

export default function PhotosScreen() {
  const { firebaseUser } = useAuth();
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [urlInput, setUrlInput] = useState('');
  const [legenda, setLegenda] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    async function carregarFotos() {
      if (!firebaseUser) return;
      try {
        const q = query(
          collection(db, 'fotos'),
          where('uid', '==', firebaseUser.uid),
          orderBy('criadoEm', 'desc')
        );
        const querySnapshot = await getDocs(q);
        const lista: Foto[] = [];
        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          lista.push({
            id: docSnap.id,
            url: data.url,
            data: data.data || new Date().toLocaleDateString(),
            legenda: data.legenda,
          });
        });
        setFotos(lista);
      } catch (error) {
        console.error('Erro ao carregar fotos:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarFotos();
  }, [firebaseUser]);

  const handleAddFoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !urlInput.trim()) return;
    setEnviando(true);

    try {
      const novaFoto = {
        uid: firebaseUser.uid,
        url: urlInput.trim(),
        legenda: legenda.trim(),
        data: new Date().toLocaleDateString('pt-BR'),
        criadoEm: Date.now(),
      };

      const docRef = await addDoc(collection(db, 'fotos'), novaFoto);
      setFotos([{ id: docRef.id, url: novaFoto.url, data: novaFoto.data, legenda: novaFoto.legenda }, ...fotos]);
      setUrlInput('');
      setLegenda('');
    } catch (error) {
      console.error('Erro ao adicionar foto:', error);
    } finally {
      setEnviando(false);
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'fotos', id));
      setFotos(fotos.filter((f) => f.id !== id));
    } catch (error) {
      console.error('Erro ao deletar foto:', error);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Camera className="w-5 h-5 text-brand" /> Evolução Física
          </h2>
          <p className="text-xs text-gray-400">Registre suas fotos e acompanhe seu progresso</p>
        </div>
      </div>

      <form onSubmit={handleAddFoto} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
          <Upload className="w-4 h-4 text-brand" /> Adicionar Registro
        </h3>
        <div>
          <input
            type="url"
            placeholder="URL da imagem (ex: https://...)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
            required
          />
        </div>
        <div>
          <input
            type="text"
            placeholder="Legenda (ex: Semana 4 - Cutting)"
            value={legenda}
            onChange={(e) => setLegenda(e.target.value)}
            className="w-full bg-darkBg border border-gray-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-brand"
          />
        </div>
        <button
          type="submit"
          disabled={enviando}
          className="w-full bg-brand text-darkBg font-bold py-2 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {enviando ? 'Salvando...' : 'Salvar Foto'}
        </button>
      </form>

      {carregando ? (
        <p className="text-center text-xs text-gray-400">Carregando fotos...</p>
      ) : fotos.length === 0 ? (
        <div className="bg-cardBg p-8 rounded-2xl border border-gray-800 text-center space-y-2">
          <ImageIcon className="w-10 h-10 text-gray-600 mx-auto" />
          <p className="text-sm text-gray-400">Nenhuma foto cadastrada ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {fotos.map((foto) => (
            <div key={foto.id} className="bg-cardBg rounded-xl border border-gray-800 overflow-hidden relative group">
              <img src={foto.url} alt={foto.legenda || 'Evolução'} className="w-full h-40 object-cover" />
              <div className="p-2.5">
                <p className="text-xs font-bold text-white truncate">{foto.legenda || 'Sem legenda'}</p>
                <p className="text-[10px] text-gray-400">{foto.data}</p>
              </div>
              <button
                onClick={() => handleDelete(foto.id)}
                className="absolute top-2 right-2 bg-red-500/80 hover:bg-red-500 text-white p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
