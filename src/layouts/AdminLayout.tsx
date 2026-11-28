import React, { useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import {
  LayoutDashboard,
  Users,
  UserPlus,
  FileText,
  Newspaper,
  Puzzle,
  FolderOpen,
  BarChart3,
  Settings,
  Shield,
  LogOut,
  Menu,
  ChevronLeft,
  ArrowRightLeft,
} from 'lucide-react'
import { useAuth } from '../lib/AuthProvider'
import { useTheme } from '../lib/hooks/useTheme'
import { cn } from '../lib/utils'

const ADMIN_NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Usuarios', icon: Users },
  { href: '/admin/register', label: 'Registro', icon: UserPlus },
  { href: '/admin/questions', label: 'Banco de Preguntas', icon: FileText },
  { href: '/admin/news', label: 'Noticias', icon: Newspaper },
  { href: '/admin/permutas', label: 'Permutas', icon: ArrowRightLeft },
  { href: '/admin/modules', label: 'Modulos', icon: Puzzle },
  { href: '/admin/files', label: 'Archivos', icon: FolderOpen },
  { href: '/admin/stats', label: 'Estadisticas', icon: BarChart3 },
  { href: '/admin/settings', label: 'Configuracion', icon: Settings },
  { href: '/admin/security', label: 'Seguridad', icon: Shield },
]

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const { logout, profile } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    window.location.href = '/'
  }

  const isActive = (href: string) => {
    if (href === '/admin') return location.pathname === '/admin'
    return location.pathname.startsWith(href)
  }

  const sidebarContent = (
    <div className="flex flex-col h-full w-[280px] max-w-[86vw] bg-sidebar border-r border-sidebar-border overflow-hidden">
      <div className="shrink-0 border-b border-sidebar-border px-4 py-3 flex items-center gap-3 pt-[calc(0.75rem+var(--safe-top))]">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 min-h-[44px] text-sidebar-foreground/70 hover:text-sidebar-foreground transition-colors"
        >
          <ChevronLeft size={18} />
          <span className="text-sm">Volver</span>
        </Link>
      </div>

      <div className="shrink-0 border-b border-sidebar-border px-5 py-4 flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
          <Shield size={18} className="text-primary" />
        </div>
        <div className="min-w-0">
          <span className="font-bold text-sm text-sidebar-foreground block leading-tight">Panel Admin</span>
          <span className="text-xs text-sidebar-foreground/50">AscensoCIM Peru</span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-1 overscroll-contain">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              to={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm font-medium transition-all',
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/10 hover:text-sidebar-foreground',
              )}
            >
              <Icon size={18} />
              <span className="truncate">{item.label}</span>
            </Link>
          )
        })}
      </div>

      <div className="shrink-0 border-t border-sidebar-border p-3 space-y-1 pb-[calc(0.75rem+var(--safe-bottom))]">
        {profile && (
          <div className="px-3 py-2 text-xs text-sidebar-foreground/50 truncate">
            {profile.email}
          </div>
        )}
        <button
          onClick={toggleTheme}
          className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/10 hover:text-sidebar-foreground transition-all"
        >
          {isDark ? (
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
          )}
          <span>{isDark ? 'Modo Claro' : 'Modo Oscuro'}</span>
        </button>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/10 hover:text-sidebar-foreground transition-all"
        >
          <LogOut size={18} />
          <span>Cerrar Sesion</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-[100dvh] bg-background flex overflow-x-hidden">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex shrink-0 h-[100dvh] sticky top-0">{sidebarContent}</div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="fixed inset-y-0 left-0 z-50 shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 min-w-0 min-h-[100dvh] flex flex-col">
        {/* Mobile header */}
        <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 min-h-[64px] border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/90 shrink-0 pt-[var(--safe-top)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 min-h-[44px] min-w-[44px] rounded-lg hover:bg-accent transition-colors"
              aria-label="Abrir menú"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Shield size={18} className="text-primary shrink-0" />
              <span className="font-bold text-sm truncate">Panel Admin</span>
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className="p-2 min-h-[44px] min-w-[44px] rounded-lg hover:bg-accent transition-colors"
            aria-label="Cambiar tema"
          >
            {isDark ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
            )}
          </button>
        </div>

        {/* Page content */}
        <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto pb-[calc(1rem+var(--safe-bottom))] lg:pb-0">{children}</main>
      </div>
    </div>
  )
}
