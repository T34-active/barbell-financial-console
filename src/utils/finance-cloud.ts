/**
 * 云端账本同步：优先经 `/api/finance-cloud` 读写整份信封；
 * 旧静态托管则先读 `/pbfc-finance/index.json` 再拼接各领域文件。
 */

import dayjs from 'dayjs'
import { apiFetch, ApiError, readApiError } from '@/utils/api'

export const FINANCE_CLOUD_DIR = 'public/pbfc-finance'
export const FINANCE_CLOUD_STAMP_KEY = 'pbfc-cloud-at'

/** 拉取/导入云仓时静音自动写回，避免循环 */
let autoSyncMute = 0

export function muteCloudAutoSync() {
  autoSyncMute += 1
}

export function unmuteCloudAutoSync() {
  autoSyncMute = Math.max(0, autoSyncMute - 1)
}

export function isCloudAutoSyncMuted() {
  return autoSyncMute > 0
}

export async function withCloudAutoSyncMuted<T>(fn: () => Promise<T> | T): Promise<T> {
  muteCloudAutoSync()
  try {
    return await fn()
  } finally {
    unmuteCloudAutoSync()
  }
}

export interface FinanceCloudBackup {
  version: 1
  exported_at: string
  key: 'pbfc-finance'
  source?: string
  data: unknown
}

function isBackup(raw: unknown): raw is FinanceCloudBackup {
  if (!raw || typeof raw !== 'object') return false
  const o = raw as Record<string, unknown>
  return o.version === 1 && typeof o.exported_at === 'string' && !!o.data
}

function normalizeBackup(json: unknown): FinanceCloudBackup | null {
  if (isBackup(json)) return json
  // 允许裸 FinanceState / Pinia persist 形态
  if (json && typeof json === 'object' && 'settings' in (json as object)) {
    return {
      version: 1,
      exported_at: dayjs(0).toISOString(),
      key: 'pbfc-finance',
      source: 'legacy-bare',
      data: json,
    }
  }
  return null
}

async function fetchBackupUrl(
  url: string,
  authenticated = false,
): Promise<FinanceCloudBackup | null> {
  try {
    const res = authenticated
      ? await apiFetch(url, { cache: 'no-store' })
      : await fetch(url, { cache: 'no-store' })
    if (authenticated && res.status === 401) {
      throw await readApiError(res)
    }
    if (!res.ok) return null
    return normalizeBackup((await res.json()) as unknown)
  } catch (error) {
    if (authenticated && error instanceof ApiError && error.status === 401) throw error
    return null
  }
}

/**
 * 读取服务端账本。
 *
 * 登录后只认 Spring Boot / 旧 Node BFF 的 API；不再回退到
 * public/pbfc-finance 静态种子，否则开发机上会用一份旧账本覆盖
 * LocalStorage 里比它新的数据。静态目录只在构建期生成种子，
 * 不参与运行时回退。
 */
export async function fetchFinanceCloud(): Promise<FinanceCloudBackup | null> {
  return fetchBackupUrl('/api/finance-cloud', true)
}

/** 写入云端（Spring Boot 或旧 Node BFF） */
export async function pushFinanceCloud(backup: FinanceCloudBackup): Promise<void> {
  const res = await apiFetch('/api/finance-cloud', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json;charset=utf-8' },
    body: `${JSON.stringify(backup, null, 2)}\n`,
  })
  if (!res.ok) {
    const error = await readApiError(res)
    throw new Error(
      error.message ||
        `写入云端失败 (${res.status})。请确认后端 /api/finance-cloud 可用，或改用「导出备份」后手动恢复。`,
    )
  }
}

export function getLocalCloudStamp(): string | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem(FINANCE_CLOUD_STAMP_KEY)
}

export function setLocalCloudStamp(exportedAt: string) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(FINANCE_CLOUD_STAMP_KEY, exportedAt)
}

/** 仓库比本地上次同步更新 → 应拉取 */
export function isCloudNewer(cloud: FinanceCloudBackup): boolean {
  const local = getLocalCloudStamp()
  if (!local) return true
  return cloud.exported_at > local
}
