import { useEffect, useRef, useState } from 'react'

import {
  ScanSearch,
  FileText,
  Image as ImageIcon,
  Camera,
  UploadCloud,
  LoaderCircle,
  CheckCircle,
  Copy,
  X,
  VideoOff
} from 'lucide-react'

import './OCRScanner.css'

const API_URL = (
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8002'
).replace(/\/+$/, '')

const MAX_SOURCE_IMAGE_SIZE = 10 * 1024 * 1024

const DEFAULT_LIMITS = {
  max_pdf_mb: Number(import.meta.env.VITE_MAX_PDF_MB) || 100,
  max_pdf_pages: 10000,
  max_scan_pages: 25,
  max_image_bytes: 3000000
}

const rangeInputStyle = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
  padding: '10px',
  border: '1px solid #8ca89e',
  borderRadius: '8px',
  color: 'inherit',
  background: 'transparent',
  font: 'inherit'
}

// IMAGE COMPRESSION

async function encodeJPEG(
  source,
  width,
  height,
  maxImageSize
) {
  const canvas = document.createElement('canvas')

  let scale = Math.min(
    1,
    2200 / Math.max(width, height)
  )

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = Math.max(
      1, Math.round(width * scale)
    )

    canvas.height = Math.max(
      1, Math.round(height * scale)
    )

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('Image processing unavailable.')
    }

    context.fillStyle = '#ffffff'

    context.fillRect(
      0, 0, canvas.width, canvas.height
    )

    context.drawImage(
      source,
      0,
      0,
      canvas.width,
      canvas.height
    )

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    })

    if (blob && blob.size <= maxImageSize) {
      return blob
    }

    scale *= 0.8
  }

  throw new Error('Unable to compress image.')
}

async function convertImage(file, maxImageSize) {
  const url = URL.createObjectURL(file)

  try {
    const image = new window.Image()

    await new Promise((resolve, reject) => {
      image.onload = resolve

      image.onerror = () =>
        reject(new Error('Unable to read image.'))

      image.src = url
    })

    const blob = await encodeJPEG(
      image,
      image.naturalWidth,
      image.naturalHeight,
      maxImageSize
    )

    return new File(
      [blob],
      file.name.replace(/\.[^.]+$/, '') + '.jpg',
      { type: 'image/jpeg' }
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

// SMART SCANNER COMPONENT

export default function OCRScanner({ token, disabled }) {
  const [mode, setMode] = useState('pdf')
  const [file, setFile] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraBusy, setCameraBusy] = useState(false)

  const [limits, setLimits] = useState(DEFAULT_LIMITS)

  const [fromPage, setFromPage] = useState('1')
  const [toPage, setToPage] = useState('')

  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const requestRef = useRef(null)
  const cameraVersion = useRef(0)

  // LOAD BACKEND LIMITS

  useEffect(() => {
    if (!token) return

    const controller = new AbortController()

    fetch(`${API_URL}/ocr/limits`, {
      headers: {
        Authorization: `Bearer ${token}`
      },
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error('Unable to load OCR limits')
        }

        return response.json()
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLimits({
            ...DEFAULT_LIMITS,
            ...data
          })
        }
      })
      .catch(() => {
        // Backend upload validation remains authoritative
      })

    return () => controller.abort()
  }, [token])

  // RESET PAGE RANGE

  const resetRange = () => {
    setFromPage('1')
    setToPage('')
  }

  // STOP CAMERA

  const stopCamera = () => {
    cameraVersion.current += 1

    streamRef.current?.getTracks().forEach(
      (track) => track.stop()
    )

    streamRef.current = null

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    setCameraActive(false)
    setCameraBusy(false)
  }

  // RESET SCANNER

  const resetScanner = () => {
    requestRef.current?.abort()
    requestRef.current = null

    stopCamera()
    resetRange()

    setMode('pdf')
    setFile(null)
    setResult(null)
    setError('')
    setCopied(false)
    setScanning(false)
  }

  // CLOSE SCANNER

  const closeScanner = () => {
    if (scanning) {
      const approved = window.confirm(
        'Close the scanner? Server-side processing may continue.'
      )

      if (!approved) return
    }

    dialogRef.current?.close()

    resetScanner()
  }

  useEffect(() => {
    return () => {
      cameraVersion.current += 1

      requestRef.current?.abort()

      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      )
    }
  }, [])

  // CHANGE SCANNING MODE

  const changeMode = (nextMode) => {
    stopCamera()
    resetRange()

    setMode(nextMode)
    setFile(null)
    setResult(null)
    setError('')
    setCopied(false)

    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  // FILE VALIDATION

  const selectFile = (selectedFile) => {
    if (!selectedFile) return

    setError('')
    setResult(null)
    setCopied(false)
    setFile(null)

    resetRange()

    const maxSize =
      mode === 'pdf'
        ? limits.max_pdf_mb * 1024 * 1024
        : MAX_SOURCE_IMAGE_SIZE

    const maxMB =
      mode === 'pdf'
        ? limits.max_pdf_mb
        : 10

    if (selectedFile.size === 0) {
      setError('Selected file is empty.')
      return
    }

    if (selectedFile.size > maxSize) {
      setError(`Maximum file size is ${maxMB} MB.`)
      return
    }

    const filename = selectedFile.name.toLowerCase()

    const valid =
      mode === 'pdf'
        ? filename.endsWith('.pdf')
        : /\.(jpg|jpeg|png)$/.test(filename)

    if (!valid) {
      setError('Please select a supported file.')
      return
    }

    setFile(selectedFile)
  }

  // START CAMERA

  const startCamera = async () => {
    setError('')
    setResult(null)
    setFile(null)

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is unavailable in this browser.')
      return
    }

    stopCamera()

    const version = cameraVersion.current

    setCameraBusy(true)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      })

      if (
        version !== cameraVersion.current ||
        !videoRef.current
      ) {
        stream.getTracks().forEach(
          (track) => track.stop()
        )

        return
      }

      streamRef.current = stream

      videoRef.current.srcObject = stream

      setCameraActive(true)

      await videoRef.current.play()

    } catch {
      if (version === cameraVersion.current) {
        stopCamera()

        setError(
          'Unable to open camera. Check camera permissions.'
        )
      }
    } finally {
      if (version === cameraVersion.current) {
        setCameraBusy(false)
      }
    }
  }

  // CAPTURE PHOTO

  const capturePhoto = async () => {
    const video = videoRef.current

    if (!video?.videoWidth || !video?.videoHeight) {
      setError('Camera is starting. Please try again.')
      return
    }

    const version = cameraVersion.current

    setCameraBusy(true)
    setError('')

    try {
      const blob = await encodeJPEG(
        video,
        video.videoWidth,
        video.videoHeight,
        limits.max_image_bytes
      )

      if (version !== cameraVersion.current) return

      const capturedFile = new File(
        [blob],
        `Camera_${Date.now()}.jpg`,
        { type: 'image/jpeg' }
      )

      setFile(capturedFile)
      setResult(null)

      stopCamera()

    } catch (err) {
      if (version === cameraVersion.current) {
        setError(
          err.message || 'Unable to capture photo.'
        )

        setCameraBusy(false)
      }
    }
  }

  // SCAN DOCUMENT

  const scanDocument = async () => {
    if (!file || scanning || requestRef.current) return

    if (!token) {
      setError('Please sign in again.')
      return
    }

    setError('')

    const start = Number(fromPage)

    const end =
      toPage === ''
        ? null
        : Number(toPage)

    if (mode === 'pdf') {
      if (
        !Number.isInteger(start) ||
        start < 1 ||
        start > limits.max_pdf_pages
      ) {
        setError('Enter a valid starting page.')
        return
      }

      if (
        end !== null &&
        (
          !Number.isInteger(end) ||
          end < start ||
          end > limits.max_pdf_pages
        )
      ) {
        setError('Enter a valid ending page.')
        return
      }

      if (
        end !== null &&
        end - start + 1 > limits.max_scan_pages
      ) {
        setError(
          `Select up to ${limits.max_scan_pages} pages per scan.`
        )

        return
      }
    }

    const approved = window.confirm(
      'Scanned document images may be sent to Groq Vision for text extraction. Continue?'
    )

    if (!approved) return

    stopCamera()

    const controller = new AbortController()

    requestRef.current = controller

    setScanning(true)
    setError('')
    setResult(null)
    setCopied(false)

    try {
      const uploadFile =
        mode === 'pdf'
          ? file
          : await convertImage(
              file,
              limits.max_image_bytes
            )

      if (controller.signal.aborted) return

      const formData = new FormData()

      formData.append('file', uploadFile)

      if (mode === 'pdf') {
        formData.append(
          'from_page',
          String(start)
        )

        if (end !== null) {
          formData.append(
            'to_page',
            String(end)
          )
        }
      }

      const response = await fetch(
        `${API_URL}/ocr/scan`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formData,
          signal: controller.signal
        }
      )

      const data = await response.json().catch(
        () => ({})
      )

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'OCR processing failed.'
        )
      }

      if (!controller.signal.aborted) {
        setResult(data)
      }

    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err.message || 'Unable to scan document.'
        )
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setScanning(false)
      }
    }
  }

  // COPY EXTRACTED TEXT

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(
        result?.text || ''
      )

      setCopied(true)

    } catch {
      setError('Unable to copy extracted text.')
    }
  }

  // SELECT NEXT PDF PAGES

  const selectNextPages = () => {
    if (!result) return

    setFromPage(
      String(result.to_page + 1)
    )

    setToPage('')
    setResult(null)
    setCopied(false)
    setError('')
  }

  return (
    <>

      {/* SMART SCANNER BUTTON */}

      <button
        type="button"
        className="ocr-scanner-trigger"
        disabled={disabled}
        onClick={() => dialogRef.current?.showModal()}
      >
        <ScanSearch size={17} />

        Smart Scanner

      </button>

      {/* SMART SCANNER MODAL */}

      <dialog
        ref={dialogRef}
        className="ocr-scanner-dialog"
        onClose={resetScanner}
        onCancel={(event) => {
          event.preventDefault()
          closeScanner()
        }}
        aria-label="Smart Scanner"
      >

        {/* HEADER */}

        <div className="ocr-scanner-header">

          <div className="ocr-header-info">

            <div className="ocr-header-icon">
              <ScanSearch size={25} />
            </div>

            <div>
              <h2>Smart Scanner</h2>

              <p>
                Scan and extract text from documents and images
              </p>
            </div>

          </div>

          <button
            type="button"
            className="ocr-close-button"
            onClick={closeScanner}
            aria-label="Close scanner"
          >
            <X size={21} />
          </button>

        </div>

        {/* SCANNER BODY */}

        <div className="ocr-scanner-body">

          {/* SOURCE OPTIONS */}

          <div className="ocr-source-options">

            <button
              type="button"
              className={mode === 'pdf' ? 'active' : ''}
              disabled={scanning}
              onClick={() => changeMode('pdf')}
              aria-pressed={mode === 'pdf'}
            >
              <FileText size={25} />
              <strong>PDF</strong>
              <small>Documents</small>
            </button>

            <button
              type="button"
              className={mode === 'image' ? 'active' : ''}
              disabled={scanning}
              onClick={() => changeMode('image')}
              aria-pressed={mode === 'image'}
            >
              <ImageIcon size={25} />
              <strong>Image</strong>
              <small>JPG, PNG</small>
            </button>

            <button
              type="button"
              className={mode === 'camera' ? 'active' : ''}
              disabled={scanning}
              onClick={() => changeMode('camera')}
              aria-pressed={mode === 'camera'}
            >
              <Camera size={25} />
              <strong>Camera</strong>
              <small>Live capture</small>
            </button>

          </div>

          {/* FILE UPLOAD */}

          {mode !== 'camera' && (
            <>

              <input
                key={mode}
                ref={inputRef}
                type="file"
                hidden
                disabled={scanning}
                accept={
                  mode === 'pdf'
                    ? '.pdf,application/pdf'
                    : '.jpg,.jpeg,.png,image/jpeg,image/png'
                }
                onChange={(event) =>
                  selectFile(event.target.files?.[0])
                }
              />

              <button
                type="button"
                className="ocr-upload-area"
                disabled={scanning}
                onClick={() => {
                  if (inputRef.current) {
                    inputRef.current.value = ''
                    inputRef.current.click()
                  }
                }}
              >

                {file
                  ? <FileText size={36} />
                  : <UploadCloud size={36} />}

                <strong>
                  {file?.name || (
                    mode === 'pdf'
                      ? 'Upload PDF'
                      : 'Upload Image'
                  )}
                </strong>

                <small>
                  {mode === 'pdf'
                    ? `PDF · Maximum ${limits.max_pdf_mb} MB · ${limits.max_pdf_pages.toLocaleString()} pages`
                    : 'JPG, JPEG, PNG · Maximum 10 MB'}
                </small>

              </button>

            </>
          )}

          {/* PDF PAGE RANGE */}

          {mode === 'pdf' && file && (
            <div
              style={{
                margin: '14px 0',
                padding: '12px',
                border: '1px solid #91a99e66',
                borderRadius: '10px'
              }}
            >

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '12px'
                }}
              >

                <label>

                  <small>From page</small>

                  <input
                    type="number"
                    min="1"
                    max={limits.max_pdf_pages}
                    value={fromPage}
                    disabled={scanning}
                    onChange={(event) =>
                      setFromPage(event.target.value)
                    }
                    style={rangeInputStyle}
                  />

                </label>

                <label>

                  <small>To page (optional)</small>

                  <input
                    type="number"
                    min="1"
                    max={limits.max_pdf_pages}
                    value={toPage}
                    placeholder="Automatic"
                    disabled={scanning}
                    onChange={(event) =>
                      setToPage(event.target.value)
                    }
                    style={rangeInputStyle}
                  />

                </label>

              </div>

              <small
                style={{
                  display: 'block',
                  marginTop: '10px',
                  opacity: 0.8
                }}
              >
                Scan up to {limits.max_scan_pages} pages
                at a time. Leave To page empty for
                automatic range selection.
              </small>

            </div>
          )}

          {/* CAMERA MODE */}

          {mode === 'camera' && (
            <div className="ocr-camera-section">

              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                hidden={!cameraActive}
                className="ocr-camera-video"
              />

              {file && !cameraActive && (
                <div className="ocr-captured-message">

                  <CheckCircle size={20} />

                  Photo captured successfully

                </div>
              )}

              {!cameraActive ? (

                <button
                  type="button"
                  className="ocr-secondary-button"
                  onClick={startCamera}
                  disabled={scanning || cameraBusy}
                >

                  {cameraBusy
                    ? <LoaderCircle className="ocr-spin" size={18} />
                    : <Camera size={18} />}

                  {cameraBusy
                    ? 'Opening camera...'
                    : file
                      ? 'Retake Photo'
                      : 'Open Camera'}

                </button>

              ) : (

                <div className="ocr-camera-controls">

                  <button
                    type="button"
                    className="ocr-secondary-button"
                    disabled={cameraBusy}
                    onClick={capturePhoto}
                  >
                    <Camera size={18} />

                    Capture Photo

                  </button>

                  <button
                    type="button"
                    className="ocr-secondary-button"
                    onClick={stopCamera}
                  >
                    <VideoOff size={18} />

                    Stop Camera

                  </button>

                </div>

              )}

            </div>
          )}

          {/* SCAN BUTTON */}

          <button
            type="button"
            className="ocr-scan-button"
            disabled={!file || scanning || cameraBusy}
            onClick={scanDocument}
          >

            {scanning ? (
              <LoaderCircle
                size={19}
                className="ocr-spin"
              />
            ) : (
              <ScanSearch size={19} />
            )}

            {scanning
              ? 'Extracting text...'
              : mode === 'pdf'
                ? 'Scan Selected Pages'
                : 'Scan Document'}

          </button>

          {/* ERROR MESSAGE */}

          {error && (
            <div className="ocr-error" role="alert">
              {error}
            </div>
          )}

          {/* SCANNED RESULTS */}

          {result && (
            <div className="ocr-result">

              <div className="ocr-success">

                <CheckCircle size={20} />

                {mode === 'pdf'
                  ? `Pages ${result.from_page}–${result.to_page} of ${result.total_pages} scanned`
                  : 'Image processing completed'}

              </div>

              {/* SCANNER STATISTICS */}

              <div className="ocr-stats">

                <div>
                  <strong>
                    {result.scanned_pages}
                  </strong>

                  <small>Scanned pages</small>
                </div>

                <div>
                  <strong>
                    {result.ocr_pages}
                  </strong>

                  <small>OCR pages</small>
                </div>

                <div>
                  <strong>
                    {result.text?.length || 0}
                  </strong>

                  <small>Characters</small>
                </div>

              </div>

              {/* COPY RESULT */}

              <div className="ocr-result-heading">

                <h3>Extracted Text</h3>

                <button
                  type="button"
                  className="ocr-copy-button"
                  onClick={copyText}
                  disabled={!result.text}
                >
                  <Copy size={15} />

                  {copied ? 'Copied' : 'Copy'}

                </button>

              </div>

              {/* PAGE RESULTS */}

              {result.pages?.map((page) => (
                <div
                  className="ocr-page-result"
                  key={page.page_number}
                >

                  <div className="ocr-page-heading">

                    <strong>
                      Page {page.page_number}
                    </strong>

                    <small>{page.method}</small>

                  </div>

                  <pre>
                    {page.text || 'No visible text detected.'}
                  </pre>

                </div>
              ))}

              {/* NEXT PAGES */}

              {mode === 'pdf' &&
                result.to_page < result.total_pages && (
                <button
                  type="button"
                  className="ocr-secondary-button"
                  onClick={selectNextPages}
                  style={{ marginTop: '12px' }}
                >
                  <ScanSearch size={18} />

                  Select Next Pages

                </button>
              )}

            </div>
          )}

        </div>

      </dialog>

    </>
  )
}