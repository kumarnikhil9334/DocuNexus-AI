import { useEffect, useRef, useState } from 'react'
import {
  Paperclip,
  FileText,
  Image as ImageIcon,
  Camera,
  X,
  LoaderCircle
} from 'lucide-react'

import './AttachmentMenu.css'
import './OCRScanner.css'

function makeImagePdf(jpeg, width, height, filename) {
  const encoder = new TextEncoder()
  const parts = []
  const offsets = [0]

  let size = 0

  function add(value) {
    const bytes =
      typeof value === 'string'
        ? encoder.encode(value)
        : value

    parts.push(bytes)
    size += bytes.byteLength
  }

  function object(number, body) {
    offsets[number] = size

    add(
      number + ' 0 obj\n' +
      body +
      '\nendobj\n'
    )
  }

  add('%PDF-1.4\n')

  object(
    1,
    '<< /Type /Catalog /Pages 2 0 R >>'
  )

  object(
    2,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'
  )

  object(
    3,
    `<< /Type /Page /Parent 2 0 R
    /MediaBox [0 0 ${width} ${height}]
    /Resources << /XObject << /Im0 4 0 R >> >>
    /Contents 5 0 R >>`
  )

  offsets[4] = size

  add(
    `4 0 obj
<< /Type /XObject /Subtype /Image
/Width ${width} /Height ${height}
/ColorSpace /DeviceRGB
/BitsPerComponent 8
/Filter /DCTDecode
/Length ${jpeg.byteLength} >>
stream\n`
  )

  add(jpeg)
  add('\nendstream\nendobj\n')

  const drawing =
    `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`

  object(
    5,
    `<< /Length ${encoder.encode(drawing).byteLength} >>
stream\n${drawing}endstream`
  )

  const xref = size

  add('xref\n0 6\n0000000000 65535 f \n')

  for (let i = 1; i <= 5; i++) {
    add(
      String(offsets[i]).padStart(10, '0') +
      ' 00000 n \n'
    )
  }

  add(
    `trailer
<< /Size 6 /Root 1 0 R >>
startxref
${xref}
%%EOF\n`
  )

  return new File(
    parts,
    filename,
    { type: 'application/pdf' }
  )
}

async function sourceToPdf(source, width, height, name) {
  const canvas = document.createElement('canvas')

  let scale = Math.min(
    1,
    2200 / Math.max(width, height)
  )

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = Math.max(
      1,
      Math.round(width * scale)
    )

    canvas.height = Math.max(
      1,
      Math.round(height * scale)
    )

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('Image processing unavailable.')
    }

    context.fillStyle = '#ffffff'

    context.fillRect(
      0,
      0,
      canvas.width,
      canvas.height
    )

    context.drawImage(
      source,
      0,
      0,
      canvas.width,
      canvas.height
    )

    const blob = await new Promise(resolve =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    )

    if (blob && blob.size <= 3 * 1024 * 1024) {
      return makeImagePdf(
        new Uint8Array(await blob.arrayBuffer()),
        canvas.width,
        canvas.height,
        name
      )
    }

    scale *= 0.8
  }

  throw new Error('Unable to compress image.')
}

export default function AttachmentMenu({
  disabled,
  onPdf,
  onFiles,
  onError
}) {
  const [open, setOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraError, setCameraError] = useState('')

  const menuRef = useRef(null)
  const imageRef = useRef(null)
  const dialogRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const versionRef = useRef(0)

  const latest = useRef({
    disabled,
    onFiles,
    onError
  })

  useEffect(() => {
    latest.current = {
      disabled,
      onFiles,
      onError
    }
  }, [disabled, onFiles, onError])

  useEffect(() => {
    const outside = event => {
      if (!menuRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    const escape = event => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)

    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)

      versionRef.current += 1

      streamRef.current?.getTracks().forEach(
        track => track.stop()
      )
    }
  }, [])

  const approveOCR = () =>
    window.confirm(
      'This image will be attached as a scanned PDF. During upload, its image may be sent to Groq Vision for OCR. Continue?'
    )

  const attachImage = async file => {
    if (!file || processing || disabled) return

    if (!/\.(jpg|jpeg|png)$/i.test(file.name)) {
      onError('Please select a JPG or PNG image.')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      onError('Maximum image size is 10 MB.')
      return
    }

    if (!approveOCR()) return

    setProcessing(true)
    onError('')

    const version = ++versionRef.current
    const url = URL.createObjectURL(file)

    try {
      const image = new window.Image()

      await new Promise((resolve, reject) => {
        image.onload = resolve

        image.onerror = () =>
          reject(new Error('Unable to open image.'))

        image.src = url
      })

      const pdf = await sourceToPdf(
        image,
        image.naturalWidth,
        image.naturalHeight,
        file.name.replace(/\.[^.]+$/, '') + '_OCR.pdf'
      )

      if (version !== versionRef.current) return

      if (latest.current.disabled) {
        throw new Error('Please wait for the current task to finish.')
      }

      latest.current.onFiles([pdf])

    } catch (error) {
      if (version === versionRef.current) {
        latest.current.onError(error.message)
      }
    } finally {
      URL.revokeObjectURL(url)

      if (version === versionRef.current) {
        setProcessing(false)
      }
    }
  }

  const stopCamera = () => {
    versionRef.current += 1

    streamRef.current?.getTracks().forEach(
      track => track.stop()
    )

    streamRef.current = null

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    setCameraReady(false)
    setProcessing(false)
  }

  const closeCamera = () => {
    stopCamera()
    dialogRef.current?.close()
  }

  const openCamera = async () => {
    setOpen(false)
    setCameraError('')
    setCameraReady(false)

    dialogRef.current?.showModal()

    const version = ++versionRef.current

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera is unavailable.')
      }

      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        })

      if (
        version !== versionRef.current ||
        !dialogRef.current?.open ||
        !videoRef.current
      ) {
        stream.getTracks().forEach(
          track => track.stop()
        )

        return
      }

      streamRef.current = stream
      videoRef.current.srcObject = stream

      await videoRef.current.play()

      if (version === versionRef.current) {
        setCameraReady(true)
      }

    } catch {
      if (version === versionRef.current) {
        stopCamera()

        setCameraError(
          'Unable to access camera. Please check browser permissions.'
        )
      }
    }
  }

  const capturePhoto = async () => {
    const video = videoRef.current

    if (
      !video?.videoWidth ||
      !video?.videoHeight ||
      processing
    ) {
      return
    }

    if (!approveOCR()) return

    setProcessing(true)

    const version = versionRef.current

    try {
      const pdf = await sourceToPdf(
        video,
        video.videoWidth,
        video.videoHeight,
        `Camera_${Date.now()}_OCR.pdf`
      )

      if (version !== versionRef.current) return

      if (latest.current.disabled) {
        throw new Error('Please wait for the current task to finish.')
      }

      latest.current.onFiles([pdf])

      closeCamera()

    } catch (error) {
      if (version === versionRef.current) {
        setCameraError(error.message)
        setProcessing(false)
      }
    }
  }

  return (
    <div
      className="smart-attachment"
      ref={menuRef}
    >
      <input
        type="file"
        ref={imageRef}
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        disabled={disabled || processing}
        hidden
        onChange={event => {
          const file = event.target.files?.[0]

          event.target.value = ''

          attachImage(file)
        }}
      />

      <button
        type="button"
        className="attachment-button"
        title="Attach documents or images"
        aria-label="Open attachment menu"
        aria-expanded={open}
        disabled={disabled || processing}
        onClick={() => setOpen(previous => !previous)}
      >
        {processing
          ? <LoaderCircle size={20} className="ocr-spin" />
          : <Paperclip size={20} />}
      </button>

      {open && (
        <div className="smart-attachment-menu">

          <div className="smart-attachment-heading">
            Attach to conversation
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onPdf()
            }}
          >
            <FileText size={19} />

            <span>
              <strong>Upload PDF</strong>
              <small>Select PDF documents</small>
            </span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              imageRef.current?.click()
            }}
          >
            <ImageIcon size={19} />

            <span>
              <strong>Upload Image</strong>
              <small>JPG, JPEG, PNG</small>
            </span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={openCamera}
          >
            <Camera size={19} />

            <span>
              <strong>Take Photo</strong>
              <small>Capture a document</small>
            </span>
          </button>

        </div>
      )}

      <dialog
        ref={dialogRef}
        className="ocr-scanner-dialog"
        aria-label="Capture document"
        onClose={stopCamera}
        onCancel={event => {
          event.preventDefault()
          closeCamera()
        }}
      >
        <div className="ocr-scanner-header">
          <div className="ocr-header-info">
            <div className="ocr-header-icon">
              <Camera size={24} />
            </div>

            <div>
              <h2>Capture Document</h2>
              <p>Position your document in the camera</p>
            </div>
          </div>

          <button
            type="button"
            className="ocr-close-button"
            onClick={closeCamera}
            aria-label="Close camera"
          >
            <X size={20} />
          </button>
        </div>

        <div className="ocr-scanner-body">
          <video
            ref={videoRef}
            className="ocr-camera-video"
            autoPlay
            playsInline
            muted
          />

          {cameraError && (
            <div className="ocr-error">
              {cameraError}
            </div>
          )}

          {!cameraReady && !cameraError && (
            <p>Opening camera...</p>
          )}

          <button
            type="button"
            className="ocr-scan-button"
            disabled={!cameraReady || processing}
            onClick={capturePhoto}
          >
            {processing
              ? <LoaderCircle size={18} className="ocr-spin" />
              : <Camera size={18} />}

            {processing
              ? 'Preparing document...'
              : 'Capture & Attach'}
          </button>
        </div>
      </dialog>
    </div>
  )
}