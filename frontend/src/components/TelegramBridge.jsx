import { useEffect } from 'react'

function readInsets(value) {
  const inset = value || {}
  return {
    top: Number(inset.top) || 0,
    right: Number(inset.right) || 0,
    bottom: Number(inset.bottom) || 0,
    left: Number(inset.left) || 0,
  }
}

export function TelegramBridge() {
  useEffect(() => {
    let app
    let script = document.querySelector('script[data-campusfix-telegram-sdk]')
    if (!script) {
      script = document.createElement('script')
      script.src = 'https://telegram.org/js/telegram-web-app.js'
      script.async = true
      script.dataset.campusfixTelegramSdk = 'true'
    }
    const applyViewport = () => {
      app = window.Telegram?.WebApp
      if (!app) return false
      try {
        app.ready?.()
        app.expand?.()
        document.documentElement.classList.add('is-telegram-mini-app')
        const viewportHeight = Number(app.viewportStableHeight || app.viewportHeight)
        if (viewportHeight > 0) document.documentElement.style.setProperty('--tg-viewport-height', `${viewportHeight}px`)
        const safe = readInsets(app.safeAreaInset)
        const content = readInsets(app.contentSafeAreaInset)
        for (const side of ['top', 'right', 'bottom', 'left']) {
          document.documentElement.style.setProperty(`--tg-safe-${side}`, `${Math.max(safe[side], content[side])}px`)
        }
      } catch {
        // Standard browser rendering remains the fallback if the SDK is unavailable.
      }
      return true
    }

    const listen = () => {
      applyViewport()
      app = window.Telegram?.WebApp
      if (!app?.onEvent) return
      for (const event of ['viewportChanged', 'safeAreaChanged', 'contentSafeAreaChanged']) app.onEvent(event, applyViewport)
    }
    listen()
    if (window.Telegram?.WebApp) listen()
    else {
      script.addEventListener('load', listen, { once: true })
      if (!script.isConnected) document.head.append(script)
    }
    return () => {
      script?.removeEventListener('load', listen)
      if (app?.offEvent) for (const event of ['viewportChanged', 'safeAreaChanged', 'contentSafeAreaChanged']) app.offEvent(event, applyViewport)
      if (app) document.documentElement.classList.remove('is-telegram-mini-app')
    }
  }, [])
  return null
}
