
import { useState } from 'react'
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  ArrowRight,
  Database,
  Files,
  ShieldCheck,
  LoaderCircle,
  AlertCircle
} from 'lucide-react'

import './Login.css'

const API_URL =
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8001'

const features = [
  {
    icon: Files,
    title: 'Multi-document workspace',
    description: 'Upload and explore multiple PDF documents.'
  },
  {
    icon: Database,
    title: 'Intelligent document search',
    description: 'Find relevant information using vector search.'
  },
  {
    icon: ShieldCheck,
    title: 'Personal knowledge repository',
    description: 'Keep your documents and conversations in one place.'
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

function BrandPanel() {
  return (
    <section className="auth-brand-panel">
      <div className="auth-brand">
        <NexusLogo size={43} />

        <div>
          <h2>DocuNexus <span>AI</span></h2>
          <small>Intelligence Studio</small>
        </div>
      </div>

      <div className="auth-hero">
        <div className="auth-hero-icon">
          <NexusLogo size={70} />
        </div>

        <span className="auth-tag">
          DOCUMENT INTELLIGENCE PLATFORM
        </span>

        <h1>
          Beyond Documents.
          <span>Into Intelligence.</span>
        </h1>

        <p className="auth-description">
          A smarter way to explore your documents,
          discover insights and connect knowledge.
        </p>

        <div className="auth-features">
          {features.map(feature => {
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

      <footer className="auth-brand-footer">
        <span>DocuNexus AI</span>
        <span>Version 2.0</span>
      </footer>
    </section>
  )
}

export default function Login({ onLogin }) {
  const [isSignup, setIsSignup] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async event => {
    event.preventDefault()

    if (loading) return

    setError('')

    if (isSignup && name.trim().length < 2) {
      setError('Please enter a valid name.')
      return
    }

    setLoading(true)

    try {
      const endpoint = isSignup
        ? '/auth/register'
        : '/auth/login'

      const credentials = {
        email: email.trim().toLowerCase(),
        password
      }

      const payload = isSignup
        ? { name: name.trim(), ...credentials }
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

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        const detail = data.detail

        if (typeof detail === 'string') {
          throw new Error(detail)
        }

        if (Array.isArray(detail)) {
          throw new Error(
            detail.map(item => item.msg).join('. ')
          )
        }

        throw new Error(
          'Authentication failed. Please try again.'
        )
      }

      if (!data.access_token || !data.user) {
        throw new Error('Invalid authentication response.')
      }

      onLogin(data.access_token, data.user)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Unable to connect to the server. Please try again.'
          : err.message
      )
    } finally {
      setLoading(false)
    }
  }

  const switchAuthMode = () => {
    if (loading) return

    setIsSignup(previous => !previous)
    setPassword('')
    setShowPassword(false)
    setError('')
  }

  return (
    <main className="auth-page">
      <BrandPanel />

      <section className="auth-form-panel">
        <div className="auth-form-card">

          <div className="auth-form-logo">
            <NexusLogo size={42} />
          </div>

          <div className="auth-form-heading">
            <span className="auth-form-eyebrow">
              YOUR PERSONAL WORKSPACE
            </span>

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

          <form
            className="auth-form"
            onSubmit={handleSubmit}
          >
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

            <div className="auth-field">
              <label htmlFor="auth-password">
                Password
              </label>

              <div className="auth-input">
                <Lock size={18} />

                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  minLength={isSignup ? 8 : 1}
                  maxLength={128}
                  autoComplete={
                    isSignup
                      ? 'new-password'
                      : 'current-password'
                  }
                  disabled={loading}
                  onChange={event =>
                    setPassword(event.target.value)
                  }
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  aria-label={
                    showPassword
                      ? 'Hide password'
                      : 'Show password'
                  }
                  aria-pressed={showPassword}
                  onClick={() =>
                    setShowPassword(previous => !previous)
                  }
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>
              </div>

              {isSignup && (
                <small className="auth-field-hint">
                  Use at least 8 characters.
                </small>
              )}
            </div>

            {error && (
              <div className="auth-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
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

          <div className="auth-switch">
            <span>
              {isSignup
                ? 'Already have an account?'
                : "Don't have an account?"}
            </span>

            <button
              type="button"
              disabled={loading}
              onClick={switchAuthMode}
            >
              {isSignup ? 'Sign in' : 'Create account'}
            </button>
          </div>

          <div className="auth-security">
            <ShieldCheck size={16} />
            <span>Authenticated personal workspace</span>
          </div>
        </div>

        <footer className="auth-form-footer">
          © 2026 DocuNexus AI
        </footer>
      </section>
    </main>
  )
}
