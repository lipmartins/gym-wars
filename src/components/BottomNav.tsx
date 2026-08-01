import { Home, User, CalendarDays, Images, Target, ClipboardList, Users, Shield, Music } from 'lucide-react';

type NavItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
};

const NAV_ITEMS: NavItem[] = [
  { id: 'sec-home',     label: 'Painel',   icon: <Home className="w-4 h-4" /> },
  { id: 'sec-perfil',     label: 'Perfil',   icon: <User className="w-4 h-4" /> },
  { id: 'sec-calendario', label: 'Agenda',   icon: <CalendarDays className="w-4 h-4" /> },
  { id: 'sec-fotos',      label: 'Evolução', icon: <Images className="w-4 h-4" /> },
  { id: 'sec-metas',      label: 'Metas',    icon: <Target className="w-4 h-4" /> },
  { id: 'sec-treino',     label: 'Treino',   icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'sec-spotify',    label: 'Mídia',    icon: <Music className="w-4 h-4" /> },
  { id: 'sec-amigos',     label: 'Amigos',   icon: <Users className="w-4 h-4" /> },
  { id: 'sec-grupos',     label: 'Clãs',     icon: <Shield className="w-4 h-4" /> },
];

export default function BottomNav({
  active,
  onNavigate,
}: {
  active: string;
  onNavigate: (id: string) => void;
}) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-cardBg/95 backdrop-blur-md border-t border-gray-800 z-50">
      <div className="flex justify-around p-2 overflow-x-auto no-scrollbar">
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-1 px-1.5 py-1 rounded-lg transition-colors flex-shrink-0 ${
                isActive ? 'text-brand' : 'text-gray-400 hover:text-white'
              }`}
            >
              {item.icon}
              <span className="text-[9px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
