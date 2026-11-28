import React from 'react'
import {
  AppShell,
  AppShellSidebar,
  AppShellMain,
  MobileSidebarTrigger,
  SidebarItem,
  Button,
} from '@blinkdotnew/ui'
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  LogOut,
  Newspaper,
  ArrowRightLeft,
  TriangleAlert,
  Phone,
  Map,
  CircleHelp,
  Volume2,
  Moon,
  Sun,
  Search,
  Shield,
  ClipboardCheck,
} from 'lucide-react'
import { useLocation } from '@tanstack/react-router'
import { useTheme } from '../lib/hooks/useTheme'
import { useAuth } from '../lib/AuthProvider'
import { Footer } from '../components/Footer'

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const { isDark, toggleTheme } = useTheme()
  const { logout, authUser } = useAuth()
  const isAdmin = authUser?.role === 'admin'

  const handleLogout = async () => {
    await logout()
    window.location.href = '/'
  }

  return (
    <AppShell className="min-h-[100dvh]">
      <AppShellSidebar className="shrink-0">
        <div className="flex flex-col h-full w-[280px] max-w-[86vw] bg-sidebar border-r border-sidebar-border overflow-hidden">
          <div className="shrink-0 border-b border-sidebar-border px-5 py-4 flex items-center gap-3 pt-[calc(1rem+var(--safe-top))]">
            <img
              src="/logo-portada.jpeg"
              alt="AscensoCim Perú"
              className="h-7 w-7 object-contain rounded-sm"
            />
            <div className="min-w-0">
              <span className="font-bold text-base text-sidebar-foreground block leading-tight">AscensoCim Perú</span>
              <span className="text-[11px] text-sidebar-foreground/60">Plataforma de estudio</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1 overscroll-contain">
            <SidebarItem icon={<LayoutDashboard size={20} />} label="Inicio" href="/" active={location.pathname === '/'} />
            <SidebarItem icon={<Newspaper size={20} />} label="Noticias" href="/temarios" active={location.pathname === '/temarios'} />

            <div className="pt-4 pb-2 px-3 text-[11px] font-semibold text-sidebar-foreground/50 uppercase tracking-wider">Estudio</div>
            <SidebarItem icon={<FileText size={20} />} label="Banco de Preguntas" href="/exam" active={location.pathname === '/exam'} />
            <SidebarItem icon={<Volume2 size={20} />} label="Audio Preguntas" href="/audio" active={location.pathname === '/audio'} />

            <div className="pt-4 pb-2 px-3 text-[11px] font-semibold text-sidebar-foreground/50 uppercase tracking-wider">Práctica</div>
            <SidebarItem icon={<BookOpen size={20} />} label="Práctica por Temas" href="/practica" active={location.pathname === '/practica'} />
            <SidebarItem icon={<ClipboardCheck size={20} />} label="Práctica de Preguntas" href="/practica-de-preguntas" active={location.pathname === '/practica-de-preguntas'} />

            <div className="pt-4 pb-2 px-3 text-[11px] font-semibold text-sidebar-foreground/50 uppercase tracking-wider">Herramientas</div>
            <SidebarItem icon={<ArrowRightLeft size={20} />} label="Permutantes" href="/permutantes" active={location.pathname === '/permutantes'} />
            <SidebarItem icon={<TriangleAlert size={20} />} label="Tabla Infracciones" href="/infracciones" active={location.pathname === '/infracciones'} />
            <SidebarItem icon={<Phone size={20} />} label="Directorio Telefónico" href="/directorio" active={location.pathname === '/directorio'} />
            <SidebarItem icon={<Map size={20} />} label="Mapa Jurisdiccional" href="/mapa" active={location.pathname === '/mapa'} />
            <SidebarItem icon={<Search size={20} />} label="Buscar Papeletas ATU" href="/papeletas-atu" active={location.pathname === '/papeletas-atu'} />
            {isAdmin && (
              <SidebarItem icon={<Shield size={20} />} label="Panel Admin" href="/admin" active={location.pathname.startsWith('/admin')} />
            )}
          </div>

          <div className="shrink-0 border-t border-sidebar-border p-3 space-y-1 pb-[calc(0.75rem+var(--safe-bottom))]">
            <SidebarItem icon={<CircleHelp size={20} />} label="Ayuda" href="/ayuda" active={location.pathname === '/ayuda'} />
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-3 min-h-[44px] text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/10"
              onClick={toggleTheme}
            >
              {isDark ? <Sun size={20} /> : <Moon size={20} />}
              <span>{isDark ? 'Modo Claro' : 'Modo Oscuro'}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-3 min-h-[44px] text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/10"
              onClick={handleLogout}
            >
              <LogOut size={20} />
              <span>Cerrar Sesión</span>
            </Button>
          </div>
        </div>
      </AppShellSidebar>

      <AppShellMain className="min-w-0">
        <div className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 min-h-[64px] border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/90 pt-[var(--safe-top)]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="shrink-0 [&_button]:min-h-[44px] [&_button]:min-w-[44px]">
              <MobileSidebarTrigger />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <img src="/logo-portada.jpeg" alt="AscensoCim Perú" className="h-6 w-6 object-contain rounded-sm shrink-0" />
              <span className="font-bold text-sm truncate">AscensoCim Perú</span>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="p-2 min-h-[44px] min-w-[44px]" onClick={toggleTheme} aria-label="Cambiar tema">
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </Button>
        </div>
        <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto bg-background flex flex-col">
          <div className="flex-1 min-w-0 w-full pb-[calc(1rem+var(--safe-bottom))] md:pb-0">{children}</div>
          <Footer />
        </main>
      </AppShellMain>
    </AppShell>
  )
}
