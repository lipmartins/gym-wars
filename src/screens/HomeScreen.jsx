import { useEffect, useRef, useState } from 'react';
import { Camera, Dumbbell, Flame, HeartPulse, Brain, Target, Trophy, Loader2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import {
  CHECKIN_XP, CHECKIN_FORCA, CHECKIN_RES, CHECKIN_DISC,
  DIAS_SEMANA_NOMES, METAS, calcularProgressoRPG, todayDiaKey, todayISO,
} from '@/lib/constants';

type RankingUser = { nickname: string; xp_temporada: number };

export default function HomeScreen({ onNavigate }: { onNavigate: (s: string) => void }) {
  const { user, profile } = useAuth();
  const { show } = useToast();
  const [ranking, setRanking] = useState<RankingUser[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadRanking();
  }, [user, profile?.amigos, profile?.xp_temporada]);

  // Garante o reset das metas diárias quando o dia muda
  useEffect(() => {
    async function verificarViradaDia() {
      if (!user || !profile) return;
      const hoje = todayISO();
      
      if (profile.data_ultima_atividade && profile.data_ultima_atividade !== hoje) {
        if (profile.metas_concluidas_hoje && profile.metas_concluidas_hoje.length > 0) {
          await supabase.from('profiles').update({
            metas_concluidas_hoje: [],
            data_ultima_atividade: hoje
          }).eq('id', user.id);
        }
      }
    }
    verificarViradaDia();
  }, [user, profile]);

  async function loadRanking() {
    if (!profile) return;
    const nicks = [profile.nickname, ...(profile.amigos ?? [])];
    if (nicks.length === 0) return;
    const { data } = await supabase.from('profiles').select('nickname, xp_temporada').in('nickname', nicks);
    const list = ((data as RankingUser[]) ?? []).sort((a, b) => (b.xp_temporada || 0) - (a.xp_temporada || 0));
    setRanking(list);
  }

  async function processarCheckin(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user || !profile) return;
    setBusy(true);

    try {
      // 1. Compactação eficiente via Canvas (reduz o peso drasticamente para evitar travamentos)
      const compressedBlob = await new Promise<Blob>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX_SIZE = 600; // Reduzido para 600px para garantir envio instantâneo e leve
            let width = img.width;
            let height = img.height;

            if (width > height) {
              if (width > MAX_SIZE) {
                height *= MAX_SIZE / width;
                width = MAX_SIZE;
              }
            } else {
              if (height > MAX_SIZE) {
                width *= MAX_SIZE / height;
                height = MAX_SIZE;
              }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(img, 0, 0, width, height);

            canvas.toBlob(
              (blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Falha ao compactar imagem.'));
              },
              'image/jpeg',
              0.7 // Qualidade otimizada
            );
          };
          img.onerror = () => reject(new Error('Erro ao carregar arquivo de imagem.'));
          img.src = event.target?.result as string;
        };
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
        reader.readAsDataURL(file);
      });

      const fotoBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(compressedBlob);
      });

      const hoje = todayISO();
      const mesAtualStr = hoje.substring(0, 7);

      // Validação correta de Streak baseada na última atividade
      let streak = profile.streak || 0;
      let best = profile.best_streak || 0;
      const ultimaAtividade = profile.data_ultima_atividade;

      if (ultimaAtividade !== hoje) {
        const dataOntem = new Date();
        dataOntem.setDate(dataOntem.getDate() - 1);
        const ontemStr = `${dataOntem.getFullYear()}-${String(dataOntem.getMonth() + 1).padStart(2, '0')}-${String(dataOntem.getDate()).padStart(2, '0')}`;

        if (ultimaAtividade === ontemStr) {
          streak += 1;
        } else if (!ultimaAtividade) {
          streak = 1;
        } else {
          streak = 1;
        }

        if (streak > best) {
          best = streak;
        }
      }

      let xpTempAtual = profile.xp_temporada || 0;
      let mesTempAtual = profile.mes_temporada || mesAtualStr;
      if (mesTempAtual !== mesAtualStr) {
        xpTempAtual = 0;
        mesTempAtual = mesAtualStr;
      }

      const historico = { ...(profile.historico_dias || {}), [hoje]: 'treinou' };

      // 2. SALVA PRIMEIRO OS PONTOS DO USUÁRIO NO PAINEL (Garante que os pontos nunca sejam perdidos)
      const { error: profileError } = await supabase.from('profiles').update({
        xp: (profile.xp || 0) + CHECKIN_XP,
        xp_temporada: xpTempAtual + CHECKIN_XP,
        mes_temporada: mesTempAtual,
        forca: (profile.forca || 0) + CHECKIN_FORCA,
        resistencia: (profile.resistencia || 0) + CHECKIN_RES,
        disciplina: (profile.disciplina || 0) + CHECKIN_DISC,
        checkins_total: (profile.checkins_total || 0) + 1,
        streak: streak,
        best_streak: best,
        historico_dias: historico,
        data_ultima_atividade: hoje,
      }).eq('id', user.id);

      if (profileError) throw profileError;

      // 3. Tenta enviar a mensagem para os grupos em segundo plano (se falhar, não trava o app nem impede os pontos)
      if (profile.grupos && profile.grupos.length > 0) {
        try {
          const msgs = profile.grupos.map((gId) => ({
            group_id: gId,
            nickname: profile.nickname,
            texto: '📸 Check-in na Academia! (+50 XP)',
            foto: fotoBase64,
          }));
          await supabase.from('group_messages').insert(msgs);
        } catch (groupErr) {
          console.warn('Aviso: Não foi possível enviar a foto para os grupos, mas o check-in pessoal foi salvo.', groupErr);
        }
      }

      show(`Check-in! +${CHECKIN_XP} XP | +${CHECKIN_FORCA} Força | +${CHECKIN_RES} Res | +${CHECKIN_DISC} Disc`, 'success');
      loadRanking();
    } catch (err: any) {
      console.error('Erro no check-in:', err);
      show('Erro ao processar check-in: ' + (err.message || 'Tente novamente.'), 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (!profile) return null;
  const rpg = calcularProgressoRPG(profile.xp);
  const diaKey = todayDiaKey();
  const treinoHoje = profile.treino_mensal?.[diaKey] ?? [];
  const concluidas = profile.metas_concluidas_hoje ?? [];
  const avatarUrl = profile.photo_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${profile.nickname}`;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* HERO STATUS RPG */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3 relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-28 h-28 bg-brand/5 rounded-full blur-2xl" />
        <div className="flex items-center gap-3 relative">
          <img
            src={avatarUrl}
            alt="avatar"
            className={`w-14 h-14 rounded-full object-cover ring-2 ${rpg.frameColor}`}
          />
          <div className="flex-1 min-w-0">
            <div className="flex justify-between items-start">
              <div className="min-w-0">
                <h2 className="font-bold text-base text-white truncate">{profile.nome}</h2>
                <span className={`text-xs font-semibold ${rpg.titleColor}`}>{rpg.titulo}</span>
              </div>
              <div className="text-right flex-shrink-0">
                <span className="text-xs font-bold text-orange-400 flex items-center gap-1 justify-end">
                  <Flame className="w-3.5 h-3.5" /> {profile.streak || 0} dias
                </span>
                <span className="text-[10px] text-gray-500 block">Sequência Atual</span>
              </div>
            </div>
            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Nível {rpg.nivel}</span>
                <span>{rpg.xpAtualNivel}/{100} XP</span>
              </div>
              <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-brand h-full transition-all duration-500"
                  style={{ width: `${rpg.pctNivel}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ATRIBUTOS RPG */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          <Attr icon={<Dumbbell className="w-3.5 h-3.5" />} color="text-red-400" label="Força" value={profile.forca} />
          <Attr icon={<HeartPulse className="w-3.5 h-3.5" />} color="text-blue-400" label="Resistência" value={profile.resistencia} />
          <Attr icon={<Brain className="w-3.5 h-3.5" />} color="text-purple-400" label="Disciplina" value={profile.disciplina} />
        </div>
      </div>

      {/* CHECK-IN */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-brand uppercase tracking-wider">Check-in de Treino</span>
          <span className="text-xs text-gray-400">{DIAS_SEMANA_NOMES[diaKey]}</span>
        </div>
        <input type="file" ref={fileRef} accept="image/*" capture="environment" className="hidden" onChange={processarCheckin} />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="w-full bg-brand/10 border border-brand text-brand font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-brand hover:text-black transition-all disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
          {busy ? 'Enviando...' : `Foto na Academia (+${CHECKIN_XP} XP | +${CHECKIN_FORCA} Força | +${CHECKIN_RES} Res | +${CHECKIN_DISC} Disc)`}
        </button>
      </div>

      {/* OBJETIVO + TREINO + METAS */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 text-left">
          <p className="text-xs text-gray-400 font-bold mb-1 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-brand" /> Objetivo
          </p>
          <p className="text-xs text-brand font-semibold mb-3">{profile.objetivo || 'Saúde'}</p>
          <p className="text-xs text-gray-400 font-bold mb-1 flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5 text-brand" /> Treino Hoje
          </p>
          {treinoHoje.length > 0 ? (
            <div className="text-xs text-gray-300 leading-relaxed max-h-20 overflow-y-auto space-y-0.5">
              {treinoHoje.map((ex) => (
                <div key={ex} className="flex items-start gap-1">
                  <span className="text-brand">•</span>
                  <span>{ex}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-gray-500">Nenhum treino definido.</p>
          )}
        </div>
        <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-2">
          <p className="text-xs text-gray-400 font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-brand" /> Metas do Dia
          </p>
          <div className="space-y-1.5 text-[11px]">
            {METAS.map((m) => {
              const feito = concluidas.includes(m.id);
              return (
                <div key={m.id} className="flex justify-between items-center">
                  <span className={feito ? 'text-gray-500 line-through' : 'text-gray-300'}>{m.nome}</span>
                  <span className={`font-bold ${feito ? 'text-brand' : 'text-gray-500'}`}>
                    {feito ? '✓' : '•'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RANKING */}
      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Trophy className="w-4 h-4" /> Ranking da Temporada (Amigos)
        </h3>
        {ranking.length === 0 ? (
          <p className="text-xs text-gray-500">Adicione amigos para formar seu ranking!</p>
        ) : (
          <div className="space-y-1 text-xs">
            {ranking.map((u, i) => {
              const isMe = u.nickname === profile.nickname;
              const medal = i < 3 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}º`;
              return (
                <div
                  key={u.nickname}
                  className={`flex justify-between items-center py-1.5 px-2 rounded-lg ${
                    isMe ? 'bg-brand/10 border border-brand/30' : ''
                  }`}
                >
                  <span className="text-gray-300 flex items-center gap-1.5">
                    <span className="w-6 text-center">{medal}</span>@{u.nickname}
                    {isMe && <span className="text-brand font-bold text-[10px]">(você)</span>}
                  </span>
                  <span className="font-bold text-brand">{u.xp_temporada || 0} XP</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Attr({ icon, color, label, value }: { icon: React.ReactNode; color: string; label: string; value: number }) {
  return (
    <div className="bg-darkBg/50 p-2 rounded-lg border border-gray-800">
      <span className={`${color} font-bold flex items-center justify-center gap-1`}>
        {icon} {value}
      </span>
      <span className="text-[9px] text-gray-500 uppercase block mt-0.5">{label}</span>
    </div>
  );
}
