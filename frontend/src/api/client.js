const UNSAFE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE'])

export class ApiError extends Error {
  constructor(
    message,
    {
      status = 0,
      fieldErrors = null,
      isNetworkError = false,
      isNonJson = false,
    } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.isNetworkError = isNetworkError
    this.isNonJson = isNonJson
  }
}

export function getCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) {
    return null
  }
  const cookies = document.cookie.split(';')
  for (const rawCookie of cookies) {
    const cookie = rawCookie.trim()
    if (cookie.startsWith(`${name}=`)) {
      return decodeURIComponent(cookie.slice(name.length + 1))
    }
  }
  return null
}

function assertSafeApiPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/api/') || path.includes('://')) {
    throw new Error('API requests must use relative /api/ paths.')
  }
}

function extractErrorDetails(payload, status) {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    if (typeof payload.detail === 'string' && payload.detail.trim()) {
      return { message: payload.detail, fieldErrors: null }
    }

    const fieldErrors = {}
    const messages = []

    for (const [key, value] of Object.entries(payload)) {
      if (Array.isArray(value) && value.length > 0) {
        const text = value.map(String).join(' ')
        fieldErrors[key] = text
        messages.push(text)
      } else if (typeof value === 'string' && value.trim()) {
        fieldErrors[key] = value
        messages.push(value)
      }
    }

    if (messages.length > 0) {
      return {
        message: messages[0],
        fieldErrors,
      }
    }
  }

  return {
    message: `Request failed with status ${status}.`,
    fieldErrors: null,
  }
}

async function ensureCsrfToken(signal) {
  const existing = getCookie('csrftoken')
  if (existing) {
    return existing
  }

  let response
  try {
    response = await fetch('/api/auth/csrf/', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error
    }
    throw new ApiError('Unable to reach the server. Please check your connection.', {
      isNetworkError: true,
    })
  }

  if (!response.ok) {
    throw new ApiError('Could not initialize CSRF protection.', {
      status: response.status,
    })
  }

  const freshToken = getCookie('csrftoken')
  if (!freshToken) {
    throw new ApiError('CSRF cookie was not set by the server.', {
      status: response.status,
    })
  }
  return freshToken
}

export async function apiRequest(path, { method = 'GET', body, signal, headers: additionalHeaders = {} } = {}) {
  assertSafeApiPath(path)

  const upperMethod = method.toUpperCase()
  const headers = {
    Accept: 'application/json',
    ...additionalHeaders,
  }

  if (UNSAFE_METHODS.has(upperMethod)) {
    const csrfToken = await ensureCsrfToken(signal)
    headers['X-CSRFToken'] = csrfToken
  }

  let serializedBody
  if (body !== undefined) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      serializedBody = body
    } else {
      headers['Content-Type'] = 'application/json'
      serializedBody = JSON.stringify(body)
    }
  }

  let response
  try {
    response = await fetch(path, {
      method: upperMethod,
      credentials: 'same-origin',
      headers,
      body: serializedBody,
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error
    }
    throw new ApiError('Unable to reach the server. Please check your connection.', {
      isNetworkError: true,
    })
  }

  if (response.status === 204) {
    return null
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')

  let payload = null
  if (isJson) {
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
  } else {
    try {
      await response.text()
    } catch {
      // Ignore unreadable body
    }
  }

  if (!response.ok) {
    if (!isJson) {
      const fallbackMessage =
        response.status === 403
          ? 'Security verification failed (CSRF). Please refresh and try again.'
          : response.status >= 500
            ? 'Backend service is unavailable or returned an unexpected error.'
            : `Request failed with status ${response.status}.`
      throw new ApiError(fallbackMessage, {
        status: response.status,
        isNonJson: true,
      })
    }

    const { message, fieldErrors } = extractErrorDetails(payload, response.status)
    throw new ApiError(message, {
      status: response.status,
      fieldErrors,
    })
  }

  if (!isJson) {
    throw new ApiError('Received an unexpected non-JSON response from the server.', {
      status: response.status,
      isNonJson: true,
    })
  }

  return payload
}

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
}
