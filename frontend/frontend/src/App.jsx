import ReadAloud from './components/ReadAloud'
import VoiceInput from './components/VoiceInput'
import { useState, useEffect, useRef } from 'react'
import {
  FileText, Search, Sparkles, ArrowUp, ArrowUpRight,
  Database, Zap, Files, User, Copy, Check,
  PanelLeftClose, PanelLeftOpen, GitCompare,
  ScanSearch, BarChart3, AlertCircle, LoaderCircle,
  RefreshCw, X, LogOut, MessageSquare, History,
  Pencil, Trash2, Paperclip, Sun, Moon, MoreHorizontal,
  UploadCloud, ChevronDown, Square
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

function NexusLogo({ size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M10 3H29L40 14V45H10V3Z"
        fill="#103F32"
        stroke="#F5AA23"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M29 3V14H40L29 3Z" fill="#F5AA23" />
      <path
        d="M18 23L31 20L25 35L18 23Z"
        stroke="#F5AA23"
        strokeWidth="1.8"
      />
      <circle cx="18" cy="23" r="3.5" fill="#F5AA23" />
      <circle cx="31" cy="20" r="3.5" fill="#F5AA23" />
      <circle cx="25" cy="35" r="3.5" fill="#F5AA23" />
    </svg>
  )
}

function WelcomeScreen({ user, busy, onSuggestion }) {
  return (
    <section className="welcome">

      <div className="welcome-hero">

        <div className="hero-art">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />

          <span className="orbit-node node-one" />
          <span className="orbit-node node-two" />
          <span className="orbit-node node-three" />

          <div className="welcome-logo">
            <NexusLogo size={76} />
          </div>
        </div>

        <div className="welcome-tag">
          <Sparkles size={13} />
          YOUR INTELLIGENCE STUDIO
        </div>

        <h1>
          Beyond Documents.
          <span>Into Intelligence.</span>
        </h1>

        <p>
          Welcome, {user?.name?.split(' ')[0] || 'User'}.
          Discover meaningful insights across your documents.
        </p>

        <div className="hero-features">
          <span><Database size={14} /> Vector Search</span>
          <span><Zap size={14} /> Semantic Cache</span>
          <span><History size={14} /> Chat Memory</span>
        </div>

      </div>

      <div className="quick-actions-heading">
        Explore your knowledge
      </div>

      <div className="suggestions">
        {suggestions.map(item => {
          const Icon = item.icon

          return (
            <button
              type="button"
              className="suggestion-card"
              key={item.title}
              disabled={busy}
              onClick={() => onSuggestion(item)}
            >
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

function ChatMessage({
  message,
  copied,
  onCopy,
  streaming = false
}) {
  const isAssistant = message.role === 'assistant'

  return (
    <article className={`message ${message.role}`}>

      <div className="avatar">
        {isAssistant
          ? <NexusLogo size={29} />
          : <User size={19} />}
      </div>

      <div className="message-content">

        <div className="message-heading">

          <strong>
            {isAssistant ? 'DocuNexus AI' : 'You'}
          </strong>

          {streaming && (
            <span className="rag-badge">
              <LoaderCircle size={12} className="spin" />
              Generating
            </span>
          )}

          {isAssistant && message.cached && (
            <span className="cache-badge">
              <Zap size={12} />
              Cache Hit
            </span>
          )}

          {isAssistant &&
            !message.cached &&
            message.responseType === 'rag' && (
              <span className="rag-badge">
                <Sparkles size={12} />
                RAG Response
              </span>
            )}

          {message.contextUsed && (
            <span className="rag-badge">
              <History size={12} />
              Context Used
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
            <span
              className="streaming-cursor"
              aria-hidden="true"
            >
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
                    <strong>
                      {cleanFilename(source.filename)}
                    </strong>

                    <small>
                      Chunk {source.chunk_id}

                      {source.score != null &&
                        ` · Similarity: ${Number(
                          source.score
                        ).toFixed(3)}`}
                    </small>
                  </div>

                </div>
              ))}

            </div>

          </details>
        )}

        {isAssistant && !streaming && (
          <div className="message-actions">

            <button
              type="button"
              className="copy-button"
              onClick={onCopy}
            >
              {copied
                ? <Check size={15} />
                : <Copy size={15} />}

              {copied ? 'Copied' : 'Copy answer'}
            </button>

            <ReadAloud text={message.content} />

          </div>
        )}

      </div>

    </article>
  )
}

function Dashboard({
  token,
  user,
  onLogout,
  theme,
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

  // Real-time streaming states

  const [streamingText, setStreamingText] = useState('')
  const [stopping, setStopping] = useState(false)
  const [streamNotice, setStreamNotice] = useState('')

  const activeStreamRef = useRef(null)

  const [error, setError] = useState('')
  const [connected, setConnected] = useState(null)
  const [socketConnected, setSocketConnected] = useState(false)

  const [activePage, setActivePage] = useState('chat')
  const [profileOpen, setProfileOpen] = useState(false)

  const profileRef = useRef(null)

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
  const [historyError, setHistoryError] = useState('')
  const [conversationBusy, setConversationBusy] = useState(false)
  const [openMenu, setOpenMenu] = useState(null)

  const fileInputRef = useRef(null)
  const chatContainerRef = useRef(null)
  const questionRef = useRef(null)
  const searchRef = useRef(null)
  const historyRequestRef = useRef(0)

  const busy = uploading || loading || conversationBusy

  // Authenticated API requests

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
        typeof data.detail === 'string'
          ? data.detail
          : fallback
      )
    }

    return data
  }

  // Load documents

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

  // Load conversation history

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

  // Socket.IO connection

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
      console.error(
        'Socket connection failed:',
        error.message
      )
    }

    const handlePong = data => {
      console.info(
        'Socket.IO connection verified:',
        data.status
      )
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

  // Scroll to latest response

  useEffect(() => {
    const container = chatContainerRef.current

    if (activePage === 'chat' && container) {
      container.scrollTo({
        top: container.scrollHeight,

        behavior: loading || window.matchMedia(
          '(prefers-reduced-motion: reduce)'
        ).matches ? 'auto' : 'smooth'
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
    ) {
      return
    }

    resetConversation()
    setActivePage('chat')

    if (window.innerWidth <= 768) {
      setSidebarOpen(false)
    }
  }

  // Open a saved conversation

  const openConversation = async id => {
    if (busy) return

    if (
      (question.trim() || files.length) &&
      !window.confirm('Discard the current draft?')
    ) {
      return
    }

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

      setMessages(savedMessages.map(message => ({
        id: message.message_id,
        role: message.role,
        content: message.content,
        sources: message.sources || [],
        cached: Boolean(message.cached),
        responseType: message.response_type,
        documentIds: message.document_ids || [],
        contextUsed: Boolean(message.context_used)
      })))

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

  // Rename conversation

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
          body: JSON.stringify({ title: newTitle })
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

  // Delete conversation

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

      await readResponse(
        response,
        'Unable to delete conversation.'
      )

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

  // PDF selection and validation

  const selectFiles = incomingFiles => {
    if (busy) return

    const incoming = Array.from(incomingFiles)

    const validFiles = incoming.filter(file =>
      file.name.toLowerCase().endsWith('.pdf') &&
      file.size <= 10 * 1024 * 1024
    )

    setFiles(previous => {
      const uniqueFiles = new Map()

      for (const file of [...previous, ...validFiles]) {
        const key = `${file.name}-${file.size}-${file.lastModified}`
        uniqueFiles.set(key, file)
      }

      return Array.from(uniqueFiles.values())
    })

    setError(
      validFiles.length !== incoming.length
        ? 'Only PDF files up to 10 MB are supported.'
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

  // Upload PDF documents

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
        'PDF upload failed.'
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

  // Document context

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

  // Real-time chat streaming

  const sendMessage = async event => {
    event.preventDefault()

    const currentQuestion = question.trim()

    if (!currentQuestion || busy || activeStreamRef.current) {
      return
    }

    if (!socket.connected) {
      setError(
        'Real-time connection unavailable. Please wait for Live Connected.'
      )
      return
    }

    if (files.length) {
      setError(
        'Upload the attached PDFs before sending your question.'
      )
      return
    }

    if (!documents.length) {
      setError('Please attach and upload a PDF first.')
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
            previous.startsWith('Analyzing')
              ? ''
              : previous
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

      // Restore question when generation is cancelled

      if (status === 'cancelled') {

        setMessages(previous => previous.slice(0, -1))

        setQuestion(currentQuestion)

        setStreamNotice(
          'Generation stopped. Your question has been restored.'
        )

        return
      }

      // Handle completed AI response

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

  // Stop AI generation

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

  // Copy AI response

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

  // Knowledge Repository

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

  return (
    <div className="app-shell">

      <div className={`workspace ${
        sidebarOpen ? '' : 'sidebar-collapsed'
      }`}>

        {sidebarOpen && (
          <aside className="sidebar">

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

            <div className="sidebar-scroll">

              <div className="section-label">
                WORKSPACE
              </div>

              <nav className="workspace-nav">

                <button
                  type="button"
                  className={`nav-item ${
                    activePage === 'chat' ? 'active' : ''
                  }`}
                  disabled={busy}
                  onClick={startNewChat}
                  title="Start a fresh conversation"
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
                  className={`nav-item ${
                    activePage === 'repository' ? 'active' : ''
                  }`}
                  disabled={busy}
                  onClick={openKnowledgeRepository}
                >
                  <Database size={19} />
                  <span>Knowledge Repository</span>
                </button>

              </nav>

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

                  {!historyLoading &&
                    !filteredConversations.length && (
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

            <div className="sidebar-bottom">

              <button
                type="button"
                className="nav-item theme-toggle"
                onClick={onThemeChange}
              >
                {theme === 'dark'
                  ? <Sun size={18} />
                  : <Moon size={18} />}

                <span>
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </span>
              </button>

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

        <div className="workspace-content">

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

              <div
                className="connection-status"
                title={socketConnected
                  ? 'Real-time connection active'
                  : 'Real-time connection unavailable'}
              >
                <span className={`status-dot ${
                  connected === false
                    ? 'offline'
                    : socketConnected && connected === true
                      ? 'online'
                      : 'pending'
                }`} />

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
                  onClick={() => setProfileOpen(previous => !previous)}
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
                      <small>{user?.email || 'Personal workspace'}</small>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onThemeChange()
                        setProfileOpen(false)
                      }}
                    >
                      {theme === 'dark'
                        ? <Sun size={17} />
                        : <Moon size={17} />}

                      {theme === 'dark'
                        ? 'Light mode'
                        : 'Dark mode'}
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

          {activePage === 'repository' ? (
            <KnowledgeRepository
              token={token}
              onLogout={onLogout}
              onBack={openChat}
            />
          ) : (
            <main className="main-content">

              <div
                className="chat-container"
                ref={chatContainerRef}
              >

                {!messages.length && (
                  <WelcomeScreen
                    user={user}
                    busy={busy}
                    onSuggestion={applySuggestion}
                  />
                )}

                {messages.map((message, index) => (
                  <ChatMessage
                    key={message.id || index}
                    message={message}
                    copied={copiedIndex === index}
                    onCopy={() =>
                      copyAnswer(message.content, index)
                    }
                  />
                ))}

                {/* Live streaming response */}

                {loading && streamingText && (
                  <ChatMessage
                    message={{
                      role: 'assistant',
                      content: streamingText
                    }}
                    streaming
                  />
                )}

                {/* Loading indicator */}

                {loading && !streamingText && (
                  <div
                    className="loading-message"
                    role="status"
                  >
                    <LoaderCircle
                      size={18}
                      className="spin"
                    />

                    {streamNotice || 'Analyzing your documents...'}

                  </div>
                )}

                {/* Generation status messages */}

                {(!loading || streamingText) && streamNotice && (
                  <div
                    className="loading-message"
                    role="status"
                  >
                    {streamNotice}
                  </div>
                )}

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

              <div className="input-area">

                <form
                  className={`chat-input ${
                    dragging ? 'dragging' : ''
                  }`}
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
                        {uploading
                          ? <LoaderCircle
                              size={16}
                              className="spin"
                            />
                          : <UploadCloud size={16} />}

                        {uploading
                          ? 'Processing PDFs...'
                          : `Upload ${files.length} PDF(s)`}
                      </button>

                    </div>
                  )}

                  <textarea
                    ref={questionRef}
                    placeholder="Ask your knowledge base anything..."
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

                      <button
                        type="button"
                        className="attachment-button"
                        title="Attach PDFs, up to 10 MB each"
                        aria-label="Attach PDF documents"
                        disabled={busy}
                        onClick={() =>
                          fileInputRef.current?.click()
                        }
                      >
                        <Paperclip size={20} />
                      </button>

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

                                    <strong
                                      title={cleanFilename(doc.filename)}
                                    >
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

                    {/* Right-side composer controls */}

                    <div className="composer-right">

                      <span className="model-badge">
                        <Sparkles size={14} />
                        Groq AI
                      </span>

                      {/* Voice Input */}

                      <VoiceInput
                        disabled={busy}
                        onTranscript={transcript => {
                          setQuestion(previous =>
                            `${previous} ${transcript}`
                              .trim()
                              .slice(0, 4000)
                          )

                          questionRef.current?.focus()
                        }}
                      />

                      {/* Send and Stop Generation buttons */}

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

                          {stopping
                            ? <LoaderCircle
                                size={20}
                                className="spin"
                              />
                            : <Square
                                size={16}
                                fill="currentColor"
                              />}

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

                <div className="composer-footer">

                  <span>
                    {documents.length} documents · {totalChunks} chunks
                  </span>

                  <span>
                    Powered by Groq AI
                  </span>

                </div>

              </div>

            </main>
          )}

        </div>

      </div>

    </div>
  )
}

function App() {
  const [session, setSession] = useState(null)

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('docunexus-theme') === 'dark'
        ? 'dark'
        : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme

    try {
      localStorage.setItem('docunexus-theme', theme)
    } catch {
      // Theme remains available for the current session.
    }
  }, [theme])

  const handleLogin = (token, user) => {
    if (token && user) {
      setSession({ token, user })
    }
  }

  const handleLogout = () => {
    setSession(null)
  }

  const toggleTheme = () => {
    setTheme(previous =>
      previous === 'dark' ? 'light' : 'dark'
    )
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
      theme={theme}
      onThemeChange={toggleTheme}
    />
  )
}

export default App