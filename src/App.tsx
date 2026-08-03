import { useState } from 'react';
import { Shield, Power } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import { auth } from './firebase';
import AuthScreen from './screens/AuthScreen';
import HomeScreen from './screens/HomeScreen';
import ProfileScreen from './screens/ProfileScreen';
import CalendarScreen from './screens/CalendarScreen';
import PhotosScreen from './screens/PhotosScreen';
import GoalsScreen from './screens/GoalsScreen';
import FriendsScreen from './screens/FriendsScreen';
import WorkoutScreen from './screens/WorkoutScreen';
import GroupScreen from './screens/GroupScreen';
import GroupsScreen from './screens/GroupsScreen';
import InvitesScreen from './screens/InvitesScreen';
import ChatScreen from './screens/ChatScreen';
import BottomNav from './components/BottomNav';
import { calcularProgressoRPG } from './lib/constants';

type ChatContext = { tipo: 'grupo' | 'amigo'; id: string; title: string };

function AppContent() {
  const { firebaseUser, usuarioDados, loading } = useAuth();
  const [section, setSection] = useState('sec-home');
  const [chatContext, setChatContext] = useState<ChatContext | null>(null);

  function navegar(target: string) {
    console.log("Navegando para:", target); // Ajuda a rastrear no console do navegador
    if (target.startsWith('chat:')) {
      const parts = target.split(':');
      if (parts[1] === 'grupo') {
        setChatContext({ tipo: 'grupo', id: parts[2], title: decodeURIComponent(parts[3] ?? 'Grupo') });
      } else if (parts[1] === 'amigo') {
        setChatContext({ tipo: 'amigo', id: parts[2], title: `@${parts[2]}` });
      }
      setSection('sec-chat');
      return;
    }
    setSection(target);
    setChatContext(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-darkBg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Shield className="w-10 h-10 text-brand animate-pulse" />
          <p className="text-sm text-gray-400">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  if (!usuarioDados) {
    return (
      <div className="min-h-screen bg-darkBg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Shield className="w-10 h-10 text-brand animate-pulse" />
          <p className="text-sm text-gray-400">Preparando seu personagem...</p>
        </div>
      </div>
    );
  }

  const isChat = section === 'sec-chat';
  const rpg = calcularProgressoRPG(usuarioDados.xp || 0);

  return (
    <div className="min-h-screen bg-darkBg text-white flex flex-col justify-between">
      {!isChat && (
        <header className="p-4 bg-cardBg/95 backdrop-blur-md border-b border-gray-800 flex justify-between items-center sticky top-0 z-40">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navegar('sec-home')}>
            <Shield className="w-6 h-6 text-brand" />
            <h1 className="font-black text-lg italic tracking-wider">
              GYM<span className="text-brand">RPG</span>
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-xs text-gray-400 flex items-center gap-2">
              <span className="font-medium">@{usuarioDados.nickname}</span>
              <span className="text-brand font-bold">Lvl {rpg.nivel}</span>
            </div>
            <button
              onClick={() => auth.signOut()}
              className="text-xs bg-red-500/20 text-red-400 px-2.5 py-1.5 rounded-lg hover:bg-red-500/30 transition-colors flex items-center gap-1"
            >
              <Power className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>
      )}

      <main className="p-4 w-full max-w-4xl mx-auto pb-24 flex-1">
        {section === 'sec-home'      && <HomeScreen onNavigate={navegar} />}
        {section === 'sec-perfil'      && <ProfileScreen />}
        {section === 'sec-calendario'  && <CalendarScreen />}
        {section === 'sec-fotos'       && <PhotosScreen />}
        {section === 'sec-metas'       && <GoalsScreen />}
        {section === 'sec-amigos'      && <FriendsScreen onNavigate={navegar} />}
        {section === 'sec-treino'      && <WorkoutScreen onNavigate={navegar} />}
        {section === 'sec-grupos'      && <GroupsScreen onNavigate={navegar} />}
        {section === 'sec-grupo'       && <GroupScreen onNavigate={navegar} />}
        {section === 'sec-pedidos'     && <InvitesScreen />}
        {section === 'sec-chat' && chatContext && (
          <ChatScreen context={chatContext} onBack={() => navegar(chatContext.tipo === 'amigo' ? 'sec-amigos' : 'sec-home')} />
        )}
        
        {/* Fallback de segurança caso a seção ativa não seja nenhuma das acima */}
        {!['sec-home', 'sec-perfil', 'sec-calendario', 'sec-fotos', 'sec-metas', 'sec-amigos', 'sec-treino', 'sec-grupos', 'sec-grupo', 'sec-pedidos', 'sec-chat'].includes(section) && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="text-gray-400 mb-4">Seção não encontrada ou em construção: <span className="text-brand font-bold">{section}</span></p>
            <button 
              onClick={() => navegar('sec-home')}
              className="px-4 py-2 bg-brand text-darkBg font-bold rounded-lg"
            >
              Voltar para o Painel
            </button>
          </div>
        )}
      </main>

      {!isChat && <BottomNav active={section} onNavigate={navegar} />}
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
