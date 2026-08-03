import { useState } from 'react';
import { ClipboardList, Save, Plus, ChevronDown, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import { BANCO_EXERCICIOS, DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES } from '@/lib/constants';

export default function WorkoutScreen({ onNavigate }: { onNavigate: (s: string) => void }) {
  const { user, profile, refreshProfile } = useAuth();
  const { show } = useToast();
  const [plano, setPlano] = useState<Record<string, string[]>>(profile?.treino_mensal ?? {});
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [busyDia, setBusyDia] = useState<string | null>(null);

  async function confirmarDia(diaKey: string) {
    if (!user || !profile) return;
    setBusyDia(diaKey);
    const planoAtualizado = { ...(profile.treino_mensal ?? {}), [diaKey]: plano[diaKey] ?? [] };
    const { error } = await supabase
      .from('profiles')
      .update({ treino_mensal: planoAtualizado, treinos_total: (profile.treinos_total || 0) + 1 })
      .eq('id', user.id);
    setBusyDia(null);
    if (error) return show(`Erro ao salvar ${DIAS_SEMANA_NOMES[diaKey]}.`, 'error');
    show(`Treino de ${DIAS_SEMANA_NOMES[diaKey]} confirmado!`, 'success');
    setPlano(planoAtualizado);
    await refreshProfile();
  }

  function toggleGrupo(key: string) {
    setOpenGroups((s) => ({ ...s, [key]: !s[key] }));
  }

  function toggleExercicio(diaKey: string, ex: string) {
    setPlano((prev) => {
      const atual = prev[diaKey] ?? [];
      return {
        ...prev,
        [diaKey]: atual.includes(ex) ? atual.filter((e) => e !== ex) : [...atual, ex],
      };
    });
  }

  async function salvar() {
    if (!user) return;
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ treino_mensal: plano }).eq('id', user.id);
    setBusy(false);
    if (error) return show('Erro ao salvar plano.', 'error');
    show('Plano de treino salvo com sucesso!', 'success');
    await refreshProfile();
    onNavigate('sec-home');
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
            <ClipboardList className="w-6 h-6" /> Plano de Treino
          </h2>
          <p className="text-xs text-gray-400 mt-1">Selecione os exercícios para cada dia da semana.</p>
        </div>
        <button
          onClick={salvar}
          disabled={busy}
          className="bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" /> Salvar
        </button>
      </div>

      <div className="space-y-4">
        {DIAS_SEMANA_CHAVES.map((diaKey) => {
          const selecionados = plano[diaKey] ?? [];
          return (
            <div key={diaKey} className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
              <div className="flex justify-between items-center border-b border-gray-800 pb-2">
                <h3 className={`font-bold text-sm uppercase tracking-wide ${diaKey === 'domingo' ? 'text-blue-400' : 'text-brand'}`}>{DIAS_SEMANA_NOMES[diaKey]}</h3>
                <button
                  onClick={() => confirmarDia(diaKey)}
                  disabled={busyDia === diaKey}
                  className="bg-brand/10 border border-brand/40 text-brand font-bold px-3 py-1 rounded-lg text-xs hover:bg-brand hover:text-black transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  {busyDia === diaKey ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  Confirmar Dia
                </button>
              </div>

              {diaKey === 'domingo' && (
                <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-xs text-blue-300">
                  ☕ <b>Domingo é dia de descanso recomendado!</b> Aproveite para recuperar suas energias.
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {Object.keys(BANCO_EXERCICIOS).map((grupo) => {
                  const key = `${diaKey}-${grupo}`;
                  const isOpen = openGroups[key];
                  const countGrupo = selecionados.filter((e) => BANCO_EXERCICIOS[grupo].includes(e)).length;
                  return (
                    <button
                      key={grupo}
                      onClick={() => toggleGrupo(key)}
                      className={`text-xs px-2.5 py-1.5 rounded-lg font-semibold border flex items-center gap-1.5 transition-colors ${
                        isOpen
                          ? 'bg-brand/10 border-brand text-brand'
                          : countGrupo > 0
                            ? 'bg-brand/5 border-brand/30 text-brand/80'
                            : 'bg-darkBg border-gray-700 text-gray-300 hover:border-gray-600'
                      }`}
                    >
                      {countGrupo > 0 && !isOpen && <span className="w-1.5 h-1.5 rounded-full bg-brand" />}
                      {grupo.toUpperCase()}
                      <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                  );
                })}
              </div>

              {Object.keys(BANCO_EXERCICIOS).map((grupo) => {
                const key = `${diaKey}-${grupo}`;
                if (!openGroups[key]) return null;
                return (
                  <div key={key} className="bg-darkBg/60 p-3 rounded-xl border border-gray-800 space-y-2 animate-fade-in">
                    <span className="text-xs font-bold text-brand block uppercase">{grupo}</span>
                    <div className="space-y-1.5">
                      {BANCO_EXERCICIOS[grupo].map((ex) => {
                        const checked = selecionados.includes(ex);
                        return (
                          <label
                            key={ex}
                            className="flex items-center gap-2.5 text-xs text-gray-200 cursor-pointer hover:text-white transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => toggleExercicio(diaKey, ex)}
                              className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                checked ? 'bg-brand border-brand' : 'border-gray-600'
                              }`}
                            >
                              {checked && <Plus className="w-3 h-3 text-black rotate-45" />}
                            </button>
                            <span>{ex}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
