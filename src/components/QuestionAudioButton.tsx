import { useEffect, useRef, useState } from 'react'
import { Button } from '@blinkdotnew/ui'
import { Pause, Volume2 } from 'lucide-react'
import type { Question } from '../lib/supabase'
import { buildQuestionSpeechText } from '../lib/audioSpeech'
import { createUtterance, getSpeechSynth, type AnyUtterance } from '../lib/speechFallback'

interface QuestionAudioButtonProps {
  question: Question
}

export function QuestionAudioButton({ question }: QuestionAudioButtonProps) {
  const synth = getSpeechSynth()
  const [isPlaying, setIsPlaying] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const utteranceRef = useRef<AnyUtterance | null>(null)

  useEffect(() => {
    return () => {
      if (synth) synth.cancel()
    }
  }, [synth])

  const handleToggle = () => {
    if (!synth) return

    if (isPaused) {
      synth.resume()
      setIsPlaying(true)
      setIsPaused(false)
      return
    }

    if (isPlaying) {
      synth.pause()
      setIsPaused(true)
      return
    }

    synth.cancel()
    const utterance = createUtterance(buildQuestionSpeechText(question, false))
    utterance.lang = 'es-ES'
    utterance.rate = 0.9
    utterance.pitch = 1
    utterance.volume = 1
    utterance.onstart = () => {
      setIsPlaying(true)
      setIsPaused(false)
    }
    utterance.onend = () => {
      setIsPlaying(false)
      setIsPaused(false)
    }
    utterance.onerror = (event?: unknown) => {
      console.warn('[QuestionAudioButton] No se pudo reproducir el audio:', event)
      setIsPlaying(false)
      setIsPaused(false)
    }
    utteranceRef.current = utterance
    synth.speak(utterance)
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      title={isPlaying && !isPaused ? 'Pausar audio' : 'Reproducir audio'}
      onClick={handleToggle}
    >
      {isPlaying && !isPaused ? (
        <Pause size={20} className="text-primary" />
      ) : (
        <Volume2 size={20} className="text-primary" />
      )}
    </Button>
  )
}
