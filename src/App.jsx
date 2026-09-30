import React, { useState, useCallback } from 'react'
import { useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import Header from './components/Header'
import BottomNav from './components/BottomNav'
import AuthScreen from './screens/AuthScreen'
import HomeScreen from './screens/HomeScreen'
import PerfilScreen from './screens/PerfilScreen'
import CalendarioScreen from './screens/CalendarioScreen'
import FotosScreen from './screens/FotosScreen'
import MetasScreen from './screens/MetasScreen'
import TreinoScreen from './screens/TreinoScreen'
import AmigosScreen from './screens/AmigosScreen'
import GruposScreen from './screens/GruposScreen'
import ChatScreen from './screens/ChatScreen'
import AssistenteScreen from './screens/AssistenteScreen'

function Shell() {
  const { firebaseUser, usuarioDados, carregando } = useAuth()
  const [tela, setTela] = useState('home')
  const [chatContext, setChatContext] = useState({ tipo: null, id: null, nome: null })

  const navigate = useCallback((target, extra = {}) => {
    if (target === 'chat') {
      setChatContext(extra)
    }
    setTela(target)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  if (carregando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950">
        <div className="text-center">
          <i className="fa-solid fa-dumbbell text-brand text-4xl animate-pulse mb-3"></i>
          <p className="text-gray-400 text-sm font-medium">Carregando dados...</p>
        </div>
      </div>
    )
  }

  if (!firebaseUser || !usuarioDados) {
    return (
      <div className="min-h-screen bg-gray-950">
        <main className="p-4 max-w-md mx-auto">
          <AuthScreen />
        </main>
      </div>
    )
  }

  const renderTela = () => {
    switch (tela) {
      case 'home':
        return <HomeScreen onNavigate={navigate} />
      case 'perfil':
        return <PerfilScreen />
      case 'calendario':
        return <CalendarioScreen />
      case 'fotos':
        return <FotosScreen />
      case 'metas':
        return <MetasScreen />
      case 'treino':
        return <TreinoScreen />
      case 'amigos':
        return <AmigosScreen onNavigate={navigate} />
      case 'grupos':
        return <GruposScreen onNavigate={navigate} />
      case 'chat':
        return <ChatScreen context={chatContext} onNavigate={navigate} />
      case 'assistente':
        return <AssistenteScreen onNavigate={navigate} />
      default:
        return <HomeScreen onNavigate={navigate} />
    }
  }

  const showBottomNav = tela !== 'chat'

  return (
    <div className="min-h-screen pb-20 bg-gray-950 text-gray-100 flex flex-col">
      <Header onNavigate={navigate} />
      <main className="p-4 max-w-md w-full mx-auto flex-1 fade-in" key={tela}>
        {renderTela()}
      </main>
      {showBottomNav && <BottomNav current={tela} onNavigate={navigate} />}
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  )
}
