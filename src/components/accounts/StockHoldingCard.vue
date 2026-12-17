<script setup lang="ts">
import type { UsStockHolding } from '@/types/finance'
import { formatMoney, formatPercent, stockCostBasis, stockMarketValue } from '@/utils/currency'
import { div, sub } from '@/utils/decimal'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { quoteToneClass } from '@/composables/useQuoteColor'
import { formatBeijingDateTime } from '@/utils/datetime'
import { usQuoteSessionLabel } from '@/utils/stock-prices'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'

const props = withDefaults(
  defineProps<{
    stock: UsStockHolding
    editable?: boolean
    removable?: boolean
  }>(),
  { editable: false, removable: false },
)

const emit = defineEmits<{
  topUp: []
  edit: []
  remove: []
}>()

const { moneyInBase } = useFinanceFormat()

const marketValue = computed(() => stockMarketValue(props.stock))
const costBasis = computed(() => stockCostBasis(props.stock))
const marketPrice = computed(() => props.stock.market_price ?? props.stock.cost_price)
const sessionLabel = computed(() => usQuoteSessionLabel(props.stock.price_session))
const pnl = computed(() => sub(marketValue.value, costBasis.value))
const pnlRate = computed(() => {
  if (!costBasis.value) return 0
  return div(pnl.value, costBasis.value)
})
</script>

<template>
  <article class="intent-zone panel flex flex-col gap-6 p-6">
    <div class="flex items-start justify-between gap-4">
      <div class="min-w-0">
        <p class="text-[18px] font-semibold text-ink">
          <span class="font-mono">{{ stock.symbol }}</span>
          <span class="ml-2 text-[14px] font-normal text-ink-muted">{{ stock.name }}</span>
        </p>
      </div>
      <div v-if="editable || removable" class="intent-actions flex shrink-0 items-center gap-2">
        <el-button v-if="editable" link type="primary" @click="emit('topUp')">补仓</el-button>
        <el-button v-if="editable" link @click="emit('edit')">修改</el-button>
        <el-button v-if="removable" link type="danger" @click="emit('remove')">删除</el-button>
      </div>
    </div>

    <dl class="grid grid-cols-2 gap-6 text-[14px] sm:grid-cols-4">
      <div>
        <dt class="text-ink-muted">数量</dt>
        <dd class="stat-num mt-1 font-medium text-ink">{{ stock.shares }}</dd>
      </div>
      <div>
        <dt class="text-ink-muted">持仓价</dt>
        <dd class="stat-num mt-1 font-medium text-ink">
          {{ formatMoney(stock.cost_price, 'USD') }}
        </dd>
      </div>
      <div>
        <dt class="text-ink-muted">现价</dt>
        <dd class="stat-num mt-1 font-medium text-ink">
          {{ formatMoney(marketPrice, 'USD') }}
          <span v-if="sessionLabel" class="ml-1 font-normal text-ink-muted">
            {{ sessionLabel }}
          </span>
        </dd>
        <dd v-if="stock.price_updated_at" class="stat-num mt-1 text-ink-muted">
          {{ formatBeijingDateTime(stock.price_updated_at) }}
        </dd>
      </div>
      <div>
        <dt class="text-ink-muted">
          <FormulaTooltip>
            成本
            <template #content>
              <p>{{ stock.shares }} × {{ formatMoney(stock.cost_price, 'USD') }}</p>
            </template>
          </FormulaTooltip>
        </dt>
        <dd class="stat-num mt-1 font-medium text-ink">{{ formatMoney(costBasis, 'USD') }}</dd>
      </div>
    </dl>

    <div class="flex flex-wrap items-baseline justify-between gap-4">
      <p class="stat-num text-[24px] font-semibold text-ink">
        {{ formatMoney(marketValue, 'USD') }}
        <span class="ml-2 text-[14px] font-normal text-ink-muted">
          ≈ {{ moneyInBase(marketValue, 'USD') }}
        </span>
      </p>
      <p class="stat-num text-[14px] font-medium" :class="quoteToneClass(pnl)">
        {{ pnl >= 0 ? '+' : '' }}{{ formatMoney(pnl, 'USD') }} ({{ formatPercent(pnlRate) }})
      </p>
    </div>
  </article>
</template>
