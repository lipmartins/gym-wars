import { useAuth } from '../context/AuthContext';
import { Shield, Flame, Award, Dumbbell, Calendar, Target, Users, Camera } from 'lucide-react';
import { calcularProgressoRPG } from '../lib/constants';

export default function HomeScreen({ onNavigate }: { onNavigate: (target: string) => void }) {
  const { usuarioDados } = useAuth();
  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0);

  return (
    <div className="space-y-6 pb-10">
      <div className="bg-gradient-to-br from-cardBg to-darkBg p-6 rounded-2xl border border-gray-800 relative overflow-hidden">
        <div className="absolute right-4 top-4 opacity-10">
          <Shield className="w-32 h-32 text-brand" />
        </div>
        <div className="relative z-10 space-y-4">
          <div>
            <span className="text-xs bg-brand/20 text-brand px-2.5 py-1 rounded-lg font-bold">
              Nível {rpg.nivel} • {rpg.titulo}
            </span>
            <h2 className="text-2xl font-black text-white mt-2">
              Olá, {usuarioDados?.nome || 'Atleta'}!
            </h2>
            <p className="text-xs text-gray-400">Continue firme na sua jornada diária.</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-gray-400">Progresso para o Lvl {rpg.nivel + 1}</span>
              <span className="text-brand font-bold">{usuarioDados?.xp || 0} / {rpg.proximoXp} XP</span>
            </div>
            <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-brand h-full transition-all duration-500 rounded-full"
                style={{ width: `${rpg.porcentagem}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-3">
          <Flame className="w-6 h-6 text-orange-500" />
          <div>
            <p className="text-xs text-gray-400">Streak</p>
            <p className="text-lg font-bold text-white">{usuarioDados?.streak || 0} dias</p>
          </div>
        </div>
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-3">
          <Award className="w-6 h-6 text-yellow-500" />
          <div>
            <p className="text-xs text-gray-400">Treinos</p>
            <p className="text-lg font-bold text-white">{usuarioDados?.treinosTotal || 0}</p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="font-bold text-white text-sm">Acesso Rápido</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onNavigate('sec-treino')}
            className="bg-cardBg hover:border-brand/50 border border-gray-800 p-4 rounded-xl text-left transition-colors space-y-2 group"
          >
            <Dumbbell className="w-6 h-6 text-brand group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-white text-sm">Registrar Treino</h4>
            <p className="text-[10px] text-gray-400">Gere XP e suba de nível</p>
          </button>

          <button
            onClick={() => onNavigate('sec-calendario')}
            className="bg-cardBg hover:border-brand/50 border border-gray-800 p-4 rounded-xl text-left transition-colors space-y-2 group"
          >
            <Calendar className="w-6 h-6 text-brand group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-white text-sm">Calendário</h4>
            <p className="text-[10px] text-gray-400">Veja seus dias ativos</p>
          </button>

          <button
            onClick={() => onNavigate('sec-metas')}
            className="bg-cardBg hover:border-brand/50 border border-gray-800 p-4 rounded-xl text-left transition-colors space-y-2 group"
          >
            <Target className="w-6 h-6 text-brand group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-white text-sm">Metas</h4>
            <p className="text-[10px] text-gray-400">Conquiste objetivos</p>
          </button>

          <button
            onClick={() => onNavigate('sec-grupos')}
            className="bg-cardBg hover:border-brand/50 border border-gray-800 p-4 rounded-xl text-left transition-colors space-y-2 group"
          >
            <Users className="w-6 h-6 text-brand group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-white text-sm">Guildas</h4>
            <p className="text-[10px] text-gray-400">Treine em equipe</p>
          </button>

          <button
            onClick={() => onNavigate('sec-fotos')}
            className="bg-cardBg hover:border-brand/50 border border-gray-800 p-4 rounded-xl text-left transition-colors space-y-2 group col-span-2"
          >
            <Camera className="w-6 h-6 text-brand group-hover:scale-110 transition-transform" />
            <h4 className="font-bold text-white text-sm">Evolução Física</h4>
            <p className="text-[10px] text-gray-400">Acompanhe suas fotos e mudanças corporais</p>
          </button>
        </div>
      </div>
    </div>
  );
}
