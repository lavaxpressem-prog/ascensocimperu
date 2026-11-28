import { useCallback, useState, useEffect, useMemo } from 'react'
import {
  Page,
  PageHeader,
  PageTitle,
  PageDescription,
  PageBody,
  Card,
  CardContent,
  Badge,
  Input,
  Button,
} from '@blinkdotnew/ui'
import { Phone, Building2, MapPin, Search, RefreshCw } from 'lucide-react'
import { getComisarias, type Comisaria } from '../lib/supabase'

function normalize(str: string | null | undefined): string {
  if (!str) return ''
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\u2018\u2019\u0060]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
}

function deduplicateComisarias(items: Comisaria[]): Comisaria[] {
  const map = new Map<string, Comisaria>()
  for (const item of items) {
    const key = String(item.id)
    const existing = map.get(key)
    if (!existing) {
      map.set(key, item)
      continue
    }
    const merged = { ...existing }
    if (!merged.telefono && item.telefono) merged.telefono = item.telefono
    if (!merged.direccion && item.direccion) merged.direccion = item.direccion
    if (!merged.distrito && item.distrito) merged.distrito = item.distrito
    if (!merged.provincia && item.provincia) merged.provincia = item.provincia
    if (!merged.departamento && item.departamento) merged.departamento = item.departamento
    if (!merged.comando_superior && item.comando_superior)
      merged.comando_superior = item.comando_superior
    map.set(key, merged)
  }
  return Array.from(map.values())
}

export function DirectorioPage() {
  const [comisarias, setComisarias] = useState<Comisaria[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRegion, setSelectedRegion] = useState<string>('Todas')

  const loadComisarias = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setComisarias(await getComisarias())
    } catch {
      setLoadError('No se pudo cargar el directorio')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadComisarias()
  }, [loadComisarias])

  const deduplicated = useMemo(() => deduplicateComisarias(comisarias), [comisarias])

  const regions = useMemo(() => {
    const unique = [...new Set(deduplicated.map((c) => c.region_policial).filter(Boolean))]
    return ['Todas', ...unique.sort()]
  }, [deduplicated])

  const filtered = useMemo(() => {
    return deduplicated.filter((c) => {
      const q = normalize(searchQuery)
      const matchesSearch =
        !q ||
        normalize(c.nombre).includes(q) ||
        normalize(c.distrito).includes(q) ||
        normalize(c.provincia).includes(q) ||
        normalize(c.departamento).includes(q) ||
        normalize(c.comando_superior).includes(q)

      const matchesRegion = selectedRegion === 'Todas' || c.region_policial === selectedRegion

      return matchesSearch && matchesRegion
    })
  }, [deduplicated, searchQuery, selectedRegion])

  const formatPhone = (phone: string | null) => {
    if (!phone) return 'Sin número'
    return phone.replace(/\s+/g, '')
  }

  return (
    <Page>
      <PageHeader>
        <div className="flex flex-col gap-1">
          <PageTitle className="font-serif">Prontuario Telefónico</PageTitle>
          <PageDescription>
            Directorio de celulares por comisarías, DIVOPUS y unidades especializadas
          </PageDescription>
        </div>
      </PageHeader>

      <PageBody className="space-y-5 sm:space-y-6">
        {loadError && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
            <p>{loadError}</p>
            <Button className="mt-3 gap-2" onClick={() => void loadComisarias()}>
              <RefreshCw size={16} /> Reintentar
            </Button>
          </div>
        )}
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="w-full max-w-md relative">
            <Search
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground"
              size={18}
            />
            <Input
              placeholder="Buscar por nombre, distrito o jurisdicción..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {regions.map((region) => (
              <Badge
                key={region}
                variant={selectedRegion === region ? 'default' : 'outline'}
                className={`cursor-pointer transition-colors ${
                  selectedRegion === region
                    ? 'bg-primary text-primary-foreground'
                    : 'hover:bg-primary/5'
                }`}
                onClick={() => setSelectedRegion(region)}
              >
                {region}
              </Badge>
            ))}
          </div>
        </div>

        <div className="text-sm text-muted-foreground">
          {loading ? 'Cargando directorio...' : `${filtered.length} comisarías encontradas`}
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="pt-6">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="w-8 h-8 bg-muted rounded" />
                      <div className="w-20 h-5 bg-muted rounded" />
                    </div>
                    <div className="w-3/4 h-5 bg-muted rounded" />
                    <div className="w-full h-9 bg-muted rounded" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((comisaria) => (
              <Card key={comisaria.id} className="hover:shadow-lg transition-shadow">
                <CardContent className="pt-6">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                          <Building2 size={20} />
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm line-clamp-2">{comisaria.nombre}</h3>
                          {comisaria.categoria && (
                            <Badge variant="secondary" className="mt-1 text-xs">
                              {comisaria.categoria}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin size={14} className="flex-shrink-0" />
                      <span className="line-clamp-1">
                        {comisaria.distrito}
                        {comisaria.provincia ? `, ${comisaria.provincia}` : ''}
                      </span>
                    </div>

                    {comisaria.direccion && (
                      <div className="text-xs text-muted-foreground line-clamp-2">
                        {comisaria.direccion}
                      </div>
                    )}

                    {comisaria.telefono ? (
                      <a
                        href={`tel:${formatPhone(comisaria.telefono)}`}
                        className="flex items-center gap-2 p-3 bg-primary/5 hover:bg-primary/10 rounded-lg transition-colors group"
                      >
                        <Phone size={16} className="text-primary" />
                        <span className="font-mono font-bold text-primary">
                          {comisaria.telefono}
                        </span>
                        <span className="ml-auto text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                          Llamar
                        </span>
                      </a>
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg text-muted-foreground">
                        <Phone size={16} />
                        <span className="text-sm">Sin número registrado</span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="text-center py-12">
            <Search className="w-16 h-16 text-muted-foreground/50 mx-auto mb-4" />
            <p className="text-muted-foreground text-lg">No se encontraron comisarías</p>
            <p className="text-sm text-muted-foreground/70 mt-2">
              Intenta con otros términos de búsqueda
            </p>
          </div>
        )}

        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-4 text-sm text-primary">
            <Info size={20} />
            <p>
              Este directorio se actualiza periódicamente. Si encuentras algún número
              desactualizado, por favor repórtalo en la sección de ayuda.
            </p>
          </CardContent>
        </Card>
      </PageBody>
    </Page>
  )
}

function Info({ size, className }: { size: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  )
}
