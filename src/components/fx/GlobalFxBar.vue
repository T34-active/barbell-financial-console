<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import AppIcon from '@/components/common/AppIcon.vue'
import { useFinanceStore } from '@/stores/finance'

const store = useFinanceStore()
const refreshing = ref(false)

const fx = computed(() => store.settings.fx_live)
const cnyHkd = computed(() => fx.value?.cny_hkd ?? store.settings.fx_to_hkd.CNY)
const usdCnh = computed(() => fx.value?.usd_cnh ?? null)
const usdHkd = computed(() => fx.value?.usd_hkd ?? store.settings.fx_to_hkd.USD)
const sgdHkd = computed(() => fx.value?.sgd_hkd ?? store.settings.fx_to_hkd.SGD)

function formatTime(iso?: string | null) {
  if (!iso) return ''
  const d = dayjs(iso)
  if (!d.isValid()) return iso.slice(0, 16)
  return d.format('MM-DD HH:mm')
}

async function refresh() {
  refreshing.value = true
  try {
    const result = await store.refreshLiveFxRates(true)
    ElMessage.success(
      result.updated ? `汇率已更新 · USD/CNH ${result.quotes.usd_cnh}` : '汇率已是今日最新',
    )
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('汇率刷新失败')
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <div class="intent-zone bg-surface-raised text-[14px] text-ink-muted">
    <div class="mx-auto flex max-w-[1160px] items-center justify-between gap-4 px-6 py-2 lg:px-12">
      <div class="flex min-w-0 items-center gap-x-5 overflow-x-auto whitespace-nowrap">
        <span>
          USD/CNH
          <span class="stat-num ml-1 font-medium text-ink">
            {{ usdCnh != null ? usdCnh.toFixed(4) : '—' }}
          </span>
        </span>
        <span>
          CNY/HKD
          <span class="stat-num ml-1 font-medium text-ink">{{ cnyHkd.toFixed(4) }}</span>
        </span>
        <span>
          USD/HKD
          <span class="stat-num ml-1 font-medium text-ink">{{ usdHkd.toFixed(4) }}</span>
        </span>
        <span>
          SGD/HKD
          <span class="stat-num ml-1 font-medium text-ink">{{ sgdHkd.toFixed(4) }}</span>
        </span>
        <span v-if="formatTime(fx?.fetched_at)" class="hidden lg:inline">
          {{ formatTime(fx?.fetched_at) }}
        </span>
      </div>

      <button
        type="button"
        class="intent-actions inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-2 py-1 text-[14px] font-medium text-accent transition-colors hover:bg-surface-tint disabled:opacity-50"
        :disabled="refreshing"
        @click="refresh"
      >
        <AppIcon name="refresh" :spin="refreshing" />
        <span>{{ refreshing ? '刷新中' : '刷新' }}</span>
      </button>
    </div>
  </div>
</template>
