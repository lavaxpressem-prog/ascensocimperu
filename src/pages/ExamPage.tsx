import { useState, useEffect, useRef, useCallback } from 'react'
import { useSearch } from '@tanstack/react-router'
import {
  Page,
  PageHeader, 
  PageTitle,
  PageDescription,
  PageActions, 
  PageBody, 
  Button, 
  Card, 
  CardContent,
  Badge,
  toast
} from '@blinkdotnew/ui'
import { 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Play, 
  Pause, 
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  ArrowLeft,
  Loader2
} from 'lucide-react'
import { getRandomQuestionsBatch, shuffleArray, recordStudySession, updateStudySession, recordExamResult, recordQuestionResponses, type Question } from '../lib/supabase'
import { formatExamTime as formatTime } from '../lib/dateUtils'
import { calculateExamResult, elapsedSeconds } from '../lib/exam'
import { filterQuestionsForReview, mergeWrongQuestionIds, readWrongQuestionIds, saveWrongQuestionIds } from '../lib/examSession'
import { QuestionAudioButton } from '../components/QuestionAudioButton'

type ResultsView = 'summary' | 'correct' | 'incorrect'

const EXAM_QUESTION_COUNT = 100
const EXAM_DURATION_SECONDS = 3600

export function ExamPage() {
  const search = useSearch({ strict: false }) as { mode?: string }
  const isWrongReview = search.mode === 'wrong'
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([])
  const [examQuestions, setExamQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reviewNotice, setReviewNotice] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isExamStarted, setIsExamStarted] = useState(false)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
  const [timeLeft, setTimeLeft] = useState(EXAM_DURATION_SECONDS)
  const [isPaused, setIsPaused] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [studySessionId, setStudySessionId] = useState<string | null>(null)
  const [sessionStartedAt, setSessionStartedAt] = useState<Date | null>(null)
  const [wrongQuestions, setWrongQuestions] = useState<Question[]>([])
  const [correctQuestions, setCorrectQuestions] = useState<Question[]>([])
  const [resultsView, setResultsView] = useState<ResultsView>('summary')
  const [starting, setStarting] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const mountedRef = useRef(true)
  const startingRef = useRef(false)
  const finishingRef = useRef(false)
  const finishHandlerRef = useRef<() => void>(() => {})

  const loadQuestions = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setReviewNotice(null)

    try {
      const qs = await getRandomQuestionsBatch(EXAM_QUESTION_COUNT)
      if (!mountedRef.current) return

      if (qs.length === 0) {
        setLoadError('No se pudieron cargar las preguntas. Verifica tu conexión e intenta de nuevo.')
        setLoading(false)
        return
      }

      if (isWrongReview) {
        const reviewQuestions = filterQuestionsForReview(qs, readWrongQuestionIds())
        if (reviewQuestions.length > 0) {
          setAvailableQuestions(reviewQuestions)
          setReviewNotice(`Repaso de ${reviewQuestions.length} pregunta(s) fallada(s) guardada(s).`)
        } else {
          setAvailableQuestions(qs)
          setReviewNotice('Aún no hay preguntas falladas guardadas. Se cargó el banco completo.')
        }
      } else {
        setAvailableQuestions(qs)
      }

      setLoading(false)
    } catch (err) {
      if (!mountedRef.current) return
      console.error('[ExamPage] Error loading questions:', err)
      setLoadError('Error al cargar las preguntas. Intenta de nuevo.')
      setLoading(false)
    }
  }, [isWrongReview])

  useEffect(() => {
    mountedRef.current = true
    void loadQuestions()
    return () => { mountedRef.current = false }
  }, [loadQuestions])

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined
    if (isExamStarted && !isPaused && timeLeft > 0 && !isFinished) {
      timer = setInterval(() => {
        setTimeLeft(prev => prev - 1)
      }, 1000)
    } else if (timeLeft === 0 && isExamStarted && !isFinished) {
      finishHandlerRef.current()
    }
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [isExamStarted, isPaused, timeLeft, isFinished])

  const handleStart = async () => {
    if (startingRef.current) return
    if (availableQuestions.length === 0) {
      toast.error('No hay preguntas disponibles')
      return
    }

    startingRef.current = true
    setStarting(true)
    try {
      const now = new Date()
      const sessionId = await recordStudySession({
        activity_type: isWrongReview ? 'practica' : 'simulador',
        started_at: now.toISOString(),
      })

      setIsExamStarted(true)
      setCurrentQuestionIndex(0)
      setSelectedOptions({})
      setTimeLeft(EXAM_DURATION_SECONDS)
      setIsFinished(false)
      setIsPaused(false)
      setSaveError(null)
      finishingRef.current = false
      setStudySessionId(sessionId)
      setSessionStartedAt(now)
      setWrongQuestions([])
      setCorrectQuestions([])
      setResultsView('summary')
      setExamQuestions(shuffleArray(availableQuestions))

      toast.success(isWrongReview ? 'Repaso iniciado' : 'Simulacro iniciado')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo iniciar el simulacro')
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }

  const handleOptionSelect = (questionId: string, optionId: string) => {
    if (isFinished) return
    setSelectedOptions(prev => ({ ...prev, [questionId]: optionId }))
  }

  const handleNext = () => {
    if (currentQuestionIndex < examQuestions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1)
    }
  }

  const handlePrev = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1)
    }
  }

  const handleFinish = async () => {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishing(true)
    setIsFinished(true)

    const wrong: Question[] = []
    const correctQs: Question[] = []
    examQuestions.forEach(q => {
      if (selectedOptions[q.id] !== q.correctOption) {
        wrong.push(q)
      } else {
        correctQs.push(q)
      }
    })
    setWrongQuestions(wrong)
    setCorrectQuestions(correctQs)

    const failedIds = wrong.map(q => q.id).filter(id => Number.isFinite(id))
    if (failedIds.length > 0) {
      saveWrongQuestionIds(mergeWrongQuestionIds(readWrongQuestionIds(), failedIds))
    }

    const { correct, total, percentage } = calculateExamResult(examQuestions, selectedOptions)
    const failedSaves: string[] = []

    try {
      await recordExamResult({
        exam_type: isWrongReview ? 'practica' : 'simulador',
        total_questions: total,
        correct_answers: correct,
        score_percentage: percentage,
        time_spent_seconds: elapsedSeconds(sessionStartedAt),
      })
    } catch (err) {
      console.error('[ExamPage] Error saving exam result:', err)
      failedSaves.push('resultado')
    }

    const responses = examQuestions
      .filter(q => selectedOptions[q.id])
      .map(q => ({
        question_identifier: String(q.id),
        selected_option: selectedOptions[q.id],
        is_correct: selectedOptions[q.id] === q.correctOption,
      }))

    try {
      await recordQuestionResponses(responses)
    } catch (err) {
      console.error('[ExamPage] Error saving responses:', err)
      failedSaves.push('respuestas')
    }

    if (studySessionId && sessionStartedAt) {
      const durationSeconds = elapsedSeconds(sessionStartedAt)
      try {
        await updateStudySession(studySessionId, {
          ended_at: new Date().toISOString(),
          duration_seconds: durationSeconds,
          questions_attempted: total,
          questions_correct: correct,
        })
      } catch (err) {
        console.error('[ExamPage] Error updating study session:', err)
        failedSaves.push('sesión')
      }
    }

    if (failedSaves.length > 0) {
      setSaveError(`No se pudo guardar: ${failedSaves.join(' y ')}.`)
      toast.error('El examen terminó, pero parte de la información no se guardó.')
    } else {
      toast.success('Examen finalizado')
    }
    setFinishing(false)
  }

  finishHandlerRef.current = () => {
    void handleFinish()
  }

  const calculateScore = () => calculateExamResult(examQuestions, selectedOptions)

  if (loading || availableQuestions.length === 0) {
    return (
      <Page>
        <PageHeader>
          <PageTitle className="font-serif">Banco de Preguntas</PageTitle>
          <PageDescription>Simulacro de examen real con tiempo limitado</PageDescription>
        </PageHeader>
        <PageBody className="flex flex-col items-center justify-center py-12">
          <Card className="max-w-md w-full text-center p-8 space-y-6">
            {loadError ? (
              <>
                <p className="text-destructive font-medium">{loadError}</p>
                <Button onClick={() => void loadQuestions()} variant="outline">
                  <RefreshCw size={16} className="mr-2" /> Reintentar
                </Button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                <p className="text-muted-foreground">
                  Cargando {EXAM_QUESTION_COUNT} preguntas aleatorias...
                </p>
              </div>
            )}
          </Card>
        </PageBody>
      </Page>
    )
  }

  if (!isExamStarted) {
    return (
      <Page>
        <PageHeader>
          <PageTitle className="font-serif">
            {isWrongReview ? 'Repaso de Preguntas Falladas' : 'Banco de Preguntas'}
          </PageTitle>
          <PageDescription>Simulacro de examen real con tiempo limitado</PageDescription>
        </PageHeader>
        <PageBody className="flex flex-col items-center justify-center py-12">
          <Card className="max-w-md w-full text-center p-8 space-y-6">
            <div className="h-20 w-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary">
              <Play size={40} className="ml-1" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-bold">
                {isWrongReview ? '¿Listo para repasar?' : '¿Listo para el simulacro?'}
              </h3>
              <p className="text-muted-foreground">
                Este simulacro consta de {EXAM_QUESTION_COUNT} preguntas seleccionadas
                aleatoriamente y tienes {formatTime(EXAM_DURATION_SECONDS)} para completarlo.
              </p>
              {reviewNotice ? (
                <p className="text-sm text-primary font-medium">{reviewNotice}</p>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="p-3 bg-secondary rounded-lg">
                <div className="text-muted-foreground">Preguntas</div>
                <div className="font-bold text-lg">{availableQuestions.length}</div>
              </div>
              <div className="p-3 bg-secondary rounded-lg">
                <div className="text-muted-foreground">Tiempo</div>
                <div className="font-bold text-lg">{formatTime(EXAM_DURATION_SECONDS)}</div>
              </div>
            </div>
            <Button
              size="lg"
              className="w-full"
              onClick={() => void handleStart()}
              disabled={starting}
              aria-busy={starting}
            >
              {starting ? (
                <>
                  <Loader2 size={18} className="mr-2 animate-spin" /> Iniciando...
                </>
              ) : isWrongReview ? (
                'Comenzar Repaso'
              ) : (
                'Comenzar Examen'
              )}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="w-full"
              onClick={() => void loadQuestions()}
              disabled={starting}
            >
              <RefreshCw size={14} className="mr-2" /> Obtener otras preguntas
            </Button>
          </Card>
        </PageBody>
      </Page>
    )
  }

  const currentQuestion = examQuestions[currentQuestionIndex]
  const stats = calculateScore()

  return (
    <Page>
      <PageHeader>
        <div className="flex flex-col gap-1">
          {isWrongReview && (
            <Badge variant="outline" className="w-fit border-orange-500 text-orange-600 dark:text-orange-400">
              <RotateCcw className="w-3 h-3 mr-1" />
              Modo Repaso
            </Badge>
          )}
          <Badge variant="outline" className="w-fit">{currentQuestion.topic}</Badge>
          <PageTitle className="text-xl">Pregunta {currentQuestionIndex + 1} de {examQuestions.length}</PageTitle>
        </div>
        <PageActions className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-4 py-2 bg-secondary rounded-lg font-mono font-bold">
            <Clock size={18} className={timeLeft < 300 ? 'text-destructive animate-pulse' : 'text-primary'} />
            {formatTime(timeLeft)}
          </div>
          <Button variant="outline" size="icon" onClick={() => setIsPaused(!isPaused)}>
            {isPaused ? <Play size={18} /> : <Pause size={18} />}
          </Button>
          {!isFinished && (
            <Button
              variant="default"
              onClick={() => void handleFinish()}
              disabled={finishing}
              aria-busy={finishing}
            >
              {finishing ? 'Finalizando...' : 'Finalizar'}
            </Button>
          )}
        </PageActions>
      </PageHeader>
      
      <PageBody className="max-w-3xl mx-auto space-y-8 py-8">
        {isFinished ? (
          <div className="space-y-6">
            {saveError ? (
              <Card className="border-destructive/30 bg-destructive/5 p-4">
                <p className="text-sm font-medium text-destructive">{saveError}</p>
              </Card>
            ) : null}
            {resultsView === 'summary' && (
              <>
                <Card className="text-center p-8 space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-2xl sm:text-3xl font-bold font-serif">Resultado del Examen</h3>
                    <p className="text-muted-foreground">Resumen de tu desempeño</p>
                  </div>
                  <div className="flex flex-col items-center gap-2 py-4">
                    <div className="text-5xl font-bold font-serif text-primary">{stats.correct}</div>
                    <div className="text-lg text-muted-foreground">de {stats.total} preguntas</div>
                    <div className="text-4xl font-bold text-primary">{stats.percentage}%</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => setResultsView('correct')}
                      className="p-6 bg-green-50 dark:bg-green-950/50 rounded-xl space-y-2 border-2 border-transparent hover:border-green-300 dark:hover:border-green-700 transition-all cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2 text-green-600">
                        <CheckCircle2 size={24} />
                        <span className="text-sm font-semibold uppercase">Correctas</span>
                      </div>
                      <div className="text-3xl font-bold text-green-700 dark:text-green-400">{stats.correct}</div>
                    </button>
                    <button
                      onClick={() => setResultsView('incorrect')}
                      className="p-6 bg-red-50 dark:bg-red-950/50 rounded-xl space-y-2 border-2 border-transparent hover:border-red-300 dark:hover:border-red-700 transition-all cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2 text-red-600">
                        <XCircle size={24} />
                        <span className="text-sm font-semibold uppercase">Incorrectas</span>
                      </div>
                      <div className="text-3xl font-bold text-red-700 dark:text-red-400">{stats.total - stats.correct}</div>
                    </button>
                  </div>
                </Card>

                <div className="flex gap-4">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setIsExamStarted(false)
                      setResultsView('summary')
                      void loadQuestions()
                    }}
                    disabled={starting}
                  >
                    Volver al Inicio
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => void handleStart()}
                    disabled={starting}
                    aria-busy={starting}
                  >
                    <RotateCcw size={18} className="mr-2" /> Reintentar
                  </Button>
                </div>
              </>
            )}

            {/* Questions detail view */}
            {(resultsView === 'correct' || resultsView === 'incorrect') && (
              <>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setResultsView('summary')}
                  >
                    <ArrowLeft size={18} />
                  </Button>
                  <div className="flex-1">
                    <h3 className="text-2xl font-bold font-serif">
                      {resultsView === 'correct' ? 'Preguntas Correctas' : 'Preguntas Incorrectas'}
                    </h3>
                    <p className="text-muted-foreground">
                      {resultsView === 'correct'
                        ? `${correctQuestions.length} pregunta(s) respondida(s) correctamente`
                        : `${wrongQuestions.length} pregunta(s) respondida(s) incorrectamente`}
                    </p>
                  </div>
                </div>

                {(resultsView === 'correct' ? correctQuestions : wrongQuestions).length === 0 ? (
                  <Card className="p-8 text-center">
                    <div className="space-y-3">
                      {resultsView === 'correct' ? (
                        <CheckCircle2 size={48} className="mx-auto text-green-500" />
                      ) : (
                        <XCircle size={48} className="mx-auto text-red-500" />
                      )}
                      <p className="text-lg text-muted-foreground">
                        {resultsView === 'correct'
                          ? 'No respondiste ninguna pregunta correctamente.'
                          : '¡Excelente! No tuviste preguntas incorrectas.'}
                      </p>
                    </div>
                  </Card>
                ) : (
                  <div className="space-y-6">
                    {(resultsView === 'correct' ? correctQuestions : wrongQuestions).map((q) => {
                      const userOption = selectedOptions[q.id]
                      const isCorrect = userOption === q.correctOption
                      const qIndex = examQuestions.findIndex(eq => eq.id === q.id)

                      return (
                        <Card
                          key={q.id}
                          className={
                            isCorrect
                              ? 'border-green-200 dark:border-green-800'
                              : 'border-red-200 dark:border-red-800'
                          }
                        >
                          <CardContent className="pt-6 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <h4 className="font-semibold text-lg">
                                Pregunta {qIndex + 1}
                              </h4>
                              {isCorrect ? (
                                <Badge className="bg-green-600 flex-shrink-0">Correcta</Badge>
                              ) : (
                                <Badge variant="destructive" className="flex-shrink-0">Incorrecta</Badge>
                              )}
                            </div>

                            <p className="text-base leading-relaxed">{q.text}</p>

                            <div className="grid gap-2">
                              {q.options.map((opt) => {
                                const isUserSelected = userOption === opt.id
                                const isThisCorrect = q.correctOption === opt.id
                                let borderClass = 'border-transparent bg-secondary'
                                let letterBg = 'bg-card text-primary border border-border dark:bg-secondary dark:text-primary'

                                if (isThisCorrect) {
                                  borderClass = 'border-green-400 dark:border-green-600 bg-green-50 dark:bg-green-950/50'
                                  letterBg = 'bg-green-600 text-white'
                                } else if (isUserSelected && !isThisCorrect) {
                                  borderClass = 'border-red-400 dark:border-red-600 bg-red-50 dark:bg-red-950/50'
                                  letterBg = 'bg-red-600 text-white'
                                }

                                return (
                                  <div
                                    key={opt.id}
                                    className={`flex items-center gap-4 p-4 rounded-xl border-2 ${borderClass}`}
                                  >
                                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold ${letterBg}`}>
                                      {opt.id.toUpperCase()}
                                    </div>
                                    <span className="flex-1 font-medium">{opt.text}</span>
                                    {isThisCorrect && (
                                      <CheckCircle2 size={20} className="text-green-600 flex-shrink-0" />
                                    )}
                                    {isUserSelected && !isThisCorrect && (
                                      <XCircle size={20} className="text-red-600 flex-shrink-0" />
                                    )}
                                  </div>
                                )
                              })}
                            </div>

                            <div className="pt-2 border-t space-y-1 text-sm">
                              <p>
                                <span className="font-semibold text-green-700 dark:text-green-400">Respuesta correcta: </span>
                                <span className="font-medium">{q.correctOption.toUpperCase()}. {q.options.find(o => o.id === q.correctOption)?.text}</span>
                              </p>
                              <p>
                                <span className={`font-semibold ${isCorrect ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
                                  Tu respuesta:{' '}
                                </span>
                                <span className="font-medium">
                                  {userOption ? `${userOption.toUpperCase()}. ${q.options.find(o => o.id === userOption)?.text}` : 'Sin respuesta'}
                                </span>
                              </p>
                              {isCorrect ? (
                                <p className="font-semibold text-green-600 dark:text-green-400 flex items-center gap-1 pt-1">
                                  <CheckCircle2 size={14} /> Correcta
                                </p>
                              ) : (
                                <p className="font-semibold text-red-600 dark:text-red-400 flex items-center gap-1 pt-1">
                                  <XCircle size={14} /> Incorrecta
                                </p>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      )
                    })}
                  </div>
                )}

                <div className="flex gap-4 pt-2">
                  <Button variant="outline" className="flex-1" onClick={() => setResultsView('summary')}>
                    <ArrowLeft size={18} className="mr-2" /> Volver al Resultado
                  </Button>
                  {wrongQuestions.length > 0 && (
                    <Button className="flex-1" onClick={() => void handleStart()}>
                      <RotateCcw size={18} className="mr-2" /> Reintentar
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-6">
              <div className="text-xl font-medium leading-relaxed">
                {currentQuestion.text}
              </div>
              
              <div className="grid gap-3">
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedOptions[String(currentQuestion.id)] === option.id
                  return (
                    <button
                      key={option.id}
                      className={`
                        flex items-center gap-4 p-5 rounded-xl text-left transition-all border-2
                        ${isSelected 
                          ? 'border-primary bg-primary/5 shadow-sm' 
                          : 'border-transparent bg-secondary hover:border-primary/20 hover:bg-secondary/80'
                        }
                      `}
                      onClick={() => handleOptionSelect(String(currentQuestion.id), option.id)}
                    >
                      <div className={`
                        h-8 w-8 rounded-lg flex items-center justify-center font-bold
                        ${isSelected ? 'bg-primary text-white' : 'bg-card text-primary border border-border dark:bg-secondary dark:text-primary'}
                      `}>
                        {option.id.toUpperCase()}
                      </div>
                      <span className="flex-1 font-medium">{option.text}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-8 border-t">
              <Button 
                variant="outline" 
                onClick={handlePrev} 
                disabled={currentQuestionIndex === 0}
              >
                <ChevronLeft size={20} className="mr-2" /> Anterior
              </Button>
              
              <div className="flex items-center gap-2">
                <QuestionAudioButton question={currentQuestion} />
              </div>

              <Button 
                onClick={handleNext} 
                disabled={currentQuestionIndex === examQuestions.length - 1}
              >
                Siguiente <ChevronRight size={20} className="ml-2" />
              </Button>
            </div>
          </>
        )}
      </PageBody>
    </Page>
  )
}
