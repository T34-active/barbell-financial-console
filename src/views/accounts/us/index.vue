<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'
import StockHoldingCard from '@/components/accounts/StockHoldingCard.vue'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { quoteToneClass } from '@/composables/useQuoteColor'
import {
  convertCurrency,
  formatMoney,
  formatPercent,
  stockCostBasis,
  stockMarketValue,
} from '@/utils/currency'
import { add, div, round, sub } from '@/utils/decimal'
import { formatBeijingDateTime } from '@/utils/datetime'
import { holdingAfterBuy } from '@/utils/stock-holdings'
import {
  lookupStock,
  searchUsStocks,
  usQuoteSessionLabel,
  type StockProfile,
} from '@/utils/stock-prices'
import type { UsStockHolding } from '@/types/finance'

const store = useFinanceStore()
const { money, moneyInBase } = useFinanceFormat()

const brokerCash = computed(() => store.accounts.us_broker_cash ?? { hkd: 0, usd: 0 })
const cashDialogVisible = ref(false)
const cashHkd = ref(0)
const cashUsd = ref(0)
const showCashBaseLine = computed(() => {
  const base = store.baseCurrency
  return base !== 'HKD' && base !== 'USD'
})
const usdHkdRate = computed(() => store.settings.fx_to_hkd.USD)

function brokerCashFx(hkd: number, usd: number) {
  const fx = store.settings.fx_to_hkd
  const hkdAsUsd = convertCurrency(hkd, 'HKD', 'USD', fx)
  const usdAsHkd = convertCurrency(usd, 'USD', 'HKD', fx)
  return {
    hkdAsUsd,
    usdAsHkd,
    totalUsd: add(hkdAsUsd, usd),
    totalHkd: add(hkd, usdAsHkd),
    totalBase: add(store.toBase(hkd, 'HKD'), store.toBase(usd, 'USD')),
  }
}

const cashFx = computed(() => brokerCashFx(brokerCash.value.hkd, brokerCash.value.usd))
const cashDraftFx = computed(() => brokerCashFx(cashHkd.value, cashUsd.value))

function openEditCash() {
  cashHkd.value = brokerCash.value.hkd
  cashUsd.value = brokerCash.value.usd
  cashDialogVisible.value = true
}

function saveBrokerCash() {
  try {
    store.updateUsBrokerCash({ hkd: cashHkd.value, usd: cashUsd.value })
    cashDialogVisible.value = false
    ElMessage.success('券商现金已保存')
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

const quoteRefreshing = ref(false)
const editDialogVisible = ref(false)
const editingStock = ref<UsStockHolding | null>(null)
const editShares = ref(0)
const editCostPrice = ref(0)

const addStockVisible = ref(false)
const stockForm = ref({
  symbol: '',
  name: '',
  shares: 1,
  costPrice: 0,
})
const stockQuery = ref('')
const stockLookup = ref<StockProfile | null>(null)
const stockLookingUp = ref(false)
const stockSaving = ref(false)
let stockSuggestSeq = 0

const usHoldingPnl = computed(() => {
  let cost = 0
  let market = 0
  for (const stock of store.accounts.us_stock_pool) {
    cost = add(cost, stockCostBasis(stock))
    market = add(market, stockMarketValue(stock))
  }
  const pnl = sub(market, cost)
  return {
    cost,
    market,
    pnl,
    rate: cost > 0 ? div(pnl, cost) : 0,
  }
})

interface StockSuggestItem extends StockProfile {
  value: string
}

function openAddStock() {
  stockForm.value = { symbol: '', name: '', shares: 1, costPrice: 0 }
  stockQuery.value = ''
  stockLookup.value = null
  stockLookingUp.value = false
  addStockVisible.value = true
}

function applyStockPick(hit: StockProfile) {
  stockForm.value.symbol = hit.symbol
  stockForm.value.name = hit.name
  stockLookup.value = hit
  stockQuery.value = `${hit.symbol} ${hit.name}`
}

async function queryStockSuggestions(query: string, cb: (items: StockSuggestItem[]) => void) {
  const key = query.trim()
  const seq = ++stockSuggestSeq
  if (!key) {
    stockLookingUp.value = false
    cb([])
    return
  }
  stockLookingUp.value = true
  try {
    const list = await searchUsStocks(key)
    if (seq !== stockSuggestSeq) return
    cb(
      list.map((item) => ({
        ...item,
        value: `${item.symbol} ${item.name}`,
      })),
    )
  } catch {
    if (seq !== stockSuggestSeq) return
    cb([])
  } finally {
    if (seq === stockSuggestSeq) stockLookingUp.value = false
  }
}

function onStockSuggestSelect(item: Record<string, unknown>) {
  const symbol = String(item.symbol ?? '').toUpperCase()
  const name = String(item.name ?? '').trim()
  if (!symbol || !name) return
  applyStockPick({
    symbol,
    name,
    exchange: typeof item.exchange === 'string' ? item.exchange : undefined,
    price: typeof item.price === 'number' ? item.price : undefined,
  })
}

watch(stockQuery, (query) => {
  const selected = stockLookup.value
  if (!selected) return
  const label = `${selected.symbol} ${selected.name}`
  if (query.trim() !== label && query.trim().toUpperCase() !== selected.symbol) {
    stockLookup.value = null
    stockForm.value.symbol = ''
    stockForm.value.name = ''
  }
})

const stockReady = computed(() => stockLookup.value != null)
const stockLookupHint = computed(() => {
  const hit = stockLookup.value
  if (!hit) return ''
  return [hit.symbol, hit.name, hit.exchange].filter(Boolean).join(' · ')
})

async function saveAddStock() {
  const selected = stockLookup.value
  if (stockSaving.value || !selected) return
  stockSaving.value = true
  try {
    let price = selected.price
    let priceSession = selected.price_session
    let priceAsOf = selected.price_as_of
    let regularPrice = selected.regular_price
    try {
      const live = await lookupStock(selected.symbol)
      if (live.price && live.price > 0) {
        price = live.price
        priceSession = live.price_session
        priceAsOf = live.price_as_of
        regularPrice = live.regular_price
      }
    } catch {
      /* fallback to cost price */
    }
    const name = stockForm.value.name.trim() || selected.name
    store.upsertStock({
      id: selected.symbol.toLowerCase(),
      symbol: selected.symbol,
      name,
      shares: stockForm.value.shares,
      cost_price: stockForm.value.costPrice,
      currency: 'USD',
      market_price: price && price > 0 ? price : stockForm.value.costPrice,
      price_session: priceSession,
      regular_price: regularPrice,
      price_updated_at: priceAsOf,
    })
    addStockVisible.value = false
    ElMessage.success(`已添加 ${name}（${selected.symbol}）`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    stockSaving.value = false
  }
}

async function removeStock(stock: UsStockHolding) {
  try {
    await ElMessageBox.confirm(`确定删除 ${stock.symbol}（${stock.name}）？`, '删除美股持仓', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.removeAccount('us_stock_pool', stock.id)
    ElMessage.success(`已删除 ${stock.symbol}`)
  } catch {
    /* cancel */
  }
}

async function refreshQuotes() {
  quoteRefreshing.value = true
  try {
    const result = await store.refreshStockQuotesAndYields()
    const sessions = [...new Set(result.quotes.map((quote) => quote.session))]
    const sessionText = sessions.length === 1 ? usQuoteSessionLabel(sessions[0]) : '盘中/盘前盘后'
    const msg = `已拉取 ${result.priceUpdated} 只现价（${sessionText}）、${result.yieldUpdated} 只股息率`
    if (result.errors.length) {
      ElMessage.warning(`${msg}；部分失败：${result.errors.join('；')}`)
    } else {
      ElMessage.success(msg)
    }
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    quoteRefreshing.value = false
  }
}

const topUpVisible = ref(false)
const topUpStock = ref<UsStockHolding | null>(null)
const topUpShares = ref(0)
const topUpPrice = ref(0)

const topUpPreview = computed(() => {
  const stock = topUpStock.value
  if (!stock || !(topUpShares.value > 0) || !(topUpPrice.value > 0)) return null
  return holdingAfterBuy(stock.shares, stock.cost_price, topUpShares.value, topUpPrice.value)
})

const topUpUsdAfter = computed(() => {
  const preview = topUpPreview.value
  if (!preview) return null
  return round(sub(brokerCash.value.usd, preview.buy_amount), 2)
})

const topUpCashShort = computed(() => topUpUsdAfter.value != null && topUpUsdAfter.value < 0)

function openTopUpStock(stock: UsStockHolding) {
  topUpStock.value = stock
  topUpShares.value = 0
  topUpPrice.value =
    stock.market_price != null && stock.market_price > 0 ? stock.market_price : stock.cost_price
  topUpVisible.value = true
}

function saveTopUpStock() {
  const stock = topUpStock.value
  const preview = topUpPreview.value
  if (!stock || !preview || topUpCashShort.value) return
  try {
    store.addToStockHolding(stock.id, topUpShares.value, topUpPrice.value)
    topUpVisible.value = false
    ElMessage.success(`${stock.symbol} 已补仓至 ${preview.shares} 股`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

function openEditStock(stock: UsStockHolding) {
  editingStock.value = stock
  editShares.value = stock.shares
  editCostPrice.value = stock.cost_price
  editDialogVisible.value = true
}

function saveEditStock() {
  const stock = editingStock.value
  if (!stock) return
  try {
    store.updateStockHoldings([
      {
        id: stock.id,
        shares: editShares.value,
        cost_price: editCostPrice.value,
      },
    ])
    editDialogVisible.value = false
    ElMessage.success(`${stock.symbol} 持仓已保存`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

function stockMarketPrice(stock: UsStockHolding) {
  return stock.market_price ?? stock.cost_price
}

function stockRowPnl(stock: UsStockHolding) {
  return sub(stockMarketValue(stock), stockCostBasis(stock))
}

function stockRowPnlRate(stock: UsStockHolding) {
  const cost = stockCostBasis(stock)
  return cost > 0 ? div(stockRowPnl(stock), cost) : 0
}

function stockSessionText(stock: UsStockHolding) {
  return usQuoteSessionLabel(stock.price_session)
}
</script>

<template>
  <section class="space-y-12">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h2 class="section-title">美股池</h2>
      <div class="flex flex-wrap gap-3">
        <el-button :loading="quoteRefreshing" @click="refreshQuotes">拉取现价</el-button>
        <el-button @click="openEditCash">修改现金</el-button>
        <el-button type="primary" @click="openAddStock">新增持仓</el-button>
      </div>
    </div>

    <div class="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            美股池合计
            <template #content>
              <p>
                持仓 {{ moneyInBase(usHoldingPnl.market, 'USD') }} + 现金
                {{ money(store.usBrokerCashValue) }}
              </p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[24px] font-semibold text-ink">{{ money(store.usStockValue) }}</p>
      </div>

      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            持仓市值
            <template #content>
              <p>成本 {{ formatMoney(usHoldingPnl.cost, 'USD') }}</p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(usHoldingPnl.market, 'USD') }}
        </p>
        <p class="stat-num text-[14px] text-ink-muted">
          ≈ {{ moneyInBase(usHoldingPnl.market, 'USD') }}
        </p>
      </div>

      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            持仓盈亏
            <template #content>
              <p>
                {{ formatMoney(usHoldingPnl.market, 'USD') }} −
                {{ formatMoney(usHoldingPnl.cost, 'USD') }}
              </p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[24px] font-semibold" :class="quoteToneClass(usHoldingPnl.pnl)">
          {{ usHoldingPnl.pnl >= 0 ? '+' : '' }}{{ formatMoney(usHoldingPnl.pnl, 'USD') }}
        </p>
        <p class="stat-num text-[14px]" :class="quoteToneClass(usHoldingPnl.rate)">
          {{ usHoldingPnl.rate >= 0 ? '+' : '' }}{{ formatPercent(usHoldingPnl.rate) }}
        </p>
      </div>

      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            券商现金
            <template #content>
              <p>港币 {{ formatMoney(brokerCash.hkd, 'HKD') }} (÷ {{ usdHkdRate.toFixed(4) }})</p>
              <p>美元 {{ formatMoney(brokerCash.usd, 'USD') }}</p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(cashFx.totalUsd, 'USD') }}
        </p>
        <p class="stat-num text-[14px] text-ink-muted">
          {{ formatMoney(brokerCash.hkd, 'HKD') }} · {{ formatMoney(brokerCash.usd, 'USD') }}
        </p>
      </div>
    </div>

    <div class="grid gap-6 lg:hidden">
      <StockHoldingCard
        v-for="row in store.accounts.us_stock_pool"
        :key="row.id"
        :stock="row"
        editable
        removable
        @top-up="openTopUpStock(row)"
        @edit="openEditStock(row)"
        @remove="removeStock(row)"
      />
    </div>

    <el-table
      :data="store.accounts.us_stock_pool"
      empty-text="暂无持仓"
      class="hidden w-full lg:block"
      @row-click="openEditStock"
    >
      <el-table-column label="标的" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <p class="font-mono font-medium text-ink">{{ row.symbol }}</p>
          <p class="truncate text-[14px] text-ink-muted">{{ row.name }}</p>
        </template>
      </el-table-column>
      <el-table-column label="数量" min-width="96" align="right">
        <template #default="{ row }">
          <span class="stat-num">{{ row.shares }}</span>
        </template>
      </el-table-column>
      <el-table-column label="持仓价" min-width="108" align="right">
        <template #default="{ row }">
          <span class="stat-num">{{ formatMoney(row.cost_price, 'USD') }}</span>
        </template>
      </el-table-column>
      <el-table-column label="现价" min-width="136" align="right">
        <template #default="{ row }">
          <p class="stat-num">{{ formatMoney(stockMarketPrice(row as UsStockHolding), 'USD') }}</p>
          <p v-if="stockSessionText(row as UsStockHolding)" class="text-[14px] text-ink-muted">
            {{ stockSessionText(row as UsStockHolding) }}
          </p>
          <p v-if="row.price_updated_at" class="stat-num text-[14px] text-ink-muted">
            {{ formatBeijingDateTime(row.price_updated_at) }}
          </p>
        </template>
      </el-table-column>
      <el-table-column label="市值" min-width="116" align="right">
        <template #default="{ row }">
          <span class="stat-num">
            {{ formatMoney(stockMarketValue(row as UsStockHolding), 'USD') }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="盈亏" min-width="160" align="right">
        <template #default="{ row }">
          <span class="stat-num" :class="quoteToneClass(stockRowPnl(row as UsStockHolding))">
            {{ stockRowPnl(row as UsStockHolding) >= 0 ? '+' : ''
            }}{{ formatMoney(stockRowPnl(row as UsStockHolding), 'USD') }} ({{
              formatPercent(stockRowPnlRate(row as UsStockHolding))
            }})
          </span>
        </template>
      </el-table-column>
      <el-table-column label="股息" min-width="88" align="right">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">
            {{
              row.est_div_yield != null && row.est_div_yield >= 0
                ? formatPercent(row.est_div_yield)
                : '—'
            }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="176" fixed="right">
        <template #default="{ row }">
          <div class="intent-actions flex items-center gap-1">
            <el-button link type="primary" @click.stop="openTopUpStock(row as UsStockHolding)">
              补仓
            </el-button>
            <el-button link @click.stop="openEditStock(row as UsStockHolding)">修改</el-button>
            <el-button link type="danger" @click.stop="removeStock(row as UsStockHolding)">
              删除
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="addStockVisible"
      title="新增美股持仓"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">搜索标的</label>
          <el-autocomplete
            v-model="stockQuery"
            :fetch-suggestions="queryStockSuggestions"
            :debounce="300"
            :trigger-on-focus="false"
            highlight-first-item
            placeholder="AAPL / 苹果"
            class="w-full!"
            @select="onStockSuggestSelect"
          >
            <template #default="{ item }">
              <div class="flex min-w-0 items-center justify-between gap-3">
                <span class="font-mono">{{ item.symbol }}</span>
                <span class="truncate text-ink-muted">{{ item.name }}</span>
              </div>
            </template>
          </el-autocomplete>
          <p v-if="stockLookingUp" class="text-[14px] text-ink-muted">搜索中…</p>
          <p v-else-if="stockLookup" class="text-[14px] text-accent">{{ stockLookupHint }}</p>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">名称</label>
          <el-input v-model="stockForm.name" maxlength="48" />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">数量 (股)</label>
          <el-input-number
            v-model="stockForm.shares"
            :min="0.0001"
            :step="1"
            :precision="4"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">持仓价 (USD)</label>
          <AmountInput v-model="stockForm.costPrice" :min="0.01" class="w-full!" />
        </div>
      </div>
      <template #footer>
        <el-button @click="addStockVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="stockSaving"
          :disabled="!stockReady"
          @click="saveAddStock"
        >
          添加
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="topUpVisible"
      :title="topUpStock ? `补仓 ${topUpStock.symbol}` : '补仓'"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div v-if="topUpStock" class="space-y-5">
        <p class="stat-num text-[14px] text-ink-muted">
          {{ topUpStock.name }} · {{ topUpStock.shares }} 股 ×
          {{ formatMoney(topUpStock.cost_price, 'USD') }}
        </p>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">买入数量 (股)</label>
          <el-input-number
            v-model="topUpShares"
            :min="0"
            :step="1"
            :precision="4"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">成交价 (USD)</label>
          <AmountInput v-model="topUpPrice" :min="0.01" class="w-full!" />
        </div>
        <div v-if="topUpPreview" class="space-y-2 text-[14px]">
          <p class="stat-num text-ink">
            {{ topUpPreview.shares }} 股 · 均价 {{ formatMoney(topUpPreview.cost_price, 'USD') }}
          </p>
          <p class="stat-num" :class="topUpCashShort ? 'text-alert' : 'text-ink-muted'">
            扣现金 {{ formatMoney(topUpPreview.buy_amount, 'USD') }} · 剩余
            {{ formatMoney(topUpUsdAfter ?? 0, 'USD') }}
            <template v-if="topUpCashShort">(不足)</template>
          </p>
        </div>
      </div>
      <template #footer>
        <el-button @click="topUpVisible = false">取消</el-button>
        <el-button
          type="primary"
          :disabled="!topUpPreview || topUpCashShort"
          @click="saveTopUpStock"
        >
          确认补仓
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="cashDialogVisible"
      title="修改券商现金"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">港币现金 (HKD)</label>
          <AmountInput v-model="cashHkd" :min="0" class="w-full!" />
          <p class="stat-num text-[14px] text-ink-muted">
            ≈ {{ formatMoney(cashDraftFx.hkdAsUsd, 'USD') }}
            <template v-if="showCashBaseLine">· {{ moneyInBase(cashHkd, 'HKD') }}</template>
          </p>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">美元现金 (USD)</label>
          <AmountInput v-model="cashUsd" :min="0" class="w-full!" />
          <p class="stat-num text-[14px] text-ink-muted">
            ≈ {{ formatMoney(cashDraftFx.usdAsHkd, 'HKD') }}
            <template v-if="showCashBaseLine">· {{ moneyInBase(cashUsd, 'USD') }}</template>
          </p>
        </div>
        <p class="stat-num text-[14px] text-ink">
          合计 {{ formatMoney(cashDraftFx.totalUsd, 'USD') }} ·
          {{ formatMoney(cashDraftFx.totalHkd, 'HKD') }}
        </p>
      </div>
      <template #footer>
        <el-button @click="cashDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveBrokerCash">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="editDialogVisible"
      :title="editingStock ? `修改 ${editingStock.symbol}` : '修改持仓'"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div v-if="editingStock" class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">数量 (股)</label>
          <el-input-number
            v-model="editShares"
            :min="0.0001"
            :step="1"
            :precision="4"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">持仓价 (USD)</label>
          <AmountInput v-model="editCostPrice" :min="0.01" class="w-full!" />
        </div>
      </div>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEditStock">保存</el-button>
      </template>
    </el-dialog>
  </section>
</template>
