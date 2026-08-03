import { useState } from 'react';
import { UserPlus, MessageCircle, Users, AtSign } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase, type Profile } from '@/lib/supabase';

export default function FriendsScreen({ onNavigate }: { onNavigate: (s: string) => void }) {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [nick, setNick] = useState('');
  const [busy, setBusy] = useState(false);

  async function adicionarAmigo() {
    if (!user || !profile) return;
    const val = nick.trim().toLowerCase().replace('@', '');
    if (!val) return show('Digite um nickname!', 'error');
    if (val === profile.nickname) return show('Você não pode adicionar a si mesmo!', 'error');
    if (profile.amigos.includes(val)) return show('Esse amigo já está na sua lista.', 'error');

    setBusy(true);
    const { data } = await supabase.from('profiles').select('nickname').eq('nickname', val).maybeSingle();
    if (!data) {
      setBusy(false);
      return show('Usuário não encontrado com esse nickname!', 'error');
    }
    const { error } = await supabase
      .from('profiles')
      .update({ amigos: [...profile.amigos, val] })
      .eq('id', user.id);
    setBusy(false);
    if (error) return show('Erro ao adicionar amigo.', 'error');
    setNick('');
    show(`@${val} foi adicionado!`, 'success');
    await refreshProfile();
  }

  const amigos = profile?.amigos ?? [];

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className="text-2xl font-bold text-brand">Amigos & Mensagens</h2>
      </div>

      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <label className="text-xs text-gray-400 flex items-center gap-1.5">
          <AtSign className="w-3.5 h-3.5" /> Adicionar Amigo por Nickname
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && adicionarAmigo()}
            placeholder="Ex: carlos_12a"
            className="flex-1 bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
          />
          <button
            onClick={adicionarAmigo}
            disabled={busy}
            className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
          >
            <UserPlus className="w-3.5 h-3.5" /> Adicionar
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold text-gray-300 text-sm flex items-center gap-2">
          <Users className="w-4 h-4" /> Seus Amigos
        </h3>
        {amigos.length === 0 ? (
          <p className="text-xs text-gray-500">Nenhum amigo adicionado ainda.</p>
        ) : (
          <div className="space-y-2">
            {amigos.map((a) => (
              <div
                key={a}
                className="bg-cardBg p-3 rounded-xl border border-gray-800 flex justify-between items-center hover:border-brand/30 transition-colors"
              >
                <span className="text-sm font-medium text-white">@{a}</span>
                <button
                  onClick={() => onNavigate(`chat:amigo:${a}`)}
                  className="text-xs bg-brand text-black font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 hover:opacity-90"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Mensagem
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
