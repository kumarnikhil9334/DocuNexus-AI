
import { useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'

let activePlayback = null

export default function ReadAloud({ text }) {
  const [speaking, setSpeaking] = useState(false)
  const utteranceRef = useRef(null)

  const supported =
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window

  const stopSpeaking = () => {
    if (activePlayback === utteranceRef.current && activePlayback) {
      activePlayback = null
      window.speechSynthesis.cancel()
    }

    utteranceRef.current = null
    setSpeaking(false)
  }

  const handleSpeak = () => {
    if (!supported || !text?.trim()) return

    if (speaking) {
      stopSpeaking()
      return
    }

    window.speechSynthesis.cancel()

    const cleanText = text
      .replace(/<br\s*\/?>/gi, '. ')
      .replace(/[*#`_|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    if (!cleanText) return

    const utterance = new SpeechSynthesisUtterance(cleanText)

    utterance.lang = /[\u0900-\u097F]/.test(cleanText)
      ? 'hi-IN'
      : 'en-IN'

    utterance.rate = 1
    utterance.pitch = 1
    utterance.volume = 1

    utterance.onend = utterance.onerror = () => {
      if (activePlayback === utterance) {
        activePlayback = null
      }

      if (utteranceRef.current === utterance) {
        utteranceRef.current = null
        setSpeaking(false)
      }
    }

    utteranceRef.current = utterance
    activePlayback = utterance

    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  useEffect(() => {
    return () => {
      const utterance = utteranceRef.current

      if (utterance) {
        utterance.onend = null
        utterance.onerror = null

        if (activePlayback === utterance) {
          activePlayback = null
          window.speechSynthesis.cancel()
        }
      }
    }
  }, [])

  return (
    <button
      type="button"
      className="read-aloud-button"
      onClick={handleSpeak}
      disabled={!supported || !text?.trim()}
      aria-pressed={speaking}
      title={speaking ? 'Stop audio' : 'Read aloud'}
    >
      {speaking ? (
        <Square size={15} />
      ) : (
        <Volume2 size={15} />
      )}

      {speaking ? 'Stop audio' : 'Read aloud'}
    </button>
  )
}
