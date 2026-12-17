<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { useScrollProximity } from '@/composables/useScrollProximity'
import { formatMoney, formatPercent } from '@/utils/currency'
import { add } from '@/utils/decimal'
import HtxDailyYieldDialog from '@/components/accounts/HtxDailyYieldDialog.vue'

const store = useFinanceStore()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)
const now = useNow({ interval: 1000 })
const status = computed(() => store.htxYieldAt(now.value))
const yieldDialogVisible = ref(false)

async function handleOverflow() {
  try {
    const plan = status.value.plan
    if (!plan.needsAction) {
      ElMessage.info(plan.reason)
      return
    }
    if (!plan.canExecute) {
      ElMessage.warning(plan.reason)
      return
    }
    await ElMessageBox.confirm(
      `将溢出 ${plan.transferAmount} USDT 转至 OKX，HTX 锁定为 ${plan.htxAfter} U？`,
      '执行溢流转存',
      { confirmButtonText: '确认转存', cancelButtonText: '取消', type: 'warning' },
    )
    const result = store.rebalanceHtxOverflow()
    if (result.executed) {
      ElMessage.success(`已转存 ${result.transferAmount} USDT → OKX`)
    } else {
      ElMessage.warning(result.reason)
    }
  } catch (error) {
    if (error instanceof Error && error.message) {
      ElMessage.error(error.message)
    }
  }
}
</script>

<template>
  <section
    ref="rootRef"
    class="intent-zone panel flex flex-col justify-between gap-4 p-6"
    :data-intent-active="isNear ? 'true' : undefined"
  >
    <div class="flex items-center justify-between gap-4">
      <h2 class="section-title">加密池</h2>
      <span
        class="inline-flex items-center gap-2 text-[14px] font-medium"
        :class="status.highYield ? 'text-ink-muted' : 'text-alert'"
      >
        <span class="status-dot" :class="status.highYield ? 'bg-ink' : 'bg-alert'" />
        {{ formatPercent(status.rate) }}
      </span>
    </div>

    <div class="space-y-2">
      <p class="stat-num text-[24px] font-semibold leading-tight text-ink">
        {{ formatMoney(add(store.htxEarnUsdt, store.okxEarnUsdt), 'USDT') }}
      </p>
      <p class="stat-num text-[14px] text-ink-muted">
        HTX {{ formatMoney(store.htxEarnUsdt, 'USDT') }} · OKX
        {{ formatMoney(store.okxEarnUsdt, 'USDT') }}
      </p>
      <div class="intent-actions flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          class="text-[14px] font-medium text-accent hover:underline"
          @click="yieldDialogVisible = true"
        >
          今日 {{ formatMoney(status.daily, 'USDT', { digits: 6 }) }}
        </button>
        <el-button
          v-if="status.plan.needsAction"
          size="small"
          :type="status.plan.canExecute ? 'danger' : 'default'"
          :disabled="!status.plan.canExecute"
          @click="handleOverflow"
        >
          {{ status.plan.canExecute ? '溢流转存' : '不足 2U' }}
        </el-button>
      </div>
    </div>

    <HtxDailyYieldDialog
      v-model:visible="yieldDialogVisible"
      :rows="status.hourlyLedger"
      :total="status.daily"
      :waiting-first-payout="status.waitingFirstPayout"
    />
  </section>
</template>
