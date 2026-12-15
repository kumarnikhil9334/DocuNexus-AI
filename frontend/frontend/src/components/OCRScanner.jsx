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
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8002'
).replace(/\/+$/, '')

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_IMAGE_SIZE = 3 * 1024 * 1024

async function encodeJPEG(source, width, height) {
  const canvas = document.createElement('canvas')

  let scale = Math.min(1, 2200 / Math.max(width, height))

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('Image processing unavailable.')
    }

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)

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

    if (blob && blob.size <= MAX_IMAGE_SIZE) {
      return blob
    }

    scale *= 0.8
  }

  throw new Error('Unable to compress image.')
}

async function convertImage(file) {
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
      image.naturalHeight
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

export default function OCRScanner({ token, disabled }) {
  const [mode, setMode] = useState('pdf')
  const [file, setFile] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraBusy, setCameraBusy] = useState(false)

  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const requestRef = useRef(null)
  const cameraVersion = useRef(0)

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

  const resetScanner = () => {
    requestRef.current?.abort()
    requestRef.current = null

    stopCamera()

    setMode('pdf')
    setFile(null)
    setResult(null)
    setError('')
    setCopied(false)
    setScanning(false)
  }

  const closeScanner = () => {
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

  const changeMode = (nextMode) => {
    stopCamera()

    setMode(nextMode)
    setFile(null)
    setResult(null)
    setError('')
    setCopied(false)

    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const selectFile = (selectedFile) => {
    if (!selectedFile) return

    setError('')
    setResult(null)
    setCopied(false)
    setFile(null)

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('Maximum file size is 10 MB.')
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
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      videoRef.current.srcObject = stream

      setCameraActive(true)

      await videoRef.current.play()

    } catch (err) {
      if (version === cameraVersion.current) {
        stopCamera()
        setError(
          'Unable to open camera. Check browser permission and camera availability.'
        )
      }
    } finally {
      if (version === cameraVersion.current) {
        setCameraBusy(false)
      }
    }
  }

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
        video.videoHeight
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
        setError(err.message || 'Unable to capture photo.')
        setCameraBusy(false)
      }
    }
  }

  const scanDocument = async () => {
    if (!file || scanning || requestRef.current) return

    if (!token) {
      setError('Please sign in again.')
      return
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
          : await convertImage(file)

      if (controller.signal.aborted) return

      const formData = new FormData()
      formData.append('file', uploadFile)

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

      const data = await response.json()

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
        setError(err.message || 'Unable to scan document.')
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null
        setScanning(false)
      }
    }
  }

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(result?.text || '')
      setCopied(true)
    } catch {
      setError('Unable to copy extracted text.')
    }
  }

  return (
    <>
      <button
        type="button"
        className="ocr-scanner-trigger"
        disabled={disabled}
        onClick={() => dialogRef.current?.showModal()}
      >
        <ScanSearch size={17} />
        OCR Scanner
      </button>

      <dialog
        ref={dialogRef}
        className="ocr-scanner-dialog"
        onClose={resetScanner}
        onCancel={(event) => {
          event.preventDefault()
          closeScanner()
        }}
        aria-label="Intelligent OCR Scanner"
      >
        <div className="ocr-scanner-header">
          <div className="ocr-header-info">
            <div className="ocr-header-icon">
              <ScanSearch size={25} />
            </div>

            <div>
              <h2>Intelligent OCR Scanner</h2>
              <p>Extract text from documents and images</p>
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

        <div className="ocr-scanner-body">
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
                {file ? (
                  <FileText size={36} />
                ) : (
                  <UploadCloud size={36} />
                )}

                <strong>
                  {file?.name || (
                    mode === 'pdf'
                      ? 'Upload Scanned PDF'
                      : 'Upload Image'
                  )}
                </strong>

                <small>
                  {mode === 'pdf'
                    ? 'PDF · Maximum 10 MB · Up to 5 pages'
                    : 'JPG, JPEG, PNG · Maximum 10 MB'}
                </small>
              </button>
            </>
          )}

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
              : 'Scan Document'}
          </button>

          {error && (
            <div className="ocr-error" role="alert">
              {error}
            </div>
          )}

          {result && (
            <div className="ocr-result">
              <div className="ocr-success">
                <CheckCircle size={20} />
                Document processing completed
              </div>

              <div className="ocr-stats">
                <div>
                  <strong>{result.total_pages}</strong>
                  <small>Total pages</small>
                </div>
                <div>
                  <strong>{result.ocr_pages}</strong>
                  <small>OCR pages</small>
                </div>
                <div>
                  <strong>{result.text?.length || 0}</strong>
                  <small>Characters</small>
                </div>
              </div>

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

              {result.pages?.map((page) => (
                <div
                  className="ocr-page-result"
                  key={page.page_number}
                >
                  <div className="ocr-page-heading">
                    <strong>Page {page.page_number}</strong>
                    <small>{page.method}</small>
                  </div>

                  <pre>
                    {page.text || 'No visible text detected.'}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}