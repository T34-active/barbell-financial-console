import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { apiFetch, readApiError } from '@/utils/api'
import {
  AUTH_EXPIRED_EVENT,
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
  type AuthSession,
  type AuthUser,
} from '@/utils/auth-session'

interface LoginResponse {
  token: string
  expires_at: string
  user: AuthUser
}

export const useAuthStore = defineStore('auth', () => {
  const session = ref<AuthSession | null>(readAuthSession())
  let expiryTimer: ReturnType<typeof setTimeout> | null = null

  const isAuthenticated = computed(() => Boolean(session.value))
  const username = computed(() => session.value?.user.username ?? '')
  const displayName = computed(
    () => session.value?.user.display_name || session.value?.user.username || '',
  )

  function clearExpiryTimer() {
    if (expiryTimer) {
      clearTimeout(expiryTimer)
      expiryTimer = null
    }
  }

  function scheduleExpiry() {
    clearExpiryTimer()
    if (!session.value) return
    const remaining = Date.parse(session.value.expires_at) - Date.now()
    if (remaining <= 0) {
      expireSession()
      return
    }
    expiryTimer = setTimeout(expireSession, Math.min(remaining, 2_147_483_647))
  }

  function applySession(payload: LoginResponse) {
    const next: AuthSession = {
      token: payload.token,
      expires_at: payload.expires_at,
      user: payload.user,
    }
    session.value = next
    writeAuthSession(next)
    scheduleExpiry()
  }

  async function login(account: string, password: string) {
    const response = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: account.trim(), password }),
      auth: false,
    })
    if (!response.ok) throw await readApiError(response)
    applySession((await response.json()) as LoginResponse)
  }

  async function register(account: string, password: string, inviteCode: string) {
    const response = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: account.trim(),
        password,
        invite_code: inviteCode.trim(),
      }),
      auth: false,
    })
    if (!response.ok) throw await readApiError(response)
    applySession((await response.json()) as LoginResponse)
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    const response = await apiFetch('/api/auth/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    })
    if (!response.ok) throw await readApiError(response)
    applySession((await response.json()) as LoginResponse)
  }

  function logout() {
    clearExpiryTimer()
    clearAuthSession()
    session.value = null
  }

  function expireSession() {
    logout()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
  }

  scheduleExpiry()

  if (typeof window !== 'undefined') {
    window.addEventListener(AUTH_EXPIRED_EVENT, () => {
      clearExpiryTimer()
      session.value = null
    })
  }

  return {
    session,
    isAuthenticated,
    username,
    displayName,
    login,
    register,
    changePassword,
    logout,
  }
})
