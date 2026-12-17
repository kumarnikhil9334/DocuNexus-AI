import { useState, useEffect } from 'react'
import { Moon, Sun } from 'lucide-react'

export default function ThemeToggle({
  themePreference,
  onThemeChange
}) {
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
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

  const isDark =
    themePreference === 'dark' ||
    (themePreference === 'system' && systemDark)

  return (
    <button
      type="button"
      className="repository-shortcut"
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      onClick={() => onThemeChange(isDark ? 'light' : 'dark')}
      style={{
        width: '38px',
        height: '38px',
        padding: 0,
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}