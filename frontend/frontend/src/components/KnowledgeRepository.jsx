import { useEffect, useState } from 'react'

import {
  Database,
  FileText,
  Layers,
  HardDrive,
  AlignLeft,
  Search,
  RefreshCw,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  AlertCircle,
  Copy,
  Check
} from 'lucide-react'

import './KnowledgeRepository.css'


const API_URL =
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8000'


function formatBytes(bytes = 0) {
  if (!bytes) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB']

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )

  return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`
}


function formatDate(date) {
  if (!date) return 'Not available'

  const value = new Date(date)

  if (Number.isNaN(value.getTime())) {
    return 'Not available'
  }

  return value.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
}


export default function KnowledgeRepository({
  token,
  onLogout,
  onBack
}) {

  const [documents, setDocuments] = useState([])
  const [stats, setStats] = useState(null)

  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [chunkLoading, setChunkLoading] = useState(false)

  const [error, setError] = useState('')

  const [selectedDocument, setSelectedDocument] =
    useState(null)

  const [chunks, setChunks] = useState([])

  const [expandedChunks, setExpandedChunks] =
    useState([])

  const [copiedChunk, setCopiedChunk] =
    useState(null)


  // Authenticated API request
  async function fetchData(endpoint) {

    const response = await fetch(
      `${API_URL}${endpoint}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    )

    if (response.status === 401) {
      onLogout?.()
      throw new Error('Session expired. Please login again.')
    }

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        typeof data.detail === 'string'
          ? data.detail
          : 'Unable to fetch data'
      )
    }

    return data
  }


  // Load repository data
  async function loadRepository() {

    setLoading(true)
    setError('')

    try {

      const [documentData, statsData] =
        await Promise.all([
          fetchData('/documents/'),
          fetchData('/documents/stats')
        ])

      setDocuments(documentData.documents || [])
      setStats(statsData)

    } catch (err) {

      setError(err.message)

    } finally {

      setLoading(false)

    }
  }


  useEffect(() => {

    loadRepository()

  }, [token])


  // Load actual PDF chunks
  async function viewChunks(document) {

    setSelectedDocument(document)
    setChunkLoading(true)
    setError('')
    setChunks([])
    setExpandedChunks([])
    setCopiedChunk(null)

    try {

      const data = await fetchData(
        `/documents/${document.document_id}/chunks`
      )

      setChunks(data.chunks || [])

    } catch (err) {

      setError(err.message)

    } finally {

      setChunkLoading(false)

    }
  }


  // Expand or collapse chunk
  function toggleChunk(chunkId) {

    setExpandedChunks(previous =>
      previous.includes(chunkId)
        ? previous.filter(id => id !== chunkId)
        : [...previous, chunkId]
    )
  }


  // Copy actual chunk text
  async function copyChunk(chunk) {

    try {

      await navigator.clipboard.writeText(
        chunk.text
      )

      setCopiedChunk(chunk.chunk_id)

    } catch {

      setError('Unable to copy chunk text.')

    }
  }


  function closeChunkExplorer() {

    setSelectedDocument(null)
    setChunks([])
    setExpandedChunks([])
    setCopiedChunk(null)
    setError('')
  }


  const filteredDocuments = documents.filter(
    document =>
      document.filename
        .toLowerCase()
        .includes(search.toLowerCase())
  )


  const statistics = [
    {
      label: 'Total Documents',
      value: stats?.total_documents ?? 0,
      icon: FileText
    },
    {
      label: 'Total Chunks',
      value: stats?.total_chunks ?? 0,
      icon: Layers
    },
    {
      label: 'Total Characters',
      value: (
        stats?.total_characters ?? 0
      ).toLocaleString(),
      icon: AlignLeft
    },
    {
      label: 'PDF Storage',
      value: formatBytes(
        stats?.total_storage_bytes ?? 0
      ),
      icon: HardDrive
    }
  ]


  return (

    <section className="kr-page">

      {/* Repository Header */}

      <header className="kr-header">

        <div className="kr-header-left">

          <button
            className="kr-icon-button"
            onClick={onBack}
            aria-label="Back to chat"
            title="Back to chat"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="kr-header-icon">
            <Database size={25} />
          </div>

          <div>

            <h1>Knowledge Repository</h1>

            <p>
              Manage and explore your document knowledge base.
            </p>

          </div>

        </div>

        <button
          className="kr-refresh-button"
          onClick={loadRepository}
          disabled={loading || !!selectedDocument}
        >
          <RefreshCw
            size={17}
            className={loading ? 'kr-spin' : ''}
          />
          Refresh
        </button>

      </header>


      {/* Error Message */}

      {error && (

        <div className="kr-error">

          <AlertCircle size={18} />

          <span>{error}</span>

        </div>

      )}


      {/* Repository Statistics */}

      <div className="kr-stats-grid">

        {statistics.map(item => {

          const Icon = item.icon

          return (

            <div
              className="kr-stat-card"
              key={item.label}
            >

              <div className="kr-stat-icon">
                <Icon size={22} />
              </div>

              <div>

                <span>{item.label}</span>

                <h2>{loading ? '—' : item.value}</h2>

              </div>

            </div>

          )
        })}

      </div>


      {/* Repository Document List */}

      {!selectedDocument && (

        <div className="kr-documents-section">

          <div className="kr-section-header">

            <div>

              <h2>Uploaded Documents</h2>

              <p>
                Explore your PDFs and their processed chunks.
              </p>

            </div>

            <div className="kr-search">

              <Search size={18} />

              <input
                type="text"
                placeholder="Search documents..."
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
              />

            </div>

          </div>


          {loading ? (

            <div className="kr-empty">

              <LoaderCircle
                size={30}
                className="kr-spin"
              />

              <p>Loading knowledge repository...</p>

            </div>

          ) : filteredDocuments.length === 0 ? (

            <div className="kr-empty">

              <FileText size={40} />

              <h3>
                {search
                  ? 'No matching documents'
                  : 'No documents uploaded'}
              </h3>

              <p>
                {search
                  ? 'Try searching with another filename.'
                  : 'Upload a PDF from the chat dashboard.'}
              </p>

            </div>

          ) : (

            <div className="kr-table-wrapper">

              <table className="kr-table">

                <thead>

                  <tr>
                    <th>Document Name</th>
                    <th>File Size</th>
                    <th>Chunks</th>
                    <th>Characters</th>
                    <th>Uploaded At</th>
                    <th>Action</th>
                  </tr>

                </thead>

                <tbody>

                  {filteredDocuments.map(document => (

                    <tr key={document.document_id}>

                      <td>

                        <div className="kr-file-name">

                          <FileText size={21} />

                          <span>
                            {document.filename}
                          </span>

                        </div>

                      </td>

                      <td>
                        {formatBytes(document.file_size)}
                      </td>

                      <td>
                        {document.total_chunks}
                      </td>

                      <td>
                        {(document.total_characters ?? 0)
                          .toLocaleString()}
                      </td>

                      <td>
                        {formatDate(document.created_at)}
                      </td>

                      <td>

                        <button
                          className="kr-view-button"
                          onClick={() =>
                            viewChunks(document)
                          }
                        >

                          <Layers size={16} />

                          View Chunks

                        </button>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          )}

        </div>

      )}


      {/* PDF Chunk Explorer */}

      {selectedDocument && (

        <div className="kr-explorer">

          <button
            className="kr-back-button"
            onClick={closeChunkExplorer}
          >
            <ArrowLeft size={17} />
            Back to Repository
          </button>


          <div className="kr-explorer-header">

            <div className="kr-header-icon">
              <Layers size={25} />
            </div>

            <div>

              <h2>PDF Chunk Explorer</h2>

              <p>{selectedDocument.filename}</p>

            </div>

          </div>


          <div className="kr-document-summary">

            <div>

              <span>Total Chunks</span>

              <strong>
                {selectedDocument.total_chunks}
              </strong>

            </div>

            <div>

              <span>Total Characters</span>

              <strong>
                {selectedDocument.total_characters}
              </strong>

            </div>

            <div>

              <span>File Size</span>

              <strong>
                {formatBytes(selectedDocument.file_size)}
              </strong>

            </div>

          </div>


          {/* Chunking Pipeline */}

          <div className="kr-pipeline">

            <div>
              <FileText size={20} />
              PDF Document
            </div>

            <span>→</span>

            <div>
              <AlignLeft size={20} />
              Text Extraction
            </div>

            <span>→</span>

            <div>
              <Layers size={20} />
              Text Chunking
            </div>

            <span>→</span>

            <div>
              <Database size={20} />
              Vector Storage
            </div>

          </div>


          {chunkLoading ? (

            <div className="kr-empty">

              <LoaderCircle
                size={30}
                className="kr-spin"
              />

              <p>Loading document chunks...</p>

            </div>

          ) : chunks.length === 0 ? (

            <div className="kr-empty">

              <Layers size={35} />

              <p>No chunks available.</p>

            </div>

          ) : (

            <div className="kr-chunks-list">

              {chunks.map(chunk => {

                const isExpanded =
                  expandedChunks.includes(chunk.chunk_id)

                return (

                  <article
                    className="kr-chunk-card"
                    key={chunk.chunk_id}
                  >

                    <div className="kr-chunk-header">

                      <div className="kr-chunk-title">

                        <div className="kr-chunk-number">
                          {String(chunk.chunk_id)
                            .padStart(2, '0')}
                        </div>

                        <div>

                          <h3>
                            Chunk {chunk.chunk_id}
                          </h3>

                          <p>
                            {chunk.character_count} characters
                          </p>

                        </div>

                      </div>

                      <div className="kr-chunk-actions">

                        <span className="kr-vector-label">

                          {chunk.embedding_dimensions
                            ? `${chunk.embedding_dimensions} dimensions`
                            : 'Dimensions unavailable'}

                        </span>

                        <button
                          className="kr-icon-button"
                          onClick={() => copyChunk(chunk)}
                          title="Copy chunk text"
                          aria-label="Copy chunk text"
                        >

                          {copiedChunk === chunk.chunk_id
                            ? <Check size={17} />
                            : <Copy size={17} />}

                        </button>

                        <button
                          className="kr-icon-button"
                          onClick={() =>
                            toggleChunk(chunk.chunk_id)
                          }
                          aria-expanded={isExpanded}
                          aria-label="Toggle chunk text"
                        >

                          {isExpanded
                            ? <ChevronUp size={20} />
                            : <ChevronDown size={20} />}

                        </button>

                      </div>

                    </div>


                    {/* Actual extracted chunk text */}

                    <div className="kr-chunk-content">

                      {isExpanded
                        ? chunk.text
                        : `${chunk.text.slice(0, 180)}${
                            chunk.text.length > 180
                              ? '...'
                              : ''
                          }`}

                    </div>


                    <div className="kr-chunk-footer">

                      <span>
                        {formatDate(chunk.created_at)}
                      </span>

                      <button
                        onClick={() =>
                          toggleChunk(chunk.chunk_id)
                        }
                      >

                        {isExpanded
                          ? 'Show Less'
                          : 'View Full Chunk'}

                      </button>

                    </div>

                  </article>

                )
              })}

            </div>

          )}

        </div>

      )}

    </section>

  )
}