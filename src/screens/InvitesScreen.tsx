import { useEffect, useState } from 'react';
import { Bell, Check, X, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { db } from '@/firebase';
import { collection, query, where, getDocs, doc, deleteDoc, updateDoc, getDoc, arrayUnion } from 'firebase/firestore';
import { supabase } from '@/lib/supabase';

type GroupInvite = {
  id: string;
  invitee_uid: string;
  group_id: string;
  group_name: string;
  sender_nickname: string;
  source: 'firebase' | 'supabase';
};

export default function InvitesScreen() {
  const { firebaseUser, usuarioDados, refreshUsuarioDados } = useAuth();
  const { show } = useToast();
  const [invites, setInvites] = useState<GroupInvite[]>([]);

  useEffect(() => {
    if (!firebaseUser) return;
    loadInvitesWithFallback();
  }, [firebaseUser]);

  async function loadInvitesWithFallback() {
    if (!firebaseUser) return;
    let lista: GroupInvite[] = [];

    // 1. Tenta buscar no Firebase (Banco Principal)
    try {
      const q = query(collection(db, 'group_invites'), where('invitee_uid', '==', firebaseUser.uid));
      const querySnapshot = await getDocs(q);
      querySnapshot.forEach((docSnap) => {
        lista.push({ id: docSnap.id, ...docSnap.data(), source: 'firebase' } as GroupInvite);
      });
    } catch (error) {
      console.warn('Erro ao buscar convites no Firebase:', error);
    }

    // 2. Se não encontrou no Firebase, tenta buscar no Supabase (Banco Secundário / Fallback)
    if (lista.length === 0) {
      try {
        const { data, error } = await supabase
          .from('group_invites')
          .select('*')
          .eq('invitee_uid', firebaseUser.uid);

        if (!error && data) {
          const supabaseInvites = data.map((inv: any) => ({
            ...inv,
            source: 'supabase' as const
          }));
          lista = [...lista, ...supabaseInvites];
        }
      } catch (error) {
        console.warn('Erro ao buscar convites no Supabase:', error);
      }
    }

    setInvites(lista);
  }

  async function responder(invite: GroupInvite, aceito: boolean) {
    if (!firebaseUser || !usuarioDados) return;

    try {
      // Remove o convite dependendo de onde ele veio
      if (invite.source === 'firebase') {
        await deleteDoc(doc(db, 'group_invites', invite.id));
      } else {
        await supabase.from('group_invites').delete().eq('id', invite.id);
      }

      if (aceito) {
        // Adiciona o grupo na lista de grupos do usuário no Firebase
        const userRef = doc(db, 'users', firebaseUser.uid);
        await updateDoc(userRef, {
          grupos: arrayUnion(invite.group_id)
        });

        // Adiciona o usuário aos membros do grupo no Firebase
        const groupRef = doc(db, 'groups', invite.group_id);
        const groupSnap = await getDoc(groupRef);
        
        if (groupSnap.exists()) {
          const groupData = groupSnap.data();
          const membros = groupData.membros || [];
          if (!membros.includes(usuarioDados.nickname)) {
            await updateDoc(groupRef, {
              membros: arrayUnion(usuarioDados.nickname)
            });
          }
        }

        show('Você entrou no grupo!', 'success');
      } else {
        show('Convite recusado.', 'info');
      }

      if (refreshUsuarioDados) {
        await refreshUsuarioDados();
      }
      loadInvitesWithFallback();
    } catch (error) {
      console.error('Erro ao responder convite:', error);
      show('Erro ao processar convite.', 'error');
    }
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
