<script setup lang="ts">
import NetWorthHero from './components/NetWorthHero.vue'
import SafetyLineAlert from './components/SafetyLineAlert.vue'
import IncertoContractBanner from './components/IncertoContractBanner.vue'
import SavingsRateBanner from './components/SavingsRateBanner.vue'
import CryptoStakeBanner from './components/CryptoStakeBanner.vue'
import BarbellGauge from './components/BarbellGauge.vue'
import OverviewPulse from './components/OverviewPulse.vue'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { isNavFundAccount } from '@/utils/fund-nav'
import { formatMoney, formatPercent, stockCostBasis, stockMarketValue } from '@/utils/currency'
import { resolveNextPaydayHint } from '@/utils/payday'
import { quoteToneClass } from '@/composables/useQuoteColor'
import { div, sub } from '@/utils/decimal'
import type { PoolAccount, UsStockHolding } from '@/types/finance'

const { money } = useFinanceFormat()
const store = useFinanceStore()

const safeRmb = computed(() => store.accounts.rmb_pool.filter((a) => !isNavFundAccount(a)))
const previewFunds = computed(() => {
  const ids = store.settings.asset_classification.neutral_assets
  return store.accounts.rmb_pool.filter((a) => ids.includes(a.id) && isNavFundAccount(a))
})
const stocks = computed(() => store.accounts.us_stock_pool)
const openLoans = computed(() =>
  store.loans.items.filter((item) => item.status === 'open' || item.status === 'partial'),
)

const nextPayday = computed(() =>
  resolveNextPaydayHint({
    paydayDay: store.settings.rules.payday_day ?? 10,
    postponeWeekend: store.settings.rules.payday_postpone_weekend ?? true,
    isPeriodConfirmed: (periodYearMonth) => !!store.getRecordByMonth(periodYearMonth),
  }),
)

function stockPrice(stock: UsStockHolding) {
  return stock.market_price ?? stock.cost_price
}

function stockPnl(stock: UsStockHolding) {
  return sub(stockMarketValue(stock), stockCostBasis(stock))
}

function stockPnlRate(stock: UsStockHolding) {
  const cost = stockCostBasis(stock)
  return cost > 0 ? div(stockPnl(stock), cost) : 0
}

function yieldText(account: PoolAccount) {
  const rate = account.yield_rate
  if (!(rate != null && rate > 0)) return '—'
  return formatPercent(rate, account.id === 'yulibao' ? 3 : 1)
}
</script>

<template>
  <div class="space-y-16">
    <div class="intent-zone flex flex-wrap items-center justify-between gap-4">
      <h1 class="section-title">资产总览</h1>
      <div class="flex items-center gap-6 text-[14px] text-ink-muted">
        <span class="stat-num">
          <template v-if="nextPayday.isToday">今日发薪 · {{ nextPayday.periodYearMonth }}</template>
          <template v-else-if="nextPayday.isOverdue">待补录 · {{ nextPayday.label }}</template>
          <template v-else>发薪 {{ nextPayday.label }}</template>
        </span>
        <RouterLink to="/accounts" class="intent-actions font-medium text-accent hover:underline">
          全部账户
        </RouterLink>
      </div>
    </div>

    <NetWorthHero />

    <IncertoContractBanner />

    <div class="grid gap-6 lg:grid-cols-3">
      <SafetyLineAlert />
      <SavingsRateBanner />
      <CryptoStakeBanner />
    </div>

    <OverviewPulse />

    <BarbellGauge />

    <section class="grid gap-12 xl:grid-cols-2">
      <div class="min-w-0 space-y-6">
        <div class="flex items-baseline justify-between gap-4">
          <h2 class="section-title">人民币安全</h2>
          <span class="stat-num text-[14px] text-ink-muted">{{ safeRmb.length }}</span>
        </div>
        <el-table :data="safeRmb" empty-text="暂无账户" class="w-full">
          <el-table-column prop="name" label="账户" min-width="140" show-overflow-tooltip />
          <el-table-column label="余额" min-width="120" align="right">
            <template #default="{ row }">
              <span class="stat-num">{{ formatMoney(row.amount, row.currency) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="年化" min-width="96" align="right">
            <template #default="{ row }">
              <span class="stat-num text-ink-muted">{{ yieldText(row as PoolAccount) }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="min-w-0 space-y-6">
        <div class="flex items-baseline justify-between gap-4">
          <h2 class="section-title">借出应收</h2>
          <span class="stat-num text-[14px] text-ink-muted">{{ openLoans.length }}</span>
        </div>
        <el-table :data="openLoans" empty-text="暂无在途" class="w-full">
          <el-table-column
            prop="counterparty"
            label="借款人"
            min-width="120"
            show-overflow-tooltip
          />
          <el-table-column label="未收回" min-width="120" align="right">
            <template #default="{ row }">
              <span class="stat-num">{{ formatMoney(row.remaining, 'CNY') }}</span>
            </template>
          </el-table-column>
          <el-table-column label="到期" min-width="120" align="right">
            <template #default="{ row }">
              <span class="stat-num text-ink-muted">{{ row.due_at || '—' }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="min-w-0 space-y-6 xl:col-span-2">
        <div class="flex flex-wrap items-baseline justify-between gap-4">
          <h2 class="section-title">美股持仓</h2>
          <span class="stat-num text-[14px] text-ink-muted">
            现金 {{ money(store.usBrokerCashValue) }} · {{ stocks.length }} 只
          </span>
        </div>
        <el-table :data="stocks" empty-text="暂无持仓" class="w-full">
          <el-table-column label="标的" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="font-mono font-medium text-ink">{{ row.symbol }}</span>
              <span class="ml-3 text-ink-muted">{{ row.name }}</span>
            </template>
          </el-table-column>
          <el-table-column label="数量" min-width="96" align="right">
            <template #default="{ row }">
              <span class="stat-num">{{ row.shares }}</span>
            </template>
          </el-table-column>
          <el-table-column label="现价" min-width="112" align="right">
            <template #default="{ row }">
              <span class="stat-num">
                {{ formatMoney(stockPrice(row as UsStockHolding), 'USD') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="市值" min-width="120" align="right">
            <template #default="{ row }">
              <span class="stat-num">
                {{ formatMoney(stockMarketValue(row as UsStockHolding), 'USD') }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="盈亏" min-width="168" align="right">
            <template #default="{ row }">
              <span class="stat-num" :class="quoteToneClass(stockPnl(row as UsStockHolding))">
                {{ stockPnl(row as UsStockHolding) >= 0 ? '+' : ''
                }}{{ formatMoney(stockPnl(row as UsStockHolding), 'USD') }} ({{
                  formatPercent(stockPnlRate(row as UsStockHolding))
                }})
              </span>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div v-if="previewFunds.length" class="min-w-0 space-y-6 xl:col-span-2">
        <div class="flex items-baseline justify-between gap-4">
          <h2 class="section-title">公募基金</h2>
          <span class="stat-num text-[14px] text-ink-muted">{{ previewFunds.length }}</span>
        </div>
        <el-table :data="previewFunds" class="w-full">
          <el-table-column prop="name" label="基金" min-width="180" show-overflow-tooltip />
          <el-table-column label="估值" min-width="128" align="right">
            <template #default="{ row }">
              <span class="stat-num">{{ formatMoney(row.amount, row.currency) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="text-ink-muted">{{ row.note || '—' }}</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>
  </div>
</template>
