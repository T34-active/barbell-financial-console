<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'
import { quoteToneClass } from '@/composables/useQuoteColor'
import { useFinanceStore } from '@/stores/finance'
import type { FundLot, PoolAccount } from '@/types/finance'
import {
  formatMoney,
  formatPercent,
  fundCostBasis,
  fundMarketValue,
  fundPnl,
} from '@/utils/currency'
import {
  formatBeijingDateTime,
  formatMonthDay,
  isFutureBeijingDate,
  nowBeijingDateTime,
  parseBeijingDateTime,
} from '@/utils/datetime'
import { add, div, mul, round, sub } from '@/utils/decimal'
import { derivePrevNav, lotDailyPnl } from '@/utils/fund-nav'
import {
  findPublishedNav,
  isPendingFundLot,
  pendingFundAmount,
  resolveFundBuySettlement,
} from '@/utils/fund-trade'

const props = defineProps<{
  account: PoolAccount
}>()

const store = useFinanceStore()
const currency = computed(() => props.account.currency)
const navRefreshing = ref(false)
const tradeMode = ref<'buy' | 'sell'>('buy')
const buyForm = ref({
  amount: 100,
  applyAt: nowBeijingDateTime(),
  note: '',
})
const sellForm = ref({
  shares: 0,
  redeemNav: 0,
  note: '',
})

const lots = computed<FundLot[]>(() => props.account.fund_lots ?? [])

const summary = computed(() => {
  const account = props.account
  const { pnl, rate } = fundPnl(account)
  const cost = fundCostBasis(account)
  const shares = account.shares ?? 0
  return {
    cost,
    market: fundMarketValue(account),
    pnl,
    rate,
    nav: account.nav ?? 0,
    costNav:
      shares > 0 && cost > 0 ? round(div(sub(cost, pendingFundAmount(lots.value)), shares), 4) : 0,
    shares,
    pending: pendingFundAmount(account.fund_lots ?? []),
    asOf: account.nav_updated_at?.slice(0, 10) ?? '',
  }
})

const daily = computed(() => {
  const account = props.account
  const nav = account.nav ?? 0
  const asOf = (account.nav_updated_at ?? '').slice(0, 10)
  const storedPrev = account.prev_nav ?? 0
  const prevNav = storedPrev > 0 ? storedPrev : derivePrevNav(nav, account.nav_day_change)
  const dayChange =
    account.nav_day_change ?? (prevNav > 0 && nav > 0 ? div(sub(nav, prevNav), prevNav) : 0)
  const pnl = lots.value.length
    ? round(
        lots.value.reduce((sum, lot) => add(sum, lotDailyPnl(lot, nav, prevNav, asOf)), 0),
        2,
      )
    : prevNav > 0
      ? round(mul(account.shares ?? 0, sub(nav, prevNav)), 2)
      : 0
  return {
    prevNav,
    dayChange,
    pnl,
    asOf,
    available: prevNav > 0 && nav > 0,
  }
})

const sharesText = computed(() => (summary.value.shares ? summary.value.shares.toFixed(4) : '—'))
const navText = computed(() => (summary.value.nav ? summary.value.nav.toFixed(4) : '—'))
const prevNavText = computed(() => (daily.value.available ? daily.value.prevNav.toFixed(4) : '—'))
const costNavText = computed(() => (summary.value.costNav ? summary.value.costNav.toFixed(4) : '—'))

function lotTodayPnl(lot: FundLot) {
  return lotDailyPnl(lot, summary.value.nav, daily.value.prevNav, daily.value.asOf)
}

const dailyLog = computed(() => props.account.daily_pnl ?? [])
const dailyPage = ref(1)
const dailyPageSize = ref(10)
const dailyPageRows = computed(() => {
  const start = (dailyPage.value - 1) * dailyPageSize.value
  return dailyLog.value.slice(start, start + dailyPageSize.value)
})

watch([() => dailyLog.value.length, dailyPageSize], () => {
  const maxPage = Math.max(1, Math.ceil(dailyLog.value.length / dailyPageSize.value) || 1)
  if (dailyPage.value > maxPage) dailyPage.value = maxPage
})

function lotMarketValue(lot: FundLot) {
  if (isPendingFundLot(lot)) return lot.amount
  const nav = props.account.nav
  if (!(nav! > 0)) return 0
  return round(mul(lot.shares, nav!), 2)
}

function lotPnl(lot: FundLot) {
  if (isPendingFundLot(lot)) return 0
  return sub(lotMarketValue(lot), lot.amount)
}

function lotPnlRate(lot: FundLot) {
  if (!(lot.amount > 0)) return 0
  return div(lotPnl(lot), lot.amount)
}

function lotRemark(lot: FundLot): string {
  const parts: string[] = []
  if (lot.apply_at) parts.push(formatBeijingDateTime(lot.apply_at))
  if (lot.note) parts.push(lot.note)
  return parts.join(' · ')
}

const buySettlement = computed(() =>
  resolveFundBuySettlement(parseBeijingDateTime(buyForm.value.applyAt)),
)
const buyKnownNav = computed(() => findPublishedNav(props.account, buySettlement.value.navDate))
const buyPreviewShares = computed(() => {
  const amount = buyForm.value.amount
  const nav = buyKnownNav.value
  if (!(amount > 0) || !(nav > 0)) return 0
  return round(div(amount, nav), 4)
})

const sellPreview = computed(() => {
  const shares = sellForm.value.shares
  const nav = sellForm.value.redeemNav
  const costNav = summary.value.costNav
  if (!(shares > 0)) return { proceeds: 0, cost: 0, realized: 0 }
  const proceeds = nav > 0 ? round(mul(shares, nav), 2) : 0
  const cost = costNav > 0 ? round(mul(shares, costNav), 2) : 0
  return {
    proceeds,
    cost,
    realized: round(sub(proceeds, cost), 2),
  }
})

watch(
  () => props.account.nav,
  (nav) => {
    if (!(nav && nav > 0)) return
    if (!(sellForm.value.redeemNav > 0)) sellForm.value.redeemNav = nav
  },
  { immediate: true },
)

watch(tradeMode, (mode) => {
  if (mode === 'buy') buyForm.value.applyAt = nowBeijingDateTime()
})

async function refreshNav() {
  navRefreshing.value = true
  try {
    const result = await store.refreshFundNav(props.account.id)
    ElMessage.success(`${props.account.name} 净值 ${result.nav}（${result.as_of}）`)
    if (!(sellForm.value.redeemNav > 0)) sellForm.value.redeemNav = result.nav
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    navRefreshing.value = false
  }
}

function saveBuy() {
  try {
    const lot = store.addFundLot(props.account.id, {
      amount: buyForm.value.amount,
      applyAt: buyForm.value.applyAt,
      note: buyForm.value.note,
    })
    ElMessage.success(
      lot.pending
        ? `已记在途 ${formatMoney(lot.amount, currency.value)}`
        : `已加仓 ${lot.shares.toFixed(4)} 份`,
    )
    buyForm.value.amount = 100
    buyForm.value.applyAt = nowBeijingDateTime()
    buyForm.value.note = ''
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

function saveSell() {
  try {
    const result = store.sellFundShares(props.account.id, {
      shares: sellForm.value.shares,
      redeemNav: sellForm.value.redeemNav,
      note: sellForm.value.note,
    })
    ElMessage.success(`已卖出 ${result.sold_shares.toFixed(4)} 份`)
    sellForm.value.shares = 0
    sellForm.value.note = ''
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function removeProduct() {
  const account = props.account
  try {
    await ElMessageBox.confirm(`确定删除「${account.name}」？`, '删除基金', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.removeAccount('rmb_pool', account.id)
    ElMessage.success(`已删除 ${account.name}`)
  } catch {
    /* cancel */
  }
}
</script>

<template>
  <section class="intent-zone space-y-10">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-baseline gap-3">
        <h3 class="section-title">{{ account.name }}</h3>
        <span v-if="account.fund_code" class="stat-num text-[14px] text-ink-muted">
          {{ account.fund_code }}
        </span>
      </div>
      <div class="intent-actions flex flex-wrap gap-3">
        <el-button :loading="navRefreshing" @click="refreshNav">刷新净值</el-button>
        <el-button type="danger" plain @click="removeProduct">删除</el-button>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-6 sm:grid-cols-5">
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">市值</p>
        <p class="stat-num text-[18px] font-semibold text-ink">
          {{ formatMoney(summary.market, currency) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">成本</p>
        <p class="stat-num text-[18px] font-semibold text-ink">
          {{ formatMoney(summary.cost, currency) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            最新净值
            <template #content>
              <p>成本净值 {{ costNavText }} · 上日 {{ prevNavText }} · 份额 {{ sharesText }}</p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[18px] font-semibold text-ink">{{ navText }}</p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">今日盈亏</p>
        <p
          class="stat-num text-[18px] font-semibold"
          :class="daily.available ? quoteToneClass(daily.pnl) : 'text-ink-muted'"
        >
          {{
            daily.available
              ? `${daily.pnl >= 0 ? '+' : ''}${formatMoney(daily.pnl, currency)}`
              : '—'
          }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">浮盈亏</p>
        <p class="stat-num text-[18px] font-semibold" :class="quoteToneClass(summary.pnl)">
          {{ summary.pnl >= 0 ? '+' : '' }}{{ formatMoney(summary.pnl, currency) }}
        </p>
        <p class="stat-num text-[14px]" :class="quoteToneClass(summary.rate)">
          {{ summary.rate >= 0 ? '+' : '' }}{{ formatPercent(summary.rate) }}
        </p>
      </div>
    </div>

    <div class="panel space-y-6 p-6 md:p-8">
      <el-radio-group v-model="tradeMode">
        <el-radio-button value="buy">加仓</el-radio-button>
        <el-radio-button value="sell">卖出</el-radio-button>
      </el-radio-group>

      <div v-if="tradeMode === 'buy'" class="grid gap-5 sm:grid-cols-3">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">投入金额 ({{ currency }})</label>
          <AmountInput v-model="buyForm.amount" :min="0.01" class="w-full!" />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">申购时间</label>
          <el-date-picker
            v-model="buyForm.applyAt"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm"
            format="YYYY-MM-DD HH:mm"
            :disabled-date="isFutureBeijingDate"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">备注</label>
          <el-input v-model="buyForm.note" maxlength="32" />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-4 sm:col-span-3">
          <p class="stat-num text-[14px] text-ink-muted">
            净值日 {{ buySettlement.navDate }} · 预估
            {{ buyPreviewShares ? `${buyPreviewShares.toFixed(4)} 份` : '在途' }}
          </p>
          <el-button type="primary" @click="saveBuy">确认加仓</el-button>
        </div>
      </div>

      <div v-else class="grid gap-5 sm:grid-cols-3">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">卖出份额</label>
          <el-input-number
            v-model="sellForm.shares"
            :min="0.0001"
            :max="summary.shares || undefined"
            :step="0.01"
            :precision="4"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">赎回净值</label>
          <el-input-number
            v-model="sellForm.redeemNav"
            :min="0.0001"
            :step="0.0001"
            :precision="4"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">备注</label>
          <el-input v-model="sellForm.note" maxlength="32" />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-4 sm:col-span-3">
          <p class="stat-num text-[14px] text-ink-muted">
            估到账 {{ formatMoney(sellPreview.proceeds, currency) }} · 盈亏
            <span :class="quoteToneClass(sellPreview.realized)">
              {{ sellPreview.realized >= 0 ? '+' : ''
              }}{{ formatMoney(sellPreview.realized, currency) }}
            </span>
          </p>
          <el-button type="danger" @click="saveSell">确认卖出</el-button>
        </div>
      </div>
    </div>

    <div class="space-y-4">
      <h4 class="section-title">加仓明细</h4>
      <el-table :data="lots" empty-text="暂无明细" class="w-full">
        <el-table-column label="净值日" min-width="124">
          <template #default="{ row }">
            <span class="stat-num">{{ row.confirm_date }}</span>
            <span v-if="isPendingFundLot(row as FundLot)" class="ml-2 text-accent">在途</span>
          </template>
        </el-table-column>
        <el-table-column label="投入" min-width="108" align="right">
          <template #default="{ row }">
            <span class="stat-num">{{ formatMoney(row.amount, currency) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="确认净值" min-width="100" align="right">
          <template #default="{ row }">
            <span class="stat-num text-ink-muted">
              {{ isPendingFundLot(row as FundLot) ? '待公布' : row.confirm_nav.toFixed(4) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="份额" min-width="100" align="right">
          <template #default="{ row }">
            <span class="stat-num">
              {{ isPendingFundLot(row as FundLot) ? '—' : row.shares.toFixed(4) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="现市值" min-width="108" align="right">
          <template #default="{ row }">
            <span class="stat-num">
              {{ formatMoney(lotMarketValue(row as FundLot), currency) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="今日" min-width="108" align="right">
          <template #default="{ row }">
            <span
              class="stat-num"
              :class="
                daily.available && !isPendingFundLot(row as FundLot)
                  ? quoteToneClass(lotTodayPnl(row as FundLot))
                  : 'text-ink-muted'
              "
            >
              {{
                !isPendingFundLot(row as FundLot) && daily.available
                  ? `${lotTodayPnl(row as FundLot) >= 0 ? '+' : ''}${formatMoney(lotTodayPnl(row as FundLot), currency)}`
                  : '—'
              }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="浮盈亏" min-width="148" align="right">
          <template #default="{ row }">
            <span
              class="stat-num"
              :class="
                isPendingFundLot(row as FundLot)
                  ? 'text-ink-muted'
                  : quoteToneClass(lotPnl(row as FundLot))
              "
            >
              {{
                isPendingFundLot(row as FundLot)
                  ? '—'
                  : `${lotPnl(row as FundLot) >= 0 ? '+' : ''}${formatMoney(lotPnl(row as FundLot), currency)} (${formatPercent(lotPnlRate(row as FundLot))})`
              }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="text-ink-muted" :title="lotRemark(row as FundLot) || undefined">
              {{ row.note || '—' }}
            </span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div v-if="dailyLog.length" class="space-y-4">
      <h4 class="section-title">每日盈亏</h4>
      <el-table :data="dailyPageRows" class="w-full">
        <el-table-column label="日期" min-width="120">
          <template #default="{ row }">
            <span class="stat-num">{{ formatMonthDay(row.date) }}</span>
            <span class="ml-2 text-ink-muted">{{ row.date.slice(0, 4) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="当日盈亏" min-width="120" align="right">
          <template #default="{ row }">
            <span class="stat-num" :class="quoteToneClass(row.pnl)">
              {{ row.pnl >= 0 ? '+' : '' }}{{ formatMoney(row.pnl, currency) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="日涨跌" min-width="108" align="right">
          <template #default="{ row }">
            <span class="stat-num" :class="quoteToneClass(row.day_change)">
              {{ row.day_change >= 0 ? '+' : '' }}{{ formatPercent(row.day_change) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="净值" min-width="100" align="right">
          <template #default="{ row }">
            <span class="stat-num">{{ row.nav.toFixed(4) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="份额" min-width="108" align="right">
          <template #default="{ row }">
            <span class="stat-num text-ink-muted">{{ row.shares.toFixed(4) }}</span>
          </template>
        </el-table-column>
      </el-table>

      <div class="flex justify-end pt-2">
        <el-pagination
          v-model:current-page="dailyPage"
          v-model:page-size="dailyPageSize"
          :page-sizes="[10, 20, 30]"
          :total="dailyLog.length"
          layout="total, prev, pager, next"
        />
      </div>
    </div>
  </section>
</template>
