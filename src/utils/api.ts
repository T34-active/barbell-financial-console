import { AUTH_EXPIRED_EVENT, clearAuthSession, getAuthToken } from './auth-session'

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export interface ApiRequestInit extends RequestInit {
  /** 默认带 Bearer；登录接口显式传 false。 */
  auth?: boolean
}

/** 同源请求统一入口：自动附加 token，401 时清会话并广播登录失效。 */
export async function apiFetch(
  input: RequestInfo | URL,
  init: ApiRequestInit = {},
): Promise<Response> {
  const { auth = true, headers, ...rest } = init
  const nextHeaders = new Headers(headers)
  if (auth) {
    const token = getAuthToken()
    if (token) nextHeaders.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(input, { ...rest, headers: nextHeaders })
  if (response.status === 401 && auth) {
    clearAuthSession()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
  }
  return response
}

export async function readApiError(response: Response): Promise<ApiError> {
  const raw = await response.text().catch(() => '')
  let message = raw.trim()
  let code: string | undefined

  if (message) {
    try {
      const parsed = JSON.parse(message) as { error?: unknown; message?: unknown }
      if (typeof parsed.error === 'string') code = parsed.error
      if (typeof parsed.message === 'string' && parsed.message.trim()) message = parsed.message
    } catch {
      /* 非 JSON 错误体保留原文 */
    }
  }

  if (!message) {
    message = response.status === 401 ? '登录已过期，请重新登录' : `请求失败 (${response.status})`
  }
  return new ApiError(message, response.status, code)
}
