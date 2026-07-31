import { useEffect, useState } from 'react';
import { Bell, Check, X, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase, type GroupInvite } from '@/lib/supabase';

export default function InvitesScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [invites, setInvites] = useState<GroupInvite[]>([]);

  useEffect(() => {
    if (!user) return;
    loadInvites();
  }, [user]);

  async function loadInvites() {
    if (!user) return;
    const { data } = await supabase.from('group_invites').select('*').eq('invitee_uid', user.id);
    setInvites((data as GroupInvite[]) ?? []);
  }

  async function responder(invite: GroupInvite, aceito: boolean) {
    if (!user || !profile) return;
    // Remove invite
    await supabase.from('group_invites').delete().eq('id', invite.id);

    if (aceito) {
      // Add group to user's grupos
      await supabase
        .from('profiles')
        .update({ grupos: [...profile.grupos, invite.group_id] })
        .eq('id', user.id);
      // Add user nickname to group membros
      const { data: group } = await supabase.from('groups').select('membros').eq('id', invite.group_id).maybeSingle();
      if (group) {
        const membros = (group as { membros: string[] }).membros;
        if (!membros.includes(profile.nickname)) {
          await supabase
            .from('groups')
            .update({ membros: [...membros, profile.nickname] })
            .eq('id', invite.group_id);
        }
      }
      show('Você entrou no grupo!', 'success');
    } else {
      show('Convite recusado.', 'info');
    }
    await refreshProfile();
    loadInvites();
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <Bell className="w-6 h-6" /> Convites para Grupos
        </h2>
        <p className="text-xs text-gray-400 mt-1">Convites enviados por outros usuários para você participar.</p>
      </div>

      {invites.length === 0 ? (
        <div className="bg-cardBg p-8 rounded-2xl border border-gray-800 text-center">
          <UserPlus className="w-10 h-10 text-gray-600 mx-auto mb-3" />
          <p className="text-xs text-gray-500">Nenhum convite pendente no momento.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {invites.map((inv) => (
            <div
              key={inv.id}
              className="bg-cardBg p-4 rounded-2xl border border-gray-800 flex justify-between items-center"
            >
              <div>
                <p className="text-sm font-bold text-white">{inv.group_name}</p>
                <p className="text-xs text-gray-400">
                  Convidado por: <span className="text-brand">@{inv.sender_nickname}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => responder(inv, true)}
                  className="bg-brand text-black font-bold text-xs px-3 py-2 rounded-lg flex items-center gap-1 hover:opacity-90"
                >
                  <Check className="w-3.5 h-3.5" /> Aceitar
                </button>
                <button
                  onClick={() => responder(inv, false)}
                  className="bg-red-500/20 text-red-400 font-bold text-xs px-3 py-2 rounded-lg flex items-center gap-1 hover:bg-red-500/30"
                >
                  <X className="w-3.5 h-3.5" /> Recusar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
