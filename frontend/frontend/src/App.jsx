
import { useState, useEffect, useRef } from 'react'

import {
  Layers, Plus, UploadCloud, FileText, Search,
  Sparkles, ArrowUp, ArrowUpRight, Database,
  Zap, Files, Bot, User, Copy, Check,
  PanelLeftClose, PanelLeftOpen, Activity,
  GitCompare, ScanSearch, BarChart3,
  AlertCircle, LoaderCircle, RefreshCw,
  X, Server, Cpu, Code2
} from 'lucide-react'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import {
  PieChart, Pie, Cell, ResponsiveContainer
} from 'recharts'

import './App.css'

const API_URL = 'http://127.0.0.1:8000'

const cleanFilename = (name = '') =>
  name.replace(/^[a-f0-9]{32}_/, '')

const suggestions = [
  {
    icon: FileText,
    title: 'Summarize PDF',
    description: 'Get a quick document overview',
    prompt: 'Summarize this document'
  },
  {
    icon: ScanSearch,
    title: 'Extract Insights',
    description: 'Discover important information',
    prompt: 'What are the key highlights?'
  },
  {
    icon: GitCompare,
    title: 'Compare Documents',
    description: 'Analyze multiple PDFs together',
    prompt: 'Compare all documents'
  },
  {
    icon: BarChart3,
    title: 'Technical Analysis',
    description: 'Explore technical information',
    prompt: 'What are the technical details?'
  }
]

function App() {

  const [files, setFiles] = useState([])
  const [documents, setDocuments] = useState([])
  const [selectedDocuments, setSelectedDocuments] = useState([])
  const [mode, setMode] = useState('auto')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(null)
  const [documentSearch, setDocumentSearch] = useState('')
  const [dragging, setDragging] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [copiedIndex, setCopiedIndex] = useState(null)

  const fileInputRef = useRef(null)
  const chatContainerRef = useRef(null)
  const questionRef = useRef(null)

  const busy = uploading || loading

  // Load documents

  const loadDocuments = async () => {

    try {

      const response = await fetch(`${API_URL}/documents/`)

      if (!response.ok) {
        throw new Error('Unable to load documents')
      }

      const data = await response.json()

      setDocuments(data.documents || [])
      setConnected(true)

    } catch (err) {

      setConnected(false)
      setError(err.message)

    }
  }

  useEffect(() => {
    loadDocuments()
  }, [])

  useEffect(() => {

    const container = chatContainerRef.current

    if (container && (messages.length || loading || error)) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth'
      })
    }

  }, [messages, loading, error])

  // Analytics

  const totalChunks = documents.reduce(
    (total, doc) => total + Number(doc.total_chunks || 0),
    0
  )

  const cacheHits = messages.filter(
    message => message.cached === true
  ).length

  const ragResponses = messages.filter(
    message => message.responseType === 'rag' && !message.cached
  ).length

  const totalResponses = cacheHits + ragResponses

  const cacheRate = totalResponses
    ? Math.round((cacheHits / totalResponses) * 100)
    : 0

  const chartData = totalResponses
    ? [
        { name: 'Cache Hits', value: cacheHits },
        { name: 'RAG Responses', value: ragResponses }
      ]
    : [
        { name: 'No responses', value: 1 }
      ]

  const chartColors = totalResponses
    ? ['#059669', '#a7f3d0']
    : ['#e5e7eb']

  const latestResponse = [...messages]
    .reverse()
    .find(message => message.role === 'assistant')

  const filteredDocuments = documents.filter(doc =>
    cleanFilename(doc.filename)
      .toLowerCase()
      .includes(documentSearch.toLowerCase())
  )

  // File selection

  const selectFiles = incomingFiles => {

    const incoming = Array.from(incomingFiles)

    const validFiles = incoming.filter(file =>
      file.name.toLowerCase().endsWith('.pdf') &&
      file.size <= 10 * 1024 * 1024
    )

    setFiles(validFiles)

    if (validFiles.length !== incoming.length) {
      setError('Only PDF files up to 10 MB are supported.')
    } else {
      setError('')
    }
  }

  const removeFile = index => {
    setFiles(previous =>
      previous.filter((_, i) => i !== index)
    )

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // Upload documents

  const uploadDocuments = async () => {

    if (!files.length || busy) return

    setUploading(true)
    setError('')

    const formData = new FormData()

    files.forEach(file => {
      formData.append('files', file)
    })

    try {

      const response = await fetch(
        `${API_URL}/documents/upload`,
        {
          method: 'POST',
          body: formData
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error('PDF upload failed')
      }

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

      if (failed.length) {

        setError(
          failed.map(item =>
            `${cleanFilename(item.filename)}: ${item.message}`
          ).join('\n')
        )
      }

      setFiles([])

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

    } catch (err) {

      setError(err.message)

    } finally {

      setUploading(false)

    }
  }

  // Document selection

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

  const changeMode = nextMode => {
    setMode(nextMode)
    setSelectedDocuments([])
  }

  // Chat API

  const sendMessage = async event => {

    event.preventDefault()

    const currentQuestion = question.trim()

    if (!currentQuestion || busy) return

    if (!documents.length) {
      setError('Please upload a PDF before asking a question.')
      return
    }

    if (mode === 'selected' && !selectedDocuments.length) {
      setError('Please select at least one PDF.')
      return
    }

    const payload = {
      question: currentQuestion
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
    setError('')

    try {

      const response = await fetch(`${API_URL}/chat/`, {

        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },

        body: JSON.stringify(payload)

      })

      const data = await response.json()

      if (!response.ok) {

        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'Unable to generate response'
        )
      }

      setMessages(previous => [
        ...previous,
        {
          role: 'assistant',
          content: data.answer || 'No answer returned.',
          sources: data.sources || [],
          cached: data.cached,
          responseType: data.response_type,
          documentIds: data.document_ids || []
        }
      ])

    } catch (err) {

      setError(err.message)
      setQuestion(currentQuestion)

    } finally {

      setLoading(false)

    }
  }

  // New conversation

  const startNewChat = () => {

    if (busy) return

    setMessages([])
    setQuestion('')
    setError('')
    setSelectedDocuments([])
    setCopiedIndex(null)
    setMode('auto')

  }

  // Copy answer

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

  const modeLabel =
    mode === 'auto'
      ? 'Auto Select'
      : mode === 'all'
      ? 'All Documents'
      : `${selectedDocuments.length} PDFs Selected`

  return (

    <div className="app-shell">

      {/* TOP NAVIGATION */}

      <header className="topbar">

        <div className="brand">

          <button
            className="sidebar-toggle"
            aria-label="Toggle document sidebar"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen
              ? <PanelLeftClose size={21} />
              : <PanelLeftOpen size={21} />}
          </button>

          <div className="brand-logo">
            <Layers size={25} />
          </div>

          <div>
            <h2>DocuNexus <span>AI</span></h2>
            <p>Enterprise Document Intelligence</p>
          </div>

        </div>

        <div className="topbar-right">

          <span className="version-badge">
            <Sparkles size={14} />
            AI WORKSPACE
          </span>

          <div className="connection-status">

            <span className={`status-dot ${
              connected === true
                ? 'online'
                : connected === false
                ? 'offline'
                : 'pending'
            }`} />

            {connected === true
              ? 'Document API Connected'
              : connected === false
              ? 'Connection Failed'
              : 'Connecting...'}

          </div>

          <div className="profile-avatar">
            <User size={19} />
          </div>

        </div>

      </header>

      <div className={`workspace ${
        !sidebarOpen ? 'sidebar-collapsed' : ''
      }`}>

        {/* LEFT SIDEBAR */}

        {sidebarOpen && (

          <aside className="sidebar">

            <div className="section-label">
              WORKSPACE
            </div>

            <button
              className="new-chat"
              onClick={startNewChat}
              disabled={busy}
            >
              <Plus size={19} />
              New Conversation
            </button>

            {/* UPLOAD SECTION */}

            <div className="upload-section">

              <h3>
                <UploadCloud size={17} />
                Upload Documents
              </h3>

              <label
                className={`upload-box ${
                  dragging ? 'dragging' : ''
                }`}

                onDragOver={event => {
                  event.preventDefault()
                  if (!busy) setDragging(true)
                }}

                onDragLeave={() => setDragging(false)}

                onDrop={event => {
                  event.preventDefault()
                  setDragging(false)

                  if (!busy) {
                    selectFiles(event.dataTransfer.files)
                  }
                }}
              >

                <div className="upload-icon">
                  <UploadCloud size={27} />
                </div>

                <strong>Drop your PDFs here</strong>

                <small>or click to browse files</small>

                <span className="file-limit">
                  PDF · Maximum 10 MB per file
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  disabled={busy}
                  onChange={event =>
                    selectFiles(event.target.files)
                  }
                />

              </label>

              {files.map((file, index) => (

                <div className="file-item" key={index}>

                  <FileText size={17} />

                  <span>{file.name}</span>

                  <button
                    className="remove-file"
                    aria-label={`Remove ${file.name}`}
                    disabled={busy}
                    onClick={() => removeFile(index)}
                  >
                    <X size={15} />
                  </button>

                </div>

              ))}

              <button
                className="upload-button"
                disabled={!files.length || busy}
                onClick={uploadDocuments}
              >

                {uploading
                  ? <LoaderCircle className="spin" size={17} />
                  : <UploadCloud size={17} />}

                {uploading
                  ? 'Processing Documents...'
                  : `Upload ${files.length || ''} Documents`}

              </button>

            </div>

            {/* DOCUMENT LIBRARY */}

            <div className="documents-section">

              <div className="section-heading">

                <h3>
                  <Files size={17} />
                  Document Library
                </h3>

                <span className="count-badge">
                  {documents.length}
                </span>

                <button
                  className="refresh-button"
                  title="Refresh documents"
                  aria-label="Refresh documents"
                  disabled={busy}
                  onClick={loadDocuments}
                >
                  <RefreshCw size={15} />
                </button>

              </div>

              <div className="document-controls">

                <button
                  className={`mode-button ${
                    mode === 'auto' ? 'active' : ''
                  }`}
                  disabled={busy}
                  onClick={() => changeMode('auto')}
                >
                  <Sparkles size={14} />
                  Auto Select
                </button>

                <button
                  className={`mode-button ${
                    mode === 'all' ? 'active' : ''
                  }`}
                  disabled={busy}
                  onClick={() => changeMode('all')}
                >
                  <Files size={14} />
                  All PDFs
                </button>

              </div>

              <div className="search-wrapper">

                <Search size={17} />

                <input
                  className="document-search"
                  placeholder="Search documents..."
                  value={documentSearch}
                  onChange={event =>
                    setDocumentSearch(event.target.value)
                  }
                />

              </div>

              <p className="selection-info">

                {mode === 'auto'
                  ? 'Latest PDF or filename-based selection'
                  : mode === 'all'
                  ? 'All documents included'
                  : `${selectedDocuments.length} documents selected`}

              </p>

              <div className="document-list">

                {!filteredDocuments.length && (
                  <p className="empty-text">
                    No documents found.
                  </p>
                )}

                {filteredDocuments.map(doc => {

                  const isSelected =
                    mode === 'all' ||
                    (
                      mode === 'selected' &&
                      selectedDocuments.includes(doc.document_id)
                    )

                  return (

                    <label
                      className={`document-card ${
                        isSelected ? 'selected-document' : ''
                      }`}
                      key={doc.document_id}
                    >

                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={busy}
                        onChange={() =>
                          toggleDocument(doc.document_id)
                        }
                      />

                      <div className="pdf-icon">
                        <FileText size={20} />
                      </div>

                      <div className="document-details">

                        <strong title={cleanFilename(doc.filename)}>
                          {cleanFilename(doc.filename)}
                        </strong>

                        <small>
                          {doc.total_chunks} stored chunks
                        </small>

                        {doc.document_id ===
                          documents[0]?.document_id && (

                          <span className="latest-badge">
                            Latest PDF
                          </span>

                        )}

                      </div>

                    </label>

                  )
                })}

              </div>

            </div>

            <div className="sidebar-footer">

              <span className="mini-logo">
                <Layers size={20} />
              </span>

              <div>
                <strong>DocuNexus AI</strong>
                <small>Intelligent Document Workspace</small>
              </div>

            </div>

          </aside>

        )}

        {/* CENTER CHAT PANEL */}

        <main className="main-content">

          <header className="chat-header">

            <div className="chat-header-title">

              <div className="assistant-icon">
                <Bot size={24} />
              </div>

              <div>
                <h2>AI Document Assistant</h2>
                <p>Explore knowledge across your documents</p>
              </div>

            </div>

            <span className="model-badge">
              <Sparkles size={15} />
              Gemini AI
            </span>

          </header>

          <div className="context-bar">

            <span className="context-dot" />

            Search Context:

            <strong>{modeLabel}</strong>

          </div>

          <div
            className="chat-container"
            ref={chatContainerRef}
          >

            {/* WELCOME SCREEN */}

            {!messages.length && (

              <div className="welcome">

                <div className="welcome-hero">

                  <div className="welcome-tag">
                    <Sparkles size={14} />
                    INTELLIGENT DOCUMENT WORKSPACE
                  </div>

                  <div className="welcome-logo">
                    <Layers size={34} />
                  </div>

                  <h1>
                    Knowledge beyond
                    <br />
                    <span>documents.</span>
                  </h1>

                  <p>
                    Upload, analyze and discover meaningful
                    information across your PDFs with AI-powered
                    document intelligence.
                  </p>

                  <div className="hero-features">

                    <span>
                      <Database size={14} />
                      Vector Search
                    </span>

                    <span>
                      <Zap size={14} />
                      Semantic Cache
                    </span>

                    <span>
                      <Bot size={14} />
                      RAG Powered
                    </span>

                  </div>

                </div>

                <div className="quick-actions-heading">
                  <Sparkles size={17} />
                  Quick Actions
                </div>

                <div className="suggestions">

                  {suggestions.map(item => {

                    const Icon = item.icon

                    return (

                      <button
                        className="suggestion-card"
                        key={item.title}
                        disabled={busy}
                        onClick={() => {

                          if (item.title === 'Compare Documents') {
                            changeMode('all')
                          }

                          setQuestion(item.prompt)
                          questionRef.current?.focus()

                        }}
                      >

                        <div className="suggestion-icon">
                          <Icon size={23} />
                        </div>

                        <strong>{item.title}</strong>

                        <small>{item.description}</small>

                        <span className="suggestion-arrow">
                          <ArrowUpRight size={18} />
                        </span>

                      </button>

                    )
                  })}

                </div>

              </div>

            )}

            {/* CHAT MESSAGES */}

            {messages.map((message, index) => (

              <div
                className={`message ${message.role}`}
                key={index}
              >

                <div className="avatar">

                  {message.role === 'user'
                    ? <User size={19} />
                    : <Bot size={21} />}

                </div>

                <div className="message-content">

                  <div className="message-heading">

                    <strong>
                      {message.role === 'user'
                        ? 'You'
                        : 'DocuNexus AI'}
                    </strong>

                    {message.role === 'assistant' &&
                      (
                        message.cached ||
                        message.responseType === 'rag'
                      ) && (

                      <span className={
                        message.cached
                          ? 'cache-badge'
                          : 'rag-badge'
                      }>

                        {message.cached
                          ? <Zap size={13} />
                          : <Sparkles size={13} />}

                        {message.cached
                          ? 'Cache Hit'
                          : 'RAG Response'}

                      </span>

                    )}

                  </div>

                  <div className="answer-text">

                    {message.role === 'assistant' ? (

                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                      >
                        {message.content}
                      </ReactMarkdown>

                    ) : message.content}

                  </div>

                  {/* REFERENCED SOURCES */}

                  {message.sources?.length > 0 && (

                    <div className="sources">

                      <h4>
                        <FileText size={16} />
                        Referenced Sources
                      </h4>

                      {message.sources.map((source, i) => (

                        <div className="source-card" key={i}>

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

                  )}

                  {message.role === 'assistant' && (

                    <div className="message-actions">

                      <button
                        className="copy-button"
                        onClick={() =>
                          copyAnswer(message.content, index)
                        }
                      >

                        {copiedIndex === index
                          ? <Check size={15} />
                          : <Copy size={15} />}

                        {copiedIndex === index
                          ? 'Copied'
                          : 'Copy answer'}

                      </button>

                    </div>

                  )}

                </div>

              </div>

            ))}

            {/* LOADING */}

            {loading && (

              <div className="loading-message">

                <div className="thinking-dots">
                  <span />
                  <span />
                  <span />
                </div>

                Analyzing your documents...

              </div>

            )}

            {/* ERROR MESSAGE */}

            {error && (

              <div className="error-message">

                <AlertCircle size={19} />

                <span>{error}</span>

                <button
                  aria-label="Dismiss error"
                  onClick={() => setError('')}
                >
                  <X size={17} />
                </button>

              </div>

            )}

          </div>

          {/* CHAT INPUT */}

          <div className="input-area">

            <form
              className="chat-input"
              onSubmit={sendMessage}
            >

              <textarea
                ref={questionRef}
                placeholder="Ask anything about your documents..."
                value={question}
                maxLength={4000}
                rows={2}
                disabled={loading}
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

                <span className="input-context">
                  <Files size={16} />
                  {modeLabel}
                </span>

                <button
                  type="submit"
                  disabled={busy || !question.trim()}
                >

                  {loading
                    ? <LoaderCircle className="spin" size={18} />
                    : <ArrowUp size={18} />}

                  {loading ? 'Thinking...' : 'Send'}

                </button>

              </div>

            </form>

            <p className="footer-text">
              Powered by Gemini AI · Vector Search · Semantic Caching
            </p>

          </div>

        </main>

        {/* RIGHT ANALYTICS PANEL */}

        <aside className="insights-panel">

          <div className="insights-heading">

            <div className="insights-title">
              <Activity size={21} />
              <h3>AI Insights</h3>
            </div>

            <p>Workspace analytics</p>

          </div>

          <div className="stat-card">

            <div className="stat-top">

              <span>Total Documents</span>

              <span className="stat-icon">
                <Files size={20} />
              </span>

            </div>

            <h2>{documents.length}</h2>

            <small>Stored PDF documents</small>

          </div>

          <div className="stat-card">

            <div className="stat-top">

              <span>Document Chunks</span>

              <span className="stat-icon">
                <Database size={20} />
              </span>

            </div>

            <h2>{totalChunks}</h2>

            <small>Chunks in document metadata</small>

          </div>

          {/* SEMANTIC CACHE CHART */}

          <div className="analytics-card">

            <div className="section-heading">

              <h3>Semantic Cache</h3>

              <span className="cache-symbol">
                <Zap size={19} />
              </span>

            </div>

            <div className="cache-chart">

              <ResponsiveContainer width="100%" height={155}>

                <PieChart>

                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={65}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >

                    {chartData.map((entry, index) => (

                      <Cell
                        key={entry.name}
                        fill={chartColors[index]}
                      />

                    ))}

                  </Pie>

                </PieChart>

              </ResponsiveContainer>

              <div className="chart-center">

                <strong>{cacheRate}%</strong>

                <small>Hit Rate</small>

              </div>

            </div>

            <p>Current conversation efficiency</p>

            <div className="analytics-row">

              <span>
                <span className="legend-dot cache-dot" />
                Cache Hits
              </span>

              <strong className="green-text">
                {cacheHits}
              </strong>

            </div>

            <div className="analytics-row">

              <span>
                <span className="legend-dot rag-dot" />
                RAG Responses
              </span>

              <strong>{ragResponses}</strong>

            </div>

            <div className="analytics-row">

              <span>Total Responses</span>

              <strong>{totalResponses}</strong>

            </div>

          </div>

          {/* TECHNOLOGY STACK */}

          <div className="system-card">

            <h3>Technology Stack</h3>

            {[
              [Sparkles, 'Gemini AI', 'Language Model'],
              [Database, 'MongoDB Atlas', 'Database'],
              [Search, 'Vector Search', 'Retrieval'],
              [Server, 'FastAPI', 'Backend'],
              [Code2, 'React', 'Frontend'],
              [Cpu, 'Semantic Cache', 'Response Optimization']
            ].map(([Icon, name, description]) => (

              <div className="technology-row" key={name}>

                <span className="technology-icon">
                  <Icon size={17} />
                </span>

                <div>

                  <strong>{name}</strong>

                  <small>{description}</small>

                </div>

              </div>

            ))}

          </div>

          {/* LATEST RESPONSE */}

          <div className="recent-sources">

            <h3>Latest Response</h3>

            {!latestResponse && (

              <p className="empty-text">
                Ask a question to view response details.
              </p>

            )}

            {latestResponse && (

              <>

                <div className="analytics-row">

                  <span>Response Type</span>

                  <strong>

                    {latestResponse.cached
                      ? 'Cache'
                      : latestResponse.responseType === 'rag'
                      ? 'RAG'
                      : 'Other'}

                  </strong>

                </div>

                <div className="analytics-row">

                  <span>Retrieved Chunks</span>

                  <strong>
                    {latestResponse.sources.length}
                  </strong>

                </div>

              </>

            )}

          </div>

        </aside>

      </div>

    </div>

  )
}

export default App
