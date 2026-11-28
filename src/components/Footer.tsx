import { MessageCircle } from 'lucide-react'
import { openExternalUrl } from '../lib/nativePlatform'

export function Footer() {
  const whatsappNumber = '900648150'
  const whatsappUrl = `https://wa.me/51${whatsappNumber}?text=Hola%20,%20tengo%20una%20consulta%20sobre%20AscensoSim%20Perú`

  return (
    <>
      {/* Footer */}
      <footer className="border-t bg-card mt-8 md:mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8 pb-[calc(5.5rem+var(--safe-bottom))] md:pb-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 md:gap-6">
            <div className="text-center md:text-left">
              <p className="text-sm text-muted-foreground leading-relaxed">
                © 2026 AscensoCIM Perú. Todos los derechos reservados.
              </p>
            </div>

            <div className="text-xs text-muted-foreground text-center md:text-right">
              <p>Plataforma de estudio para el ascenso en la PNP</p>
            </div>
          </div>
        </div>
      </footer>

      {/* WhatsApp Floating Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if ((window as any).Capacitor?.isNativePlatform?.()) {
            e.preventDefault()
            void openExternalUrl(whatsappUrl)
          }
        }}
        className="fixed right-4 md:right-6 bottom-[calc(1rem+var(--safe-bottom))] md:bottom-6 flex items-center justify-center gap-2 min-h-[52px] min-w-[52px] px-4 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white font-semibold shadow-lg hover:shadow-xl transition-all active:scale-95 md:hover:scale-105 z-40"
        title="Contactar por WhatsApp sobre AscensoCIM Perú"
        aria-label="Contactar por WhatsApp"
      >
        <MessageCircle size={22} />
        <span className="hidden sm:inline">+51 {whatsappNumber}</span>
      </a>
    </>
  )
}
