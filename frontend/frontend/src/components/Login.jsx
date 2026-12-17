import { useRef, useState } from 'react'
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  ArrowRight,
  ArrowLeft,
  Files,
  FileText,
  Database,
  ScanSearch,
  MessageSquare,
  ShieldCheck,
  LoaderCircle,
  AlertCircle,
  Check,
  Sparkles
} from 'lucide-react'

import './Login.css'

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8002'
).replace(/\/+$/, '')

const RETURNING_USER_KEY = 'docunexus-returning-user'

// PLATFORM FEATURES

const features = [
  {
    icon: Files,
    title: 'Connect your documents',
    description: 'Explore multiple PDFs together in one workspace.'
  },
  {
    icon: ScanSearch,
    title: 'Smart Scanner',
    description: 'Extract text from scanned pages, images and camera captures.'
  },
  {
    icon: MessageSquare,
    title: 'Ask your documents',
    description: 'Discover insights, compare information and get relevant answers.'
  },
  {
    icon: Database,
    title: 'Knowledge Repository',
    description: 'Organize your documents and revisit your conversations.'
  }
]

// SAMPLE DOCUMENT DEMO

const demoPages = [
  {
    title: 'Project overview',
    question: 'What is the purpose of this project?',
    answer: 'The project organizes documents into a searchable knowledge base and helps users find relevant information.'
  },
  {
    title: 'Document processing',
    question: 'How are scanned pages processed?',
    answer: 'Text is extracted from the scanned page and prepared so relevant information can be retrieved.'
  },
  {
    title: 'Knowledge retrieval',
    question: 'How does the assistant find answers?',
    answer: 'It retrieves relevant document passages and uses them as context when generating a response.'
  }
]

// DOCUNEXUS LOGO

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

      <path
        d="M29 3V14H40L29 3Z"
        fill="#F5AA23"
      />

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

// BRAND IDENTITY

function Brand({ onClick, disabled }) {
  return (
    <button
      type="button"
      className="dn-entry-brand"
      onClick={onClick}
      disabled={disabled}
      aria-label="DocuNexus AI home"
    >
      <NexusLogo size={43} />

      <div>
        <strong>
          DocuNexus <span>AI</span>
        </strong>

        <small>Intelligence Studio</small>
      </div>
    </button>
  )
}

// CURSOR FOLLOWING GLOW

function moveGlow(event) {
  if (
    window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
  ) {
    return
  }

  const element = event.currentTarget
  const bounds = element.getBoundingClientRect()

  if (!bounds.width || !bounds.height) return

  element.style.setProperty(
    '--entry-x',
    `${(event.clientX - bounds.left) / bounds.width * 100}%`
  )

  element.style.setProperty(
    '--entry-y',
    `${(event.clientY - bounds.top) / bounds.height * 100}%`
  )
}

function resetGlow(event) {
  event.currentTarget.style.setProperty(
    '--entry-x',
    '50%'
  )

  event.currentTarget.style.setProperty(
    '--entry-y',
    '40%'
  )
}

// SMART SCANNER PREVIEW

function ScannerPreview({ compact = false }) {

  const [pageIndex, setPageIndex] = useState(0)

  const sample = demoPages[pageIndex]

  return (
    <div
      className={`dn-scanner-preview ${
        compact ? 'dn-scanner-compact' : ''
      }`}
    >

      <div className="dn-scanner-heading">

        <span>
          <ScanSearch size={18} />
          Smart Scanner
        </span>

        <span className="dn-preview-label">
          Sample PDF
        </span>

      </div>

      {/* ANIMATED DOCUMENT STACK */}

      <div
        className="dn-scanner-stage"
        aria-hidden="true"
      >

        <div className="dn-document-sheet dn-sheet-back-one" />

        <div className="dn-document-sheet dn-sheet-back-two" />

        <div className="dn-document-sheet dn-sheet-front">

          <div className="dn-paper-heading">
            <FileText size={20} />
            <span>PDF DOCUMENT</span>
          </div>

          <strong>{sample.title}</strong>

          <div className="dn-paper-lines">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>

          <div className="dn-scan-line" />

        </div>

        <span className="dn-scan-corner dn-corner-tl" />
        <span className="dn-scan-corner dn-corner-tr" />
        <span className="dn-scan-corner dn-corner-bl" />
        <span className="dn-scan-corner dn-corner-br" />

      </div>

      {/* SAMPLE SCAN RESULT */}

      <div
        className="dn-scan-result"
        aria-live="polite"
      >

        <div className="dn-scan-file">

          <FileText size={19} />

          <div>
            <strong>Sample_Project.pdf</strong>

            <small>
              Page {pageIndex + 1} of {demoPages.length}
            </small>
          </div>

          <span className="dn-scan-success">
            <Check size={15} />
          </span>

        </div>

        {!compact && (

          <div className="dn-demo-answer">

            <small>
              <Sparkles size={14} />
              Example answer
            </small>

            <p className="dn-demo-question">
              {sample.question}
            </p>

            <p>{sample.answer}</p>

          </div>

        )}

      </div>

      {/* INTERACTIVE DEMO CONTROLS */}

      {!compact && (

        <div className="dn-demo-controls">

          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() =>
              setPageIndex(previous => previous - 1)
            }
            aria-label="Previous sample page"
          >
            <ArrowLeft size={16} />
            Previous
          </button>

          <span>
            {pageIndex + 1} / {demoPages.length}
          </span>

          <button
            type="button"
            disabled={pageIndex === demoPages.length - 1}
            onClick={() =>
              setPageIndex(previous => previous + 1)
            }
            aria-label="Next sample page"
          >
            Next
            <ArrowRight size={16} />
          </button>

        </div>

      )}

    </div>
  )
}

// PREMIUM LANDING PAGE

function LandingPage({ onSignin, onSignup }) {

  const demoRef = useRef(null)

  const openDemo = () => {

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    demoRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center'
    })

    demoRef.current?.focus({
      preventScroll: true
    })
  }

  return (

    <main className="dn-landing">

      {/* LANDING HERO */}

      <section
        className="dn-landing-hero"
        onPointerMove={moveGlow}
        onPointerLeave={resetGlow}
      >

        <div className="dn-landing-copy">

          <h1>
            Turn documents into
            <span>intelligence.</span>
          </h1>

          <p>
            Scan your documents, find the information
            that matters and converse with your PDFs
            in a single intelligent workspace.
          </p>

          <div className="dn-landing-actions">

            <button
              type="button"
              className="dn-entry-primary"
              onClick={onSignup}
            >
              Start exploring
              <ArrowRight size={19} />
            </button>

            <button
              type="button"
              className="dn-entry-secondary"
              onClick={openDemo}
            >
              Try demo
            </button>

          </div>

          <div className="dn-landing-signin">

            Already have an account?

            <button
              type="button"
              onClick={onSignin}
            >
              Sign in
            </button>

          </div>

        </div>

        {/* SMART SCANNER SHOWCASE */}

        <div
          className="dn-landing-demo"
          ref={demoRef}
          tabIndex={-1}
          aria-label="Interactive sample document preview"
        >

          <ScannerPreview />

          <small className="dn-demo-note">
            Illustrative preview. No files are uploaded
            in this demo.
          </small>

        </div>

      </section>

      {/* PLATFORM CAPABILITIES */}

      <section className="dn-landing-features">

        <h2>
          One workspace. Every document.
        </h2>

        <div className="dn-feature-grid">

          {features.map(feature => {

            const Icon = feature.icon

            return (

              <article
                className="dn-feature-card"
                key={feature.title}
              >

                <div className="dn-feature-icon">
                  <Icon size={24} />
                </div>

                <h3>{feature.title}</h3>

                <p>{feature.description}</p>

              </article>

            )
          })}

        </div>

      </section>

      {/* LANDING FOOTER */}

      <footer className="dn-landing-footer">

        <span>© 2026 DocuNexus AI</span>

        <button
          type="button"
          className="dn-entry-secondary"
          onClick={onSignup}
        >
          Create account
          <ArrowRight size={16} />
        </button>

      </footer>

    </main>

  )
}

// AUTHENTICATION BRAND PANEL

function BrandPanel() {

  return (

    <section
      className="auth-brand-panel dn-auth-brand-panel"
      onPointerMove={moveGlow}
      onPointerLeave={resetGlow}
    >

      <div className="auth-hero">

        <h1>
          Beyond Documents.
          <span>Into Intelligence.</span>
        </h1>

        <p className="auth-description">
          Understand, compare and explore your
          documents with DocuNexus AI.
        </p>

        <ScannerPreview compact />

        <div className="auth-features">

          {features.slice(0, 3).map(feature => {

            const Icon = feature.icon

            return (

              <div
                className="auth-feature"
                key={feature.title}
              >

                <div className="auth-feature-icon">
                  <Icon size={21} />
                </div>

                <div className="auth-feature-content">

                  <strong>{feature.title}</strong>

                  <p>{feature.description}</p>

                </div>

              </div>

            )
          })}

        </div>

      </div>

    </section>

  )
}

// REUSABLE PASSWORD COMPONENT

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  onToggle,
  isSignup,
  loading,
  invalid = false,
  describedBy
}) {

  return (

    <div className="auth-field">

      <label htmlFor={id}>
        {label}
      </label>

      <div
        className={`auth-input ${
          invalid ? 'dn-input-invalid' : ''
        }`}
      >

        <Lock size={18} />

        <input
          id={id}
          name={
            id === 'auth-confirm-password'
              ? 'confirmPassword'
              : 'password'
          }
          type={visible ? 'text' : 'password'}
          placeholder={
            id === 'auth-confirm-password'
              ? 'Enter your password again'
              : 'Enter your password'
          }
          value={value}
          minLength={isSignup ? 8 : 1}
          maxLength={128}
          autoComplete={
            isSignup
              ? 'new-password'
              : 'current-password'
          }
          disabled={loading}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={event =>
            onChange(event.target.value)
          }
          required
        />

        <button
          type="button"
          className="password-toggle"
          aria-label={`${
            visible ? 'Hide' : 'Show'
          } ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={onToggle}
          disabled={loading}
        >

          {visible
            ? <EyeOff size={18} />
            : <Eye size={18} />}

        </button>

      </div>

      {id === 'auth-password' && isSignup && (

        <small
          id="dn-password-hint"
          className="auth-field-hint"
        >
          Use at least 8 characters.
        </small>

      )}

      {id === 'auth-confirm-password' && invalid && (

        <small
          id="dn-confirm-hint"
          className="dn-password-mismatch"
        >
          Passwords do not match.
        </small>

      )}

    </div>

  )
}

// MAIN LOGIN COMPONENT

export default function Login({ onLogin }) {

  // Remember returning users without storing credentials.

  const [view, setView] = useState(() => {

    try {

      return localStorage.getItem(
        RETURNING_USER_KEY
      ) === 'yes'
        ? 'signin'
        : 'landing'

    } catch {

      return 'landing'

    }
  })

  const isSignup = view === 'signup'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [
    confirmPassword,
    setConfirmPassword
  ] = useState('')

  const [
    showPassword,
    setShowPassword
  ] = useState(false)

  const [
    showConfirmPassword,
    setShowConfirmPassword
  ] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const requestInProgress = useRef(false)

  const passwordMismatch = Boolean(
    isSignup &&
    confirmPassword &&
    password !== confirmPassword
  )

  // PAGE NAVIGATION

  const changeView = nextView => {

    if (loading || requestInProgress.current) {
      return
    }

    setView(nextView)

    setPassword('')
    setConfirmPassword('')

    setShowPassword(false)
    setShowConfirmPassword(false)

    setError('')

    window.scrollTo({
      top: 0,
      behavior: 'auto'
    })
  }

  // AUTHENTICATION API

  const handleSubmit = async event => {

    event.preventDefault()

    if (
      loading ||
      requestInProgress.current ||
      view === 'landing'
    ) return

    setError('')

    // FULL NAME VALIDATION

    if (
      isSignup &&
      name.trim().length < 2
    ) {

      setError('Please enter a valid name.')
      return

    }

    // PASSWORD VALIDATION

    if (
      isSignup &&
      password.length < 8
    ) {

      setError(
        'Password must contain at least 8 characters.'
      )

      return

    }

    // CONFIRM PASSWORD VALIDATION

    if (
      isSignup &&
      password !== confirmPassword
    ) {

      setError('Passwords do not match.')

      return

    }

    requestInProgress.current = true

    setLoading(true)

    try {

      const endpoint = isSignup
        ? '/auth/register'
        : '/auth/login'

      const credentials = {

        email: email.trim().toLowerCase(),

        password

      }

      // Confirm password is frontend-only.

      const payload = isSignup
        ? {
            name: name.trim(),
            ...credentials
          }
        : credentials

      const response = await fetch(
        `${API_URL}${endpoint}`,
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json'
          },

          body: JSON.stringify(payload)
        }
      )

      const data = await response.json().catch(
        () => ({})
      )

      // API ERROR HANDLING

      if (!response.ok) {

        const detail = data.detail

        if (typeof detail === 'string') {

          throw new Error(detail)

        }

        if (Array.isArray(detail)) {

          throw new Error(
            detail
              .map(item =>
                item.msg || 'Invalid input.'
              )
              .join('. ')
          )

        }

        throw new Error(
          'Authentication failed. Please try again.'
        )

      }

      if (!data.access_token || !data.user) {

        throw new Error(
          'Invalid authentication response.'
        )

      }

      // Remember preferred entry page.

      try {

        localStorage.setItem(
          RETURNING_USER_KEY,
          'yes'
        )

      } catch {

        // Authentication still works without browser storage.

      }

      // OPEN AUTHENTICATED DASHBOARD

      onLogin(
        data.access_token,
        data.user
      )

    } catch (err) {

      setError(
        err instanceof TypeError
          ? 'Unable to connect to the server. Please try again.'
          : err.message
      )

    } finally {

      requestInProgress.current = false

      setLoading(false)

    }
  }

  // MAIN USER INTERFACE

  return (

    <div className="dn-entry">

      {/* PRODUCT NAVIGATION */}

      <header className="dn-entry-header">

        <Brand
          onClick={() => changeView('landing')}
          disabled={loading}
        />

        <nav
          className="dn-entry-nav"
          aria-label="Account navigation"
        >

          <button
            type="button"
            className="dn-entry-secondary"
            disabled={loading}
            onClick={() => changeView('signin')}
          >
            Sign in
          </button>

          <button
            type="button"
            className="dn-entry-primary"
            disabled={loading}
            onClick={() => changeView('signup')}
          >
            Create account
          </button>

        </nav>

      </header>

      {/* LANDING PAGE OR AUTH PAGE */}

      {view === 'landing' ? (

        <LandingPage
          onSignin={() => changeView('signin')}
          onSignup={() => changeView('signup')}
        />

      ) : (

        <main className="auth-page dn-auth-page">

          <BrandPanel />

          <section className="auth-form-panel">

            <div className="auth-form-card">

              {/* BACK TO WEBSITE */}

              <button
                type="button"
                className="dn-back-home"
                disabled={loading}
                onClick={() => changeView('landing')}
              >
                <ArrowLeft size={16} />
                Back to home
              </button>

              <div className="auth-form-logo">

                <NexusLogo size={42} />

              </div>

              {/* FORM HEADINGS */}

              <div className="auth-form-heading">

                <h2>
                  {isSignup
                    ? 'Create your account'
                    : 'Welcome back'}
                </h2>

                <p>
                  {isSignup
                    ? 'Create your workspace and start exploring.'
                    : 'Sign in to continue to your knowledge workspace.'}
                </p>

              </div>

              {/* AUTH FORM */}

              <form
                className="auth-form"
                onSubmit={handleSubmit}
              >

                {/* FULL NAME */}

                {isSignup && (

                  <div className="auth-field">

                    <label htmlFor="auth-name">
                      Full name
                    </label>

                    <div className="auth-input">

                      <User size={18} />

                      <input
                        id="auth-name"
                        name="name"
                        type="text"
                        placeholder="Enter your full name"
                        value={name}
                        minLength={2}
                        maxLength={100}
                        autoComplete="name"
                        disabled={loading}
                        onChange={event =>
                          setName(event.target.value)
                        }
                        required
                      />

                    </div>

                  </div>

                )}

                {/* EMAIL ADDRESS */}

                <div className="auth-field">

                  <label htmlFor="auth-email">
                    Email address
                  </label>

                  <div className="auth-input">

                    <Mail size={18} />

                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      placeholder="Enter your email"
                      value={email}
                      autoComplete="email"
                      disabled={loading}
                      onChange={event =>
                        setEmail(event.target.value)
                      }
                      required
                    />

                  </div>

                </div>

                {/* PASSWORD */}

                <PasswordField
                  id="auth-password"
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  visible={showPassword}
                  onToggle={() =>
                    setShowPassword(previous => !previous)
                  }
                  loading={loading}
                  isSignup={isSignup}
                  describedBy={
                    isSignup
                      ? 'dn-password-hint'
                      : undefined
                  }
                />

                {/* CONFIRM PASSWORD */}

                {isSignup && (

                  <PasswordField
                    id="auth-confirm-password"
                    label="Confirm password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    visible={showConfirmPassword}
                    onToggle={() =>
                      setShowConfirmPassword(
                        previous => !previous
                      )
                    }
                    loading={loading}
                    isSignup
                    invalid={passwordMismatch}
                    describedBy={
                      passwordMismatch
                        ? 'dn-confirm-hint'
                        : undefined
                    }
                  />

                )}

                {/* ERROR MESSAGE */}

                {error && (

                  <div
                    className="auth-error"
                    role="alert"
                  >

                    <AlertCircle size={18} />

                    <span>{error}</span>

                  </div>

                )}

                {/* SUBMIT BUTTON */}

                <button
                  type="submit"
                  className="auth-submit"
                  disabled={loading || passwordMismatch}
                >

                  {loading ? (

                    <>

                      <LoaderCircle
                        size={19}
                        className="auth-spinner"
                      />

                      <span>

                        {isSignup
                          ? 'Creating account...'
                          : 'Signing in...'}

                      </span>

                    </>

                  ) : (

                    <>

                      <span>

                        {isSignup
                          ? 'Create account'
                          : 'Sign in'}

                      </span>

                      <ArrowRight size={19} />

                    </>

                  )}

                </button>

              </form>

              {/* SWITCH BETWEEN LOGIN AND SIGNUP */}

              <div className="auth-switch">

                <span>
                  {isSignup
                    ? 'Already have an account?'
                    : "Don't have an account?"}
                </span>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    changeView(
                      isSignup
                        ? 'signin'
                        : 'signup'
                    )
                  }
                >

                  {isSignup
                    ? 'Sign in'
                    : 'Create account'}

                </button>

              </div>

              {/* AUTHENTICATED WORKSPACE */}

              <div className="auth-security">

                <ShieldCheck size={16} />

                <span>
                  Authenticated personal workspace
                </span>

              </div>

            </div>

            <footer className="auth-form-footer">

              © 2026 DocuNexus AI

            </footer>

          </section>

        </main>

      )}

    </div>

  )
}