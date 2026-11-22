import { useState, useEffect, useCallback } from 'react'
import {
  supabase,
  getUserDashboardStats,
  getUserRankingByGrade,
  getTopPerformerOfWeek,
  getPublishedNoticias,
} from '../supabase'
import { useAuth } from '../AuthProvider'
import type { DashboardStats, Noticia, RankingEntry, TopPerformer } from '../supabase'

interface DashboardData {
  stats: DashboardStats | null
  ranking: RankingEntry[]
  topPerformer: TopPerformer | null
  news: Noticia[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const EMPTY_STATS: DashboardStats = {
  dias_estudiados: 0,
  horas_estudio: 0,
  ultimo_estudio: null,
  promedio_aprendizaje: 0,
  total_examenes: 0,
  preguntas_respondidas: 0,
  examenes_aprobados: 0,
  simuladores_realizados: 0,
  preguntas_correctas: 0,
}

export function useDashboardStats(): DashboardData {
  const { user } = useAuth()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [ranking, setRanking] = useState<RankingEntry[]>([])
  const [topPerformer, setTopPerformer] = useState<TopPerformer | null>(null)
  const [news, setNews] = useState<Noticia[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAll = useCallback(async () => {
    if (!user) {
      setStats(null)
      setRanking([])
      setTopPerformer(null)
      setNews([])
      setError(null)
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const [statsData, rankingData, topData, newsData] = await Promise.all([
        getUserDashboardStats(user.id),
        getUserRankingByGrade(),
        getTopPerformerOfWeek(),
        getPublishedNoticias(),
      ])

      setStats(statsData || EMPTY_STATS)
      setRanking(rankingData)
      setTopPerformer(topData)
      setNews(newsData.slice(0, 3))
    } catch (err) {
      setError('No se pudo cargar la información del panel.')
      console.error('Error fetching dashboard stats:', err)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void fetchAll()
  }, [fetchAll])

  useEffect(() => {
    if (!user) return

    const refresh = () => {
      void fetchAll()
    }

    const channel = supabase
      .channel('dashboard-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_study_sessions' },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_exam_results' }, refresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_question_responses' },
        refresh,
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user, fetchAll])

  return {
    stats,
    ranking,
    topPerformer,
    news,
    loading,
    error,
    refresh: fetchAll,
  }
}
