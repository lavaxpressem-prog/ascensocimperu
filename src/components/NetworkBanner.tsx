import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

export function NetworkBanner() {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)

  useEffect(() => {
    const update = () => setOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
    const native = (e: any) => setOnline(!!e?.detail?.connected)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    window.addEventListener('native-network-change', native as any)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      window.removeEventListener('native-network-change', native as any)
    }
  }, [])

  if (online) return null
  return (
    <div className="fixed top-0 left-0 right-0 z-[300] bg-amber-500 text-black text-xs sm:text-sm px-3 py-2 flex items-center justify-center gap-2 pt-[calc(0.5rem+var(--safe-top))]">
      <WifiOff size={16} />
      <span>Sin conexión a internet. Algunas funciones pueden no estar disponibles.</span>
    </div>
  )
}
