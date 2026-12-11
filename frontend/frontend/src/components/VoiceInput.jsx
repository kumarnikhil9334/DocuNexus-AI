import { useEffect, useRef, useState } from 'react'
import { Mic, Square, LoaderCircle, ChevronDown } from 'lucide-react'
import './VoiceInput.css'

export default function VoiceInput({ onTranscript, disabled = false }) {
  const recognitionRef = useRef(null)

  const [phase, setPhase] = useState('idle')
  const [language, setLanguage] = useState('en-IN')
  const [error, setError] = useState('')

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition

  const listening = phase === 'listening'
  const active = phase !== 'idle'

  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current

      if (recognition) {
        recognition.onstart = null
        recognition.onresult = null
        recognition.onerror = null
        recognition.onend = null
        recognition.abort()
        recognitionRef.current = null
      }
    }
  }, [])

  const startListening = () => {
    if (!SpeechRecognition || disabled || recognitionRef.current) {
      return
    }

    setError('')
    setPhase('starting')

    const recognition = new SpeechRecognition()

    recognition.lang = language
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onstart = () => {
      setPhase('listening')
    }

    recognition.onresult = event => {
      const transcript = Array.from(
        event.results,
        result => result[0].transcript
      ).join(' ').trim()

      if (transcript) {
        onTranscript(transcript)
      }
    }

    recognition.onerror = event => {
      const messages = {
        'not-allowed': 'Please allow microphone access.',
        'no-speech': 'No speech detected. Please try again.',
        'audio-capture': 'Microphone not found.',
        'network': 'Voice recognition connection failed.'
      }

      setError(
        messages[event.error] || 'Voice recognition failed.'
      )

      setPhase('idle')
    }

    recognition.onend = () => {
      setPhase('idle')
      recognitionRef.current = null
    }

    recognitionRef.current = recognition

    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setPhase('idle')
      setError('Unable to start microphone.')
    }
  }

  const stopListening = () => {
    if (recognitionRef.current) {
      setPhase('stopping')
      recognitionRef.current.stop()
    }
  }

  return (
    <div className="dn-voice">
      <div className="dn-voice-controls">

        <div className="dn-voice-language">
          <select
            value={language}
            onChange={event => setLanguage(event.target.value)}
            disabled={disabled || active || !SpeechRecognition}
            aria-label="Voice input language"
          >
            <option value="en-IN">English</option>
            <option value="hi-IN">Hindi</option>
          </select>

          <ChevronDown size={13} />
        </div>

        <button
          type="button"
          className="dn-voice-mic"
          data-phase={phase}
          onClick={listening ? stopListening : startListening}
          disabled={
            !SpeechRecognition ||
            (disabled && !listening) ||
            phase === 'starting' ||
            phase === 'stopping'
          }
          title={listening ? 'Stop listening' : 'Speak your question'}
          aria-label={listening ? 'Stop listening' : 'Start voice input'}
          aria-pressed={listening}
        >
          {listening ? (
            <Square size={18} fill="currentColor" />
          ) : active ? (
            <LoaderCircle
              size={22}
              className="dn-voice-spinner"
            />
          ) : (
            <Mic size={23} strokeWidth={2} />
          )}
        </button>

        <span className="dn-voice-label" role="status">
          {listening
            ? 'Listening to you...'
            : phase === 'starting'
              ? 'Starting microphone...'
              : phase === 'stopping'
                ? 'Finishing...'
                : 'Voice input'}
        </span>

        {listening && (
          <span className="dn-voice-wave" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => (
              <span key={index} />
            ))}
          </span>
        )}

      </div>

      {!SpeechRecognition && (
        <span className="dn-voice-notice" role="status">
          Voice input is not supported in this browser.
        </span>
      )}

      {error && (
        <span className="dn-voice-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}