import { useEffect, useState } from 'react'
import {
  Page,
  PageHeader,
  PageTitle,
  PageDescription,
  PageBody,
  Card,
  Button,
  toast,
} from '@blinkdotnew/ui'
import { Puzzle, ToggleLeft, ToggleRight, RefreshCw } from 'lucide-react'
import {
  getModulesForAdmin,
  toggleModuleActive,
  logAuditEvent,
  type ModuleAdmin,
} from '../../lib/supabase'

const moduleDescriptions: Record<string, string> = {
  Noticias: 'Leyes, resoluciones y noticias del sistema',
  'Banco de Preguntas': 'Preguntas para examenes y simulacros',
  'Audio Preguntas': 'Audio de preguntas para estudio',
  'Practica por Temas': 'Practica por temas especificos',
  Permutantes: 'Publicación y búsqueda de permutas entre unidades',
  'Tabla Infracciones': 'Tabla de infracciones PNP',
  'Directorio Telefonico': 'Directorio de contactos',
  'Mapa Jurisdiccional': 'Mapa de jurisdicciones',
  'Buscar Papeletas ATU': 'Busqueda de papeletas ATU',
  Usuarios: 'Gestion de usuarios del sistema',
  Ayuda: 'Centro de ayuda',
}

export function AdminModulesPage() {
  const [modules, setModules] = useState<ModuleAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const fetchModules = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setModules(await getModulesForAdmin())
    } catch {
      setLoadError('Error al cargar modulos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchModules()
  }, [])

  const handleToggle = async (module: ModuleAdmin) => {
    const newActive = !module.is_active
    const action = newActive ? 'activar' : 'bloquear'
    if (!confirm(`Deseas ${action} este modulo?`)) return

    setTogglingId(module.id)
    try {
      await toggleModuleActive(module.id, newActive)
      try {
        await logAuditEvent({
          action: newActive ? 'ACTIVAR_MODULO' : 'BLOQUEAR_MODULO',
          module: 'Módulos',
          details: {
            description: `Modulo "${module.name}" ${newActive ? 'activado' : 'bloqueado'}`,
            resource_type: 'module',
            resource_id: module.id,
            is_active: newActive,
          },
          status: 'success',
        })
      } catch (auditErr: unknown) {
        console.error('Error logging audit event:', auditErr)
      }
      toast.success(newActive ? 'Modulo activado' : 'Modulo bloqueado')
      setModules((prev) =>
        prev.map((item) => (item.id === module.id ? { ...item, is_active: newActive } : item)),
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al actualizar el modulo')
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <Page>
      <PageHeader>
        <div className="flex items-center gap-3">
          <Puzzle size={24} className="text-primary" />
          <div>
            <PageTitle>Gestion de Modulos</PageTitle>
            <PageDescription>Activar o bloquear modulos del sistema</PageDescription>
          </div>
        </div>
      </PageHeader>
      <PageBody className="p-4 md:p-8">
        {loadError && (
          <Card className="mb-4 p-6">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button className="mt-3" onClick={() => void fetchModules()}>
              Reintentar
            </Button>
          </Card>
        )}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
          </div>
        ) : (
          !loadError && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {modules.map((module) => {
                const isProcessing = togglingId === module.id
                return (
                  <Card key={module.id} className="p-6">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="font-semibold text-foreground">{module.name}</h3>
                      <button
                        onClick={() => void handleToggle(module)}
                        disabled={isProcessing}
                        className="shrink-0 disabled:opacity-50"
                        title={module.is_active ? 'Bloquear modulo' : 'Activar modulo'}
                      >
                        {module.is_active ? (
                          <ToggleRight size={32} className="text-green-600" />
                        ) : (
                          <ToggleLeft size={32} className="text-gray-400" />
                        )}
                      </button>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      {moduleDescriptions[module.name] || module.description || 'Sin descripcion'}
                    </p>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${module.is_active ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'}`}
                      >
                        {module.is_active ? 'Activo' : 'Bloqueado'}
                      </span>
                      <span className="text-xs text-muted-foreground">/{module.slug}</span>
                    </div>
                    <div className="mt-3">
                      <Button
                        variant={module.is_active ? 'outline' : 'default'}
                        size="sm"
                        className="w-full"
                        disabled={isProcessing}
                        onClick={() => void handleToggle(module)}
                      >
                        {isProcessing ? (
                          <RefreshCw size={14} className="mr-2 animate-spin" />
                        ) : null}
                        {isProcessing
                          ? 'Procesando...'
                          : module.is_active
                            ? 'Bloquear'
                            : 'Activar'}
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )
        )}
      </PageBody>
    </Page>
  )
}
