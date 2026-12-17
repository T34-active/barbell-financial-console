<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { useScrollProximity } from '@/composables/useScrollProximity'
import { formatBeijingDateTime } from '@/utils/datetime'
import { add, mul, round } from '@/utils/decimal'
import { resolveFearGreedLabel } from '@/utils/fear-greed'
import FearGreedMeter from '@/components/summary/FearGreedMeter.vue'

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)
const peRefreshing = ref(false)
const fearGreedRefreshing = ref(false)

const progressPercent = computed(() => round(mul(store.safetyPadProgress.ratio, 100), 0))

const peCurrent = computed(() => store.settings.rules.nasdaq_pe_current)
const peThreshold = computed(() => store.settings.rules.nasdaq_pe_threshold)
const peEnabled = computed(() => store.settings.rules.pe_guard_enabled)
const peUpdatedAt = computed(() => store.settings.rules.nasdaq_pe_updated_at)
const peOver = computed(() => peCurrent.value > peThreshold.value)
const peStatusText = computed(() => {
  if (!peEnabled.value) return '已关闭'
  return peOver.value ? '观察仓生效' : '未触发'
})
const avgPivot = computed(() => store.settings.rules.avg_pivot ?? 25)
const fearGreedIndex = computed(() => store.settings.rules.fear_greed_index ?? 50)
const fearGreedUpdatedAt = computed(() => store.settings.rules.fear_greed_updated_at)
const fearGreedLabel = computed(() =>
  resolveFearGreedLabel(fearGreedIndex.value, store.settings.rules.fear_greed_rating),
)

const yulibaoTotal = computed(() =>
  add(store.emergencyReserve, store.usSeedParking, store.cashObservation, store.travelFundPocket),
)

const buckets = computed(() => {
  const items = [
    { key: 'emergency', label: '应急', value: store.emergencyReserve },
    { key: 'seed', label: '种子暂存', value: store.usSeedParking },
  ]
  if (store.travelFundPocket > 0) {
    items.push({ key: 'travel', label: '旅游暂存', value: store.travelFundPocket })
  }
  if (store.cashObservation > 0) {
    items.push({ key: 'observe', label: '观察仓', value: store.cashObservation })
  }
  items.push({ key: 'total', label: '余利宝合计', value: yulibaoTotal.value })
  return items
})

async function handleRefreshFearGreed() {
  fearGreedRefreshing.value = true
  try {
    const quote = await store.refreshFearGreedIndex()
    ElMessage.success(`恐贪指数已更新为 ${quote.score}`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('恐贪指数拉取失败')
  } finally {
    fearGreedRefreshing.value = false
  }
}

async function handleRefreshPe() {
  peRefreshing.value = true
  try {
    const quote = await store.refreshNasdaqPe()
    ElMessage.success(`纳指 PE 已更新为 ${quote.pe}`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('纳指 PE 拉取失败')
  } finally {
    peRefreshing.value = false
  }
}
</script>

<template>
  <section
    ref="rootRef"
    class="intent-zone grid gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,20rem)]"
    :data-intent-active="isNear ? 'true' : undefined"
  >
    <div class="space-y-8">
      <div class="flex flex-wrap items-baseline justify-between gap-4">
        <div class="space-y-2">
          <p class="text-[14px] text-ink-muted">应急备用金</p>
          <p class="stat-num text-[32px] font-semibold leading-none text-ink">
            {{ moneyInBase(store.safetyPadProgress.current, 'CNY') }}
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            目标 {{ moneyInBase(store.safetyPadProgress.target, 'CNY') }} ·
            {{ store.allocationModeLabel }}
          </p>
        </div>
        <span
          class="text-[14px] font-medium"
          :class="store.isSafetyPadFull ? 'text-accent' : 'text-ink-muted'"
        >
          {{
            store.isSafetyPadFull
              ? '已达标'
              : `差 ${moneyInBase(store.safetyPadProgress.gap, 'CNY')}`
          }}
        </span>
      </div>

      <div class="flex items-center gap-4">
        <div class="h-1 min-w-0 flex-1 overflow-hidden rounded-[8px] bg-surface-tint">
          <div
            class="h-full rounded-[8px] bg-accent transition-all duration-300"
            :style="{ width: `${Math.min(progressPercent, 100)}%` }"
          />
        </div>
        <span class="stat-num shrink-0 text-[14px] text-ink-muted">{{ progressPercent }}%</span>
      </div>

      <div class="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <div v-for="item in buckets" :key="item.key" class="space-y-1">
          <p class="text-[14px] text-ink-muted">{{ item.label }}</p>
          <p class="stat-num text-[16px] font-semibold text-ink">
            {{ moneyInBase(item.value, 'CNY') }}
          </p>
        </div>
      </div>
    </div>

    <div class="space-y-8">
      <div class="space-y-4">
        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-[14px] text-ink-muted">恐贪指数</p>
            <p v-if="fearGreedUpdatedAt" class="stat-num text-[14px] text-ink-muted">
              {{ formatBeijingDateTime(fearGreedUpdatedAt) }}
            </p>
          </div>
          <el-button
            class="intent-actions"
            :loading="fearGreedRefreshing"
            @click="handleRefreshFearGreed"
          >
            拉取
          </el-button>
        </div>
        <FearGreedMeter :score="fearGreedIndex" :label="fearGreedLabel" compact />
      </div>

      <div class="flex items-end justify-between gap-4">
        <div class="space-y-1">
          <p class="text-[14px] text-ink-muted">纳指 PE</p>
          <p class="stat-num text-[24px] font-semibold text-ink">
            <span :class="peEnabled && peOver ? 'text-alert' : 'text-ink'">{{ peCurrent }}</span>
            <span class="ml-1 text-[14px] font-normal text-ink-muted">/ {{ peThreshold }}</span>
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ peStatusText }} · 中枢 {{ avgPivot }}
            <template v-if="peUpdatedAt">· {{ formatBeijingDateTime(peUpdatedAt) }}</template>
          </p>
        </div>
        <el-button class="intent-actions" :loading="peRefreshing" @click="handleRefreshPe">
          拉取
        </el-button>
      </div>
    </div>
  </section>
</template>
