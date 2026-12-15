import { useCallback, useLayoutEffect, useMemo, useState } from 'react'

import { ThemeContext } from './themeContextValue'

const STORAGE_KEY = 'campusfix:theme'
const VALID_MODES = ['light', 'dark']

function resolveLegacySystemMode() {
  const telegramScheme = window.Telegram?.WebApp?.colorScheme
  if (telegramScheme === 'dark' || telegramScheme === 'light') return telegramScheme
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
}

function readStoredMode() {
  let storedMode
  try {
    storedMode = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return 'dark'
  }
  if (VALID_MODES.includes(storedMode)) return storedMode
  if (storedMode !== 'system') return 'dark'

  const resolvedMode = resolveLegacySystemMode()
  try {
    window.localStorage.setItem(STORAGE_KEY, resolvedMode)
  } catch {
    // Continue with the resolved preference for this page if storage is unavailable.
  }
  return resolvedMode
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

  useLayoutEffect(() => applyTheme(mode), [mode])

  const value = useMemo(() => ({ mode, setMode: updateTheme }), [mode, updateTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

