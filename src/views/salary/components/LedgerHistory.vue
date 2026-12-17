<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { formatBeijingDateTime } from '@/utils/datetime'
import type { ExtraIncomeRecord, SalaryAllocationRecord, UsSeedRemitRecord } from '@/types/finance'

type LedgerKind = 'salary' | 'extra' | 'remit'

interface LedgerRow {
  id: string
  kind: LedgerKind
  direction: 'in' | 'out'
  at: string
  period: string
  typeLabel: string
  amount: number
  detail: string
}

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()

function extraModeLabel(mode: ExtraIncomeRecord['mode']) {
  const map: Record<ExtraIncomeRecord['mode'], string> = {
    salary_split: '按工资比例',
    skip_parents: '不给爸妈',
    to_safety: '全部进安全垫',
    to_seed: '全部进美股种子',
    to_fun: '全部进快乐基金',
    to_travel: '全部进旅游基金',
    to_cash: '全部进手头现金',
  }
  return map[mode]
}

function salaryLine(
  row: SalaryAllocationRecord,
  key: SalaryAllocationRecord['lines'][number]['key'],
) {
  return row.lines.find((line) => line.key === key)?.amount ?? 0
}

function salaryDetail(row: SalaryAllocationRecord) {
  return [
    `爸妈 ${moneyInBase(salaryLine(row, 'parents'), 'CNY')}`,
    `安全垫 ${moneyInBase(salaryLine(row, 'safety_pad'), 'CNY')}`,
    `进攻 ${moneyInBase(salaryLine(row, 'us_seed'), 'CNY')}`,
    `快乐 ${moneyInBase(salaryLine(row, 'fun_fund'), 'CNY')}`,
    `旅游 ${moneyInBase(salaryLine(row, 'travel_fund'), 'CNY')}`,
  ].join(' · ')
}

const rows = computed<LedgerRow[]>(() => {
  const salaryRows: LedgerRow[] = store.salary.history.map((item) => ({
    id: item.id,
    kind: 'salary',
    direction: 'in',
    at: item.created_at,
    period: item.year_month,
    typeLabel: '工资入账',
    amount: item.salary,
    detail: salaryDetail(item),
  }))
  const extraRows: LedgerRow[] = (store.salary.extra_income_history ?? []).map((item) => ({
    id: item.id,
    kind: 'extra',
    direction: 'in',
    at: item.created_at,
    period: item.year_month,
    typeLabel: '额外收入',
    amount: item.amount,
    detail: `${item.note} · ${extraModeLabel(item.mode)}`,
  }))
  const remitRows: LedgerRow[] = (store.salary.remit_history ?? []).map(
    (item: UsSeedRemitRecord) => ({
      id: item.id,
      kind: 'remit',
      direction: 'out',
      at: item.remitted_at,
      period: item.remitted_at.slice(0, 7),
      typeLabel: '美股种子汇出',
      amount: item.amount,
      detail: item.note,
    }),
  )
  return [...salaryRows, ...extraRows, ...remitRows].sort((a, b) =>
    a.at < b.at ? 1 : a.at > b.at ? -1 : 0,
  )
})
</script>

<template>
  <section class="space-y-6">
    <h2 class="section-title">出入账历史</h2>
    <el-table :data="rows" empty-text="暂无记录" class="w-full">
      <el-table-column label="日期" min-width="156">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">{{ formatBeijingDateTime(row.at) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="period" label="账期" min-width="96" />
      <el-table-column prop="typeLabel" label="类型" min-width="124" />
      <el-table-column label="金额" min-width="124" align="right">
        <template #default="{ row }">
          <span class="stat-num" :class="row.direction === 'out' ? 'text-alert' : 'text-ink'">
            {{ row.direction === 'out' ? '−' : '+' }}{{ moneyInBase(row.amount, 'CNY') }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="明细" min-width="260" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="text-ink-muted">{{ row.detail }}</span>
        </template>
      </el-table-column>
    </el-table>
  </section>
</template>
