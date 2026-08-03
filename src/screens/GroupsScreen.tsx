import { useEffect, useState } from 'react';
import { Shield, Plus, Loader2, MessageCircle, X, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase, type Group } from '@/lib/supabase';

export default function GroupsScreen({ onNavigate }: { onNavigate: (s: string) => void }) {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [groups, setGroups] = useState<Group[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadGroups();
  }, [profile?.grupos]);

  async function loadGroups() {
    if (!profile || profile.grupos.length === 0) {
      setGroups([]);
      return;
    }
    const { data } = await supabase.from('groups').select('*').in('id', profile.grupos);
    setGroups((data as Group[]) ?? []);
  }

  async function criarGrupo() {
    if (!user || !profile) return;
    const nome = prompt('Digite o nome do novo Clã:');
    if (!nome?.trim()) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('groups')
      .insert({ nome: nome.trim(), adm: profile.nickname, membros: [profile.nickname] })
      .select()
      .single();
    if (error || !data) {
      setBusy(false);
      return show('Erro ao criar clã.', 'error');
    }
    await supabase
      .from('profiles')
      .update({ grupos: [...profile.grupos, data.id] })
      .eq('id', user.id);
    setBusy(false);
    show(`Clã "${nome.trim()}" criado com sucesso!`, 'success');
    await refreshProfile();
  }

  async function adicionarMembro(grupoId: string) {
    const nick = prompt('Digite o nickname do amigo para adicionar ao clã:');
    if (!nick?.trim()) return;
    const nickClean = nick.trim().toLowerCase();
    const { error } = await supabase.rpc('add_clan_member', { p_group_id: grupoId, p_nickname: nickClean });
    if (error) return show('Erro ao adicionar membro: ' + (error.message.includes('not found') ? 'Usuário não encontrado!' : 'Sem permissão.'), 'error');
    show(`@${nickClean} foi adicionado ao clã!`, 'success');
    loadGroups();
  }

  async function removerMembro(grupoId: string, nickMembro: string) {
    if (!confirm(`Remover @${nickMembro} do clã?`)) return;
    const { error } = await supabase.rpc('remove_clan_member', { p_group_id: grupoId, p_nickname: nickMembro });
    if (error) return show('Erro ao remover membro.', 'error');
    show(`@${nickMembro} foi removido do clã.`, 'success');
    loadGroups();
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <Shield className="w-6 h-6" /> Clãs & Grupos
        </h2>
        <button
          onClick={criarGrupo}
          disabled={busy}
          className="bg-brand text-black font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Criar Clã
        </button>
      </div>

      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">Seus Clãs</h3>
        {groups.length === 0 ? (
          <p className="text-xs text-gray-500">Você ainda não participa de nenhum clã.</p>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => {
              const souLider = g.adm === profile?.nickname;
              return (
                <div key={g.id} className="bg-darkBg p-3 rounded-xl border border-gray-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-sm text-brand flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" /> {g.nome}
                      </h4>
                      <span className="text-[10px] text-gray-500">Líder: @{g.adm}</span>
                    </div>
                    <button
                      onClick={() => onNavigate(`chat:grupo:${g.id}:${g.nome}`)}
                      className="bg-brand text-black font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 hover:opacity-90"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Chat
                    </button>
                  </div>

                  <div className="pt-2 border-t border-gray-800/60">
                    <p className="text-[10px] text-gray-400 font-bold mb-1.5">Membros ({g.membros.length}):</p>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {g.membros.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 bg-gray-900 border border-gray-700 px-2 py-0.5 rounded text-[10px] text-gray-300"
                        >
                          @{m}
                          {souLider && m !== profile?.nickname && (
                            <button
                              onClick={() => removerMembro(g.id, m)}
                              className="text-red-400 hover:text-red-300 ml-0.5"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    {souLider && (
                      <button
                        onClick={() => adicionarMembro(g.id)}
                        className="text-[10px] text-brand border border-brand/40 bg-brand/10 px-2 py-1 rounded hover:bg-brand hover:text-black transition-all flex items-center gap-1"
                      >
                        <UserPlus className="w-3 h-3" /> Adicionar Membro
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
