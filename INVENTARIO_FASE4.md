# Inventario FASE 4 — AscensoCIM Perú

Fecha: 19/11/2026.

## 1. Evidencia revisada

No existen informes formales `.md` etiquetados como FASE 0, FASE 1, FASE 2 o FASE 3. La evidencia disponible son las migraciones propuestas, el código implementado, los tests y el estado del working tree.

Fuentes revisadas:

- `supabase/migrations_propuestas_fase0/`
- `supabase/migrations_propuestas_fase1/`
- `supabase/migrations_propuestas_fase2/`
- `supabase/migrations/`
- `src/lib/accessPolicy.ts`, `src/lib/guards.tsx`, `src/lib/AuthProvider.tsx`
- `src/lib/fase2.ts`, `src/lib/server/`, `api/`
- `tests/`
- `package.json`, `vitest.config.ts`, `eslint.config.js`, `.github/workflows/web-quality.yml`

## 2. Correcciones ya presentes

| Tema | Estado |
|---|---|
| Normalización `status` / `is_published` de noticias | Corregido en `src/lib/fase2.ts` y endpoints `api/news/*` |
| Reemplazo de PDF sin borrar el anterior | Corregido en `api/news/replace-pdf.ts` |
| Normalización y whitelist de rol en creación de admins | Corregido en `normalizeAdminUserBody()` |
| `requireAdmin()` con Bearer, sesión y perfil aprobado | Corregido en `src/lib/server/auth.ts` |
| Validación de formulario admin | Corregido en `src/lib/validation.ts` |
| Guards de acceso por estado/rol en frontend | Corregido en `accessPolicy.ts`, `guards.tsx`, `AuthProvider.tsx` |
| TypeScript estricto, ESLint, Prettier, Vitest, cobertura y CI web | Implementado en Fase 3 |
| Helpers puros de examen, fechas, validación y audio | Implementados en Fase 3 |

## 3. Pendientes bloqueantes de fases anteriores

| Pendiente | Impacto en Fase 4 |
|---|---|
| Aplicar migraciones FASE0/FASE1/FASE2 a un entorno de prueba | Sin esto, RLS/RPCs no garantizan lo que la UI asume |
| `get_current_access()` y `get_user_modules()` | Sin ellos, auth y módulos pueden comportarse como no verificados |
| Corrección de exámenes en servidor | Hoy la respuesta correcta llega al navegador y se califica en cliente |
| RPCs administrativas con guard de admin aprobado | Varias funciones `SECURITY DEFINER` solo verifican rol |
| Storage `noticias-pdf` con políticas restrictivas | Subida/borrado dependen de RLS real no verificable desde repo |
| Auditoría dividida entre `admin_audit_log` y `activity_logs` | Las pantallas de auditoría no ven todas las acciones |

Estos puntos requieren autorización y entorno de prueba; no se aplicarán migraciones ni se modificarán datos reales en esta fase.

## 4. Inventario por módulo

| Módulo | Archivo principal | Datos | Dependencias clave | Problemas actuales |
|---|---|---|---|---|
| Dashboard | `src/pages/HomePage.tsx` | Reales, RPCs | `useDashboardStats`, `get_user_dashboard_stats`, `get_user_ranking_by_grade`, `get_top_performer_of_week` | Tarjeta “Noticias” muestra ranking; barras con fórmulas arbitrarias; Zona de Estudio sin acciones; fecha inválida mal formateada; sin.error/reintento |
| Exámenes | `src/pages/ExamPage.tsx` | Reales | `getRandomQuestionsBatch(100)`, `recordStudySession`, `recordExamResult`, `recordQuestionResponses`, `calculateExamResult` | Audio inactivo; `isReviewMode` muerto; `correctQuestions` no se reinicia; errores de escritura sin try/catch; 100/60 hardcodeados; corrección en cliente |
| Audio | `src/pages/AudioPage.tsx` | Reales | `getQuestionsBatch`, `getSpeechSynth`, `cleanTextForSpeech`, `system_config.enable_audio` | Pausa nunca activa; autoplay inicial no arranca; warm-up frágil; doble reproducción posible; carga todo el banco; no registra estudio; `enable_audio` sin efecto |
| Quiz flotante | `src/components/FloatingQuiz.tsx` | Reales + localStorage | `selectUnseenQuestions`, flag post-login | No persiste resultados; historial por navegador; fallback sin excluir recientes; riesgo con menos de 2 preguntas |
| Temarios / Noticias pública | `src/pages/TemariosPage.tsx` | Reales + mocks | `noticias`, `noticias_guardadas`, `PdfViewerModal` | Arrays mock de historial/modificaciones; botones sin acción; búsqueda IA simulada; sin error/reintento; filtro público en cliente |
| Usuarios admin | `src/pages/admin/AdminUsersPage.tsx` | Reales | `approveUser`, `suspendUser`, `toggleUserLock`, `setUserRole`, `logAdminAction` | Sin paginación; rechazar=suspender; desbloquear puede aprobar; sin confirmaciones; rol sin validar; auditoría silenciosa |
| Preguntas admin | `src/pages/admin/AdminQuestionsPage.tsx` | Reales | `getQuestionsForAdmin`, CRUD preguntas, `logAdminAction` | Paginación 100 vs 1000; búsqueda local; exporta solo página; import sin validación; `indice_correcto` no se recalcula; opciones como strings rompen edición |
| Noticias admin | `src/pages/admin/AdminNewsPage.tsx` | Reales | `/api/news/*`, Google Drive, `logAdminAction` | Autor no persiste; progreso falso; `delete` archiva; `delete_pdf` no borra archivo; modal ignora `is_pdf_public` |
| Módulos admin | `src/pages/admin/AdminModulesPage.tsx` | Reales | `modules`, `get_user_modules`, `logAuditEvent` | Toggle global no se refleja de inmediato en rutas/menús/dashboard; no gestiona permisos por usuario |
| Configuración | `src/pages/admin/AdminSettingsPage.tsx` | Reales | `system_config`, `logAdminAction` | `enable_registration`, `enable_ai`, `enable_audio` no tienen consumidores reales |
| Stats admin | `src/pages/admin/AdminStatsPage.tsx` | Reales | `get_admin_stats`, `isPublishedNews` | Error mostrado como ceros; `total_logins` no real; locked agrupa suspended; sin recarga |
| Auditoría | `src/pages/admin/AdminAuditPage.tsx` | Reales | RPCs de auditoría, `dateUtils` | Excel genera XML; PDF genera TXT; exporta solo página; search no controlado; no lee `admin_audit_log` |
| Seguridad | `src/pages/admin/AdminSecurityPage.tsx` | Reales | `getAuditLogs(100)` | Totales calculados sobre 100 filas; sin filtros/paginación; no ve `admin_audit_log` |
| Archivos admin | `src/pages/admin/AdminFilesPage.tsx` | Reales | `uploaded_files`, Storage, `logAdminAction` | Sin validación real de MIME/tamaño; sin paginación/búsqueda; path acoplado a URL; huérfanos si falla BD |
| Permutas admin | `src/pages/admin/AdminPermutasPage.tsx` | Reales | `permutantes`, `profiles`, `logAdminAction` | Filtros origen/destino locales con totales del servidor; regla “una activa” no se aplica en alta admin |
| Directorio | `src/pages/DirectorioPage.tsx` | Reales | `comisarias_nacional` | Error indistinto de vacío; sin reintento; dedupe agresivo en cliente |
| Permutantes | `src/pages/PermutantesPage.tsx` | Reales | RPCs de permutas, WhatsApp | Error agregado sin reintento; prefijo `51` fijo; sin paginación |
| Ayuda | `src/pages/AyudaPage.tsx` | Estático | WhatsApp hardcodeado | Contenido mínimo; número en código; sin FAQ/canales alternativos |
| Papeletas ATU | `src/pages/PapeletasAtuPage.tsx` | Externo | iframe SAT con `mysession` hardcodeado | URL frágil; posible bloqueo de embedding; sin estados carga/error |

## 5. Mapa de dependencias

```text
AuthProvider / accessPolicy / guards
├── Dashboard → useDashboardStats → RPCs de stats
├── Examen → preguntas + sesiones/resultados/respuestas
├── Audio → preguntas + speechFallback + system_config.enable_audio
├── Módulos admin → modules → get_user_modules → rutas/menú/dashboard
├── Usuarios admin → profiles → RPCs admin (dependen de FASE0/FASE1)
├── Noticias admin → /api/news/* → Supabase + Google Drive
├── Auditoría → activity_logs + admin_audit_log (fuentes divididas)
└── Temarios → noticias + noticias_guardadas

Contenido público / app
├── Directorio → comisarias_nacional
├── Permutantes → permutantes + profiles
├── Archivos admin → uploaded_files + Storage
├── Ayuda → enlace externo
└── Papeletas ATU → iframe SATexterno
```

## 6. Orden de trabajo propuesto

1. Dashboard principal.
2. Exámenes: corregir fallos de UI/flujo; marcar como pendiente la corrección server-side.
3. Audio y botón de audio del examen.
4. Temarios y noticias pública.
5. Administración en orden de riesgo: usuarios, preguntas, noticias, módulos, configuración.
6. Archivos, permutas, directorio, ayuda y ATU.
7. Stats, auditoría y seguridad.
8. Manejo global de estados y pruebas por rol.
