import { useEffect, useState } from 'react'

// Banner discreto de offline: aparece quando o aparelho perde a rede
// e some sozinho quando ela volta. Não bloqueia nada — os dados em
// cache continuam visíveis e o Firestore sincroniza ao reconectar.
export default function BannerOffline() {
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  )

  useEffect(() => {
    const ficouOffline = () => setOffline(true)
    const voltouOnline = () => setOffline(false)
    window.addEventListener('offline', ficouOffline)
    window.addEventListener('online', voltouOnline)
    return () => {
      window.removeEventListener('offline', ficouOffline)
      window.removeEventListener('online', voltouOnline)
    }
  }, [])

  if (!offline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-3 z-50 -translate-x-1/2 pointer-events-none"
    >
      <span className="flex items-center gap-2 rounded-full border border-amber-500/50 bg-gray-900/95 px-3.5 py-2 text-xs font-bold text-amber-300 shadow-lg">
        <i className="fa-solid fa-wifi text-[11px] opacity-70"></i>
        Sem conexão
      </span>
    </div>
  )
}
