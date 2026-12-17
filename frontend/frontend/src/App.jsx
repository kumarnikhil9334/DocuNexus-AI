import ThemeToggle from './components/ThemeToggle'
import ReadAloud from './components/ReadAloud'
import VoiceInput from './components/VoiceInput'
import OCRScanner from './components/OCRScanner'
import AttachmentMenu from './components/AttachmentMenu'
import { useState, useEffect, useRef } from 'react'
import {
  FileText, Search, Sparkles, ArrowUp, ArrowUpRight,
  Database, Zap, Files, User, Copy, Check,
  PanelLeftClose, PanelLeftOpen, GitCompare,
  ScanSearch, BarChart3, AlertCircle, LoaderCircle,
  RefreshCw, X, LogOut, MessageSquare, History,
  Pencil, Trash2, MoreHorizontal,
  UploadCloud, ChevronDown, Square, Settings,
  Headphones, Mic, MicOff, PhoneOff,
  Plus, HelpCircle
} from 'lucide-react'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import Login from './components/Login'
import KnowledgeRepository from './components/KnowledgeRepository'
import socket from './services/socket'
import { startChatStream } from './services/chatStream'
import './App.css'

const API_URL =
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8002'

const MAX_PDF_SIZE_MB = Number(
  import.meta.env.VITE_MAX_PDF_MB || 10
)

const cleanFilename = (name = '') =>
  name.replace(/^[a-f0-9]{32}_/, '')

const suggestions = [
  {
    icon: FileText,
    title: 'Summarize',
    description: 'Understand documents quickly',
    prompt: 'Summarize this document'
  },
  {
    icon: ScanSearch,
    title: 'Discover Insights',
    description: 'Find meaningful information',
    prompt: 'What are the key highlights?'
  },
  {
    icon: GitCompare,
    title: 'Compare Documents',
    description: 'Explore differences and similarities',
    prompt: 'Compare all documents'
  },
  {
    icon: BarChart3,
    title: 'Deep Analysis',
    description: 'Explore technical details',
    prompt: 'What are the technical details?'
  }
]

// APPLICATION LOGO

function NexusLogo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48"
      fill="none" aria-hidden="true">
      <path d="M10 3H29L40 14V45H10V3Z"
        fill="#103F32" stroke="#F5AA23"
        strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M29 3V14H40L29 3Z" fill="#F5AA23" />
      <path d="M18 23L31 20L25 35L18 23Z"
        stroke="#F5AA23" strokeWidth="1.8" />
      <circle cx="18" cy="23" r="3.5" fill="#F5AA23" />
      <circle cx="31" cy="20" r="3.5" fill="#F5AA23" />
      <circle cx="25" cy="35" r="3.5" fill="#F5AA23" />
    </svg>
  )
}

// PREMIUM WORKSPACE STYLES

const premiumWorkspaceStyles = `
  .app-shell .dn-avatar {
    display:inline-block;
    position:relative;
    flex:0 0 auto;
    width:var(--dn-size,72px);
    height:var(--dn-size,72px);
    isolation:isolate;
    vertical-align:middle;
  }
  .app-shell .dn-avatar-head {
    position:absolute;
    z-index:2;
    left:16%;
    top:17%;
    width:68%;
    height:66%;
    background:linear-gradient(145deg,#26785d,#124536);
    border:1px solid #398c70;
    border-radius:34%;
    box-shadow:inset 0 1px 0 #ffffff30,0 3px 7px #122d2422;
  }
  .app-shell .dn-avatar-face {
    position:absolute;
    inset:22% 14% 20%;
    border-radius:33%;
    background:#edf5e6;
    display:flex;
    justify-content:center;
    align-items:center;
    gap:23%;
  }
  .app-shell .dn-avatar-eye {
    width:13%;
    height:37%;
    background:#174535;
    border-radius:10px;
    animation:dn-blink 5s infinite;
  }
  .app-shell .dn-avatar-mouth {
    position:absolute;
    width:22%;
    height:17%;
    left:39%;
    bottom:10%;
    border-bottom:2px solid #174535;
    border-radius:0 0 12px 12px;
  }
  .app-shell .dn-avatar-antenna {
    position:absolute;
    left:48%;
    width:4%;
    height:16%;
    top:5%;
    background:#c4a468;
    border-radius:10px;
  }
  .app-shell .dn-avatar-antenna::before {
    content:'';
    position:absolute;
    width:240%;
    aspect-ratio:1;
    left:-70%;
    top:-15%;
    background:#d9bd87;
    border-radius:50%;
  }
  .app-shell .dn-avatar-hand {
    position:absolute;
    z-index:1;
    top:39%;
    width:15%;
    height:32%;
    border-radius:40%;
    background:#2f7d60;
    border:1px solid #3f886e;
    transform-origin:50% 88%;
  }
  .app-shell .dn-avatar-hand.left {
    left:3%;
    transform:rotate(-43deg);
  }
  .app-shell .dn-avatar-hand.right {
    right:3%;
    transform:rotate(43deg);
  }
  .app-shell .dn-avatar-wave .left {
    animation:dn-wave-left 1.25s ease-in-out 2;
  }
  .app-shell .dn-avatar-wave .right {
    animation:dn-wave-right 1.25s ease-in-out 2;
  }
  .app-shell .dn-avatar-think .dn-avatar-head {
    animation:dn-think 1.8s ease-in-out infinite;
  }
  .app-shell .dn-avatar-think .right {
    z-index:3;
    top:52%;
    right:13%;
    transform:rotate(-35deg);
  }
  .app-shell .dn-avatar-write .right {
    z-index:3;
    top:48%;
    right:12%;
    animation:dn-write .45s ease-in-out infinite alternate;
  }
  .app-shell .dn-avatar-write .right::after {
    content:'';
    position:absolute;
    width:24%;
    height:88%;
    top:-32%;
    left:60%;
    background:#d5b575;
    border-radius:2px;
    transform:rotate(27deg);
  }
  .app-shell .dn-avatar-speaking .dn-avatar-mouth {
    border:0;
    background:#174535;
    border-radius:50%;
    animation:dn-talk .32s infinite alternate;
  }
  .app-shell .dn-avatar-read .dn-avatar-head {
    animation:dn-think 2.3s ease-in-out infinite;
  }
  .app-shell .dn-avatar-read .dn-avatar-paper {
    position:absolute;
    z-index:3;
    width:32%;
    height:26%;
    left:35%;
    bottom:5%;
    border:1px solid #c7aa70;
    border-radius:3px;
    background:#fffdf4;
    box-shadow:0 2px 3px #143e3320;
  }
  .app-shell .dn-avatar-static * {
    animation:none!important;
  }
  @keyframes dn-blink {
    0%,94%,100% {transform:scaleY(1)}
    97% {transform:scaleY(.18)}
  }
  @keyframes dn-wave-left {
    0%,100% {transform:rotate(-43deg)}
    45% {transform:rotate(-142deg)}
    70% {transform:rotate(-102deg)}
  }
  @keyframes dn-wave-right {
    0%,100% {transform:rotate(43deg)}
    45% {transform:rotate(142deg)}
    70% {transform:rotate(102deg)}
  }
  @keyframes dn-think {
    0%,100% {transform:rotate(0)}
    50% {transform:rotate(-9deg)}
  }
  @keyframes dn-write {
    from {transform:rotate(-18deg)}
    to {transform:rotate(20deg)}
  }
  @keyframes dn-talk {
    from {transform:scaleY(.4)}
    to {transform:scaleY(1.3)}
  }
  .app-shell .dn-welcome-hero {
    --dn-x:50%;
    --dn-y:35%;
    position:relative;
    isolation:isolate;
    padding:20px 12px 24px;
    background:transparent;
  }
  .app-shell .dn-welcome-hero::before {
    content:'';
    position:absolute;
    inset:0;
    z-index:-1;
    pointer-events:none;
    border-radius:24px;
    background:radial-gradient(
      ellipse at var(--dn-x) var(--dn-y),
      #91bca51c,
      transparent 66%
    );
  }
  .app-shell .dn-welcome-hero.dn-no-motion::before {
    background:none;
  }
  .app-shell .dn-welcome-hero h1 {
    font-size:clamp(27px,3.2vw,43px);
    line-height:1.14;
    letter-spacing:-1.4px;
    color:#193c30;
    margin:12px 0;
  }
  .app-shell .dn-welcome-hero h1 span {
    display:block;
    color:#227257;
  }
  .app-shell .dn-welcome-hero p {color:#52685d}
  [data-theme='dark'] .app-shell .dn-welcome-hero h1 {color:#edf4ef}
  [data-theme='dark'] .app-shell .dn-welcome-hero h1 span {color:#8fcdae}
  [data-theme='dark'] .app-shell .dn-welcome-hero p {color:#bdcdc3}
  .app-shell .dn-guide {
    margin:10px 0 20px;
    border:1px solid #a8bdb477;
    border-radius:14px;
    padding:18px;
    text-align:left;
    width:100%;
  }
  .app-shell .dn-guide-header {
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:12px;
    margin-bottom:12px;
  }
  .app-shell .dn-guide-dismiss {
    background:none;
    border:0;
    color:inherit;
    padding:6px;
    cursor:pointer;
  }
  .app-shell .dn-guide-row {
    display:flex;
    align-items:center;
    gap:10px;
    padding:9px 0;
    text-align:left;
  }
  .app-shell .dn-guide-row strong {
    display:block;
    margin-bottom:3px;
    font-size:13px;
  }
  .app-shell .dn-guide-row small {
    font-size:12px;
    opacity:.82;
    line-height:1.5;
  }
  .app-shell .dn-guide-icon {
    color:#247256;
    background:#deece3;
    border-radius:8px;
    padding:8px;
    display:grid;
    place-items:center;
    flex:none;
  }
  .app-shell .dn-guide-action {
    display:inline-flex;
    align-items:center;
    gap:8px;
    margin-top:12px;
    border:0;
    background:#145641;
    color:#fff;
    border-radius:8px;
    padding:10px 15px;
    font:inherit;
    cursor:pointer;
  }
  .app-shell .dn-guide-action:disabled {
    opacity:.6;
    cursor:not-allowed;
  }
  .app-shell .dn-new-chat {
    width:100%;
    display:flex;
    align-items:center;
    justify-content:center;
    gap:9px;
    border:1px solid #c4a96e99;
    background:transparent;
    color:#eed69d;
    padding:11px 12px;
    margin-bottom:18px;
    border-radius:8px;
    font:inherit;
    font-weight:650;
    cursor:pointer;
  }
  .app-shell .dn-new-chat:hover:not(:disabled) {
    background:#ffffff12;
  }
  .app-shell .dn-new-chat:disabled {
    opacity:.5;
    cursor:not-allowed;
  }
  .app-shell .dn-pref-row {
    display:grid;gap:8px;margin:14px 0;font-size:13px;
  }
  .app-shell .dn-pref-check {
    display:flex;align-items:center;gap:9px;font-size:13px;margin-top:15px;
  }
  .app-shell .dn-pref-row select {
    width:100%;min-height:38px;
  }
  .app-shell .dn-thinking {
    display:flex;align-items:center;gap:9px;
  }
  .app-shell .dn-usage-grid {
    margin:12px 0;
  }
  @media(prefers-reduced-motion:reduce) {
    .app-shell .dn-avatar * {animation:none!important}
    .app-shell .dn-welcome-hero::before {background:none}
  }
`

// ANIMATED NEXUS ASSISTANT

function NexusAvatar({
  state = 'idle',
  size = 72,
  animated = true
}) {
  const phase = [
    'wave', 'think', 'write', 'read', 'speaking'
  ].includes(state) ? state : 'idle'

  return (
    <span
      className={`dn-avatar dn-avatar-${phase}${animated ? '' : ' dn-avatar-static'}`}
      style={{ '--dn-size': `${size}px` }}
      aria-hidden="true"
    >
      <span className="dn-avatar-antenna" />
      <span className="dn-avatar-hand left" />
      <span className="dn-avatar-hand right" />
      <span className="dn-avatar-head">
        <span className="dn-avatar-face">
          <span className="dn-avatar-eye" />
          <span className="dn-avatar-eye" />
          <span className="dn-avatar-mouth" />
        </span>
      </span>
      {phase === 'read' && <span className="dn-avatar-paper" />}
    </span>
  )
}

// FIRST-TIME USER GUIDE

function WelcomeGuide({ busy, onUpload, onDismiss }) {
  return (
    <section className="dn-guide" aria-label="Getting started">
      <div className="dn-guide-header">
        <strong>Get started with DocuNexus</strong>
        <button type="button"
          className="dn-guide-dismiss"
          aria-label="Dismiss getting started guide"
          onClick={onDismiss}>
          <X size={18} />
        </button>
      </div>

      <div className="dn-guide-row">
        <span className="dn-guide-icon"><FileText size={18} /></span>
        <div>
          <strong>Add your first PDF</strong>
          <small>Build your personal knowledge base.</small>
        </div>
      </div>

      <div className="dn-guide-row">
        <span className="dn-guide-icon"><ScanSearch size={18} /></span>
        <div>
          <strong>Scan a document</strong>
          <small>Use the scanner in the header to extract text from PDFs or images.</small>
        </div>
      </div>

      <div className="dn-guide-row">
        <span className="dn-guide-icon"><MessageSquare size={18} /></span>
        <div>
          <strong>Ask your first question</strong>
          <small>Get answers grounded in the documents you uploaded.</small>
        </div>
      </div>

      <button type="button"
        className="dn-guide-action"
        disabled={busy}
        onClick={onUpload}>
        <Plus size={17} /> Add a PDF
      </button>
    </section>
  )
}

// WELCOME SCREEN

function WelcomeScreen({
  user, busy, uploading, animated,
  showGuide, onSuggestion, onUpload, onDismissGuide
}) {
  const firstName = user?.name?.trim().split(/\s+/)[0] || 'there'

  const moveGlow = event => {
    if (!animated || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const element = event.currentTarget
    const bounds = element.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    element.style.setProperty('--dn-x', `${(event.clientX - bounds.left) / bounds.width * 100}%`)
    element.style.setProperty('--dn-y', `${(event.clientY - bounds.top) / bounds.height * 100}%`)
  }

  const resetGlow = event => {
    event.currentTarget.style.setProperty('--dn-x', '50%')
    event.currentTarget.style.setProperty('--dn-y', '35%')
  }

  return (
    <section className="welcome">
      <div
        className={`welcome-hero dn-welcome-hero${animated ? '' : ' dn-no-motion'}`}
        onPointerMove={moveGlow}
        onPointerLeave={resetGlow}
      >
        <NexusAvatar
          state={uploading ? 'read' : 'wave'}
          size={82}
          animated={animated}
        />
        <h1>
          {showGuide ? `Welcome, ${firstName}.` : `Hello, ${firstName}.`}
          <span>Your knowledge. Your answers.</span>
        </h1>
        <p>Ask questions, discover insights and explore your documents.</p>
      </div>

      {showGuide && (
        <WelcomeGuide
          busy={busy}
          onUpload={onUpload}
          onDismiss={onDismissGuide}
        />
      )}

      <div className="suggestions">
        {suggestions.map(item => {
          const Icon = item.icon
          return (
            <button type="button"
              className="suggestion-card"
              key={item.title}
              disabled={busy}
              onClick={() => onSuggestion(item)}>
              <div className="suggestion-icon">
                <Icon size={21} />
              </div>
              <strong>{item.title}</strong>
              <small>{item.description}</small>
              <span className="suggestion-arrow">
                <ArrowUpRight size={16} />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

// CHAT MESSAGE COMPONENT

function ChatMessage({
  message,
  token,
  copied,
  onCopy,
  streaming = false,
  animated = true
}) {
  const isAssistant = message.role === 'assistant'

  return (
    <article className={`message ${message.role}`}>
      <div className="avatar">
        {isAssistant
          ? <NexusAvatar
              state={streaming ? 'write' : 'idle'}
              size={34}
              animated={animated}
            />
          : <User size={19} />}
      </div>
      <div className="message-content">
        <div className="message-heading">
          <strong>{isAssistant ? 'DocuNexus AI' : 'You'}</strong>

          {streaming && (
            <span className="rag-badge">
              <LoaderCircle size={12} className="spin" />
              Generating
            </span>
          )}

          {isAssistant && message.cached && (
            <span className="cache-badge">
              <Zap size={12} /> Cache Hit
            </span>
          )}

          {isAssistant && !message.cached && message.responseType === 'rag' && (
            <span className="rag-badge">
              <Sparkles size={12} /> RAG Response
            </span>
          )}

          {message.contextUsed && (
            <span className="rag-badge">
              <History size={12} /> Context Used
            </span>
          )}
        </div>

        <div className="answer-text">
          {isAssistant ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content}
            </ReactMarkdown>
          ) : message.content}

          {streaming && (
            <span className="streaming-cursor" aria-hidden="true">
              ▍
            </span>
          )}
        </div>

        {message.sources?.length > 0 && (
          <details className="sources">
            <summary>
              <FileText size={16} />
              Retrieved sources ({message.sources.length})
              <ChevronDown size={15} />
            </summary>
            <div className="source-list">
              {message.sources.map((source, index) => (
                <div className="source-card" key={index}>
                  <div className="source-icon">
                    <FileText size={19} />
                  </div>
                  <div>
                    <strong>{cleanFilename(source.filename)}</strong>
                    <small>
                      Chunk {source.chunk_id}
                      {source.score != null &&
                        ` · Similarity: ${Number(source.score).toFixed(3)}`}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}

        {isAssistant && !streaming && (
          <div className="message-actions">
            <button type="button"
              className="copy-button"
              onClick={onCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy answer'}
            </button>
            <ReadAloud text={message.content} token={token} />
          </div>
        )}
      </div>
    </article>
  )
}

// LIVE VOICE CONVERSATION

function LiveVoiceMode({
  token, disabled, language, autoSpeak,
  animated = true, onAsk, onStop, onSessionChange
}) {
  const dialogRef = useRef(null)
  const sessionRef = useRef(null)

  const latest = useRef({
    token, language, autoSpeak,
    onAsk, onStop, onSessionChange
  })

  const [phase, setPhase] = useState('idle')
  const [muted, setMuted] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [answer, setAnswer] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    latest.current = {
      token, language, autoSpeak,
      onAsk, onStop, onSessionChange
    }
  }, [token, language, autoSpeak, onAsk, onStop, onSessionChange])

  const isCurrent = session => sessionRef.current === session

  const setSessionPhase = (session, value) => {
    if (!isCurrent(session)) return
    session.phase = value
    setPhase(value)
  }

  const releaseRecognition = session => {
    const recognition = session.recognition
    session.recognition = null

    if (recognition) {
      recognition.onresult = null
      recognition.onend = null
      recognition.onerror = null
      recognition.onstart = null
      try {
        recognition.abort()
      } catch {
        // Recognition has already ended.
      }
    }
  }

  const releaseAudio = session => {
    session.controller?.abort()
    session.controller = null

    if (session.audio) {
      session.audio.onended = null
      session.audio.onerror = null
      session.audio.pause()
      session.audio.removeAttribute('src')
      session.audio = null
    }

    if (session.url) {
      URL.revokeObjectURL(session.url)
      session.url = null
    }
  }

  const disposeSession = (requestStop = true) => {
    const session = sessionRef.current
    sessionRef.current = null

    if (!session) return

    clearTimeout(session.timer)
    releaseRecognition(session)
    releaseAudio(session)

    if (requestStop && session.phase === 'thinking') {
      void latest.current.onStop()
    }
  }

  useEffect(() => {
    return () => disposeSession()
  }, [])

  const endSession = () => {
    disposeSession()
    setPhase('idle')
    setMuted(false)
    setNotice('')
    latest.current.onSessionChange(false)

    if (dialogRef.current?.open) {
      dialogRef.current.close()
    }
  }

  const listenAgain = session => {
    if (!isCurrent(session)) return

    if (session.muted) {
      setSessionPhase(session, 'paused')
      return
    }

    if (session.turns >= 8) {
      setNotice('Demo session complete. End and start a new session to continue.')
      setSessionPhase(session, 'paused')
      return
    }

    setSessionPhase(session, 'ready')
    clearTimeout(session.timer)

    session.timer = setTimeout(
      () => startListening(session),
      400
    )
  }

  const speakAnswer = async (session, text) => {
    if (!isCurrent(session)) return

    if (!latest.current.autoSpeak) {
      listenAgain(session)
      return
    }

    const cleaned = Array.from(
      text
        .replace(/<br\s*\/?>/gi, '. ')
        .replace(/[*#`_|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    ).slice(0, 3000).join('')

    if (!cleaned) {
      listenAgain(session)
      return
    }

    const controller = new AbortController()
    session.controller = controller
    setSessionPhase(session, 'synthesizing')

    try {
      const response = await fetch(
        API_URL.replace(/\/+$/, '') + '/voice/speak',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${latest.current.token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ text: cleaned }),
          signal: controller.signal
        }
      )

      if (!response.ok) {
        throw new Error('Voice generation failed. Check your ElevenLabs credits or connection.')
      }

      const blob = await response.blob()

      if (
        !isCurrent(session) ||
        session.controller !== controller ||
        controller.signal.aborted
      ) return

      if (!blob.size || !blob.type.startsWith('audio/')) {
        throw new Error('The voice server did not return audio.')
      }

      session.url = URL.createObjectURL(blob)
      const audio = new Audio(session.url)
      session.audio = audio

      audio.onended = () => {
        if (!isCurrent(session) || session.audio !== audio) return
        releaseAudio(session)
        listenAgain(session)
      }

      audio.onerror = () => {
        if (!isCurrent(session) || session.audio !== audio) return
        releaseAudio(session)
        setNotice('Audio playback failed. Resume or close and use Read aloud.')
        setSessionPhase(session, 'paused')
      }

      setSessionPhase(session, 'speaking')
      await audio.play()

    } catch (error) {
      if (
        !isCurrent(session) ||
        session.controller !== controller ||
        controller.signal.aborted
      ) return

      releaseAudio(session)
      setNotice(error.message || 'Voice playback failed.')
      setSessionPhase(session, 'paused')
    }
  }

  const processQuestion = async (session, question) => {
    if (!isCurrent(session)) return

    setTranscript(question)
    setAnswer('')
    setNotice('')
    setSessionPhase(session, 'thinking')
    session.turns += 1
    session.skipAnswer = false

    try {
      const result = await latest.current.onAsk(question)

      if (!isCurrent(session)) return

      if (session.skipAnswer || !result) {
        if (!session.skipAnswer) {
          setNotice('No completed response. Close the voice window and check the chat.')
        }
        setSessionPhase(session, 'paused')
        return
      }

      setAnswer(result)
      await speakAnswer(session, result)

    } catch (error) {
      if (!isCurrent(session)) return

      setNotice(error.message || 'Unable to complete your question.')
      setSessionPhase(session, 'paused')
    }
  }

  function startListening(session) {
    if (!isCurrent(session)) return

    if (session.muted || session.turns >= 8) {
      setSessionPhase(session, 'paused')
      return
    }

    const Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition

    if (!Recognition) {
      setNotice('Voice recognition is unavailable in this browser.')
      setSessionPhase(session, 'paused')
      return
    }

    clearTimeout(session.timer)
    releaseRecognition(session)
    setTranscript('')
    setNotice('')

    let finalText = ''

    try {
      const recognition = new Recognition()
      session.recognition = recognition
      recognition.lang = latest.current.language
      recognition.continuous = false
      recognition.interimResults = false

      setSessionPhase(session, 'starting')

      recognition.onstart = () => {
        if (isCurrent(session) && session.recognition === recognition) {
          setSessionPhase(session, 'listening')
        }
      }

      recognition.onresult = event => {
        if (!isCurrent(session) || session.recognition !== recognition) return

        for (
          let index = event.resultIndex;
          index < event.results.length;
          index++
        ) {
          if (event.results[index].isFinal) {
            finalText += ' ' + event.results[index][0].transcript
          }
        }

        setTranscript(finalText.trim())
      }

      recognition.onerror = event => {
        if (!isCurrent(session) || session.recognition !== recognition) return

        releaseRecognition(session)

        setNotice(
          event.error === 'no-speech'
            ? 'No speech detected. Click Resume to try again.'
            : 'Microphone or speech recognition unavailable. Check permissions.'
        )

        setSessionPhase(session, 'paused')
      }

      recognition.onend = () => {
        if (!isCurrent(session) || session.recognition !== recognition) return

        session.recognition = null

        const question = finalText.trim().slice(0, 4000)

        if (session.muted || !question) {
          setSessionPhase(session, 'paused')

          if (!session.muted) {
            setNotice('No speech detected. Click Resume.')
          }

          return
        }

        void processQuestion(session, question)
      }

      recognition.start()

    } catch {
      releaseRecognition(session)
      setSessionPhase(session, 'paused')
      setNotice('Unable to start microphone. Click Resume to try again.')
    }
  }

  const openVoice = () => {
    if (disabled) return

    setTranscript('')
    setAnswer('')
    setNotice('')
    setPhase('idle')
    setMuted(false)

    dialogRef.current?.showModal()
    latest.current.onSessionChange(true)
  }

  const beginSession = () => {
    if (sessionRef.current) return

    if (!window.confirm(
      'Start voice conversation? Your microphone may use the browser speech service. Questions are sent to DocuNexus AI, and spoken answers may be sent to ElevenLabs. The demo allows up to 8 questions per session.'
    )) return

    const session = {
      phase: 'idle',
      muted: false,
      turns: 0,
      timer: null,
      recognition: null,
      audio: null,
      controller: null,
      url: null,
      skipAnswer: false
    }

    sessionRef.current = session
    startListening(session)
  }

  const toggleMute = () => {
    const session = sessionRef.current
    if (!session) return

    session.muted = !session.muted
    setMuted(session.muted)

    if (
      session.muted &&
      ['starting', 'listening', 'ready'].includes(session.phase)
    ) {
      clearTimeout(session.timer)
      releaseRecognition(session)
      setSessionPhase(session, 'paused')
    } else if (!session.muted && session.phase === 'paused') {
      startListening(session)
    }
  }

  const resume = () => {
    const session = sessionRef.current

    if (!session || session.phase !== 'paused') return

    if (session.turns >= 8) {
      setNotice('Demo session complete. End and start a new session.')
      return
    }

    session.muted = false
    setMuted(false)
    startListening(session)
  }

  const interrupt = () => {
    const session = sessionRef.current
    if (!session) return

    if (session.phase === 'thinking') {
      session.skipAnswer = true
      session.muted = true
      setMuted(true)
      setNotice('Stopping response...')
      void latest.current.onStop()
    } else if (['speaking', 'synthesizing'].includes(session.phase)) {
      releaseAudio(session)
      listenAgain(session)
    }
  }

  const labels = {
    idle: 'Ready to start',
    ready: 'Preparing next turn...',
    starting: 'Opening microphone...',
    listening: 'Listening to you...',
    thinking: 'Analyzing your documents...',
    synthesizing: 'Generating natural voice...',
    speaking: 'DocuNexus AI is speaking',
    paused: 'Microphone paused'
  }

  return (
    <>
      <button type="button"
        className="attachment-button"
        aria-label="Start live voice mode"
        title="Live Voice — upload documents and clear the draft before starting"
        disabled={disabled}
        onClick={openVoice}>
        <Headphones size={20} />
      </button>

      <dialog
        ref={dialogRef}
        className="ocr-scanner-dialog"
        aria-label="Live Voice Conversation"
        onClose={endSession}
        onCancel={event => {
          event.preventDefault()
          endSession()
        }}
      >
        <div className="ocr-scanner-header">
          <div className="ocr-header-info">
            <div className="ocr-header-icon">
              <Headphones size={24} />
            </div>
            <div>
              <h2>Live Voice</h2>
              <p>Document conversation · ElevenLabs voice</p>
            </div>
          </div>

          <button type="button"
            className="ocr-close-button"
            onClick={endSession}
            aria-label="End voice conversation">
            <X size={20} />
          </button>
        </div>

        <div className="ocr-scanner-body">
          <div className="ocr-camera-section"
            role="status"
            aria-live="polite">

            <div className="ocr-header-icon"
              style={{
                width: 100,
                height: 100,
                borderRadius: '50%'
              }}>
              <NexusAvatar
                state={
                  phase === 'speaking' ? 'speaking'
                    : phase === 'thinking' || phase === 'synthesizing'
                      ? 'think'
                      : phase === 'idle' ? 'wave' : 'idle'
                }
                size={90}
                animated={animated}
              />
            </div>

            <strong>{labels[phase]}</strong>

            <small>
              {language === 'hi-IN' ? 'Hindi' : 'English'}
              {' · Turn-based voice'}
            </small>
          </div>

          {transcript && (
            <div className="ocr-page-result">
              <strong>You</strong>
              <pre>{transcript}</pre>
            </div>
          )}

          {answer && (
            <div className="ocr-page-result">
              <strong>DocuNexus AI</strong>
              <pre>{answer}</pre>
            </div>
          )}

          {notice && (
            <div className="ocr-error" role="status">
              {notice}
            </div>
          )}

          {phase === 'idle' ? (
            <button type="button"
              className="ocr-scan-button"
              onClick={beginSession}>
              <Mic size={18} /> Start Conversation
            </button>
          ) : (
            <div className="ocr-camera-controls" style={{ marginTop: 18 }}>

              <button type="button"
                className="ocr-secondary-button"
                onClick={toggleMute}>
                {muted ? <Mic size={18} /> : <MicOff size={18} />}
                {muted ? 'Unmute' : 'Mute mic'}
              </button>

              {phase === 'paused' && (
                <button type="button"
                  className="ocr-secondary-button"
                  onClick={resume}>
                  Resume
                </button>
              )}

              {['thinking', 'synthesizing', 'speaking'].includes(phase) && (
                <button type="button"
                  className="ocr-secondary-button"
                  onClick={interrupt}>
                  <Square size={15} /> Interrupt
                </button>
              )}

              <button type="button"
                className="ocr-secondary-button"
                onClick={endSession}
                style={{ color: '#b74747' }}>
                <PhoneOff size={17} /> End
              </button>
            </div>
          )}

          <p style={{ fontSize: 11, opacity: 0.7, marginTop: 14 }}>
            The microphone listens between AI answers,
            not during playback. Long spoken answers
            are limited to 3,000 characters.
          </p>
        </div>
      </dialog>
    </>
  )
}
function Dashboard({
  token,
  user,
  onLogout,
  themePreference,
  onThemeChange
}) {
  const [files, setFiles] = useState([])
  const [documents, setDocuments] = useState([])
  const [selectedDocuments, setSelectedDocuments] = useState([])
  const [activeDocumentIds, setActiveDocumentIds] = useState([])
  const [mode, setMode] = useState('auto')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [stopping, setStopping] = useState(false)
  const [streamNotice, setStreamNotice] = useState('')
  const activeStreamRef = useRef(null)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(null)
  const [socketConnected, setSocketConnected] = useState(false)
  const [activePage, setActivePage] = useState('chat')
  const [profileOpen, setProfileOpen] = useState(false)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const settingsRef = useRef(null)
  const profileRef = useRef(null)

  const guideKey = `docunexus-guide-${user?.id || user?.email || 'default'}`

  const [guideDismissed, setGuideDismissed] = useState(() => {
    try {
      return localStorage.getItem(guideKey) === 'dismissed'
    } catch {
      return false
    }
  })

  const dismissGuide = () => {
    setGuideDismissed(true)
    try {
      localStorage.setItem(guideKey, 'dismissed')
    } catch {
      // State remains available for this session.
    }
  }

  const openSettings = sectionId => {
    setProfileOpen(false)
    const dialog = settingsRef.current

    if (!dialog) return
    if (!dialog.open) dialog.showModal()

    requestAnimationFrame(() => {
      dialog.querySelector(`#${sectionId}`)?.scrollIntoView({
        block: 'start'
      })
    })
  }

  const voicePreferenceKey =
    `docunexus-voice-${user?.id || 'default'}`

  const [voicePreferences, setVoicePreferences] = useState(() => {
    try {
      const value = JSON.parse(
        localStorage.getItem(voicePreferenceKey) || '{}'
      )

      return {
        language: value.language === 'hi-IN' ? 'hi-IN' : 'en-IN',
        autoSpeak: value.autoSpeak !== false,
        animations: value.animations !== false
      }
    } catch {
      return {
        language: 'en-IN',
        autoSpeak: true,
        animations: true
      }
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(
        voicePreferenceKey,
        JSON.stringify(voicePreferences)
      )
    } catch {
      // Preferences remain available for this session.
    }
  }, [voicePreferenceKey, voicePreferences])

  useEffect(() => {
    if (!profileOpen) return

    const closeOutside = event => {
      if (!profileRef.current?.contains(event.target)) {
        setProfileOpen(false)
      }
    }

    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        profileRef.current?.querySelector('button')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)

    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileOpen])

  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth > 768
  )

  const [documentSearch, setDocumentSearch] = useState('')
  const [contextOpen, setContextOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [copiedIndex, setCopiedIndex] = useState(null)
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [conversationTitle, setConversationTitle] = useState('')
  const [chatSearch, setChatSearch] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [conversationBusy, setConversationBusy] = useState(false)
  const [openMenu, setOpenMenu] = useState(null)

  const fileInputRef = useRef(null)
  const chatContainerRef = useRef(null)
  const questionRef = useRef(null)
  const searchRef = useRef(null)
  const historyRequestRef = useRef(0)

  const busy = uploading || loading || conversationBusy

  const showGuide =
    !guideDismissed &&
    connected === true &&
    historyLoaded &&
    !historyLoading &&
    !historyError &&
    documents.length === 0 &&
    conversations.length === 0

  useEffect(() => {
    if (guideDismissed || connected !== true || !historyLoaded) return

    if (documents.length > 0 || conversations.length > 0) {
      setGuideDismissed(true)
      try {
        localStorage.setItem(guideKey, 'dismissed')
      } catch {
        // Guide remains dismissed for this session.
      }
    }
  }, [
    guideDismissed,
    connected,
    historyLoaded,
    documents.length,
    conversations.length,
    guideKey
  ])

  // AUTHENTICATED API REQUESTS

  const authenticatedFetch = async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`
      }
    })

    if (response.status === 401) {
      onLogout()
      throw new Error('Session expired. Please sign in again.')
    }

    return response
  }

  const readResponse = async (response, fallback) => {
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(
        typeof data.detail === 'string' ? data.detail : fallback
      )
    }

    return data
  }

  // LOAD DOCUMENTS

  const loadDocuments = async () => {
    try {
      const response = await authenticatedFetch(
        `${API_URL}/documents/`
      )

      const data = await readResponse(
        response,
        'Unable to load documents.'
      )

      setDocuments(data.documents || [])
      setConnected(true)
    } catch (err) {
      setConnected(false)
      setError(err.message)
    }
  }

  // LOAD CONVERSATIONS

  const loadConversations = async () => {
    const requestId = ++historyRequestRef.current

    setHistoryLoading(true)
    setHistoryError('')

    try {
      const response = await authenticatedFetch(
        `${API_URL}/conversations/`
      )

      const data = await readResponse(
        response,
        'Unable to load chat history.'
      )

      if (requestId === historyRequestRef.current) {
        setConversations(data.conversations || [])
        setHistoryLoaded(true)
      }
    } catch (err) {
      if (requestId === historyRequestRef.current) {
        setHistoryError(err.message)
      }
    } finally {
      if (requestId === historyRequestRef.current) {
        setHistoryLoading(false)
      }
    }
  }

  useEffect(() => {
    loadDocuments()
    loadConversations()
  }, [token])

  // SOCKET.IO

  useEffect(() => {
    const handleConnect = () => {
      setSocketConnected(true)
      socket.emit('ping_server')
    }

    const handleDisconnect = () => {
      setSocketConnected(false)
    }

    const handleConnectionError = error => {
      setSocketConnected(false)
      console.error('Socket connection failed:', error.message)
    }

    const handlePong = data => {
      console.info('Socket.IO connection verified:', data.status)
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('connect_error', handleConnectionError)
    socket.on('pong_server', handlePong)

    socket.auth = { token }
    socket.connect()

    return () => {
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('connect_error', handleConnectionError)
      socket.off('pong_server', handlePong)
      socket.disconnect()
    }
  }, [token])

  // AUTO SCROLL

  useEffect(() => {
    const container = chatContainerRef.current

    if (activePage === 'chat' && container) {
          container.scrollTo({
          top: messages.length || loading || streamingText
  ||      streamNotice || error
          ? container.scrollHeight
          : 0,
        behavior:
          loading ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth'
      })
    }
  }, [
    messages,
    loading,
    streamingText,
    streamNotice,
    error,
    activePage
  ])

  useEffect(() => {
    const handleEscape = event => {
      if (event.key === 'Escape') {
        setOpenMenu(null)
        setContextOpen(false)
      }
    }

    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  // FILTERING AND DOCUMENT CONTEXT

  const filteredDocuments = documents.filter(doc =>
    cleanFilename(doc.filename)
      .toLowerCase()
      .includes(documentSearch.toLowerCase())
  )

  const filteredConversations = conversations.filter(chat =>
    (chat.title || 'Untitled conversation')
      .toLowerCase()
      .includes(chatSearch.toLowerCase())
  )

  const totalChunks = documents.reduce(
    (total, doc) => total + (Number(doc.total_chunks) || 0),
    0
  )

  const activeDocumentNames = documents
    .filter(doc => activeDocumentIds.includes(doc.document_id))
    .map(doc => cleanFilename(doc.filename))

  const modeLabel =
    mode === 'all'
      ? 'All documents'
      : mode === 'selected'
        ? `${selectedDocuments.length} selected`
        : activeDocumentIds.length
          ? `Auto · ${activeDocumentIds.length} active`
          : 'Auto context'

  const clearFiles = () => {
    setFiles([])

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const resetConversation = () => {
    setConversationId(null)
    setConversationTitle('')
    setActiveDocumentIds([])
    setSelectedDocuments([])
    setMessages([])
    setQuestion('')
    setError('')
    setStreamNotice('')
    setCopiedIndex(null)
    setMode('auto')
    setContextOpen(false)
    setOpenMenu(null)
    clearFiles()
  }

  const startNewChat = () => {
    if (busy) return

    if (
      (question.trim() || files.length) &&
      !window.confirm('Discard the current draft?')
    ) return

    resetConversation()
    setActivePage('chat')

    if (window.innerWidth <= 768) {
      setSidebarOpen(false)
    }
  }

  // OPEN SAVED CONVERSATION

  const openConversation = async id => {
    if (busy) return

    if (
      (question.trim() || files.length) &&
      !window.confirm('Discard the current draft?')
    ) return

    setConversationBusy(true)
    setHistoryError('')
    setOpenMenu(null)

    try {
      const response = await authenticatedFetch(
        `${API_URL}/conversations/${id}`
      )

      const data = await readResponse(
        response,
        'Unable to open conversation.'
      )

      const conversation = data.conversation
      const savedMessages = data.messages || []

      setConversationId(conversation.conversation_id)

      setConversationTitle(
        conversation.title || 'Untitled conversation'
      )

      setActiveDocumentIds(
        conversation.active_document_ids ||
        conversation.document_ids ||
        savedMessages.at(-1)?.document_ids ||
        []
      )

      setMessages(
        savedMessages.map(message => ({
          id: message.message_id,
          role: message.role,
          content: message.content,
          sources: message.sources || [],
          cached: Boolean(message.cached),
          responseType: message.response_type,
          documentIds: message.document_ids || [],
          contextUsed: Boolean(message.context_used)
        }))
      )

      setSelectedDocuments([])
      setMode('auto')
      setQuestion('')
      setError('')
      setStreamNotice('')
      setCopiedIndex(null)
      setContextOpen(false)
      clearFiles()
      setActivePage('chat')

      if (window.innerWidth <= 768) {
        setSidebarOpen(false)
      }
    } catch (err) {
      setHistoryError(err.message)
    } finally {
      setConversationBusy(false)
    }
  }

  // RENAME CONVERSATION

  const renameConversation = async chat => {
    if (busy) return

    setOpenMenu(null)

    const title = window.prompt(
      'Rename conversation',
      chat.title || ''
    )

    if (title === null) return

    const newTitle = title.trim()

    if (!newTitle || newTitle.length > 150) {
      setHistoryError(
        'Enter a name between 1 and 150 characters.'
      )
      return
    }

    setConversationBusy(true)
    setHistoryError('')

    try {
      const response = await authenticatedFetch(
        `${API_URL}/conversations/${chat.conversation_id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            title: newTitle
          })
        }
      )

      const data = await readResponse(
        response,
        'Unable to rename conversation.'
      )

      if (conversationId === chat.conversation_id) {
        setConversationTitle(data.title || newTitle)
      }

      await loadConversations()
    } catch (err) {
      setHistoryError(err.message)
    } finally {
      setConversationBusy(false)
    }
  }

  // DELETE CONVERSATION

  const deleteConversation = async chat => {
    if (busy) return

    setOpenMenu(null)

    if (!window.confirm(`Delete "${chat.title}" permanently?`)) {
      return
    }

    setConversationBusy(true)
    setHistoryError('')

    try {
      const response = await authenticatedFetch(
        `${API_URL}/conversations/${chat.conversation_id}`,
        { method: 'DELETE' }
      )

      await readResponse(response, 'Unable to delete conversation.')

      if (conversationId === chat.conversation_id) {
        resetConversation()
      }

      await loadConversations()
    } catch (err) {
      setHistoryError(err.message)
    } finally {
      setConversationBusy(false)
    }
  }

  // FILE SELECTION

  const selectFiles = incomingFiles => {
    if (busy) return

    const incoming = Array.from(incomingFiles)

    const validFiles = incoming.filter(file =>
      file.name.toLowerCase().endsWith('.pdf') &&
      file.size <= MAX_PDF_SIZE_MB * 1024 * 1024
    )

    setFiles(previous => {
      const uniqueFiles = new Map()

      for (const file of [...previous, ...validFiles]) {
        const key =
          `${file.name}-${file.size}-${file.lastModified}`

        uniqueFiles.set(key, file)
      }

      return Array.from(uniqueFiles.values())
    })

    setError(
      validFiles.length !== incoming.length
        ? `Only PDF files up to ${MAX_PDF_SIZE_MB} MB are supported.`
        : ''
    )

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const removeFile = index => {
    setFiles(previous =>
      previous.filter((_, i) => i !== index)
    )
  }

  // UPLOAD DOCUMENTS

  const uploadDocuments = async () => {
    if (!files.length || busy) return

    setUploading(true)
    setError('')

    const formData = new FormData()

    files.forEach(file => {
      formData.append('files', file)
    })

    try {
      const response = await authenticatedFetch(
        `${API_URL}/documents/upload`,
        {
          method: 'POST',
          body: formData
        }
      )

      const data = await readResponse(
        response,
        'Document upload failed.'
      )

      const successful = (data.results || []).filter(
        item => item.status === 'success'
      )

      const failed = (data.results || []).filter(
        item => item.status === 'failed'
      )

      await loadDocuments()

      if (successful.length) {
        setSelectedDocuments(
          successful.map(item => item.document_id)
        )
        setMode('selected')
      }

      clearFiles()

      if (failed.length) {
        setError(
          failed.map(item =>
            `${cleanFilename(item.filename)}: ${item.message}`
          ).join('\n')
        )
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  // DOCUMENT CONTEXT

  const changeMode = nextMode => {
    if (busy) return
    setMode(nextMode)
    setSelectedDocuments([])
  }

  const toggleDocument = id => {
    if (busy) return

    if (mode === 'all') {
      setSelectedDocuments(
        documents
          .map(doc => doc.document_id)
          .filter(docId => docId !== id)
      )
    } else {
      setSelectedDocuments(previous =>
        previous.includes(id)
          ? previous.filter(docId => docId !== id)
          : [...previous, id]
      )
    }

    setMode('selected')
  }

  // AI STREAMING CHAT

  const sendMessage = async (event, voiceQuestion) => {
    event?.preventDefault()

    const currentQuestion = (
      typeof voiceQuestion === 'string'
        ? voiceQuestion
        : question
    ).trim()

    if (!currentQuestion || busy || activeStreamRef.current) return

    if (!socket.connected) {
      setError(
        'Real-time connection unavailable. Please wait for Live Connected.'
      )
      return
    }

    if (files.length) {
      setError(
        'Upload the attached documents before sending your question.'
      )
      return
    }

    if (!documents.length) {
      setError('Please attach and upload a document first.')
      return
    }

    if (mode === 'selected' && !selectedDocuments.length) {
      setError('Select at least one document.')
      return
    }

    const payload = {
      question: currentQuestion
    }

    if (conversationId) {
      payload.conversation_id = conversationId
    }

    if (mode === 'selected') {
      payload.document_ids = selectedDocuments
    }

    if (mode === 'all') {
      payload.document_ids = documents.map(
        doc => doc.document_id
      )
    }

    setMessages(previous => [
      ...previous,
      {
        role: 'user',
        content: currentQuestion
      }
    ])

    setQuestion('')
    setLoading(true)
    setStreamingText('')
    setStopping(false)
    setStreamNotice('')
    setError('')
    setContextOpen(false)

    try {
      const stream = startChatStream({
        payload,
        onToken: content => {
          setStreamingText(previous => previous + content)

          setStreamNotice(previous =>
            previous.startsWith('Analyzing') ? '' : previous
          )
        },

        onStatus: message => {
          setStreamNotice(message || '')
        }
      })

      activeStreamRef.current = stream

      const { status, data } = await stream.promise

      activeStreamRef.current = null
      setStopping(false)

      if (status === 'cancelled') {
        setMessages(previous => previous.slice(0, -1))
        setQuestion(currentQuestion)
        setStreamNotice(
          'Generation stopped. Your question has been restored.'
        )
        return
      }

      setStreamingText('')
      setStreamNotice('')

      if (data.conversation_id) {
        setConversationId(data.conversation_id)

        if (!conversationId) {
          const title = currentQuestion.replace(/\s+/g, ' ')

          setConversationTitle(
            title.length > 60
              ? `${title.slice(0, 57)}...`
              : title
          )
        }
      }

      setActiveDocumentIds(data.document_ids || [])
      setMode('auto')
      setSelectedDocuments([])

      setMessages(previous => [
        ...previous.map((message, index) =>
          index === previous.length - 1
            ? { ...message, id: data.user_message_id }
            : message
        ),
        {
          id: data.assistant_message_id,
          role: 'assistant',
          content: data.answer || 'No answer returned.',
          sources: data.sources || [],
          cached: Boolean(data.cached),
          responseType: data.response_type,
          documentIds: data.document_ids || [],
          contextUsed: Boolean(data.context_used)
        }
      ])

      void loadConversations()

      return typeof data.answer === 'string'
        ? data.answer
        : null

    } catch (err) {
      setError(err.message)
      setStreamNotice('')
      setQuestion(currentQuestion)
      setMessages(previous => previous.slice(0, -1))

      if (
        err.message === 'Session expired. Please sign in again.'
      ) {
        onLogout()
      }
    } finally {
      activeStreamRef.current = null
      setStreamingText('')
      setStopping(false)
      setLoading(false)
    }
  }

  // STOP GENERATION

  const stopGeneration = async () => {
    const stream = activeStreamRef.current

    if (!stream || stopping) return

    setStopping(true)
    setStreamNotice('Stopping generation...')

    try {
      const response = await stream.stop()

      if (activeStreamRef.current !== stream) return

      if (!response?.accepted) {
        setStopping(false)
        setStreamNotice(
          response?.message ||
          'The response is already finalizing.'
        )
      }
    } catch (err) {
      if (activeStreamRef.current !== stream) return

      setStopping(false)
      setStreamNotice(
        err.message ||
        'Unable to confirm stop. Please try again.'
      )
    }
  }

  // COPY AI REPLY

  const copyAnswer = async (content, index) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedIndex(index)

      setTimeout(() => {
        setCopiedIndex(previous =>
          previous === index ? null : previous
        )
      }, 2000)

    } catch {
      setError('Unable to copy answer.')
    }
  }

  // KNOWLEDGE REPOSITORY

  const openKnowledgeRepository = () => {
    if (busy) return

    setActivePage('repository')
    setContextOpen(false)

    if (window.innerWidth <= 768) {
      setSidebarOpen(false)
    }
  }

  const openChat = () => {
    setActivePage('chat')
    loadDocuments()
  }

  const applySuggestion = item => {
    if (item.title === 'Compare Documents') {
      changeMode('all')
    }

    setQuestion(item.prompt)
    questionRef.current?.focus()
  }
    // MAIN USER INTERFACE

  return (
    <div className="app-shell">
      <style>{premiumWorkspaceStyles}</style>

      <div className={`workspace ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>

        {sidebarOpen && (
          <aside className="sidebar">

            {/* SIDEBAR BRAND */}

            <div className="sidebar-brand">
              <div className="brand">
                <NexusLogo size={43} />

                <div>
                  <h2>DocuNexus <span>AI</span></h2>
                  <p>Intelligence Studio</p>
                </div>
              </div>

              <button
                type="button"
                className="sidebar-toggle"
                aria-label="Collapse sidebar"
                onClick={() => setSidebarOpen(false)}
              >
                <PanelLeftClose size={19} />
              </button>
            </div>

            {/* WORKSPACE NAVIGATION */}

            <div className="sidebar-scroll">

              <button
                type="button"
                className="dn-new-chat"
                disabled={busy || voiceOpen}
                onClick={startNewChat}
              >
                <Plus size={18} />
                New Chat
              </button>

              <div className="section-label">
                WORKSPACE
              </div>

              <nav className="workspace-nav">

                <button
                  type="button"
                  className={`nav-item ${activePage === 'chat' ? 'active' : ''}`}
                  disabled={busy}
                  onClick={() => {
                    if (activePage !== 'chat') openChat()
                  }}
                  title="Open Intelligence Studio"
                >
                  <Sparkles size={19} />
                  <span>AI Studio</span>
                </button>

                <button
                  type="button"
                  className="nav-item"
                  onClick={() => searchRef.current?.focus()}
                >
                  <Search size={19} />
                  <span>Search Chats</span>
                </button>

                <button
                  type="button"
                  className={`nav-item ${activePage === 'repository' ? 'active' : ''}`}
                  disabled={busy}
                  onClick={openKnowledgeRepository}
                >
                  <Database size={19} />
                  <span>Knowledge Repository</span>
                </button>

              </nav>

              {/* CHAT HISTORY */}

              <section className="chat-history-section">

                <div className="history-heading">
                  <h3>RECENT CONVERSATIONS</h3>

                  <button
                    type="button"
                    className="refresh-button"
                    aria-label="Refresh conversations"
                    title="Refresh conversations"
                    disabled={busy || historyLoading}
                    onClick={loadConversations}
                  >
                    <RefreshCw
                      size={14}
                      className={historyLoading ? 'spin' : ''}
                    />
                  </button>
                </div>

                <div className="search-wrapper">
                  <Search size={15} />

                  <input
                    ref={searchRef}
                    className="document-search"
                    placeholder="Find a conversation"
                    aria-label="Search conversations"
                    value={chatSearch}
                    onChange={event =>
                      setChatSearch(event.target.value)
                    }
                  />
                </div>

                {historyError && (
                  <p className="history-error" role="alert">
                    {historyError}
                  </p>
                )}

                <div className="conversation-list">

                  {historyLoading && !conversations.length && (
                    <p className="history-empty">
                      Loading conversations...
                    </p>
                  )}

                  {!historyLoading && !filteredConversations.length && (
                    <p className="history-empty">
                      {chatSearch
                        ? 'No matching conversations.'
                        : 'Your conversations will appear here.'}
                    </p>
                  )}

                  {filteredConversations.map(chat => (
                    <div
                      key={chat.conversation_id}
                      className={`conversation-item ${
                        conversationId === chat.conversation_id
                          ? 'active-conversation'
                          : ''
                      }`}
                    >

                      <button
                        type="button"
                        className="conversation-open"
                        disabled={busy}
                        title={chat.title}
                        onClick={() =>
                          openConversation(chat.conversation_id)
                        }
                      >
                        <MessageSquare size={16} />

                        <span>
                          {chat.title || 'Untitled conversation'}
                        </span>
                      </button>

                      <div className="conversation-actions">

                        <button
                          type="button"
                          className="conversation-menu-button"
                          aria-label={`Actions for ${chat.title}`}
                          aria-expanded={
                            openMenu === chat.conversation_id
                          }
                          disabled={busy}
                          onClick={() =>
                            setOpenMenu(previous =>
                              previous === chat.conversation_id
                                ? null
                                : chat.conversation_id
                            )
                          }
                        >
                          <MoreHorizontal size={17} />
                        </button>

                        {openMenu === chat.conversation_id && (
                          <div className="conversation-menu">

                            <button
                              type="button"
                              onClick={() => renameConversation(chat)}
                            >
                              <Pencil size={14} />
                              Rename
                            </button>

                            <button
                              type="button"
                              className="delete-action"
                              onClick={() => deleteConversation(chat)}
                            >
                              <Trash2 size={14} />
                              Delete
                            </button>

                          </div>
                        )}

                      </div>
                    </div>
                  ))}

                </div>
              </section>
            </div>

            {/* SIDEBAR FOOTER */}

            <div className="sidebar-bottom">
              <div className="sidebar-footer">

                <span className="mini-logo">
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </span>

                <div className="profile-details">
                  <strong>{user?.name || 'User'}</strong>

                  <small title={user?.email}>
                    {user?.email || 'Personal workspace'}
                  </small>
                </div>

                <button
                  type="button"
                  className="logout-button"
                  title="Sign out"
                  aria-label="Sign out"
                  onClick={onLogout}
                >
                  <LogOut size={19} />
                </button>

              </div>
            </div>
          </aside>
        )}

        {/* MAIN CONTENT */}

        <div className="workspace-content">

          {/* TOP BAR */}

          <header className="topbar">

            <div className="topbar-left">

              {!sidebarOpen && (
                <button
                  type="button"
                  className="sidebar-toggle"
                  aria-label="Expand sidebar"
                  onClick={() => setSidebarOpen(true)}
                >
                  <PanelLeftOpen size={21} />
                </button>
              )}

              <div className="page-heading">
                <h2>
                  {activePage === 'repository'
                    ? 'Knowledge Repository'
                    : conversationTitle || 'Intelligence Studio'}
                </h2>

                <p>
                  {activePage === 'repository'
                    ? 'Manage and explore your documents'
                    : 'Your personal knowledge workspace'}
                </p>
              </div>

            </div>

            <div className="topbar-right">

              {/* OCR SCANNER */}

              <OCRScanner
                token={token}
                disabled={busy || voiceOpen}
              />

              {/* CONNECTION STATUS */}

              <div
                className="connection-status"
                title={
                  socketConnected
                    ? 'Real-time connection active'
                    : 'Real-time connection unavailable'
                }
              >
                <span
                  className={`status-dot ${
                    connected === false
                      ? 'offline'
                      : socketConnected && connected === true
                        ? 'online'
                        : 'pending'
                  }`}
                />

                <span>
                  {connected === false
                    ? 'Offline'
                    : socketConnected && connected === true
                      ? 'Live Connected'
                      : connected === true
                        ? 'API Connected'
                        : 'Connecting'}
                </span>
              </div>

              {/* KNOWLEDGE REPOSITORY SHORTCUT */}

              <button
                type="button"
                className="repository-shortcut"
                disabled={busy}
                onClick={openKnowledgeRepository}
                title="Open knowledge repository"
              >
                <Files size={17} />
                <span>{documents.length} PDFs</span>
              </button>

              <ThemeToggle
                  themePreference={themePreference}
                  onThemeChange={onThemeChange}
                   />

              {/* PROFILE MENU */}

              <div
                className="docunexus-profile-wrap"
                ref={profileRef}
              >

                <button
                  type="button"
                  className="profile-avatar docunexus-profile-trigger"
                  title="My account"
                  aria-label="My account"
                  aria-expanded={profileOpen}
                  aria-controls="docunexus-profile-panel"
                  onClick={() =>
                    setProfileOpen(previous => !previous)
                  }
                >
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </button>

                {profileOpen && (
                  <div
                    className="docunexus-profile-panel"
                    id="docunexus-profile-panel"
                  >

                    <div className="docunexus-profile-info">
                      <strong>{user?.name || 'User'}</strong>

                      <small>
                        {user?.email || 'Personal workspace'}
                      </small>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openSettings('dn-account-settings')
                      }
                    >
                      <User size={17} />
                      My Profile
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openSettings('dn-appearance-settings')
                      }
                    >
                      <Settings size={17} />
                      Appearance
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openSettings('dn-voice-settings')
                      }
                    >
                      <Headphones size={17} />
                      Voice &amp; Language
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openSettings('dn-usage-settings')
                      }
                    >
                      <Database size={17} />
                      Storage &amp; Usage
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openSettings('dn-help-settings')
                      }
                    >
                      <HelpCircle size={17} />
                      Help &amp; Getting Started
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false)
                        onLogout()
                      }}
                    >
                      <LogOut size={17} />
                      Sign out
                    </button>

                  </div>
                )}
              </div>

            </div>
          </header>

          {/* ADVANCED PROFILE SETTINGS */}

          <dialog
            ref={settingsRef}
            className="ocr-scanner-dialog"
            aria-label="Profile and preferences"
          >

            <div className="ocr-scanner-header">

              <div className="ocr-header-info">

                <div className="ocr-header-icon">
                  <User size={24} />
                </div>

                <div>
                  <h2>Profile &amp; Preferences</h2>
                  <p>Manage your personal workspace preferences</p>
                </div>

              </div>

              <button
                type="button"
                className="ocr-close-button"
                aria-label="Close profile"
                onClick={() => settingsRef.current?.close()}
              >
                <X size={21} />
              </button>

            </div>

            <div className="ocr-scanner-body">

              {/* ACCOUNT DETAILS */}

              <div
                className="ocr-page-result"
                id="dn-account-settings"
              >
                <h3 style={{ margin: '0 0 14px' }}>
                  My account
                </h3>

                <div className="ocr-header-info">

                  <div className="ocr-header-icon">
                    {(user?.name || 'U').charAt(0).toUpperCase()}
                  </div>

                  <div
                    style={{
                      minWidth: 0,
                      overflowWrap: 'anywhere'
                    }}
                  >
                    <strong>{user?.name || 'User'}</strong>

                    <p style={{ fontSize: 13, margin: '4px 0' }}>
                      {user?.email || 'Personal workspace'}
                    </p>
                  </div>

                </div>

                <small>
                  Account details are read-only until the
                  account update API is added.
                </small>
              </div>

              {/* STORAGE AND USAGE */}

              <div
                className="ocr-page-result"
                id="dn-usage-settings"
              >
                <h3 style={{ margin: '0 0 12px' }}>
                  Storage &amp; Usage
                </h3>

                <div className="ocr-stats dn-usage-grid">

                  <div>
                    <strong>{documents.length}</strong>
                    <small>Documents</small>
                  </div>

                  <div>
                    <strong>{totalChunks}</strong>
                    <small>Chunks</small>
                  </div>

                  <div>
                    <strong>{conversations.length}</strong>
                    <small>Chats</small>
                  </div>

                </div>

                <small>
                  Counts reflect the documents and conversations
                  loaded in your workspace.
                </small>
              </div>

              {/* VOICE PREFERENCES */}

              <div
                className="ocr-page-result"
                id="dn-voice-settings"
              >

                <h3 style={{ margin: '0 0 14px' }}>
                  Voice preferences
                </h3>

                <label style={{ display: 'grid', gap: 8 }}>

                  Live voice language

                  <select
                    value={voicePreferences.language}
                    className="ocr-secondary-button"
                    onChange={event =>
                      setVoicePreferences(previous => ({
                        ...previous,
                        language: event.target.value
                      }))
                    }
                  >

                    <option value="en-IN">English (India)</option>
                    <option value="hi-IN">Hindi (India)</option>

                  </select>

                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    marginTop: 16
                  }}
                >

                  <input
                    type="checkbox"
                    checked={voicePreferences.autoSpeak}
                    onChange={event =>
                      setVoicePreferences(previous => ({
                        ...previous,
                        autoSpeak: event.target.checked
                      }))
                    }
                  />

                  Automatically speak live answers

                </label>

                <p
                  style={{
                    fontSize: 12,
                    opacity: 0.75,
                    marginTop: 12
                  }}
                >
                  Browser speech recognition · ElevenLabs
                  voice output. Preferences are saved in this
                  browser.
                </p>

              </div>

              {/* APPEARANCE SETTINGS */}

              <div
                className="ocr-page-result"
                id="dn-appearance-settings"
              >
                <h3 style={{ margin: '0 0 12px' }}>
                  Appearance
                </h3>

                <label className="dn-pref-row">

                  Theme

                  <select
                    className="ocr-secondary-button"
                    value={themePreference}
                    onChange={event =>
                      onThemeChange(event.target.value)
                    }
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                  </select>

                </label>

                <label className="dn-pref-check">

                  <input
                    type="checkbox"
                    checked={voicePreferences.animations}
                    onChange={event =>
                      setVoicePreferences(previous => ({
                        ...previous,
                        animations: event.target.checked
                      }))
                    }
                  />

                  Enable Nexus animations and cursor effects

                </label>

                <p
                  style={{
                    fontSize: 12,
                    opacity: 0.8,
                    marginTop: 12
                  }}
                >
                  System reduced-motion preferences are respected.
                </p>

              </div>

              {/* HELP CENTER */}

              <div
                className="ocr-page-result"
                id="dn-help-settings"
              >
                <h3 style={{ margin: '0 0 12px' }}>
                  Help &amp; Getting Started
                </h3>

                <ol
                  style={{
                    paddingInlineStart: 20,
                    fontSize: 13,
                    lineHeight: 1.75
                  }}
                >
                  <li>
                    Attach a PDF and select Upload to index its
                    contents.
                  </li>
                  <li>
                    Choose Auto, All PDFs or select individual
                    documents.
                  </li>
                  <li>
                    Ask a question based on your selected documents.
                  </li>
                  <li>
                    Use the scanner in the header for scanned
                    pages or images.
                  </li>
                  <li>
                    Use the headphones button for live voice
                    conversations.
                  </li>
                </ol>
              </div>

              <button
                type="button"
                className="ocr-scan-button"
                onClick={() => settingsRef.current?.close()}
              >
                Done
              </button>

            </div>
          </dialog>

          {/* KNOWLEDGE REPOSITORY PAGE */}

          {activePage === 'repository' ? (

            <KnowledgeRepository
              token={token}
              onLogout={onLogout}
              onBack={openChat}
            />

          ) : (

            <main className="main-content">

              {/* CHAT AREA */}

              <div
                className="chat-container"
                ref={chatContainerRef}
              >

                {!messages.length && (
                  <WelcomeScreen
                    user={user}
                    busy={busy}
                    uploading={uploading}
                    animated={voicePreferences.animations}
                    showGuide={showGuide}
                    onUpload={() => fileInputRef.current?.click()}
                    onDismissGuide={dismissGuide}
                    onSuggestion={applySuggestion}
                  />
                )}

                {messages.map((message, index) => (
                  <ChatMessage
                    key={message.id || index}
                    message={message}
                    token={token}
                    animated={false}
                    copied={copiedIndex === index}
                    onCopy={() =>
                      copyAnswer(message.content, index)
                    }
                  />
                ))}

                {/* STREAMING RESPONSE */}

                {loading && streamingText && (
                  <ChatMessage
                    token={token}
                    message={{
                      role: 'assistant',
                      content: streamingText
                    }}
                    animated={voicePreferences.animations}
                    streaming
                  />
                )}

                {/* ANIMATED NEXUS THINKING STATE */}

                {loading && !streamingText && (
                  <div
                    className="loading-message dn-thinking"
                    role="status"
                  >
                    <NexusAvatar
                      state="think"
                      size={43}
                      animated={voicePreferences.animations}
                    />

                    {streamNotice || 'Analyzing your documents...'}
                  </div>
                )}

                {(!loading || streamingText) && streamNotice && (
                  <div className="loading-message" role="status">
                    {streamNotice}
                  </div>
                )}

                {/* ERROR MESSAGE */}

                {error && (
                  <div className="error-message" role="alert">

                    <AlertCircle size={19} />
                    <span>{error}</span>

                    <button
                      type="button"
                      aria-label="Dismiss error"
                      onClick={() => setError('')}
                    >
                      <X size={17} />
                    </button>

                  </div>
                )}

              </div>

              {/* CHAT COMPOSER */}

              <div className="input-area">

                <form
                  className={`chat-input ${dragging ? 'dragging' : ''}`}
                  onSubmit={sendMessage}
                  onDragOver={event => {
                    event.preventDefault()
                    if (!busy) setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={event => {
                    event.preventDefault()
                    setDragging(false)
                    selectFiles(event.dataTransfer.files)
                  }}
                >

                  {/* PDF FILE INPUT */}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    hidden
                    disabled={busy}
                    onChange={event =>
                      selectFiles(event.target.files)
                    }
                  />

                  {/* ATTACHED DOCUMENTS */}

                  {files.length > 0 && (
                    <div className="attachment-section">

                      <div className="attachment-list">

                        {files.map((file, index) => (
                          <div
                            className="file-item"
                            key={`${file.name}-${index}`}
                          >
                            <FileText size={17} />

                            <span title={file.name}>
                              {file.name}
                            </span>

                            <button
                              type="button"
                              className="remove-file"
                              disabled={busy}
                              aria-label={`Remove ${file.name}`}
                              onClick={() => removeFile(index)}
                            >
                              <X size={14} />
                            </button>

                          </div>
                        ))}

                      </div>

                      <button
                        type="button"
                        className="upload-button"
                        disabled={busy}
                        onClick={uploadDocuments}
                      >
                        {uploading ? (
                          <LoaderCircle
                            size={16}
                            className="spin"
                          />
                        ) : (
                          <UploadCloud size={16} />
                        )}

                        {uploading
                          ? 'Processing documents...'
                          : `Upload ${files.length} document(s)`}
                      </button>

                    </div>
                  )}

                  {/* QUESTION INPUT */}

                  <textarea
                    ref={questionRef}
                    placeholder="Ask a question about your documents..."
                    aria-label="Ask a question about your documents"
                    value={question}
                    maxLength={4000}
                    rows={2}
                    disabled={busy}
                    onChange={event =>
                      setQuestion(event.target.value)
                    }
                    onKeyDown={event => {
                      if (
                        event.key === 'Enter' &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault()
                        sendMessage(event)
                      }
                    }}
                  />

                  <div className="input-toolbar">

                    <div className="composer-tools">

                      {/* SMART ATTACHMENT MENU */}

                      <AttachmentMenu
                        disabled={busy || voiceOpen}
                        onPdf={() => fileInputRef.current?.click()}
                        onFiles={selectFiles}
                        onError={setError}
                      />

                      {/* DOCUMENT CONTEXT SELECTOR */}

                      <div className="context-selector">

                        <button
                          type="button"
                          className="input-context"
                          title={activeDocumentNames.join(', ')}
                          aria-expanded={contextOpen}
                          disabled={busy}
                          onClick={() =>
                            setContextOpen(previous => !previous)
                          }
                        >
                          <Files size={16} />
                          {modeLabel}
                          <ChevronDown size={14} />
                        </button>

                        {contextOpen && (
                          <div className="context-popover">

                            <div className="context-heading">

                              <strong>Document context</strong>

                              <button
                                type="button"
                                aria-label="Close document context"
                                onClick={() => setContextOpen(false)}
                              >
                                <X size={16} />
                              </button>

                            </div>

                            <div className="document-controls">

                              <button
                                type="button"
                                className={`mode-button ${
                                  mode === 'auto' ? 'active' : ''
                                }`}
                                onClick={() => changeMode('auto')}
                              >
                                <Sparkles size={14} />
                                Auto
                              </button>

                              <button
                                type="button"
                                className={`mode-button ${
                                  mode === 'all' ? 'active' : ''
                                }`}
                                onClick={() => changeMode('all')}
                              >
                                <Files size={14} />
                                All PDFs
                              </button>

                            </div>

                            {/* DOCUMENT SEARCH */}

                            <div className="search-wrapper">

                              <Search size={15} />

                              <input
                                className="document-search"
                                placeholder="Find a document"
                                aria-label="Search documents"
                                value={documentSearch}
                                onChange={event =>
                                  setDocumentSearch(event.target.value)
                                }
                              />

                            </div>

                            <div className="document-list">

                              {!filteredDocuments.length && (
                                <p className="empty-text">
                                  No documents found.
                                </p>
                              )}

                              {filteredDocuments.map(doc => (

                                <label
                                  className="document-card"
                                  key={doc.document_id}
                                >

                                  <input
                                    type="checkbox"
                                    checked={
                                      mode === 'all' ||
                                      (
                                        mode === 'selected' &&
                                        selectedDocuments.includes(
                                          doc.document_id
                                        )
                                      )
                                    }
                                    disabled={busy}
                                    onChange={() =>
                                      toggleDocument(doc.document_id)
                                    }
                                  />

                                  <FileText size={18} />

                                  <div className="document-details">

                                    <strong title={cleanFilename(doc.filename)}>
                                      {cleanFilename(doc.filename)}
                                    </strong>

                                    <small>
                                      {doc.total_chunks} chunks
                                    </small>

                                    {activeDocumentIds.includes(
                                      doc.document_id
                                    ) && (
                                      <span className="latest-badge">
                                        Active context
                                      </span>
                                    )}

                                  </div>
                                </label>

                              ))}

                            </div>

                            <button
                              type="button"
                              className="context-done"
                              onClick={() => setContextOpen(false)}
                            >
                              Done
                            </button>

                          </div>
                        )}

                      </div>
                    </div>

                    {/* COMPOSER RIGHT CONTROLS */}

                    <div className="composer-right">

                      <span className="model-badge">
                        <Sparkles size={14} />
                        Groq AI
                      </span>

                      {/* STANDARD VOICE INPUT */}

                      <VoiceInput
                        disabled={busy || voiceOpen}
                        onTranscript={transcript => {
                          setQuestion(previous =>
                            `${previous} ${transcript}`
                              .trim()
                              .slice(0, 4000)
                          )

                          questionRef.current?.focus()
                        }}
                      />

                      {/* LIVE VOICE MODE */}

                      <LiveVoiceMode
                        token={token}
                        disabled={
                          busy ||
                          !socketConnected ||
                          !documents.length ||
                          files.length > 0 ||
                          Boolean(question.trim()) ||
                          (
                            mode === 'selected' &&
                            !selectedDocuments.length
                          )
                        }
                        language={voicePreferences.language}
                        autoSpeak={voicePreferences.autoSpeak}
                        animated={voicePreferences.animations}
                        onAsk={text => sendMessage(null, text)}
                        onStop={stopGeneration}
                        onSessionChange={setVoiceOpen}
                      />

                      {/* SEND AND STOP BUTTON */}

                      {loading && activeStreamRef.current ? (

                        <button
                          type="button"
                          className="send-button stop-generation-button"
                          aria-label="Stop generation"
                          title={
                            stopping
                              ? 'Stopping generation...'
                              : 'Stop generation'
                          }
                          disabled={stopping}
                          onClick={stopGeneration}
                          style={{
                            background: '#a73d37',
                            borderColor: '#a73d37',
                            color: '#fff'
                          }}
                        >
                          {stopping ? (
                            <LoaderCircle
                              size={20}
                              className="spin"
                            />
                          ) : (
                            <Square
                              size={16}
                              fill="currentColor"
                            />
                          )}
                        </button>

                      ) : (

                        <button
                          type="submit"
                          className="send-button"
                          aria-label="Send message"
                          disabled={
                            busy ||
                            !question.trim() ||
                            files.length > 0
                          }
                        >
                          <ArrowUp size={21} />
                        </button>

                      )}

                    </div>
                  </div>
                </form>

                {/* COMPOSER FOOTER */}

                <div className="composer-footer">

                  <span>
                    {documents.length} documents
                    {' · '}
                    {totalChunks} chunks
                  </span>

                  <span>Powered by Groq AI</span>

                </div>
              </div>
            </main>

          )}

        </div>
      </div>
    </div>
  )
}

// ROOT APPLICATION

function App() {

  const [session, setSession] = useState(null)

  const [themePreference, setThemePreference] = useState(() => {
    try {
      const value = localStorage.getItem('docunexus-theme')

      return ['light', 'dark', 'system'].includes(value)
        ? value
        : 'light'

    } catch {
      return 'light'
    }
  })

  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useEffect(() => {
    const media = window.matchMedia(
      '(prefers-color-scheme: dark)'
    )

    const update = () => setSystemDark(media.matches)

    media.addEventListener('change', update)

    return () => {
      media.removeEventListener('change', update)
    }
  }, [])

  const theme =
    themePreference === 'system'
      ? (systemDark ? 'dark' : 'light')
      : themePreference

  useEffect(() => {
    document.documentElement.dataset.theme = theme

    try {
      localStorage.setItem(
        'docunexus-theme',
        themePreference
      )
    } catch {
      // Theme remains available for this session.
    }
  }, [theme, themePreference])

  const handleLogin = (token, user) => {
    if (token && user) {
      setSession({ token, user })
    }
  }

  const handleLogout = () => {
    setSession(null)
  }

  const changeTheme = value => {
    if (['light', 'dark', 'system'].includes(value)) {
      setThemePreference(value)
    }
  }

  if (!session) {
    return <Login onLogin={handleLogin} />
  }

  return (
    <Dashboard
      key={session.user.id}
      token={session.token}
      user={session.user}
      onLogout={handleLogout}
      themePreference={themePreference}
      onThemeChange={changeTheme}
    />
  )
}

export default App