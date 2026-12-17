<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { useScrollProximity } from '@/composables/useScrollProximity'
import { resolveFearGreedLabel } from '@/utils/fear-greed'
import { quoteToneClass } from '@/composables/useQuoteColor'

const store = useFinanceStore()
const { money, percent } = useFinanceFormat()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)

const pad = computed(() => store.safetyPadProgress)
const rules = computed(() => store.settings.rules)

const peText = computed(() => {
  if (!rules.value.pe_guard_enabled) return '已关闭'
  return store.isPeGuardActive ? '观察仓生效' : '未触发'
})

const fearScore = computed(() => rules.value.fear_greed_index ?? 50)
const fearLabel = computed(() =>
  resolveFearGreedLabel(fearScore.value, rules.value.fear_greed_rating),
)

const peVsPivot = computed(() => {
  const pe = rules.value.nasdaq_pe_current
  const pivot = rules.value.avg_pivot ?? 25
  if (!(pivot > 0)) return null
  const pct = ((pe - pivot) / pivot) * 100
  return { pe, pivot, pct }
})

const openLoanCount = computed(
  () =>
    store.loans.items.filter((item) => item.status === 'open' || item.status === 'partial').length,
)
</script>

<template>
  <section
    ref="rootRef"
    class="intent-zone grid gap-8 sm:grid-cols-2 xl:grid-cols-3"
    :data-intent-active="isNear ? 'true' : undefined"
  >
    <div class="space-y-3">
      <p class="text-[14px] text-ink-muted">安全垫</p>
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ money(pad.current) }}
      </p>
      <div class="h-1 w-full overflow-hidden rounded-[8px] bg-surface-tint">
        <div
          class="h-full rounded-[8px] bg-accent transition-all duration-300"
          :style="{ width: `${Math.min(Math.round(pad.ratio * 100), 100)}%` }"
        />
      </div>
      <p class="stat-num text-[14px] text-ink-muted">
        目标 {{ money(pad.target) }} ·
        {{ store.isSafetyPadFull ? '已达标' : `差 ${money(pad.gap)}` }}
      </p>
    </div>

    <div class="space-y-3">
      <p class="text-[14px] text-ink-muted">纳指 PE 保险丝</p>
      <p
        class="text-[24px] font-semibold leading-tight"
        :class="store.isPeGuardActive ? 'text-alert' : 'text-ink'"
      >
        {{ peText }}
      </p>
      <p class="stat-num text-[14px] text-ink-muted">
        {{ rules.nasdaq_pe_current }} / {{ rules.nasdaq_pe_threshold }}
        <template v-if="peVsPivot">
          ·
          <span :class="quoteToneClass(peVsPivot.pct)">
            {{ peVsPivot.pct > 0 ? '+' : '' }}{{ peVsPivot.pct.toFixed(1) }}%
          </span>
        </template>
      </p>
    </div>

    <div class="space-y-3">
      <p class="text-[14px] text-ink-muted">恐贪指数</p>
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ fearScore.toFixed(0) }}
        <span class="ml-2 text-[14px] font-normal text-ink-muted">{{ fearLabel }}</span>
      </p>
      <div class="h-1 w-full overflow-hidden rounded-[8px] bg-surface-tint">
        <div
          class="h-full rounded-[8px] transition-all duration-300"
          :class="fearScore >= 75 ? 'bg-alert' : 'bg-ink'"
          :style="{ width: `${Math.min(Math.max(fearScore, 0), 100)}%` }"
        />
      </div>
    </div>

    <div class="space-y-3">
      <p class="text-[14px] text-ink-muted">分桶口袋</p>
      <div class="grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
        <div>
          <p class="text-ink-muted">观察仓</p>
          <p class="stat-num font-medium text-ink">{{ money(store.cashObservation) }}</p>
        </div>
        <div>
          <p class="text-ink-muted">美股种子</p>
          <p class="stat-num font-medium text-ink">{{ money(store.usSeedParking) }}</p>
        </div>
        <div>
          <p class="text-ink-muted">快乐基金</p>
          <p class="stat-num font-medium text-ink">{{ money(store.funFundPocket) }}</p>
        </div>
        <div>
          <p class="text-ink-muted">旅行基金</p>
          <p class="stat-num font-medium text-ink">{{ money(store.travelFundPocket) }}</p>
        </div>
      </div>
    </div>

    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <p class="text-[14px] text-ink-muted">借出应收</p>
        <RouterLink
          to="/accounts/rmb"
          class="intent-actions text-[14px] font-medium text-accent hover:underline"
        >
          明细
        </RouterLink>
      </div>
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ money(store.openLendReceivableValue) }}
      </p>
      <p class="text-[14px] text-ink-muted">{{ openLoanCount }} 笔在途</p>
    </div>

    <div class="space-y-3">
      <p class="text-[14px] text-ink-muted">进取与加密</p>
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ money(store.cryptoPoolValue) }}
      </p>
      <p class="stat-num text-[14px] text-ink-muted">
        {{ store.allocationModeLabel || '—' }} · 进取 {{ percent(store.barbell.riskRatio) }}
      </p>
    </div>
  </section>
</template>
