const AUTH_PATHS = new Set(['/login', '/register'])

export function getSafeRedirectTarget(from) {
  if (!from) {
    return '/dashboard'
  }

  let candidate = ''
  if (typeof from === 'string') {
    candidate = from
  } else if (typeof from === 'object' && typeof from.pathname === 'string') {
    candidate = `${from.pathname}${from.search || ''}${from.hash || ''}`
  }

  if (
    !candidate ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('://')
  ) {
    return '/dashboard'
  }

  const pathname = candidate.split('?')[0].split('#')[0]
  if (AUTH_PATHS.has(pathname)) {
    return '/dashboard'
  }

  return candidate
}
