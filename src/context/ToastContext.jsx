import React, { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { CircleCheck, CircleX, Info } from 'lucide-react'

const ToastContext = createContext(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast deve ser usado dentro de um ToastProvider')
  }
  return context
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000)
  }, [])

  // Provedor compatível tanto para chamar showToast() diretamente quanto .show() / .showToast()
  // Memoizado: sem isso, cada toast exibido/expirado re-renderizava
  // todos os consumidores do contexto (showToast já é estável).
  const contextValue = useMemo(() => ({
    showToast,
    show: showToast
  }), [showToast])

  const styles = {
    success: 'bg-brand text-black',
    error: 'bg-red-500 text-white',
    info: 'bg-blue-500 text-white',
  }

  const icons = { 
    success: CircleCheck, 
    error: CircleX, 
    info: Info 
  }

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[90%] max-w-xs pointer-events-none">
        {toasts.map((t) => {
          const IconeToast = icons[t.type]
          return (
            <div key={t.id} className={`fade-in ${styles[t.type]} font-bold text-sm px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 pointer-events-auto`}>
              <IconeToast className="icone" aria-hidden="true" />
              <span>{t.message}</span>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
