import { useEffect, useRef, useState } from 'react'
import { Volume2, Square, Loader2 } from 'lucide-react'

const API_URL = (
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8002'
).replace(/\/+$/, '')

const MAX_TEXT_LENGTH = 3000

let activePlayback = null

export default function ReadAloud({ text, token }) {

  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  const playbackRef = useRef(null)

  const busy = status !== 'idle'

  const handleSpeak = async () => {

    if (playbackRef.current) {
      playbackRef.current.stop()
      return
    }

    if (!text?.trim()) return

    if (!token) {
      setError('Please sign in again.')
      return
    }

    const cleanText = text
      .replace(/<br\s*\/?>/gi, '. ')
      .replace(/[*#`_|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    if (!cleanText) return

    const characters = Array.from(cleanText)

    const speechText = characters
      .slice(0, MAX_TEXT_LENGTH)
      .join('')

    const notice =
      characters.length > MAX_TEXT_LENGTH
        ? 'Read the first 3000 characters? This sends that text to ElevenLabs.'
        : 'Generate voice using ElevenLabs? This sends the answer text to ElevenLabs.'

    if (!window.confirm(notice)) return

    activePlayback?.stop()

    setError('')
    setStatus('loading')

    const controller = new AbortController()

    const job = {
      audio: null,
      url: null,

      stop(updateState = true) {

        controller.abort()

        if (job.audio) {
          job.audio.onended = null
          job.audio.onerror = null
          job.audio.pause()
          job.audio.removeAttribute('src')
          job.audio.load()
          job.audio = null
        }

        if (job.url) {
          URL.revokeObjectURL(job.url)
          job.url = null
        }

        if (activePlayback === job) {
          activePlayback = null
        }

        if (playbackRef.current === job) {
          playbackRef.current = null

          if (updateState) {
            setStatus('idle')
          }
        }
      }
    }

    playbackRef.current = job
    activePlayback = job

    try {

      const response = await fetch(
        `${API_URL}/voice/speak`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },

          body: JSON.stringify({
            text: speechText
          }),

          signal: controller.signal
        }
      )

      if (!response.ok) {

        if (response.status === 401) {
          throw new Error(
            'Session expired. Please sign in again.'
          )
        }

        throw new Error(
          `Voice generation failed (${response.status}).`
        )
      }

      const blob = await response.blob()

      if (playbackRef.current !== job) return

      if (!blob.size || !blob.type.startsWith('audio/')) {
        throw new Error('Invalid audio response.')
      }

      job.url = URL.createObjectURL(blob)

      job.audio = new Audio(job.url)

      job.audio.onended = () => {
        job.stop()
      }

      job.audio.onerror = () => {
        if (playbackRef.current === job) {
          job.stop()
          setError('Audio playback failed.')
        }
      }

      setStatus('speaking')

      await job.audio.play()

    } catch (err) {

      if (playbackRef.current !== job) return

      job.stop()

      if (err.name !== 'AbortError') {
        setError(
          err.message || 'Voice service unavailable.'
        )
      }
    }
  }

  useEffect(() => {

    setStatus('idle')
    setError('')

    return () => {
      playbackRef.current?.stop(false)
    }

  }, [text, token])

  return (
    <>
      <button
        type="button"
        className="read-aloud-button"
        onClick={handleSpeak}
        disabled={!text?.trim()}
        aria-pressed={busy}
        title={busy ? 'Stop audio' : 'Read aloud with ElevenLabs'}
      >

        {status === 'loading' ? (
          <Loader2 size={15} />
        ) : status === 'speaking' ? (
          <Square size={15} />
        ) : (
          <Volume2 size={15} />
        )}

        {status === 'loading'
          ? 'Generating voice...'
          : status === 'speaking'
            ? 'Stop audio'
            : 'Read aloud'}

      </button>

      {error && (
        <span role="alert" className="read-aloud-error">
          {error}
        </span>
      )}
    </>
  )
}