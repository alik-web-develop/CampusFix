const DATABASE_NAME = 'campusfix-ticket-drafts'
const DATABASE_VERSION = 1
const STORE_NAME = 'drafts'

let databasePromise
const userQueues = new Map()

function openDatabase() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Draft saving is unavailable because IndexedDB is disabled.'))
  }
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
      request.onupgradeneeded = () => {
        const database = request.result
        if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: 'userId' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(new Error('Could not open local draft storage. Check browser storage permissions.'))
      request.onblocked = () => reject(new Error('Local draft storage is busy in another tab. Close the other tab and retry.'))
    }).catch((error) => {
      databasePromise = null
      throw error
    })
  }
  return databasePromise
}

function serializeForUser(userId, operation) {
  const previous = userQueues.get(userId) || Promise.resolve()
  const next = previous.catch(() => {}).then(operation)
  userQueues.set(userId, next)
  return next.finally(() => {
    if (userQueues.get(userId) === next) userQueues.delete(userId)
  })
}

function transact(userId, mode, action) {
  return serializeForUser(userId, async () => {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode)
      const store = transaction.objectStore(STORE_NAME)
      let result
      transaction.oncomplete = () => resolve(result)
      transaction.onerror = () => reject(new Error('Could not save this draft. Browser storage may be full.'))
      transaction.onabort = () => reject(new Error('Could not save this draft. Browser storage may be full.'))
      try {
        result = action(store)
      } catch (error) {
        transaction.abort()
        reject(error)
      }
    })
  })
}

export async function readTicketDraft(userId) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(userId)
    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(new Error('Could not restore the local ticket draft.'))
  })
}

export function writeTicketDraft(userId, draft) {
  return transact(userId, 'readwrite', (store) => store.put({ ...draft, userId, savedAt: Date.now() }))
}

export function removeTicketDraft(userId) {
  return transact(userId, 'readwrite', (store) => store.delete(userId))
}

export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure request identifiers are unavailable in this browser.')
  const bytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
