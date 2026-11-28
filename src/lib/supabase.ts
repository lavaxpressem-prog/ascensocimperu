import { createBrowserClient } from '@supabase/ssr'
import type { Profile, ModuleWithAccess, ActivityLog, CurrentAccess, UserRole, UserStatus } from './types'
import { isPublishedNews, normalizeNewsUpdate, sessionDurationSeconds } from './fase2'
import type { NewsPublicationRow } from './fase2'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase credentials in environment variables')
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey)

const USER_ROLES: readonly UserRole[] = ['admin', 'user', 'supervisor']
const USER_STATUSES: readonly UserStatus[] = ['pending', 'approved', 'suspended', 'locked']

function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && USER_ROLES.includes(value as UserRole)
}

function isUserStatus(value: unknown): value is UserStatus {
  return typeof value === 'string' && USER_STATUSES.includes(value as UserStatus)
}

function isMissingCurrentAccessRpc(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error && typeof error.code === 'string' ? error.code : ''
  const message =
    'message' in error && typeof error.message === 'string' ? error.message.toLowerCase() : ''
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    (message.includes('get_current_access') &&
      (message.includes('could not find the function') || message.includes('does not exist')))
  )
}

function toCurrentAccess(value: unknown, expectedUserId?: string): CurrentAccess | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const userId = row.user_id
  if (typeof userId !== 'string' || !userId) return null
  if (expectedUserId && userId !== expectedUserId) return null
  if (!isUserRole(row.role) || !isUserStatus(row.status)) return null
  return {
    user_id: userId,
    role: row.role,
    status: row.status,
    is_admin: row.role === 'admin' && row.status === 'approved',
    is_approved: row.status === 'approved',
  }
}

// ── Auth helpers ──

export async function signUp(email: string, password: string, metadata: Record<string, string>) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: metadata },
  })
  if (error) throw error
  return data
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function sendPasswordReset(email: string) {
  const isNative = typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.()
  const redirectTo = isNative ? 'https://ascensocimperu.com/reset-password' : `${window.location.origin}/reset-password`
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

// ── Profile helpers ──

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()
  return data
}

export async function getCurrentAccess(): Promise<CurrentAccess | null> {
  try {
    const { data, error } = await supabase.rpc('get_current_access')
    if (!error) {
      const row = Array.isArray(data) ? data[0] : data
      return toCurrentAccess(row)
    }
    if (!isMissingCurrentAccessRpc(error)) return null
  } catch (error) {
    if (!isMissingCurrentAccessRpc(error)) return null
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData?.user?.id) return null

    const userId = authData.user.id
    const { data, error } = await supabase
      .from('profiles')
      .select('id, role, status')
      .eq('id', userId)
      .maybeSingle()

    if (error || !data) return null
    const profile = data as { id?: unknown; role?: unknown; status?: unknown }
    if (profile.id !== userId) return null
    return toCurrentAccess({ user_id: userId, role: profile.role, status: profile.status }, userId)
  } catch {
    return null
  }
}

export async function updateProfile(userId: string, updates: Partial<Profile>) {
  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
  if (error) throw error
}

// ── Admin helpers ──

export async function getPendingUsers() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Profile[]
}

export async function getAllUsers() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Profile[]
}

export async function approveUser(userId: string) {
  const { error } = await supabase
    .from('profiles')
    .update({ status: 'approved' })
    .eq('id', userId)
  if (error) throw error
}

export async function rejectUser(userId: string) {
  // Cannot delete auth users from browser client (requires service_role key).
  // Mark as suspended instead so they cannot log in.
  const { error } = await supabase
    .from('profiles')
    .update({ status: 'suspended' })
    .eq('id', userId)
  if (error) throw error
}

export async function suspendUser(userId: string) {
  const { error } = await supabase
    .from('profiles')
    .update({ status: 'suspended' })
    .eq('id', userId)
  if (error) throw error
}

// ── Module helpers ──

export async function getUserModules(userId: string): Promise<ModuleWithAccess[]> {
  const { data, error } = await supabase
    .rpc('get_user_modules', { p_user_id: userId })
  if (error) throw error
  return data as ModuleWithAccess[]
}

export async function checkModuleAccess(userId: string, moduleSlug: string): Promise<boolean> {
  const modules = await getUserModules(userId)
  const mod = modules.find(m => m.slug === moduleSlug)
  if (!mod) return false
  return !mod.blocked && mod.can_access
}

export async function blockModule(userId: string, moduleId: string, reason?: string) {
  const { error } = await supabase
    .from('blocked_modules')
    .upsert({ user_id: userId, module_id: moduleId, reason })
  if (error) throw error
}

export async function unblockModule(userId: string, moduleId: string) {
  const { error } = await supabase
    .from('blocked_modules')
    .delete()
    .eq('user_id', userId)
    .eq('module_id', moduleId)
  if (error) throw error
}

// ── Activity logs ──

export async function getActivityLogs(): Promise<ActivityLog[]> {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*, profiles!inner(email, name)')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return data as unknown as ActivityLog[]
}

export async function logActivity(action: string, details?: Record<string, unknown>) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('activity_logs').insert({
    user_id: user.id,
    action,
    details: details ?? null,
  })
}

// ── Dashboard stats helpers ──

export interface DashboardStats {
  dias_estudiados: number
  horas_estudio: number
  ultimo_estudio: string | null
  promedio_aprendizaje: number
  total_examenes: number
  preguntas_respondidas: number
  examenes_aprobados: number
  simuladores_realizados: number
  preguntas_correctas: number
}

export interface RankingEntry {
  user_id: string
  full_name: string
  grade: string
  average_score: number
  total_exams: number
  total_questions: number
  correct_answers: number
}

export interface TopPerformer {
  user_id: string
  full_name: string
  grade: string
  average_score: number
  total_score: number
  exam_count: number
}

export async function getUserDashboardStats(userId: string): Promise<DashboardStats | null> {
  const { data, error } = await supabase
    .rpc('get_user_dashboard_stats', { p_user_id: userId })
    .single()
  if (error) return null
  return data as DashboardStats
}

export async function getUserRankingByGrade(): Promise<RankingEntry[]> {
  const { data, error } = await supabase
    .rpc('get_user_ranking_by_grade')
  if (error) return []
  return (data || []) as RankingEntry[]
}

export async function getTopPerformerOfWeek(): Promise<TopPerformer | null> {
  const { data, error } = await supabase
    .rpc('get_top_performer_of_week')
    .single()
  if (error) return null
  return data as TopPerformer
}

export async function recordStudySession(session: {
  activity_type: string
  started_at?: string
  ended_at?: string
  duration_seconds?: number
  questions_attempted?: number
  questions_correct?: number
}): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data, error } = await supabase.from('user_study_sessions').insert({
    user_id: user.id,
    ...session,
  }).select('id').single()
  if (error) return null
  return data?.id ?? null
}

export async function updateStudySession(
  sessionId: string,
  updates: {
    ended_at?: string
    duration_seconds?: number
    questions_attempted?: number
    questions_correct?: number
  }
) {
  const { error } = await supabase.from('user_study_sessions').update(updates).eq('id', sessionId)
  if (error) console.error('Error updating study session:', error)
}

export async function recordExamResult(result: {
  exam_type: string
  total_questions: number
  correct_answers: number
  score_percentage: number
  time_spent_seconds?: number
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { error } = await supabase.from('user_exam_results').insert({
    user_id: user.id,
    ...result,
  })
  if (error) throw error
}

export async function recordQuestionResponse(response: {
  question_identifier?: string
  selected_option: string
  is_correct: boolean
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { error } = await supabase.from('user_question_responses').insert({
    user_id: user.id,
    ...response,
  })
  if (error) throw error
}

export async function recordQuestionResponses(responses: Array<{
  question_identifier?: string
  selected_option: string
  is_correct: boolean
}>) {
  if (responses.length === 0) return
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const rows = responses.map(r => ({ user_id: user.id, ...r }))
  const { error } = await supabase.from('user_question_responses').insert(rows)
  if (error) throw error
}

// ── Directorio Telefónico ──

export interface Comisaria {
  id: number
  nombre: string
  direccion: string | null
  telefono: string | null
  distrito: string | null
  provincia: string | null
  departamento: string | null
  comando_superior: string | null
  region_policial: string
  categoria: string | null
  created_at: string
}

export async function getComisarias(): Promise<Comisaria[]> {
  const PAGE_SIZE = 1000
  const all: Comisaria[] = []
  let offset = 0
  while (true) {
    const { data, error } = await supabase
      .from('comisarias_nacional')
      .select('id, nombre, direccion, telefono, distrito, provincia, departamento, comando_superior, region_policial, categoria, created_at')
      .order('nombre')
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    all.push(...(data as Comisaria[]))
    if (data.length < PAGE_SIZE) break
    offset += PAGE_SIZE
  }
  return all
}

// ── Questions helpers ──

export interface Question {
  id: number
  topic: string
  text: string
  options: { id: string; text: string }[]
  correctOption: string
  respuestaCorrecta: string
  indiceCorrecto: number
  ubicacion?: string
}

interface QuestionRow {
  id: number
  numero: number
  pregunta: string
  opciones: { id: string; text: string }[] | string
  respuesta_correcta: string
  indice_correcto: number
  ubicacion: string | null
  codigo: string | null
  materia_id: number | null
  created_at: string
}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const PAGE_SIZE = 1000

function rowToQuestion(row: QuestionRow): Question {
  let options: { id: string; text: string }[]

  if (Array.isArray(row.opciones)) {
    options = row.opciones.map((opt, i) => ({
      id: opt.id || LETTERS[i] || String(i),
      text: opt.text || String(opt),
    }))
  } else if (typeof row.opciones === 'string') {
    try {
      const parsed = JSON.parse(row.opciones)
      if (Array.isArray(parsed)) {
        options = parsed.map((opt: any, i: number) => ({
          id: opt.id || LETTERS[i] || String(i),
          text: opt.text || String(opt),
        }))
      } else {
        options = []
      }
    } catch {
      options = []
    }
  } else {
    options = []
  }

  const correctOption = LETTERS[row.indice_correcto] ?? String(row.indice_correcto)

  return {
    id: row.id,
    topic: String(row.numero),
    text: row.pregunta,
    options,
    correctOption,
    respuestaCorrecta: row.respuesta_correcta,
    indiceCorrecto: row.indice_correcto,
    ubicacion: row.ubicacion ?? undefined,
  }
}

const PREGUNTAS_COLUMNS = 'id, numero, pregunta, opciones, respuesta_correcta, indice_correcto, ubicacion, codigo, materia_id, created_at'

async function fetchPreguntasPage(offset: number, limit: number): Promise<QuestionRow[]> {
  try {
    const { data, error } = await supabase.rpc('get_questions_page_fase2', {
      p_limit: limit,
      p_offset: offset,
    })
    if (!error && Array.isArray(data)) return data as QuestionRow[]
  } catch {
    const { data, error } = await supabase
      .from('preguntas')
      .select(PREGUNTAS_COLUMNS)
      .order('id', { ascending: true })
      .range(offset, offset + limit - 1)
    return error ? [] : (data as QuestionRow[] | null) ?? []
  }

  const { data, error } = await supabase
    .from('preguntas')
    .select(PREGUNTAS_COLUMNS)
    .order('id', { ascending: true })
    .range(offset, offset + limit - 1)
  return error ? [] : (data as QuestionRow[] | null) ?? []
}

async function fetchAllPreguntas(): Promise<QuestionRow[]> {
  const allRows: QuestionRow[] = []
  let offset = 0

  while (true) {
    const data = await fetchPreguntasPage(offset, PAGE_SIZE)
    if (data.length === 0) break

    allRows.push(...data)

    if (data.length < PAGE_SIZE) break
    offset += PAGE_SIZE
  }

  return allRows
}

export async function getQuestionsBatch(): Promise<Question[]> {
  const rows = await fetchAllPreguntas()
  return rows.map(rowToQuestion)
}

export async function getQuestionsCount(): Promise<number> {
  const { count, error } = await supabase
    .from('preguntas')
    .select('id', { count: 'exact', head: true })
  if (error) return 0
  return count ?? 0
}

export async function getQuestionsByMateria(materiaId: number): Promise<Question[]> {
  let rows: QuestionRow[] = []

  try {
    const { data, error } = await supabase.rpc('get_questions_by_materia_fase2', {
      p_materia_id: materiaId,
      p_limit: 2000,
    })
    if (!error && Array.isArray(data)) rows = data as QuestionRow[]
  } catch {
    rows = []
  }

  if (rows.length === 0) {
    const { data, error } = await supabase
      .from('preguntas')
      .select(PREGUNTAS_COLUMNS)
      .eq('materia_id', materiaId)
      .order('id')
      .limit(2000)
    if (!error) rows = (data as QuestionRow[] | null) ?? []
  }

  if (rows.length > 0) return rows.map(rowToQuestion)

  const allRows = await fetchAllPreguntas()
  const topicMap = new Map<string, number>()
  let idx = 0
  for (const row of allRows) {
    const topic = classifyQuestion(row)
    if (!topicMap.has(topic)) {
      topicMap.set(topic, idx)
      idx++
    }
  }
  const topicEntries = Array.from(topicMap.entries())
  const entry = topicEntries.find(([, id]) => id === materiaId)
  if (!entry) return allRows.map(rowToQuestion)
  const topicName = entry[0]
  return allRows
    .filter(row => classifyQuestion(row) === topicName)
    .map(rowToQuestion)
}

export async function getRandomQuestions(count: number): Promise<Question[]> {
  return getRandomQuestionsBatch(count)
}

export async function getRandomQuestionsBatch(count: number = 100): Promise<Question[]> {
  const bounded = Math.min(Math.max(Math.trunc(count) || 100, 1), 200)

  for (const rpcName of ['get_random_questions_fase2', 'get_random_questions']) {
    try {
      const { data, error } = await supabase.rpc(rpcName, { count: bounded })
      if (error || !Array.isArray(data) || data.length === 0) continue

      const seen = new Set<number>()
      const uniqueRows = (data as QuestionRow[]).filter(row => {
        if (seen.has(row.id)) return false
        seen.add(row.id)
        return true
      })

      if (uniqueRows.length > 0) return uniqueRows.map(rowToQuestion)
    } catch {
      continue
    }
  }

  return fallbackRandomQuestions(bounded)
}

async function fallbackRandomQuestions(count: number): Promise<Question[]> {
  const allRows = await fetchAllPreguntas()
  return shuffleArray(allRows).slice(0, Math.min(count, allRows.length)).map(rowToQuestion)
}

// ── Fisher-Yates shuffle ──

export function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

// ── Question classifier ──

function classifyQuestion(row: QuestionRow): string {
  const t = `${row.pregunta} ${row.respuesta_correcta ?? ''} ${row.ubicacion ?? ''}`.toUpperCase()

  if (t.includes('CÓDIGO PENAL') && !t.includes('PROCESAL') && !t.includes('TRÁFICO') && !t.includes('EXTORSIÓN') && !t.includes('LAVADO') && !t.includes('DROGAS') && !t.includes('VIOLENCIA') && !t.includes('CRIMEN ORGANIZADO') && !t.includes('MUJER')) return 'Código Penal'
  if (t.includes('CÓDIGO PROCESAL PENAL') || t.includes('INVESTIGACIÓN PREPARATORIA') || t.includes('PRISIÓN PREVENTIVA') || t.includes('MEDIDA CAUTELAR') || t.includes('PROCESO PENAL') || t.includes('INVESTIGACIÓN DEL DELITO') || t.includes('ÁMBITO DE ACTUACIÓN JURISDICCIONAL')) return 'Código Procesal Penal'
  if (t.includes('TRÁFICO ILÍCITO DE DROGAS') || t.includes('ESTUPEFACIENTES')) return 'Tráfico Ilícito de Drogas'
  if (t.includes('LAVADO DE ACTIVOS') || t.includes('CONVIERTE O TRANSFIERE DINERO') || t.includes('MINERÍA ILEGAL')) return 'Lavado de Activos'
  if (t.includes('EXTORSIÓN') || t.includes('DELITOS CONEXOS') || t.includes('ÁMBITO DE APLICACIÓN TERRITORIAL DEL DECRETO LEGISLATIVO 1611')) return 'Extorsión y Delitos Conexos'
  if (t.includes('VIOLENCIA CONTRA LA MUJER') || t.includes('VIOLENCIA FAMILIAR')) return 'Violencia contra la Mujer'
  if (t.includes('CRIMEN ORGANIZADO') || t.includes('ORGANIZACIÓN CRIMINAL')) return 'Crimen Organizado'
  if (t.includes('PROTOCOLO DE ACTUACIÓN') || t.includes('PROCESO INMEDIATO')) return 'Proceso Inmediato y Protocolos de Actuación'
  if (t.includes('USO DE LA FUERZA') || t.includes('FUERZA POLICIAL')) return 'Uso de la Fuerza por la PNP'
  if (t.includes('DESAPARICIÓN DE PERSONAS')) return 'Desaparición Forzada de Personas'
  if (t.includes('DDHH') || t.includes('DERECHOS HUMANOS POLICIALES') || t.includes('RESOLUCIÓN MINISTERIAL 487') || (t.includes('NIVEL DE FUERZA') && t.includes('EMPLEAR'))) return 'DDHH Aplicados a la Función Policial'

  if (t.includes('RÉGIMEN DISCIPLINARIO') || t.includes('INFRACCIÓN DISCIPLINARIA') || t.includes('PROCEDIMIENTO ADMINISTRATIVO-DISCIPLINARIO') || t.includes('TRIBUNAL DE DISCIPLINA') || t.includes('SANCIÓN DISCIPLINARIA') || t.includes('IMPUTACIÓN') && t.includes('INFRACCIÓN') || t.includes('DESCARGO POR ESCRITO')) return 'Régimen Disciplinario de la PNP (Ley 30714)'

  if (t.includes('PRUEBA DE INTEGRIDAD') || t.includes('PRUEBA DE CONTROL Y CONFIANZA') || t.includes('DECLARACIÓN JURADA') || t.includes('INTEGRIDAD INSTITUCIONAL') || t.includes('DIRCOCOR') || t.includes('OFICINA DE CONTROL, CUMPLIMIENTO Y CONFIANZA') || t.includes('OFICINA GENERAL DE INTEGRIDAD') || t.includes('PRUEBA DE DESCARTE') || t.includes('LUCHA CONTRA LA CORRUPCIÓN') || t.includes('DECRETO LEGISLATIVO 1291') || t.includes('D.L. 1291')) return 'Ley de Lucha contra la Corrupción (DL 1291)'

  if (t.includes('CARRERA POLICIAL') || t.includes('INICIO DE LA CARRERA') || t.includes('SITUACIÓN DEL PERSONAL') || t.includes('ASIMILACIÓN') || (t.includes('EFECTIVIDAD') && t.includes('GRADO')) || t.includes('CALIFICACIÓN ANUAL') || t.includes('ASIGNACIÓN DE CARGOS') || t.includes('REASIGNACIÓN') || (t.includes('RETIRO') && t.includes('PERSONAL')) || (t.includes('EMPLEO') && t.includes('CATEGORÍA')) || t.includes('EVALUACIÓN DEL DESEMPEÑO') || t.includes('DERECHOS DE CARRERA') || t.includes('PERÍODO DE ASIMILACIÓN') || t.includes('SITUACIÓN DE ACTIVIDAD EN CUADROS') || t.includes('NOTA DE EVALUACIÓN') || t.includes('LISTA ANUAL DE RENDIMIENTO')) return 'Carrera y Situación del Personal PNP (DL 1149)'

  if (t.includes('VALOR INSTITUCIONAL') || t.includes('PRINCIPIO INSTITUCIONAL') || t.includes('FINALIDAD FUNDAMENTAL') || t.includes('DIRECCIÓN NACIONAL') || t.includes('COMANDANCIA GENERAL') || t.includes('ESTADO MAYOR') || t.includes('INSPECTORÍA GENERAL') || t.includes('FORMACIÓN PROFESIONAL POLICIAL') || t.includes('ÓRGANOS CONSULTIVOS') || t.includes('SITUACIÓN DE ACTIVIDAD') && t.includes('PNP') || t.includes('SITUACIÓN DE DISPONIBILIDAD') || t.includes('ÓRGANOS DE INVESTIGACIÓN') && t.includes('PNP') || t.includes('DIRECCIÓN DE ORDEN') || (t.includes('SEGURIDAD CIUDADANA') && t.includes('COMITÉ')) || (t.includes('BIENESTAR') && t.includes('PERSONAL')) || (t.includes('VOCACIÓN') && t.includes('POLICIAL')) || (t.includes('CORTESÍA') && t.includes('CIUDADANO')) || (t.includes('DISCIPLINA') && t.includes('VALOR')) || t.includes('PERTENENCIA INSTITUCIONAL') || (t.includes('SERVICIO') && t.includes('VALOR') && t.includes('POLICIAL')) || t.includes('SISTEMA DISCIPLINARIO POLICIAL') || t.includes('PERSONAL DE ARMAS') && t.includes('UNIFORME') || t.includes('ESPECIALIDAD FUNCIONAL')) return 'Ley de la PNP (DL 1267)'

  if (t.includes('PROCEDIMIENTO ADMINISTRATIVO') && !t.includes('DISCIPLINARIO') || t.includes('ACTO ADMINISTRATIVO') || t.includes('NULIDAD') && t.includes('ACTO') || t.includes('RECURSO ADMINISTRATIVO') || t.includes('VÍA ADMINISTRATIVA') || t.includes('NOTIFICACIÓN') && t.includes('ADMINISTRATIVO') || t.includes('LEY 27444') || t.includes('DERECHO ADMINISTRATIVO')) return 'Procedimiento Administrativo General (Ley 27444)'

  if (t.includes('TRANSPARENCIA') || t.includes('ACCESO A LA INFORMACIÓN PÚBLICA') || t.includes('SOLICITUD DE ACCESO') || t.includes('INFORMACIÓN RESERVADA') || t.includes('LEY 27806') || (t.includes('PLAZO DE RESPUESTA') && t.includes('INFORMACIÓN'))) return 'Transparencia y Acceso a la Información (Ley 27806)'

  if (t.includes('ASCENSO') || t.includes('PROCESO DE ASCENSO') || t.includes('CONSEJO DE ASCENSOS') || t.includes('EVALUACIÓN DE MERITOS') || t.includes('TIEMPO MÍNIMO DE SERVICIOS')) return 'Procesos de Ascenso del Personal PNP'

  if (t.includes('DECLARACIÓN UNIVERSAL') || (t.includes('DERECHOS HUMANOS') && !t.includes('POLICIALES') && !t.includes('PNP')) || t.includes('DUDH') || t.includes('TODA PERSONA TIENE DEBERES RESPECTO')) return 'Declaración Universal de los Derechos Humanos'

  if (t.includes('CONSTITUCIÓN') || t.includes('DERECHO FUNDAMENTAL') || (t.includes('CIUDADANÍA')) || (t.includes('PRESIDENTE DE LA REPÚBLICA') && !t.includes('PNP')) || t.includes('CONGRESO') && t.includes('REPÚBLICA') || t.includes('PODER EJECUTIVO') || t.includes('PODER LEGISLATIVO') || t.includes('PODER JUDICIAL') || t.includes('TRIBUNAL CONSTITUCIONAL') || t.includes('INCONSTITUCIONALIDAD') || t.includes('REFERÉNDUM') || t.includes('ACCIÓN POPULAR') || t.includes('HABEAS CORPUS') || t.includes('AMPARO') || t.includes('SECRETO BANCARIO') || t.includes('EXTRADICIÓN') || t.includes('INVIOLABILIDAD') || (t.includes('COMUNICACIONES') && t.includes('JUEZ')) || (t.includes('CIUDADANOS') && t.includes('DERECHO')) || t.includes('SINDICACIÓN Y HUELGA') || t.includes('SIMBOLOS DE LA PATRIA')) return 'Constitución Política del Perú'

  return 'Otros'
}

// ── Topics helpers ──

export interface TopicWithCount {
  id: number
  nombre: string
  count: number
}

export async function getTopicsWithCount(): Promise<TopicWithCount[]> {
  try {
    const { data, error } = await supabase.rpc('get_topics_with_count_fase2')
    if (!error && Array.isArray(data) && data.length > 0) {
      return (data as TopicWithCount[]).map(t => ({
        id: t.id,
        nombre: t.nombre,
        count: Number(t.count),
      }))
    }
  } catch {
    return getTopicsWithCountFallback()
  }

  const { data: materias, error: materiasError } = await supabase
    .from('materias')
    .select('id, nombre')
    .order('id')

  if (materiasError || !materias || materias.length === 0) {
    return getTopicsWithCountFallback()
  }

  const rows = await fetchAllPreguntas()
  const materiaCounts = new Map<number, number>()
  for (const row of rows) {
    const mid = row.materia_id
    if (mid !== null && mid !== undefined) {
      materiaCounts.set(mid, (materiaCounts.get(mid) ?? 0) + 1)
    }
  }

  return materias
    .map(m => ({
      id: m.id,
      nombre: m.nombre,
      count: materiaCounts.get(m.id) ?? 0,
    }))
    .filter(t => t.count > 0)
    .sort((a, b) => b.count - a.count)
}

async function getTopicsWithCountFallback(): Promise<TopicWithCount[]> {
  const rows = await fetchAllPreguntas()
  const topicCounts = new Map<string, number>()

  for (const row of rows) {
    const topic = classifyQuestion(row)
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1)
  }

  return Array.from(topicCounts.entries())
    .map(([nombre, count], id) => ({ id, nombre, count }))
    .sort((a, b) => b.count - a.count)
}

// ── Admin Panel helpers ──

export interface AdminStats {
  total_users: number
  active_users: number
  pending_users: number
  locked_users: number
  total_questions: number
  total_noticias: number
  published_noticias: number
  total_files: number
  total_logins: number
  recent_activity: number
}

export async function getAdminStats(): Promise<AdminStats | null> {
  try {
    const { data: stats, error: statsError } = await supabase.rpc('get_admin_stats')
    if (!statsError && stats) {
      const row = Array.isArray(stats) ? stats[0] : stats
      if (row && typeof row === 'object') {
        return {
          total_users: Number(row.total_users) || 0,
          active_users: Number(row.active_users) || 0,
          pending_users: Number(row.pending_users) || 0,
          locked_users: Number(row.locked_users) || 0,
          total_questions: Number(row.total_questions) || 0,
          total_noticias: Number(row.total_noticias) || 0,
          published_noticias: Number(row.published_noticias) || 0,
          total_files: Number(row.total_files) || 0,
          total_logins: Number(row.total_logins) || 0,
          recent_activity: Number(row.recent_activity) || 0,
        }
      }
    }

    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('status, last_login')

    if (profilesError) {
      console.error('[getAdminStats] Error fetching profiles:', profilesError)
      return null
    }

    const total_users = profiles?.length ?? 0
    const active_users = profiles?.filter(p => p.status === 'approved').length ?? 0
    const pending_users = profiles?.filter(p => p.status === 'pending').length ?? 0
    const locked_users = profiles?.filter(p => p.status === 'locked' || p.status === 'suspended').length ?? 0
    const total_logins = profiles?.filter(p => p.last_login !== null && p.last_login !== undefined).length ?? 0

    const [questionsResult, noticiasResult, filesResult, activityResult] = await Promise.all([
      supabase.from('preguntas').select('*', { count: 'exact', head: true }),
      supabase.from('noticias').select('status, is_published'),
      supabase.from('uploaded_files').select('*', { count: 'exact', head: true }),
      supabase.from('activity_logs').select('*', { count: 'exact', head: true })
        .gt('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    ])

    const total_questions = questionsResult.count ?? 0
    const all_noticias = noticiasResult.data ?? []
    const total_noticias = all_noticias.length
    const published_noticias = all_noticias.filter(n => isPublishedNews(n as NewsPublicationRow)).length
    const total_files = filesResult.count ?? 0
    const recent_activity = activityResult.count ?? 0

    return {
      total_users,
      active_users,
      pending_users,
      locked_users,
      total_questions,
      total_noticias,
      published_noticias,
      total_files,
      total_logins,
      recent_activity
    }
  } catch (err) {
    console.error('[getAdminStats] Unexpected error:', err)
    return null
  }
}

export interface AuditLogEntry {
  id: string
  user_email: string
  user_name: string
  action: string
  details: Record<string, unknown> | null
  created_at: string
}

export async function getAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
  const { data, error } = await supabase
    .rpc('get_recent_activity', { p_limit: limit })
  if (error) throw new Error(error.message || 'Error al cargar registros de actividad')
  return (data || []) as AuditLogEntry[]
}

export async function logAdminAction(
  action: string,
  targetType?: string,
  targetId?: string,
  details?: Record<string, unknown>
) {
  const { error } = await supabase
    .rpc('log_admin_action', {
      p_action: action,
      p_target_type: targetType ?? null,
      p_target_id: targetId ?? null,
      p_details: details ?? null,
    })
  if (error) console.error('Failed to log admin action:', error)
}

export async function toggleUserLock(userId: string, lock: boolean) {
  const { error } = await supabase
    .from('profiles')
    .update({
      status: lock ? 'locked' : 'approved',
      locked_until: lock ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : null,
    })
    .eq('id', userId)
  if (error) throw error
}

export async function setUserRole(userId: string, role: string) {
  const { error } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', userId)
  if (error) throw error
}

// ── System Config helpers ──

export interface SystemConfig {
  id: string
  config_key: string
  config_value: string | null
  category: string
  description: string | null
  updated_at: string
}

export async function getSystemConfig(): Promise<SystemConfig[]> {
  const { data, error } = await supabase
    .from('system_config')
    .select('*')
    .order('category', { ascending: true })
  if (error) return []
  return data as SystemConfig[]
}

export async function updateSystemConfig(key: string, value: string) {
  const { error } = await supabase
    .from('system_config')
    .update({ config_value: value, updated_at: new Date().toISOString() })
    .eq('config_key', key)
  if (error) throw error
}

// ── Questions CRUD helpers ──

export interface QuestionRowAdmin {
  id: number
  numero: number
  pregunta: string
  opciones: { id: string; text: string }[] | string
  respuesta_correcta: string
  indice_correcto: number
  ubicacion: string | null
  codigo: string | null
  activa: boolean
  created_at: string
}

export async function getQuestionsForAdmin(page = 0, pageSize = 100): Promise<QuestionRowAdmin[]> {
  const { data, error } = await supabase
    .from('preguntas')
    .select('*')
    .order('id', { ascending: true })
    .range(page * pageSize, (page + 1) * pageSize - 1)
  if (error) return []
  return data as QuestionRowAdmin[]
}

export async function getQuestionsCountAdmin(): Promise<number> {
  const { count, error } = await supabase
    .from('preguntas')
    .select('id', { count: 'exact', head: true })
  if (error) return 0
  return count ?? 0
}

export async function createQuestion(question: {
  numero: number
  pregunta: string
  opciones: { id: string; text: string }[]
  respuesta_correcta: string
  indice_correcto: number
  ubicacion?: string
  codigo?: string
}) {
  const { error } = await supabase
    .from('preguntas')
    .insert(question)
  if (error) throw error
}

export async function updateQuestion(id: number, updates: Record<string, unknown>) {
  const { error } = await supabase
    .from('preguntas')
    .update(updates)
    .eq('id', id)
  if (error) throw error
}

export async function deleteQuestion(id: number) {
  const { error } = await supabase
    .from('preguntas')
    .delete()
    .eq('id', id)
  if (error) throw error
}

// ── Noticias CRUD helpers ──

export interface Noticia {
  id: string
  titulo: string
  descripcion: string
  categoria: string
  fuente: string
  estado: string | null
  fecha_publicacion: string
  pdf_url: string | null
  imagen_url: string | null
  is_published: boolean
  autor: string | null
  created_at: string
  google_drive_file_id: string | null
  google_drive_view_url: string | null
  google_drive_download_url: string | null
  pdf_name: string | null
  pdf_mime_type: string | null
  pdf_size: number | null
  uploaded_by: string | null
  sort_order: number
  status: string
  is_pdf_public: boolean
  published_at: string | null
  updated_at: string | null
  summary: string | null
}

export interface NewsCreatePayload {
  titulo: string
  descripcion: string
  categoria: string
  fuente: string
  estado?: string
  fecha_publicacion?: string
  pdf_url?: string
  imagen_url?: string
  is_published?: boolean
  autor?: string
  summary?: string
}

export interface NewsUpdatePayload {
  titulo?: string
  descripcion?: string
  categoria?: string
  fuente?: string
  estado?: string
  fecha_publicacion?: string
  pdf_url?: string
  imagen_url?: string
  is_published?: boolean
  autor?: string
  summary?: string
  status?: string
  is_pdf_public?: boolean
  sort_order?: number
  published_at?: string
}

export async function getNoticias(): Promise<Noticia[]> {
  const { data, error } = await supabase
    .from('noticias')
    .select('*')
    .order('fecha_publicacion', { ascending: false })
  if (error) return []
  return data as Noticia[]
}

export async function getPublishedNoticias(): Promise<Noticia[]> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_published_noticias_fase2')
    if (!rpcError && Array.isArray(rpcData)) return rpcData as Noticia[]
  } catch {
    return []
  }

  const { data, error } = await supabase
    .from('noticias')
    .select('*')
    .or('status.eq.published,is_published.eq.true')
    .order('published_at', { ascending: false })
  if (error) return []
  return (data as Noticia[]).filter(n => isPublishedNews(n as NewsPublicationRow))
}

export async function getNoticiasAdmin(params?: {
  limit?: number
  offset?: number
  status?: string
  category?: string
  search?: string
}): Promise<{ data: Noticia[]; count: number }> {
  const limit = params?.limit ?? 20
  const offset = params?.offset ?? 0

  let query = supabase
    .from('noticias')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (params?.status && params.status !== 'all') {
    query = query.eq('status', params.status)
  }

  if (params?.category && params.category !== 'all') {
    query = query.ilike('categoria', params.category)
  }

  if (params?.search) {
    const s = params.search.toLowerCase()
    query = query.or(`titulo.ilike.%${s}%,descripcion.ilike.%${s}%`)
  }

  query = query.range(offset, offset + limit - 1)

  const { data, error, count } = await query
  if (error) {
    console.error('[AdminNews] Error cargando noticias:', {
      code: error?.code,
      message: error?.message,
      details: error?.details,
      hint: error?.hint
    })
    return { data: [], count: 0 }
  }
  return { data: (data || []) as Noticia[], count: count ?? 0 }
}

export async function createNoticia(noticia: NewsCreatePayload) {
  const { error } = await supabase
    .from('noticias')
    .insert(noticia)
  if (error) throw error
}

export async function updateNoticia(id: string, updates: NewsUpdatePayload) {
  const { error } = await supabase
    .from('noticias')
    .update(normalizeNewsUpdate(updates as Record<string, unknown>))
    .eq('id', id)
  if (error) throw error
}

export async function deleteNoticia(id: string) {
  const { error } = await supabase
    .from('noticias')
    .delete()
    .eq('id', id)
  if (error) throw error
}

export async function getNoticiaById(id: string): Promise<Noticia | null> {
  const { data, error } = await supabase
    .from('noticias')
    .select('*')
    .eq('id', id)
    .single()
  if (error) return null
  return data as Noticia
}

// ── Noticias Guardadas helpers ──

export async function getSavedNoticiaIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('noticias_guardadas')
    .select('noticia_id')
    .eq('user_id', userId)
  if (error) throw error
  return (data ?? []).map((r: { noticia_id: string }) => r.noticia_id)
}

export async function toggleSaveNoticia(userId: string, noticiaId: string): Promise<boolean> {
  const { data: existing, error: lookupError } = await supabase
    .from('noticias_guardadas')
    .select('id')
    .eq('user_id', userId)
    .eq('noticia_id', noticiaId)
    .maybeSingle()
  if (lookupError) throw lookupError
  if (existing) {
    const { error } = await supabase
      .from('noticias_guardadas')
      .delete()
      .eq('user_id', userId)
      .eq('noticia_id', noticiaId)
    if (error) throw error
    return false
  } else {
    const { error } = await supabase
      .from('noticias_guardadas')
      .insert({ user_id: userId, noticia_id: noticiaId })
    if (error) throw error
    return true
  }
}

// ── Modules helpers ──

export interface ModuleAdmin {
  id: string
  name: string
  slug: string
  description: string | null
  is_active: boolean
  created_at: string
}

export async function getModulesForAdmin(): Promise<ModuleAdmin[]> {
  const { data, error } = await supabase
    .from('modules')
    .select('*')
    .order('name', { ascending: true })
  if (error) return []
  return data as ModuleAdmin[]
}

export async function toggleModuleActive(moduleId: string, isActive: boolean) {
  const { error } = await supabase
    .from('modules')
    .update({ is_active: isActive })
    .eq('id', moduleId)
  if (error) throw error
}

// ── Uploaded Files helpers ──

export interface UploadedFile {
  id: string
  file_name: string
  file_path: string
  file_type: string
  file_size: number | null
  folder: string
  uploaded_by: string | null
  is_public: boolean
  created_at: string
}

export async function getUploadedFiles(): Promise<UploadedFile[]> {
  const { data, error } = await supabase
    .from('uploaded_files')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return []
  return data as UploadedFile[]
}

export async function createUploadedFile(file: {
  file_name: string
  file_path: string
  file_type: string
  file_size?: number
  folder?: string
  is_public?: boolean
}) {
  const { data: { user } } = await supabase.auth.getUser()
  const { error } = await supabase
    .from('uploaded_files')
    .insert({ ...file, uploaded_by: user?.id ?? null })
  if (error) throw error
}

export async function deleteUploadedFile(id: string) {
  const { error } = await supabase
    .from('uploaded_files')
    .delete()
    .eq('id', id)
  if (error) throw error
}

// ── Bulk questions import ──

export async function importQuestions(questions: Array<{
  numero: number
  pregunta: string
  opciones: { id: string; text: string }[]
  respuesta_correcta: string
  indice_correcto: number
  ubicacion?: string
  codigo?: string
}>) {
  const { error } = await supabase
    .from('preguntas')
    .insert(questions)
  if (error) throw error
}

// ── Session helpers ──

export function getCurrentSession() {
  return supabase.auth.getSession()
}

export function onAuthStateChange(callback: (event: string, session: unknown) => void) {
  return supabase.auth.onAuthStateChange(callback)
}

// ── Enhanced Audit System ──

export interface AuditLogEntryExtended {
  id: string
  user_id: string
  user_email: string
  user_name: string
  user_role: string
  action: string
  module: string | null
  details: Record<string, unknown> | null
  ip_address: string | null
  user_agent: string | null
  status: string
  admin_id: string | null
  admin_email: string | null
  admin_name: string | null
  created_at: string
  total_count: number
}

export interface AuditStats {
  active_users: number
  logins_24h: number
  total_actions: number
  failed_attempts: number
  active_sessions: number
  security_events: number
}

export interface UserSessionEntry {
  id: string
  user_id: string
  user_email: string
  user_name: string
  user_role: string
  login_at: string
  logout_at: string | null
  ip_address: string | null
  user_agent: string | null
  duration_seconds: number | null
  is_active: boolean
  total_logins: number
  total_duration: number
}

export interface AuditAnalysisEntry {
  category: string
  severity: string
  title: string
  description: string
  count: number
  details: Record<string, unknown> | null
}

export async function logAuditEvent(params: {
  action: string
  module?: string
  details?: Record<string, unknown>
  status?: string
  adminId?: string
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const insertData: Record<string, unknown> = {
    user_id: user.id,
    action: params.action,
    module: params.module ?? null,
    details: params.details ?? null,
    status: params.status ?? 'success',
    admin_id: params.adminId ?? null,
    user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  }

  await supabase.from('activity_logs').insert(insertData)
}

export async function createUserSession(params: {
  ipAddress?: string
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase.from('user_sessions').insert({
    user_id: user.id,
    ip_address: params.ipAddress ?? null,
    user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
    is_active: true,
  }).select('id').single()

  if (error) return null
  return data?.id ?? null
}

export async function endUserSession(sessionId: string) {
  try {
    const { data: closed, error } = await supabase.rpc('close_user_session_fase2', {
      p_session_id: sessionId,
    })
    if (!error && closed === true) return
  } catch {
    return
  }

  const { data: existing } = await supabase
    .from('user_sessions')
    .select('login_at')
    .eq('id', sessionId)
    .maybeSingle()

  if (!existing) return

  const duration = sessionDurationSeconds(existing.login_at)

  await supabase.from('user_sessions').update({
    logout_at: new Date().toISOString(),
    duration_seconds: duration,
    is_active: false,
  }).eq('id', sessionId)
}

export async function getAuditLogsFiltered(params: {
  limit?: number
  offset?: number
  from?: string
  to?: string
  userId?: string
  action?: string
  module?: string
  status?: string
  search?: string
}): Promise<AuditLogEntryExtended[]> {
  const { data, error } = await supabase.rpc('get_audit_logs', {
    p_limit: params.limit ?? 100,
    p_offset: params.offset ?? 0,
    p_from: params.from ?? null,
    p_to: params.to ?? null,
    p_user_id: params.userId ?? null,
    p_action: params.action ?? null,
    p_module: params.module ?? null,
    p_status: params.status ?? null,
    p_search: params.search ?? null,
  })
  if (error) throw new Error(error.message || 'Error al cargar registros de auditoria')
  return (data || []) as AuditLogEntryExtended[]
}

export async function getAuditStatsData(): Promise<AuditStats | null> {
  const { data, error } = await supabase.rpc('get_audit_stats')
  if (error) throw new Error(error.message || 'Error al cargar estadisticas de auditoria')
  return (data?.[0] ?? null) as AuditStats | null
}

export async function getUserSessionsData(params: {
  limit?: number
  from?: string
  to?: string
}): Promise<UserSessionEntry[]> {
  const { data, error } = await supabase.rpc('get_user_sessions', {
    p_limit: params.limit ?? 50,
    p_from: params.from ?? null,
    p_to: params.to ?? null,
  })
  if (error) throw new Error(error.message || 'Error al cargar sesiones de usuario')
  return (data || []) as UserSessionEntry[]
}

export async function runAuditAnalysis(): Promise<AuditAnalysisEntry[]> {
  const { data, error } = await supabase.rpc('run_audit_analysis')
  if (error) throw new Error(error.message || 'Error al ejecutar analisis de auditoria')
  return (data || []) as AuditAnalysisEntry[]
}

export async function getAuditActions(): Promise<string[]> {
  const { data, error } = await supabase.rpc('get_audit_actions')
  if (error) throw new Error(error.message || 'Error al cargar acciones de auditoria')
  return (data || []).map((r: { action: string }) => r.action)
}

export async function getAuditModules(): Promise<string[]> {
  const { data, error } = await supabase.rpc('get_audit_modules')
  if (error) throw new Error(error.message || 'Error al cargar modulos de auditoria')
  return (data || []).map((r: { module: string }) => r.module)
}

// ── Permutantes helpers ──

export interface Permuta {
  id: string
  user_id: string
  unidad_origen: string
  unidad_destino: string
  telefono: string
  estado: 'DISPONIBLE' | 'NO_DISPONIBLE'
  created_at: string
  updated_at: string
  user_name?: string
  user_email?: string
}

export async function getPermutasDisponibles(): Promise<Permuta[]> {
  const { data, error } = await supabase.rpc('get_permutas_disponibles')
  if (error) throw error
  return (data || []) as Permuta[]
}

export async function getMyPermutas(): Promise<Permuta[]> {
  const { data, error } = await supabase.rpc('get_my_permutas')
  if (error) throw error
  return (data || []) as Permuta[]
}

export async function createPermuta(permuta: {
  unidad_origen: string
  unidad_destino: string
  telefono: string
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuario no autenticado')

  // Verificar si ya tiene una permuta DISPONIBLE
  const { data: existing, error: lookupError } = await supabase
    .from('permutantes')
    .select('id')
    .eq('user_id', user.id)
    .eq('estado', 'DISPONIBLE')
    .maybeSingle()
  if (lookupError) throw lookupError

  if (existing) {
    throw new Error('Ya tienes una permuta activa. Edita la existente o bórrala primero.')
  }

  const { error } = await supabase
    .from('permutantes')
    .insert({
      user_id: user.id,
      ...permuta,
      estado: 'DISPONIBLE'
    })
  if (error) throw error
}

export async function updatePermuta(id: string, updates: {
  unidad_origen?: string
  unidad_destino?: string
  telefono?: string
  estado?: 'DISPONIBLE' | 'NO_DISPONIBLE'
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuario no autenticado')

  const { error } = await supabase
    .from('permutantes')
    .update(updates)
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) throw error
}

export async function deletePermuta(id: string) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuario no autenticado')

  const { error } = await supabase
    .from('permutantes')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) throw error
}

export async function togglePermutaEstado(id: string, currentEstado: 'DISPONIBLE' | 'NO_DISPONIBLE') {
  const newEstado = currentEstado === 'DISPONIBLE' ? 'NO_DISPONIBLE' : 'DISPONIBLE'
  await updatePermuta(id, { estado: newEstado })
  return newEstado
}

// ── Permutantes Admin helpers ──

export async function getAllPermutasForAdmin(params?: {
  limit?: number
  offset?: number
  estado?: string
  search?: string
}): Promise<{ data: Permuta[]; count: number }> {
  const limit = params?.limit ?? 20
  const offset = params?.offset ?? 0

  let query = supabase
    .from('permutantes')
    .select('*, profiles!inner(name, email)', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (params?.estado && params.estado !== 'all') {
    query = query.eq('estado', params.estado)
  }

  if (params?.search) {
    const searchLower = params.search.toLowerCase()
    query = query.or(`unidad_origen.ilike.%${searchLower}%,unidad_destino.ilike.%${searchLower}%,telefono.ilike.%${searchLower}%`)
  }

  query = query.range(offset, offset + limit - 1)

  const { data, error, count } = await query
  if (error) return { data: [], count: 0 }
  return { data: (data || []) as unknown as Permuta[], count: count ?? 0 }
}

export async function getPermutasAdminStats(): Promise<{
  total: number
  disponibles: number
  no_disponibles: number
  recientes_7d: number
} | null> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const [totalResult, disponiblesResult, noDisponiblesResult, recientesResult] = await Promise.all([
    supabase.from('permutantes').select('id', { count: 'exact', head: true }),
    supabase.from('permutantes').select('id', { count: 'exact', head: true }).eq('estado', 'DISPONIBLE'),
    supabase.from('permutantes').select('id', { count: 'exact', head: true }).eq('estado', 'NO_DISPONIBLE'),
    supabase.from('permutantes').select('id', { count: 'exact', head: true }).gte('created_at', sevenDaysAgo),
  ])

  return {
    total: totalResult.count ?? 0,
    disponibles: disponiblesResult.count ?? 0,
    no_disponibles: noDisponiblesResult.count ?? 0,
    recientes_7d: recientesResult.count ?? 0,
  }
}

export async function adminUpdatePermutaEstado(id: string, estado: 'DISPONIBLE' | 'NO_DISPONIBLE') {
  const { error } = await supabase
    .from('permutantes')
    .update({ estado })
    .eq('id', id)
  if (error) throw error
}

export async function adminDeletePermuta(id: string) {
  const { error } = await supabase
    .from('permutantes')
    .delete()
    .eq('id', id)
  if (error) throw error
}

export async function adminCreatePermuta(userId: string, permuta: {
  unidad_origen: string
  unidad_destino: string
  telefono: string
}) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuario no autenticado')

  const { error } = await supabase
    .from('permutantes')
    .insert({
      user_id: userId,
      ...permuta,
      estado: 'DISPONIBLE'
    })
  if (error) throw error
}
