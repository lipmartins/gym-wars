import { useRef, useState } from 'react';
import { Images, Plus, Clock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase, type FotoHistorico } from '@/lib/supabase';

const TIPOS = [
  { id: 'frente', label: 'Frente' },
  { id: 'lado', label: 'Lado' },
  { id: 'costas', label: 'Costas' },
] as const;

export default function PhotosScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [busyTipo, setBusyTipo] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});

  async function salvarFoto(e: React.ChangeEvent<HTMLInputElement>, tipo: string) {
    const file = e.target.files?.[0];
    if (!file || !user || !profile) return;
    setBusyTipo(tipo);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const novaEntrada: FotoHistorico = {
        tipo,
        url: base64,
        data: new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      };
      const historico = [novaEntrada, ...(profile.historico_fotos || [])];
      const { error } = await supabase.from('profiles').update({ historico_fotos: historico }).eq('id', user.id);
      setBusyTipo(null);
      if (error) return show('Erro ao salvar foto.', 'error');
      show(`Foto de ${tipo} salva no histórico!`, 'success');
      await refreshProfile();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  const historico = profile?.historico_fotos || [];

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <Images className="w-6 h-6" /> Evolução Corporal
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          Registre fotos de Frente, Lado e Costas. Cada foto é salva com data sem apagar o histórico anterior!
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {TIPOS.map((t) => (
          <div key={t.id} className="bg-cardBg p-3 rounded-2xl border border-gray-800 text-center space-y-2">
            <span className="text-xs font-bold text-gray-300 block">{t.label}</span>
            <input
              type="file"
              ref={(el) => { refs.current[t.id] = el; }}
              accept="image/*"
              className="hidden"
              onChange={(e) => salvarFoto(e, t.id)}
            />
            <button
              onClick={() => refs.current[t.id]?.click()}
              disabled={busyTipo === t.id}
              className="w-full bg-brand text-black font-bold text-xs py-2 rounded-lg flex items-center justify-center gap-1 hover:opacity-90 disabled:opacity-50"
            >
              {busyTipo === t.id ? '...' : (<><Plus className="w-3 h-3" /> Foto</>)}
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-3 pt-2">
        <h3 className="font-bold text-sm text-gray-300 flex items-center gap-2">
          <Clock className="w-4 h-4 text-brand" /> Histórico Registrado
        </h3>
        {historico.length === 0 ? (
          <p className="text-xs text-gray-500">Nenhuma foto registrada ainda.</p>
        ) : (
          <div className="space-y-3">
            {historico.map((item, idx) => (
              <div key={idx} className="bg-cardBg p-3 rounded-2xl border border-gray-800 flex gap-3 items-center">
                <img src={item.url} alt={item.tipo} className="w-16 h-16 rounded-lg object-cover border border-gray-700" />
                <div className="flex-1 text-xs">
                  <span className="font-bold text-brand uppercase block">{item.tipo}</span>
                  <span className="text-gray-400 block mt-1">{item.data}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
