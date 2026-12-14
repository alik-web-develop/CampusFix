import { useCallback, useEffect, useMemo, useState } from 'react'

import { ThemeContext } from './themeContextValue'

const STORAGE_KEY = 'campusfix:theme'
const VALID_MODES = ['light', 'dark', 'system']

function readStoredMode() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return VALID_MODES.includes(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

function resolveMode(mode) {
  if (mode !== 'system') return mode
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    'content',
    theme === 'dark' ? '#181513' : '#F6F1EA',
  )
}

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState(readStoredMode)

  const updateTheme = useCallback((nextMode) => {
    if (!VALID_MODES.includes(nextMode)) return
    setMode(nextMode)
    try {
      window.localStorage.setItem(STORAGE_KEY, nextMode)
    } catch {
      // Theme selection remains available for the current page when storage is disabled.
    }
  }, [])

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    const applyResolvedTheme = () => applyTheme(resolveMode(mode))
    applyResolvedTheme()

    if (mode !== 'system' || !media) return undefined
    media.addEventListener?.('change', applyResolvedTheme)
    return () => media.removeEventListener?.('change', applyResolvedTheme)
  }, [mode])

  const value = useMemo(() => ({ mode, setMode: updateTheme }), [mode, updateTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

