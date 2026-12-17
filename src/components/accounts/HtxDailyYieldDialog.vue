<script setup lang="ts">
import { formatMoney } from '@/utils/currency'
import { formatBeijingHourLabel } from '@/utils/datetime'
import type { HtxHourlyLedgerRow } from '@/utils/htx-rebalance'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'

const props = withDefaults(
  defineProps<{
    visible: boolean
    rows: HtxHourlyLedgerRow[]
    total: number
    waitingFirstPayout?: boolean
  }>(),
  { waitingFirstPayout: false },
)

const emit = defineEmits<{
  'update:visible': [value: boolean]
}>()

const dialogVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    title="HTX 24 小时收益"
    width="920px"
    align-center
    destroy-on-close
    class="htx-yield-dialog"
  >
    <el-table :data="rows" max-height="65vh" class="w-full">
      <el-table-column min-width="148">
        <template #header>
          <FormulaTooltip>
            发放时间
            <template #content>
              <p>每个北京时间整点发放上一小时利息</p>
            </template>
          </FormulaTooltip>
        </template>
        <template #default="{ row }">
          <span class="stat-num">{{ formatBeijingHourLabel(row.paidAt) }}</span>
        </template>
      </el-table-column>
      <el-table-column min-width="148" align="right">
        <template #header>
          <FormulaTooltip>
            小时收益
            <template #content>
              <p>ROUND_UP(当时本金 × 时利率, 8 位)</p>
              <p>时利率 = 年化 ÷ 8760</p>
            </template>
          </FormulaTooltip>
        </template>
        <template #default="{ row }">
          <span class="stat-num">{{ formatMoney(row.interest, 'USDT', { digits: 8 }) }}</span>
        </template>
      </el-table-column>
      <el-table-column min-width="148" align="right">
        <template #header>
          <FormulaTooltip>
            复投本金
            <template #content>
              <p>发放前本金 + 本小时收益</p>
            </template>
          </FormulaTooltip>
        </template>
        <template #default="{ row }">
          <span class="stat-num">{{ formatMoney(row.principalAfter, 'USDT', { digits: 8 }) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" min-width="88" align="right">
        <template #default="{ row }">
          <span :class="row.credited ? 'text-ink' : 'text-accent'">
            {{ row.credited ? '已到账' : '待发放' }}
          </span>
        </template>
      </el-table-column>
    </el-table>

    <div class="mt-6 flex items-center justify-between text-[16px] font-semibold">
      <span class="text-ink-muted">合计</span>
      <span class="stat-num text-ink">{{ formatMoney(total, 'USDT', { digits: 8 }) }}</span>
    </div>
  </el-dialog>
</template>

<style>
.htx-yield-dialog.el-dialog {
  width: min(920px, 92vw) !important;
  max-width: 92vw;
}
</style>
