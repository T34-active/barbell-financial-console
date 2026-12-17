import dayjs from 'dayjs'
import type { IncertoContract, IncertoHearingEntry } from '@/types/finance'
import { todayBeijingDate } from '@/utils/datetime'
import { createId } from '@/utils/salary-allocation'

/** 种子 / 空模板默认契约（关闭；开启后做「资产生存 + 职业进攻」的双周自检） */
export function defaultIncertoContract(): IncertoContract {
  return {
    enabled: false,
    start_date: '2026-01-01',
    end_date: '2026-03-31',
    mid_checkpoint: '2026-02-15',
    biweekly_hearing: true,
    career_track: '示例 · 职业主轨',
    failure_definition: '到期末仍未拿下主轨的关键能力',
    penalty:
      '示例：失败后在 30 天内只做已有交付，主动找上级做一次 15 分钟对齐，确认下一阶段能承担的职责并记录原话',
    asset_summary:
      '目标约 70% 安全 / 30% 进攻；进攻内 80% 分红林迪（KO/SCHD）/ 20% 高凸性；快乐/旅游真花；加密保持可归零小仓',
    career_summary: '把 70% 的时间投在能积累主轨能力的事上，30% 留给可选性探索',
    safe_target_ratio: 0.7,
    risk_target_ratio: 0.3,
    dividend_of_risk_target: 0.8,
    dividend_asset_ids: ['ko', 'schd'],
    convex_asset_ids: ['qqq', 'qqqm'],
    hearings: [],
    penalty_triggered: false,
    consecutive_empty_hearings: 0,
  }
}

export function normalizeIncertoContract(raw: IncertoContract | undefined | null): IncertoContract {
  const seed = defaultIncertoContract()
  if (!raw || typeof raw !== 'object') return seed
  const hearings = Array.isArray(raw.hearings)
    ? raw.hearings
        .filter((item) => item && typeof item === 'object')
        .map((item) => normalizeHearing(item))
    : []
  const safeTarget = clampRatio(raw.safe_target_ratio, seed.safe_target_ratio)
  const riskTarget = clampRatio(raw.risk_target_ratio, seed.risk_target_ratio)
  const dividendTarget = clampRatio(raw.dividend_of_risk_target, seed.dividend_of_risk_target)
  return {
    ...seed,
    ...raw,
    enabled: !!raw.enabled,
    biweekly_hearing: raw.biweekly_hearing !== false,
    hearings,
    penalty_triggered: !!raw.penalty_triggered,
    consecutive_empty_hearings: Math.max(0, Number(raw.consecutive_empty_hearings) || 0),
    start_date: String(raw.start_date || seed.start_date).slice(0, 10),
    end_date: String(raw.end_date || seed.end_date).slice(0, 10),
    mid_checkpoint: String(raw.mid_checkpoint || seed.mid_checkpoint).slice(0, 10),
    career_track: String(raw.career_track ?? seed.career_track),
    failure_definition: String(raw.failure_definition ?? seed.failure_definition),
    penalty: String(raw.penalty ?? seed.penalty),
    asset_summary: String(raw.asset_summary ?? seed.asset_summary),
    career_summary: String(raw.career_summary ?? seed.career_summary),
    safe_target_ratio: safeTarget,
    risk_target_ratio: riskTarget > 0 ? riskTarget : Math.max(0, 1 - safeTarget),
    dividend_of_risk_target: dividendTarget,
    dividend_asset_ids: normalizeIdList(raw.dividend_asset_ids, seed.dividend_asset_ids),
    convex_asset_ids: normalizeIdList(raw.convex_asset_ids, seed.convex_asset_ids),
  }
}

function clampRatio(value: unknown, fallback: number) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  if (n > 1) return Math.min(n / 100, 1)
  return n
}

function normalizeIdList(raw: unknown, fallback: string[]) {
  if (!Array.isArray(raw)) return [...fallback]
  const ids = raw
    .map((item) =>
      String(item || '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean)
  return ids.length ? ids : [...fallback]
}

export type RiskStyleKind = 'dividend' | 'convex' | 'parking'

/** 进取端内部分类：分红林迪 / 高凸性 / 待开枪（种子暂存、券商现金） */
export function resolveRiskStyle(
  partId: string,
  contract: Pick<IncertoContract, 'dividend_asset_ids' | 'convex_asset_ids'>,
): RiskStyleKind {
  const id = partId.toLowerCase()
  if (contract.dividend_asset_ids.map((x) => x.toLowerCase()).includes(id)) return 'dividend'
  if (contract.convex_asset_ids.map((x) => x.toLowerCase()).includes(id)) return 'convex'
  return 'parking'
}

function normalizeHearing(raw: Partial<IncertoHearingEntry>): IncertoHearingEntry {
  const note = String(raw.note ?? '').trim()
  return {
    id: String(raw.id || createId('hear')),
    date: String(raw.date || todayBeijingDate()).slice(0, 10),
    note,
    has_evidence: raw.has_evidence != null ? !!raw.has_evidence : note.length > 0,
    created_at: String(raw.created_at || dayjs().toISOString()),
  }
}

/** 上次听证日；无记录则用起算日 */
export function lastHearingAnchorDate(contract: IncertoContract): string {
  if (!contract.hearings.length) return contract.start_date
  return contract.hearings.reduce((latest, item) => (item.date > latest ? item.date : latest), '')
}

/** 下次双周听证应到期日（不超过截止日） */
export function nextHearingDueDate(contract: IncertoContract): string {
  const anchor = lastHearingAnchorDate(contract)
  const due = dayjs(anchor).add(14, 'day').format('YYYY-MM-DD')
  return due > contract.end_date ? contract.end_date : due
}

export type IncertoStatusKind = 'off' | 'penalty' | 'ended' | 'mid_due' | 'hearing_due' | 'active'

export function resolveIncertoStatus(
  contract: IncertoContract,
  today = todayBeijingDate(),
): { kind: IncertoStatusKind; label: string; detail: string } {
  if (!contract.enabled) {
    return { kind: 'off', label: '未启用', detail: '契约关闭' }
  }
  if (contract.penalty_triggered) {
    return {
      kind: 'penalty',
      label: '惩罚已触发',
      detail: contract.penalty_triggered_at
        ? `触发于 ${contract.penalty_triggered_at.slice(0, 10)}`
        : '按契约执行输出锁与对齐谈话',
    }
  }
  if (today > contract.end_date) {
    return {
      kind: 'ended',
      label: '已到期待验收',
      detail: `截止 ${contract.end_date}：是否达成主轨的关键能力？`,
    }
  }
  if (today >= contract.mid_checkpoint) {
    return {
      kind: 'mid_due',
      label: '中期硬节点',
      detail: `${contract.mid_checkpoint} 起须交出可验证的主轨能力；交不出 = 提前失败`,
    }
  }
  if (contract.biweekly_hearing) {
    const due = nextHearingDueDate(contract)
    if (today >= due) {
      return {
        kind: 'hearing_due',
        label: '双周听证到期',
        detail: `应于 ${due} 前记录一条具体事件（连续两次空记录提前触发惩罚）`,
      }
    }
    return {
      kind: 'active',
      label: '进行中',
      detail: `下次听证 ${due} · 截止 ${contract.end_date} · 中期 ${contract.mid_checkpoint}`,
    }
  }
  return {
    kind: 'active',
    label: '进行中',
    detail: `截止 ${contract.end_date} · 中期 ${contract.mid_checkpoint}`,
  }
}

export function buildHearingEntry(note: string, date = todayBeijingDate()): IncertoHearingEntry {
  const trimmed = note.trim()
  return {
    id: createId('hear'),
    date,
    note: trimmed,
    has_evidence: trimmed.length > 0,
    created_at: dayjs().toISOString(),
  }
}

/** 追加听证后返回新契约（含连续空记录与惩罚判定） */
export function appendHearing(
  contract: IncertoContract,
  note: string,
  date = todayBeijingDate(),
): IncertoContract {
  const entry = buildHearingEntry(note, date)
  const consecutive = entry.has_evidence ? 0 : contract.consecutive_empty_hearings + 1
  const shouldTrigger = consecutive >= 2
  return {
    ...contract,
    hearings: [...contract.hearings, entry],
    consecutive_empty_hearings: consecutive,
    penalty_triggered: contract.penalty_triggered || shouldTrigger,
    penalty_triggered_at: shouldTrigger
      ? contract.penalty_triggered_at || dayjs().toISOString()
      : contract.penalty_triggered_at,
  }
}
