import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react'

type ToastType = 'success' | 'error' | 'info'

interface Toast {
  id: number
  message: string
  type: ToastType
}

interface ToastContextData {
  showToast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastContextData | null>(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast deve ser usado dentro de um ToastProvider')
  }
  return context.showToast
}

interface ToastProviderProps {
  children: ReactNode
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000)
  }, [])

  const styles: Record<ToastType, string> = {
    success: 'bg-brand text-black',
    error: 'bg-red-500 text-white',
    info: 'bg-blue-500 text-white',
  }
  
  const icons: Record<ToastType, string> = { 
    success: 'fa-circle-check', 
    error: 'fa-circle-xmark', 
    info: 'fa-circle-info' 
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[90%] max-w-xs">
        {toasts.map((t) => (
          <div key={t.id} className={`fade-in ${styles[t.type]} font-bold text-sm px-4 py-3 rounded-xl shadow-lg flex items-center gap-2`}>
            <i className={`fa-solid ${icons[t.type]}`}></i>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
