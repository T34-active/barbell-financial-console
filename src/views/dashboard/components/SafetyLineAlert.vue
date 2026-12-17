<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { formatMoney } from '@/utils/currency'
import { sub } from '@/utils/decimal'
import { isTermLocked } from '@/utils/term-lock'

const store = useFinanceStore()
const hsbcLock = computed(() => store.hsbcAccount?.term_lock)
const hsbcLocked = computed(() => isTermLocked(hsbcLock.value))
</script>

<template>
  <section class="panel flex flex-col justify-between gap-4 p-6">
    <div class="flex items-center justify-between gap-4">
      <h2 class="section-title">汇丰红线</h2>
      <span
        class="inline-flex items-center gap-2 text-[14px] font-medium"
        :class="store.isSafetyLineBreached ? 'text-alert' : 'text-ink-muted'"
      >
        <span class="status-dot" :class="store.isSafetyLineBreached ? 'bg-alert' : 'bg-ink'" />
        {{ store.isSafetyLineBreached ? '预警' : '正常' }}
      </span>
    </div>

    <div class="space-y-2">
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ formatMoney(store.hsbcAccount?.amount ?? 0, 'HKD', { digits: 0 }) }}
      </p>
      <p class="stat-num text-[14px] text-ink-muted">
        红线 {{ formatMoney(store.settings.hsbc_safety_line, 'HKD', { digits: 0 }) }}
        <template v-if="store.isSafetyLineBreached">
          · 缺 {{ formatMoney(store.safetyGap, 'HKD', { digits: 0 }) }}
        </template>
        <template v-else>
          · 余
          {{
            formatMoney(
              sub(store.hsbcAccount?.amount ?? 0, store.settings.hsbc_safety_line),
              'HKD',
              { digits: 0 },
            )
          }}
        </template>
      </p>
      <p v-if="hsbcLock" class="text-[14px] text-ink-muted">
        {{
          hsbcLocked ? `锁仓至 ${hsbcLock.maturity_date}` : `定期已到期 ${hsbcLock.maturity_date}`
        }}
      </p>
    </div>
  </section>
</template>
