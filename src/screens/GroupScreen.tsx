import { useState } from 'react';
import { PlusCircle, X, Plus, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';

export default function GroupScreen({ onNavigate }: { onNavigate: (s: string) => void }) {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [nomeGrupo, setNomeGrupo] = useState('');
  const [conviteNick, setConviteNick] = useState('');
  const [convidados, setConvidados] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function adicionarConvidado() {
    const val = conviteNick.trim().toLowerCase().replace('@', '');
    if (!val) return;
    if (val === profile?.nickname) return show('Você não pode convidar a si mesmo!', 'error');
    if (convidados.includes(val)) return show('Esse usuário já está na lista.', 'error');
    setConvidados((c) => [...c, val]);
    setConviteNick('');
  }

  function removerConvidado(idx: number) {
    setConvidados((c) => c.filter((_, i) => i !== idx));
  }

  async function criarGrupo() {
    if (!user || !profile) return;
    if (!nomeGrupo.trim()) return show('Digite o nome do grupo!', 'error');
    setBusy(true);

    // 1. Create group
    const { data: groupData, error: groupErr } = await supabase
      .from('groups')
      .insert({ nome: nomeGrupo.trim(), adm: profile.nickname, membros: [profile.nickname] })
      .select()
      .single();
    if (groupErr || !groupData) {
      setBusy(false);
      return show('Erro ao criar grupo.', 'error');
    }
    const gId = groupData.id;

    // 2. Add group id to user's profile
    await supabase
      .from('profiles')
      .update({ grupos: [...profile.grupos, gId] })
      .eq('id', user.id);

    // 3. Send invites
    if (convidados.length > 0) {
      const { data: convidadosData } = await supabase
        .from('profiles')
        .select('id')
        .in('nickname', convidados);
      if (convidadosData && convidadosData.length > 0) {
        const invites = convidadosData.map((c) => ({
          group_id: gId,
          group_name: nomeGrupo.trim(),
          sender_nickname: profile.nickname,
          invitee_uid: (c as { id: string }).id,
        }));
        await supabase.from('group_invites').insert(invites);
      }
    }

    setBusy(false);
    show('Grupo criado com sucesso!', 'success');
    setNomeGrupo('');
    setConvidados([]);
    await refreshProfile();
    onNavigate('sec-home');
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <PlusCircle className="w-6 h-6" /> Criar Grupo
        </h2>
      </div>

      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs text-gray-400">Nome do Grupo</label>
          <input
            type="text"
            value={nomeGrupo}
            onChange={(e) => setNomeGrupo(e.target.value)}
            placeholder="Ex: Monstrões do Treino"
            className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-gray-400">Convidar Amigo por Nickname (opcional)</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={conviteNick}
              onChange={(e) => setConviteNick(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && adicionarConvidado()}
              placeholder="Ex: carlos_12a"
              className="flex-1 bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
            />
            <button
              onClick={adicionarConvidado}
              className="bg-gray-800 text-brand px-4 py-2 rounded-lg text-xs font-bold border border-gray-700 hover:bg-gray-700 transition-colors flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        {convidados.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {convidados.map((nick, idx) => (
              <span
                key={nick}
                className="bg-gray-800 text-brand text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-gray-700"
              >
                @{nick}
                <button onClick={() => removerConvidado(idx)} className="text-red-400 hover:text-red-300">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <button
          onClick={criarGrupo}
          disabled={busy}
          className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Users className="w-4 h-4" />
          {busy ? 'Criando...' : 'Criar Grupo'}
        </button>
      </div>
    </div>
  );
}
