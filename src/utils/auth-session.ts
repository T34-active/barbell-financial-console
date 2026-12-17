export interface AuthUser {
  username: string
  display_name?: string | null
}

export interface AuthSession {
  token: string
  expires_at: string
  user: AuthUser
}

export const AUTH_STORAGE_KEY = 'pbfc-auth'
export const AUTH_EXPIRED_EVENT = 'pbfc:auth-expired'

function isAuthUser(raw: unknown): raw is AuthUser {
  if (!raw || typeof raw !== 'object') return false
  return typeof (raw as Record<string, unknown>).username === 'string'
}

function isAuthSession(raw: unknown): raw is AuthSession {
  if (!raw || typeof raw !== 'object') return false
  const value = raw as Record<string, unknown>
  return (
    typeof value.token === 'string' &&
    value.token.length > 0 &&
    typeof value.expires_at === 'string' &&
    Number.isFinite(Date.parse(value.expires_at)) &&
    isAuthUser(value.user)
  )
}

export function readAuthSession(): AuthSession | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(AUTH_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isAuthSession(parsed) || Date.parse(parsed.expires_at) <= Date.now()) {
      clearAuthSession()
      return null
    }
    return parsed
  } catch {
    clearAuthSession()
    return null
  }
}

export function writeAuthSession(session: AuthSession) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
}

export function clearAuthSession() {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(AUTH_STORAGE_KEY)
}

export function getAuthToken(): string | null {
  return readAuthSession()?.token ?? null
}
