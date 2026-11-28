import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Search, Bell, Calendar, Download, GitCompare, BookOpen, Share2, Bookmark,
  ChevronDown, Clock, Send, TrendingUp, RefreshCw, ChevronLeft, ChevronRight,
  Eye, FileText, X, Check, Loader2
} from 'lucide-react'
import { supabase, getSavedNoticiaIds, toggleSaveNoticia, type Noticia } from '../lib/supabase'
import { PdfViewerModal } from '../components/PdfViewerModal'

const CATEGORIAS = ['Todas', 'Leyes', 'Resoluciones', 'Decretos', 'Directivas', 'Comunicados', 'Ascensos', 'MININTER', 'PNP']

const categoriaColorMap: Record<string, string> = {
  'Ley': 'bg-blue-500',
  'Resolución': 'bg-emerald-500',
  'Resolucion': 'bg-emerald-500',
  'Decreto': 'bg-orange-500',
  'Directiva': 'bg-purple-500',
  'Comunicado': 'bg-cyan-500',
  'Ascenso': 'bg-yellow-500',
}

const estadoColorMap: Record<string, string> = {
  'Vigente': 'bg-emerald-500',
  'Nueva': 'bg-blue-500',
  'Modificada': 'bg-orange-500',
}

const categoriaToImagenMap: Record<string, string> = {
  'Ley': 'ley',
  'Resolución': 'resolucion',
  'Resolucion': 'resolucion',
  'Decreto': 'decreto',
  'Directiva': 'directiva',
}

const categoriaFilterMap: Record<string, string> = {
  'Leyes': 'Ley',
  'Resoluciones': 'Resolución',
  'Decretos': 'Decreto',
  'Directivas': 'Directiva',
  'Comunicados': 'Comunicado',
  'Ascensos': 'Ascenso',
}

const historial = [
  { nombre: 'Ley N° 30714', desc: 'Modificación de artículos 12, 18 y 45', fecha: '02 Jun 2026', color: 'bg-blue-500' },
  { nombre: 'RM N° 456-2026-IN', desc: 'Nuevo protocolo de intervenciones', fecha: '01 Jun 2026', color: 'bg-emerald-500' },
  { nombre: 'DS N° 003-2026-IN', desc: 'Reglamento uso de la fuerza', fecha: '31 May 2026', color: 'bg-yellow-500' },
  { nombre: 'Directiva N° 010-2026', desc: 'Evaluación de desempeño policial', fecha: '30 May 2026', color: 'bg-purple-500' },
]

const masLeidas = [
  { titulo: 'Ley N° 30714 - Ley PNP', vistas: '12.4k', match: '30714' },
  { titulo: 'DS N° 003-2026-IN', vistas: '8.7k', match: '003-2026' },
  { titulo: 'RM N° 456-2026-IN', vistas: '7.1k', match: '456-2026' },
]

const ultimasMods = [
  { nombre: 'Ley N° 30714', color: 'bg-emerald-500', tiempo: 'Hoy' },
  { nombre: 'RM N° 456-2026-IN', color: 'bg-emerald-500', tiempo: 'Ayer' },
  { nombre: 'DS N° 003-2026-IN', color: 'bg-yellow-500', tiempo: '2 días' },
  { nombre: 'Directiva N° 010-2026', color: 'bg-purple-500', tiempo: '3 días' },
]

const notificaciones = [
  { texto: 'Nueva Ley publicada', tiempo: 'Hace 1 hora', color: 'bg-emerald-500' },
  { texto: 'Resolución modificada', tiempo: 'Hace 3 horas', color: 'bg-yellow-500' },
  { texto: 'Directiva actualizada', tiempo: 'Hace 1 día', color: 'bg-blue-500' },
]

function NoticiaImagen({ tipo }: { tipo: string }) {
  const configs: Record<string, { bg: string; icon: React.ReactNode; label: string }> = {
    ley: { bg: 'from-blue-900/80 to-blue-800/60', icon: <BookOpen size={40} />, label: 'LEY DE LA POLICÍA NACIONAL DEL PERÚ' },
    resolucion: { bg: 'from-emerald-900/80 to-emerald-800/60', icon: <FileText size={40} />, label: 'RESOLUCIÓN MINISTERIAL' },
    decreto: { bg: 'from-orange-900/80 to-orange-800/60', icon: <FileText size={40} />, label: 'DECRETO SUPREMO' },
    directiva: { bg: 'from-purple-900/80 to-purple-800/60', icon: <FileText size={40} />, label: 'DIRECTIVA' },
  }
  const cfg = configs[tipo] || configs.ley
  return (
    <div className={`relative h-44 bg-gradient-to-br ${cfg.bg} rounded-t-lg flex flex-col items-center justify-center gap-2 text-white/80`}>
      <div className="text-5xl opacity-30">{cfg.icon}</div>
      <span className="text-[10px] font-bold tracking-widest uppercase opacity-40">{cfg.label}</span>
    </div>
  )
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
}

const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}

function getFirstDayOfWeek(year: number, month: number) {
  const day = new Date(year, month, 1).getDay()
  return day === 0 ? 6 : day - 1
}

export function TemariosPage() {
  const [categoriaActiva, setCategoriaActiva] = useState('Todas')
  const [busqueda, setBusqueda] = useState('')
  const [iaInput, setIaInput] = useState('')
  const [noticias, setNoticias] = useState<Noticia[]>([])
  const [loading, setLoading] = useState(true)
  const now = new Date()
  const [calendarMonth, setCalendarMonth] = useState(now.getMonth())
  const [calendarYear, setCalendarYear] = useState(now.getFullYear())

  const [selectedNoticia, setSelectedNoticia] = useState<Noticia | null>(null)
  const [pdfViewerUrl, setPdfViewerUrl] = useState<string | null>(null)
  const [pdfViewerTitle, setPdfViewerTitle] = useState('')
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [savingIds, setSavingIds] = useState<string[]>([])
  const savingIdsRef = useRef<Set<string>>(new Set())
  const [userId, setUserId] = useState<string | null>(null)
  const [notification, setNotification] = useState<string | null>(null)
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const noticiasGridRef = useRef<HTMLDivElement>(null)
  const historialRef = useRef<HTMLDivElement>(null)
  const notificacionesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    supabase
      .from('noticias')
      .select('*')
      .order('fecha_publicacion', { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) {
          const published = data.filter((n: Noticia) =>
            n.status === 'published' || (!n.status && n.is_published !== false)
          )
          setNoticias(published)
        }
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    const loadUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        setUserId(user.id)
        const ids = await getSavedNoticiaIds(user.id)
        setSavedIds(new Set(ids))
      }
    }
    void loadUser()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id)
        void getSavedNoticiaIds(session.user.id).then(ids => setSavedIds(new Set(ids)))
      } else {
        setUserId(null)
        setSavedIds(new Set())
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  const showNotification = useCallback((msg: string) => {
    setNotification(msg)
    setTimeout(() => setNotification(null), 2500)
  }, [])

  const handleLeer = useCallback((noticia: Noticia) => {
    const pdfUrl = noticia.google_drive_view_url || noticia.pdf_url
    if (pdfUrl && noticia.is_pdf_public) {
      setPdfViewerUrl(pdfUrl)
      setPdfViewerTitle(noticia.titulo)
    } else {
      setSelectedNoticia(noticia)
    }
  }, [])

  const handleCloseLeer = useCallback(() => {
    setSelectedNoticia(null)
  }, [])

  const handleClosePdfViewer = useCallback(() => {
    setPdfViewerUrl(null)
    setPdfViewerTitle('')
  }, [])

  const handleShare = useCallback(async (noticia: Noticia) => {
    const shareUrl = `${window.location.origin}/temarios`
    const shareData = { title: noticia.titulo, text: noticia.descripcion, url: shareUrl }
    if (navigator.share) {
      try {
        await navigator.share(shareData)
      } catch (shareError) {
        console.warn('[Temarios] No se pudo compartir', shareError)
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl)
        showNotification('Enlace copiado al portapapeles')
      } catch {
        const textarea = document.createElement('textarea')
        textarea.value = shareUrl
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
        showNotification('Enlace copiado al portapapeles')
      }
    }
  }, [showNotification])

  const handleToggleSave = useCallback(async (noticia: Noticia) => {
    if (!userId) {
      showNotification('Inicia sesion para guardar noticias')
      return
    }
    if (savingIdsRef.current.has(noticia.id)) return
    savingIdsRef.current.add(noticia.id)
    setSavingIds(prev => [...prev, noticia.id])
    try {
      const isNowSaved = await toggleSaveNoticia(userId, noticia.id)
      setSavedIds(prev => {
        const next = new Set(prev)
        if (isNowSaved) next.add(noticia.id)
        else next.delete(noticia.id)
        return next
      })
      showNotification(isNowSaved ? 'Noticia guardada' : 'Noticia eliminada de guardados')
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Error al guardar la noticia')
    } finally {
      savingIdsRef.current.delete(noticia.id)
      setSavingIds(prev => prev.filter(id => id !== noticia.id))
    }
  }, [userId, showNotification])

  const getNoticiaDestacada = useCallback(() => {
    return noticias.find(n => n.titulo.includes('30714')) ?? noticias[0] ?? null
  }, [noticias])

  const handleAbrirDestacada = useCallback((accion: 'leer' | 'descargar') => {
    const noticia = getNoticiaDestacada()
    if (!noticia) {
      showNotification('No hay normativas disponibles')
      return
    }
    if (accion === 'leer') {
      handleLeer(noticia)
      return
    }
    const url = noticia.google_drive_download_url || noticia.google_drive_view_url || noticia.pdf_url
    if (!url) {
      showNotification('Esta normativa no tiene PDF disponible')
      return
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }, [getNoticiaDestacada, handleLeer, showNotification])

  const handleIrNotificaciones = useCallback(() => {
    notificacionesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

  const handleCompararCambios = useCallback(() => {
    historialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    showNotification('Comparacion no disponible; revisa el historial de actualizaciones')
  }, [showNotification])

  const handleFiltros = useCallback(() => {
    searchInputRef.current?.focus()
    showNotification('Usa las categorias y el buscador para filtrar noticias')
  }, [showNotification])

  const handleVerMasNoticias = useCallback(() => {
    noticiasGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    showNotification(noticias.length ? 'Ya se muestran todas las noticias' : 'No hay noticias disponibles')
  }, [noticias.length, showNotification])

  const handlePreguntarIA = useCallback(() => {
    if (!iaInput.trim()) {
      showNotification('Escribe una pregunta')
      return
    }
    showNotification('El asistente IA no esta disponible en este momento')
  }, [iaInput, showNotification])

  const handleHistorialPreguntas = useCallback(() => {
    showNotification('El historial de preguntas no esta disponible')
  }, [showNotification])

  const handleMasLeida = useCallback((match: string) => {
    const noticia = noticias.find(n => n.titulo.toLowerCase().includes(match.toLowerCase()))
    if (!noticia) {
      showNotification('No se encontro la noticia')
      return
    }
    handleLeer(noticia)
  }, [noticias, handleLeer, showNotification])

  const handleVerTodasMasLeidas = useCallback(() => {
    setCategoriaActiva('Todas')
    setBusqueda('')
    setFechaSeleccionada(null)
    noticiasGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleVerHistorialCompleto = useCallback(() => {
    historialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

  const handleVerTodasNotificaciones = useCallback(() => {
    showNotification(notificaciones.map(n => n.texto).join(' · '))
  }, [showNotification])

  const handleSeleccionarFecha = useCallback((dateStr: string) => {
    const siguiente = fechaSeleccionada === dateStr ? null : dateStr
    setFechaSeleccionada(siguiente)
    showNotification(siguiente ? `Noticias del ${formatDate(dateStr)}` : 'Filtro de fecha eliminado')
  }, [fechaSeleccionada, showNotification])

  const filteredNoticias = noticias.filter((n) => {
    const targetCat = categoriaFilterMap[categoriaActiva] ?? categoriaActiva
    const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const matchCat =
      categoriaActiva === 'Todas' ||
      n.categoria === targetCat ||
      normalize(n.categoria) === normalize(targetCat) ||
      n.fuente === categoriaActiva
    const matchSearch =
      !busqueda ||
      n.titulo.toLowerCase().includes(busqueda.toLowerCase()) ||
      n.descripcion.toLowerCase().includes(busqueda.toLowerCase())
    const matchFecha =
      !fechaSeleccionada ||
      (n.fecha_publicacion || n.published_at || '').slice(0, 10) === fechaSeleccionada
    return matchCat && matchSearch && matchFecha
  })

  return (
    <div className="min-h-screen bg-[#0A0E14] text-white">
      <div className="flex gap-5 p-5 max-w-[1600px] mx-auto">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">Noticias</h1>
              <p className="text-gray-400 mt-1">Centro de Actualizaciones Normativas PNP</p>
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden sm:inline text-sm text-gray-400">Libros, artículos y leyes de la PNP</span>
              <div className="relative" onClick={handleIrNotificaciones}>
                <Bell size={22} className="text-gray-300" />
                <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">3</span>
              </div>
            </div>
          </div>

          {/* Banner Principal - VERDE POLICÍA */}
          <div className="relative rounded-xl overflow-hidden bg-gradient-to-br from-[#0D5C2F] via-[#146B38] to-[#1A7A4A] border border-emerald-700/30">
            <div className="relative p-8 flex justify-between items-start">
              <div className="max-w-2xl space-y-4">
                <span className="inline-block bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                  Última Actualización
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                  Modificación de la Ley de la<br />Policía Nacional del Perú
                </h2>
                <p className="text-white/80 text-sm leading-relaxed drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]">
                  Se modifican los artículos 12, 18 y 45 referidos a la organización, funciones y régimen disciplinario de la PNP.
                </p>
                <div className="flex items-center gap-3 text-sm text-white/70">
                  <Calendar size={14} />
                  <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]">Publicado hoy, 02 de junio 2026</span>
                  <span className="bg-emerald-500 text-white text-xs font-semibold px-2.5 py-0.5 rounded-full">Vigente</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button onClick={() => handleAbrirDestacada('leer')} className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-400 text-black font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors shadow-lg">
                    <BookOpen size={16} />
                    Leer modificación
                  </button>
                  <button onClick={() => handleAbrirDestacada('descargar')} className="flex items-center gap-2 border border-white/30 hover:border-white/50 text-white px-5 py-2.5 rounded-lg text-sm transition-colors">
                    <Download size={16} />
                    Descargar PDF
                  </button>
                  <button onClick={handleCompararCambios} className="flex items-center gap-2 border border-white/30 hover:border-white/50 text-white px-5 py-2.5 rounded-lg text-sm transition-colors">
                    <GitCompare size={16} />
                    Comparar cambios
                  </button>
                </div>
              </div>
              <div className="hidden lg:flex items-center justify-center w-48 h-48">
                <div className="w-40 h-40 rounded-full border-4 border-yellow-500/50 bg-gradient-to-br from-yellow-600/20 to-yellow-400/10 flex items-center justify-center overflow-hidden">
                  <img src="/logo-noticias.png" alt="PNP" className="w-[110%] h-[110%] object-cover" />
                </div>
              </div>
            </div>
          </div>

          {/* Filtros de Categoría */}
          <div className="flex items-center gap-2 flex-wrap">
            {CATEGORIAS.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoriaActiva(cat)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                  categoriaActiva === cat
                    ? 'bg-yellow-500 text-black'
                    : 'bg-[#161B26] text-gray-400 hover:bg-[#1E2433] hover:text-gray-300 border border-gray-700/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Buscador */}
          <div className="flex items-center gap-3">
            <div className="flex-1 relative">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Buscar por número, título, palabra clave..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full bg-[#12161F] border border-gray-700/50 rounded-lg pl-11 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-yellow-500/50 transition-colors"
              />
            </div>
            <button onClick={handleFiltros} className="flex items-center gap-2 bg-[#12161F] border border-gray-700/50 text-gray-300 px-5 py-3 rounded-lg text-sm hover:bg-[#1E2433] transition-colors">
              <Search size={16} />
              Filtros
            </button>
          </div>

          {/* Grid de Noticias */}
          <div ref={noticiasGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-[#12161F] border border-gray-700/30 rounded-xl overflow-hidden animate-pulse">
                  <div className="h-44 bg-gray-700/30" />
                  <div className="p-5 space-y-3">
                    <div className="h-4 bg-gray-700/30 rounded w-3/4" />
                    <div className="h-3 bg-gray-700/20 rounded w-full" />
                    <div className="h-3 bg-gray-700/20 rounded w-1/2" />
                  </div>
                </div>
              ))
            ) : filteredNoticias.length === 0 ? (
              <div className="col-span-2 text-center py-12 text-gray-500 text-sm">
                No se encontraron noticias
              </div>
            ) : (
              filteredNoticias.map((noticia) => {
                const imagenTipo = categoriaToImagenMap[noticia.categoria] || 'ley'
                const catColor = categoriaColorMap[noticia.categoria] || 'bg-gray-500'
                const estColor = noticia.estado ? (estadoColorMap[noticia.estado] || 'bg-gray-500') : null
                return (
                  <div key={noticia.id} className="bg-[#12161F] border border-gray-700/30 rounded-xl overflow-hidden hover:border-gray-600/50 transition-all hover:shadow-xl hover:shadow-black/20">
                    <div className="relative">
                      <NoticiaImagen tipo={imagenTipo} />
                      <span className={`absolute top-3 left-3 ${catColor} text-white text-[11px] font-bold px-2.5 py-1 rounded-md`}>
                        {noticia.categoria}
                      </span>
                    </div>
                    <div className="p-5 space-y-3">
                      <h3 className="font-bold text-white text-[15px] leading-snug line-clamp-2">{noticia.titulo}</h3>
                      {noticia.summary && <p className="text-gray-400 text-sm leading-relaxed line-clamp-2">{noticia.summary}</p>}
                      {noticia.descripcion && <p className="text-gray-400 text-sm leading-relaxed line-clamp-2">{noticia.descripcion}</p>}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-gray-500">
                          <Calendar size={13} />
                          {formatDate(noticia.published_at || noticia.fecha_publicacion)}
                        </div>
                        {estColor && (
                          <span className={`${estColor} text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full`}>
                            {noticia.estado}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">Fuente: {noticia.fuente}</p>
                      <div className="flex items-center gap-4 pt-2 border-t border-gray-700/30">
                        <button
                          onClick={() => handleLeer(noticia)}
                          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-yellow-400 transition-colors"
                        >
                          <BookOpen size={14} />
                          Leer
                        </button>
                        {(noticia.google_drive_view_url || noticia.pdf_url) ? (
                          <button
                            onClick={() => {
                              const url = noticia.google_drive_view_url || noticia.pdf_url
                              if (url && noticia.is_pdf_public) {
                                setPdfViewerUrl(url)
                                setPdfViewerTitle(noticia.titulo)
                              } else if (url) {
                                window.open(url, '_blank')
                              }
                            }}
                            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-yellow-400 transition-colors"
                          >
                            <Download size={14} />
                            PDF
                          </button>
                        ) : (
                          <span className="flex items-center gap-1.5 text-xs text-gray-600 cursor-not-allowed">
                            <Download size={14} />
                            PDF
                          </span>
                        )}
                        <button
                          onClick={() => handleShare(noticia)}
                          className="text-gray-400 hover:text-yellow-400 transition-colors ml-auto"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          onClick={() => void handleToggleSave(noticia)}
                          className="text-gray-400 hover:text-yellow-400 transition-colors"
                          disabled={savingIds.includes(noticia.id)}
                          aria-busy={savingIds.includes(noticia.id)}
                          title={savingIds.includes(noticia.id) ? 'Guardando...' : 'Guardar'}
                        >
                          {savingIds.includes(noticia.id) ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Bookmark size={14} fill={savedIds.has(noticia.id) ? 'currentColor' : 'none'} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Ver más noticias */}
          <div className="flex justify-center">
            <button onClick={handleVerMasNoticias} className="flex items-center gap-2 text-gray-400 hover:text-yellow-400 text-sm font-medium transition-colors py-2">
              Ver más noticias
              <ChevronDown size={18} />
            </button>
          </div>

          {/* Sección Inferior */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Historial de Actualizaciones */}
            <div ref={historialRef} className="bg-[#12161F] border border-gray-700/30 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-6">
                <Clock size={18} className="text-yellow-500" />
                <h3 className="font-bold text-white">Historial de Actualizaciones Normativas</h3>
              </div>
              <div className="relative">
                {/* Línea de tiempo */}
                <div className="absolute top-4 left-0 right-0 h-0.5 bg-gray-700" />
                <div className="relative flex justify-between">
                  {historial.map((item, i) => (
                    <div key={i} className="flex flex-col items-center text-center w-1/4">
                      <div className={`w-3.5 h-3.5 rounded-full ${item.color} ring-4 ring-[#12161F] z-10`} />
                      <div className="mt-3 space-y-1">
                        <p className="text-xs font-bold text-white leading-tight">{item.nombre}</p>
                        <p className="text-[10px] text-gray-500 leading-tight">{item.desc}</p>
                        <p className="text-[10px] text-gray-600">{item.fecha}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Preguntar a la IA */}
            <div className="bg-[#12161F] border border-gray-700/30 rounded-xl p-6">
              <div className="flex items-center gap-2 mb-3">
                <h3 className="font-bold text-white">Preguntar a la IA</h3>
                <span className="bg-yellow-500 text-black text-[10px] font-bold px-2 py-0.5 rounded-full">IA</span>
              </div>
              <p className="text-sm text-gray-400 mb-4">
                Consulta a nuestra inteligencia artificial sobre leyes, resoluciones y normativa policial.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Ejemplo: ¿Qué cambió en la Ley 30714?"
                  value={iaInput}
                  onChange={(e) => setIaInput(e.target.value)}
                  className="flex-1 bg-[#0A0E14] border border-gray-700/50 rounded-lg px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-yellow-500/50 transition-colors"
                />
                <button onClick={handlePreguntarIA} className="bg-yellow-500 hover:bg-yellow-400 text-black p-2.5 rounded-lg transition-colors">
                  <Send size={16} />
                </button>
              </div>
              <button onClick={handleHistorialPreguntas} className="w-full mt-3 text-sm text-gray-400 hover:text-yellow-400 transition-colors py-2 border border-gray-700/30 rounded-lg hover:border-yellow-500/30">
                Ver historial de preguntas
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar Derecho */}
        <div className="hidden xl:flex flex-col w-[280px] shrink-0 space-y-5">
          {/* Más leídas */}
          <div className="bg-[#12161F] border border-gray-700/30 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp size={16} className="text-yellow-500" />
              <h3 className="font-bold text-white text-sm">Más leídas</h3>
            </div>
            <div className="space-y-3">
              {masLeidas.map((item, i) => (
                <div key={i} onClick={() => handleMasLeida(item.match)} className="flex items-center justify-between group cursor-pointer">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 text-xs font-bold">{i + 1}</span>
                    <span className="text-sm text-gray-300 group-hover:text-yellow-400 transition-colors">{item.titulo}</span>
                  </div>
                  <div className="flex items-center gap-1 text-gray-500">
                    <Eye size={12} />
                    <span className="text-xs">{item.vistas}</span>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={handleVerTodasMasLeidas} className="w-full mt-4 text-sm text-gray-400 hover:text-yellow-400 transition-colors py-2 border border-gray-700/30 rounded-lg hover:border-yellow-500/30">
              Ver todas
            </button>
          </div>

          {/* Últimas modificaciones */}
          <div className="bg-[#12161F] border border-gray-700/30 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <RefreshCw size={16} className="text-yellow-500" />
              <h3 className="font-bold text-white text-sm">Últimas modificaciones</h3>
            </div>
            <div className="space-y-3">
              {ultimasMods.map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${item.color}`} />
                    <span className="text-sm text-gray-300">{item.nombre}</span>
                  </div>
                  <span className="text-xs text-gray-500">{item.tiempo}</span>
                </div>
              ))}
            </div>
            <button onClick={handleVerHistorialCompleto} className="w-full mt-4 text-sm text-gray-400 hover:text-yellow-400 transition-colors py-2 border border-gray-700/30 rounded-lg hover:border-yellow-500/30">
              Ver historial completo
            </button>
          </div>

          {/* Calendario */}
          {(() => {
            const totalDays = getDaysInMonth(calendarYear, calendarMonth)
            const firstDay = getFirstDayOfWeek(calendarYear, calendarMonth)
            const totalCells = firstDay + totalDays
            const paddedCells = Math.ceil(totalCells / 7) * 7

            const pubDates = new Set(
              noticias
                .map(n => n.fecha_publicacion)
                .filter(Boolean)
                .map(d => d.slice(0, 10))
            )

            const today = new Date()
            const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

            const handlePrev = () => {
              if (calendarMonth === 0) {
                setCalendarMonth(11)
                setCalendarYear(calendarYear - 1)
              } else {
                setCalendarMonth(calendarMonth - 1)
              }
            }
            const handleNext = () => {
              if (calendarMonth === 11) {
                setCalendarMonth(0)
                setCalendarYear(calendarYear + 1)
              } else {
                setCalendarMonth(calendarMonth + 1)
              }
            }

            const days: (number | null)[] = []
            for (let i = 0; i < paddedCells; i++) {
              if (i < firstDay || i >= totalCells) {
                days.push(null)
              } else {
                days.push(i - firstDay + 1)
              }
            }

            return (
              <div className="bg-[#12161F] border border-gray-700/30 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Calendar size={16} className="text-yellow-500" />
                  <h3 className="font-bold text-white text-sm">Calendario de publicaciones</h3>
                </div>
                <div className="flex items-center justify-between mb-3">
                  <button onClick={handlePrev} className="text-gray-500 hover:text-white transition-colors">
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-sm font-semibold text-white">{MONTH_NAMES[calendarMonth]} {calendarYear}</span>
                  <button onClick={handleNext} className="text-gray-500 hover:text-white transition-colors">
                    <ChevronRight size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                    <div key={i} className="text-[10px] text-gray-600 font-semibold py-1">{d}</div>
                  ))}
                  {days.map((dia, i) => {
                    if (dia === null) return <div key={`e-${i}`} />
                    const dateStr = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
                    const esHoy = dateStr === todayStr
                    const esMarcado = pubDates.has(dateStr)
                    return (
                      <div
                        key={i}
                        onClick={() => handleSeleccionarFecha(dateStr)}
                        aria-pressed={fechaSeleccionada === dateStr}
                        className={`text-[11px] py-1.5 rounded-md cursor-pointer transition-colors ${
                          esHoy
                            ? 'bg-yellow-500 text-black font-bold'
                            : esMarcado
                            ? 'bg-yellow-500/20 text-yellow-400 font-semibold'
                            : 'text-gray-400 hover:bg-gray-700/50'
                        }`}
                      >
                        {dia}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {/* Notificaciones */}
          <div ref={notificacionesRef} className="bg-[#12161F] border border-gray-700/30 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Bell size={16} className="text-yellow-500" />
              <h3 className="font-bold text-white text-sm">Notificaciones recientes</h3>
            </div>
            <div className="space-y-3">
              {notificaciones.map((item, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${item.color}`} />
                  <div>
                    <p className="text-sm text-gray-300">{item.texto}</p>
                    <p className="text-[11px] text-gray-500">{item.tiempo}</p>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={handleVerTodasNotificaciones} className="w-full mt-4 text-sm text-gray-400 hover:text-yellow-400 transition-colors py-2 border border-gray-700/30 rounded-lg hover:border-yellow-500/30">
              Ver todas
            </button>
          </div>
        </div>
      </div>

      {/* Modal Leer Noticia */}
      {selectedNoticia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={handleCloseLeer}
        >
          <div
            className="bg-[#12161F] border border-gray-700/30 rounded-xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-gray-700/30">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${categoriaColorMap[selectedNoticia.categoria] || 'bg-gray-500'}`}>
                  <BookOpen size={20} className="text-white" />
                </div>
                <div className="min-w-0">
                  <span className={`inline-block ${categoriaColorMap[selectedNoticia.categoria] || 'bg-gray-500'} text-white text-[11px] font-bold px-2.5 py-1 rounded-md mb-1`}>
                    {selectedNoticia.categoria}
                  </span>
                  <h2 className="font-bold text-white text-lg leading-snug line-clamp-2">{selectedNoticia.titulo}</h2>
                </div>
              </div>
              <button onClick={handleCloseLeer} className="text-gray-400 hover:text-white transition-colors shrink-0 ml-3">
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-5 space-y-4 flex-1">
              <div className="flex items-center gap-3 text-sm text-gray-400">
                <Calendar size={14} />
                <span>{formatDate(selectedNoticia.published_at || selectedNoticia.fecha_publicacion)}</span>
                {selectedNoticia.estado && (
                  <span className={`${estadoColorMap[selectedNoticia.estado] || 'bg-gray-500'} text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full`}>
                    {selectedNoticia.estado}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500">Fuente: {selectedNoticia.fuente}</p>
              {selectedNoticia.summary && (
                <p className="text-gray-300 text-sm leading-relaxed font-medium">{selectedNoticia.summary}</p>
              )}
              {selectedNoticia.descripcion && (
                <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-line">{selectedNoticia.descripcion}</p>
              )}
            </div>
            <div className="flex items-center gap-3 p-5 border-t border-gray-700/30">
              {(selectedNoticia.google_drive_view_url || selectedNoticia.pdf_url) && (
                <button
                  onClick={() => {
                    const url = selectedNoticia.google_drive_view_url || selectedNoticia.pdf_url
                    if (url) window.open(url, '_blank')
                  }}
                  className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-400 text-black font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
                >
                  <FileText size={14} />
                  Ver PDF
                </button>
              )}
              <button
                onClick={() => handleShare(selectedNoticia)}
                className="flex items-center gap-2 border border-white/30 hover:border-white/50 text-white px-4 py-2 rounded-lg text-sm transition-colors"
              >
                <Share2 size={14} />
                Compartir
              </button>
              <button
                onClick={() => void handleToggleSave(selectedNoticia)}
                className="flex items-center gap-2 border border-white/30 hover:border-white/50 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                disabled={savingIds.includes(selectedNoticia.id)}
                aria-busy={savingIds.includes(selectedNoticia.id)}
              >
                {savingIds.includes(selectedNoticia.id) ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Bookmark size={14} fill={savedIds.has(selectedNoticia.id) ? 'currentColor' : 'none'} />
                )}
                {savingIds.includes(selectedNoticia.id)
                  ? 'Guardando...'
                  : savedIds.has(selectedNoticia.id)
                  ? 'Guardado'
                  : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visor PDF Flotante */}
      {pdfViewerUrl && (
        <PdfViewerModal
          pdfUrl={pdfViewerUrl}
          title={pdfViewerTitle}
          onClose={handleClosePdfViewer}
        />
      )}

      {/* Notificacion */}
      {notification && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-yellow-500 text-black font-semibold px-5 py-3 rounded-lg shadow-lg flex items-center gap-2 text-sm animate-in fade-in slide-in-from-bottom-4">
          <Check size={16} />
          {notification}
        </div>
      )}
    </div>
  )
}
