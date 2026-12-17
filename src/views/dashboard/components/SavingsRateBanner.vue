<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { resolvePaydayStatus } from '@/utils/payday'
import { formatMoney, formatPercent } from '@/utils/currency'

const store = useFinanceStore()

const payday = computed(() =>
  resolvePaydayStatus({
    paydayDay: store.settings.rules.payday_day ?? 10,
    postponeWeekend: store.settings.rules.payday_postpone_weekend ?? true,
    isPeriodConfirmed: (periodYearMonth) => !!store.getRecordByMonth(periodYearMonth),
  }),
)

const stat = computed(() => store.savingsForPeriod(payday.value.periodYearMonth))
const isHealthy = computed(() => (stat.value?.rate ?? 0) >= 0.6)
</script>

<template>
  <section class="panel flex flex-col justify-between gap-4 p-6">
    <div class="flex items-center justify-between gap-4">
      <h2 class="section-title">储蓄率</h2>
      <span class="stat-num text-[14px] text-ink-muted">{{ payday.periodYearMonth }}</span>
    </div>

    <div v-if="stat" class="space-y-2">
      <p
        class="stat-num text-[24px] font-semibold leading-tight"
        :class="isHealthy ? 'text-ink' : 'text-alert'"
      >
        {{ formatPercent(stat.rate) }}
      </p>
      <p class="stat-num text-[14px] text-ink-muted">
        {{ formatMoney(stat.saved, 'CNY') }} / {{ formatMoney(stat.salary, 'CNY') }}
      </p>
    </div>
    <p v-else class="text-[14px] text-ink-muted">本账期未入账</p>
  </section>
</template>
