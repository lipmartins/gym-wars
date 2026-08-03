import { useRef } from 'react';
import { Flame, Zap, Camera, Dumbbell, Award } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import { calcularProgressoRPG } from '@/lib/constants';

const CONQUISTAS = [
  { lvl: 1, nome: 'Iniciante', icon: '🥉' },
  { lvl: 2, nome: 'Guerreiro', icon: '🥈' },
  { lvl: 3, nome: 'Gladiador', icon: '🥇' },
  { lvl: 4, nome: 'Titã', icon: '⚔️' },
  { lvl: 5, nome: 'Lenda', icon: '👑' },
];

export default function ProfileScreen() {
  const { user, profile } = useAuth();
  const { show } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  if (!profile) return null;

  const rpg = calcularProgressoRPG(profile.xp);
  const avatarUrl = profile.photo_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${profile.nickname}`;

  async function alterarFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !user || !profile) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const { error } = await supabase.from('profiles').update({ photo_url: base64 }).eq('id', user.id);
      if (error) return show('Erro ao atualizar foto.', 'error');
      show('Foto de perfil atualizada!', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <h2 className="text-2xl font-bold text-brand">Perfil do Personagem</h2>

      <div className="bg-cardBg p-5 rounded-2xl border border-gray-800 text-center space-y-3 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-brand/5 rounded-full blur-2xl" />
        <div className="inline-block relative cursor-pointer" onClick={() => fileRef.current?.click()}>
          <img
            src={avatarUrl}
            alt="avatar"
            className={`w-24 h-24 rounded-full object-cover mx-auto ring-2 ${rpg.frameColor}`}
          />
          <div className="absolute bottom-0 right-0 bg-brand text-black p-1.5 rounded-full text-xs shadow-lg hover:scale-110 transition-transform">
            <Camera className="w-3.5 h-3.5" />
          </div>
          <span className="absolute top-0 right-0 bg-brand text-black font-black text-[10px] px-2 py-0.5 rounded-full">
            Lvl {rpg.nivel}
          </span>
        </div>
        <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={alterarFoto} />

        <div>
          <h3 className="text-xl font-bold text-white">{profile.nome}</h3>
          <p className="text-xs text-gray-400">@{profile.nickname}</p>
          <span className={`inline-block mt-1 text-xs font-bold bg-brand/10 border border-brand/30 px-3 py-1 rounded-full ${rpg.titleColor}`}>
            {rpg.titulo}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-left pt-3 border-t border-gray-800 text-xs">
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-gray-400">Sequência:</span>
            <b className="text-white">{profile.streak || 0} dias</b>
          </div>
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-yellow-400" />
            <span className="text-gray-400">Melhor:</span>
            <b className="text-white">{profile.best_streak || 0} dias</b>
          </div>
          <div className="flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-gray-400">Check-ins:</span>
            <b className="text-white">{profile.checkins_total || 0}</b>
          </div>
          <div className="flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5 text-brand" />
            <span className="text-gray-400">Treinos:</span>
            <b className="text-white">{profile.treinos_total || 0}</b>
          </div>
        </div>
      </div>

      <div className="bg-cardBg p-4 rounded-2xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm flex items-center gap-2">
          <Award className="w-4 h-4 text-brand" /> Galeria de Conquistas
        </h3>
        <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
          {CONQUISTAS.map((c) => {
            const desbloqueada = rpg.nivel >= c.lvl;
            return (
              <div
                key={c.lvl}
                className={`p-2 rounded-lg border transition-all ${
                  desbloqueada ? 'bg-brand/10 border-brand text-white' : 'bg-darkBg border-gray-800 opacity-40'
                }`}
              >
                <div className="text-xl">{c.icon}</div>
                <span className="block font-bold mt-1">{c.nome}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
