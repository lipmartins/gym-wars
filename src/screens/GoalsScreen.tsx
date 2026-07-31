import { Droplet, Apple, Footprints, Dumbbell, Leaf, Check } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import { METAS, todayISO, type MetaAttrs } from '@/lib/constants';

const ICONS: Record<string, React.ReactNode> = {
  agua: <Droplet className="w-5 h-5 text-blue-400" />,
  frutas: <Apple className="w-5 h-5 text-red-400" />,
  esteira: <Footprints className="w-5 h-5 text-yellow-400" />,
  abdomen: <Dumbbell className="w-5 h-5 text-purple-400" />,
  salada: <Leaf className="w-5 h-5 text-green-400" />,
};

function attrText(attrs: MetaAttrs): string {
  const parts: string[] = [];
  if (attrs.forca) parts.push(`+${attrs.forca} Força`);
  if (attrs.resistencia) parts.push(`+${attrs.resistencia} Res`);
  if (attrs.disciplina) parts.push(`+${attrs.disciplina} Disc`);
  return parts.join(' | ');
}

export default function GoalsScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const concluidas = profile?.metas_concluidas_hoje ?? [];

  async function cumprirMeta(metaId: string, xp: number, attrs: MetaAttrs) {
    if (!user || !profile) return;
    if (concluidas.includes(metaId)) {
      show('Você já cumpriu essa meta hoje!', 'error');
      return;
    }
    const hoje = todayISO();
    const historico = { ...(profile.historico_dias || {}) };
    if (!historico[hoje]) historico[hoje] = 'metas';

    const { error } = await supabase.from('profiles').update({
      metas_concluidas_hoje: [...concluidas, metaId],
      xp: (profile.xp || 0) + xp,
      forca: (profile.forca || 0) + (attrs.forca || 0),
      resistencia: (profile.resistencia || 0) + (attrs.resistencia || 0),
      disciplina: (profile.disciplina || 0) + (attrs.disciplina || 0),
      historico_dias: historico,
    }).eq('id', user.id);
    if (error) return show('Erro ao registrar meta.', 'error');
    show(`Meta concluída! +${xp} XP`, 'success');
    await refreshProfile();
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className="text-2xl font-bold text-brand">Metas Diárias</h2>
        <p className="text-xs text-gray-400 mt-1">Complete suas missões diárias para ganhar XP e Atributos!</p>
      </div>

      <div className="space-y-3">
        {METAS.map((m) => {
          const feito = concluidas.includes(m.id);
          return (
            <div
              key={m.id}
              className={`bg-cardBg p-4 rounded-2xl border flex justify-between items-center transition-colors ${
                feito ? 'border-brand/30' : 'border-gray-800'
              }`}
            >
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  {ICONS[m.id]} {m.nome}
                </p>
                <p className="text-xs text-brand font-semibold">
                  +{m.xp} XP | {attrText(m.attrs)}
                </p>
              </div>
              <button
                onClick={() => cumprirMeta(m.id, m.xp, m.attrs)}
                disabled={feito}
                className={`font-bold px-4 py-2 rounded-lg text-xs transition-all flex items-center gap-1.5 ${
                  feito ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-brand text-black hover:opacity-90'
                }`}
              >
                {feito && <Check className="w-3.5 h-3.5" />}
                {feito ? 'Feito' : 'Concluir'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
