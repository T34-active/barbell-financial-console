<script setup lang="ts">
import type { SalaryAllocationPreview } from '@/types/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { formatPercent } from '@/utils/currency'
import { useFinanceStore } from '@/stores/finance'
import { sub } from '@/utils/decimal'

const props = withDefaults(
  defineProps<{
    preview: SalaryAllocationPreview
    deferred?: boolean
  }>(),
  { deferred: false },
)

const unallocated = computed(() => sub(props.preview.salary, props.preview.totalAllocated))

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()
const peCurrent = computed(() => store.settings.rules.nasdaq_pe_current)
const peThreshold = computed(() => store.settings.rules.nasdaq_pe_threshold)
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-wrap items-baseline justify-between gap-4">
      <div class="flex flex-wrap items-baseline gap-4">
        <h2 class="section-title">{{ deferred ? '模拟分配' : '本月分配' }}</h2>
        <span class="stat-num text-[14px] text-ink-muted">
          {{ moneyInBase(preview.salary, 'CNY') }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-6 text-[14px] text-ink-muted">
        <span>{{ preview.mode === 'divert_to_seed' ? '已满转种子' : '补仓中' }}</span>
        <span class="stat-num" :class="preview.peGuardActive ? 'text-alert' : ''">
          PE {{ peCurrent }}/{{ peThreshold }}
        </span>
        <span class="stat-num font-medium text-ink">
          储蓄率 {{ formatPercent(preview.projectedSavingsRate) }}
        </span>
      </div>
    </div>

    <p v-if="unallocated > 0.009" class="stat-num text-[14px] text-alert">
      未分配 {{ moneyInBase(unallocated, 'CNY') }}
    </p>

    <el-table :data="preview.lines" class="w-full">
      <el-table-column label="项目" min-width="156">
        <template #default="{ row }">
          <span class="font-medium text-ink">{{ row.label }}</span>
          <span v-if="row.diverted" class="ml-2 text-accent">已并入</span>
        </template>
      </el-table-column>
      <el-table-column label="比例" min-width="88" align="right">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">{{ formatPercent(row.ratio) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="金额" min-width="156" align="right">
        <template #default="{ row }">
          <p class="stat-num font-medium text-ink">{{ moneyInBase(row.amount, 'CNY') }}</p>
          <p v-if="row.split_amounts" class="stat-num text-[14px] text-ink-muted">
            {{ moneyInBase(row.split_amounts[0], 'CNY') }} /
            {{ moneyInBase(row.split_amounts[1], 'CNY') }}
          </p>
          <p v-if="row.reserved_amount" class="stat-num text-[14px] text-accent">
            锁 {{ moneyInBase(row.reserved_amount, 'CNY') }}
          </p>
        </template>
      </el-table-column>
      <el-table-column label="去向" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="text-ink-muted">{{ row.destination }}</span>
        </template>
      </el-table-column>
    </el-table>
  </section>
</template>
