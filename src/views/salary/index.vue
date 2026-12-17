<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import SafetyPadStatus from './components/SafetyPadStatus.vue'
import SalaryAllocationTable from './components/SalaryAllocationTable.vue'
import PaydayStatusBanner from './components/PaydayStatusBanner.vue'
import FunFundPocket from './components/FunFundPocket.vue'
import SafetyFundPanel from './components/SafetyFundPanel.vue'
import LedgerHistory from './components/LedgerHistory.vue'
import { useFinanceStore } from '@/stores/finance'
import { resolvePaydayStatus } from '@/utils/payday'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { convertCurrency, formatMoney, formatPercent } from '@/utils/currency'
import { add, round, sub } from '@/utils/decimal'
import { funFundWalletLabel } from '@/utils/salary-allocation'
import type { ExtraIncomeMode, FunFundWallet } from '@/types/finance'

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()

const extraModes: Array<{ value: ExtraIncomeMode; label: string }> = [
  { value: 'salary_split', label: '按工资比例' },
  { value: 'skip_parents', label: '不给爸妈' },
  { value: 'to_safety', label: '全部进安全垫' },
  { value: 'to_seed', label: '全部进美股种子' },
  { value: 'to_fun', label: '全部进快乐基金' },
  { value: 'to_travel', label: '全部进旅游基金' },
  { value: 'to_cash', label: '全部进手头现金' },
]

const extraAmount = ref(2500)
const extraNote = ref('保险项目')
const extraMode = ref<ExtraIncomeMode>('skip_parents')
const extraFunWallet = ref<FunFundWallet>(store.defaultFunWallet())

watch(
  () => store.funFundAccounts.map((item) => item.id).join(','),
  () => {
    if (!store.funFundAccounts.some((item) => item.id === extraFunWallet.value)) {
      extraFunWallet.value = store.defaultFunWallet()
    }
  },
)

const extraPreview = computed(() =>
  extraMode.value === 'salary_split' || extraMode.value === 'skip_parents'
    ? store.previewExtraIncome(extraAmount.value || 0, extraMode.value)
    : null,
)
const extraHistory = computed(() => store.salary.extra_income_history ?? [])
const extraYear = ref('')

const extraYearOptions = computed(() => {
  const years = new Set(extraHistory.value.map((item) => item.year_month.slice(0, 4)))
  return [...years].sort((a, b) => b.localeCompare(a))
})

const filteredExtraHistory = computed(() => {
  if (!extraYear.value) return extraHistory.value
  return extraHistory.value.filter((item) => item.year_month.startsWith(extraYear.value))
})

const filteredExtraTotal = computed(() =>
  round(
    filteredExtraHistory.value.reduce((sum, item) => add(sum, item.amount), 0),
    2,
  ),
)

watch(
  extraYearOptions,
  (years) => {
    if (!years.length) {
      extraYear.value = ''
      return
    }
    if (extraYear.value && !years.includes(extraYear.value)) {
      extraYear.value = years[0] ?? ''
    }
  },
  { immediate: true },
)

const salaryInput = ref(10000)
const travelSpendAmount = ref(0)
const showRemitDialog = ref(false)

const payday = computed(() =>
  resolvePaydayStatus({
    paydayDay: store.settings.rules.payday_day ?? 10,
    postponeWeekend: store.settings.rules.payday_postpone_weekend ?? true,
    isPeriodConfirmed: (periodYearMonth) => !!store.getRecordByMonth(periodYearMonth),
  }),
)

const yearMonth = computed(() => payday.value.periodYearMonth)
const preview = computed(() => store.previewAllocation(salaryInput.value || 0, yearMonth.value))
const existingRecord = computed(() => store.getRecordByMonth(yearMonth.value))
const travelRemainingAfterSpend = computed(() =>
  round(sub(store.travelFundPocket, travelSpendAmount.value || 0), 2),
)

function cnyViaHkdToUsd(amountCny: number) {
  const fx = store.settings.fx_to_hkd
  const hkd = convertCurrency(amountCny, 'CNY', 'HKD', fx)
  const usd = convertCurrency(hkd, 'HKD', 'USD', fx)
  return { hkd, usd }
}

const observationFx = computed(() => cnyViaHkdToUsd(store.cashObservation))
const seedParkingFx = computed(() => cnyViaHkdToUsd(store.usSeedParking))

const remitPrices = ref(
  store.accounts.us_stock_pool.map((s) => ({
    id: s.id,
    symbol: s.symbol,
    market_price: s.market_price ?? s.cost_price,
  })),
)
const remitQuoteRefreshing = ref(false)

function syncRemitPricesFromStore() {
  remitPrices.value = store.accounts.us_stock_pool.map((s) => ({
    id: s.id,
    symbol: s.symbol,
    market_price: s.market_price ?? s.cost_price,
  }))
}

function extraModeLabel(mode: ExtraIncomeMode) {
  return extraModes.find((item) => item.value === mode)?.label ?? mode
}

function extraDestination(mode: ExtraIncomeMode, wallet?: FunFundWallet) {
  const label = extraModeLabel(mode)
  if (mode !== 'to_fun') return label
  return `${label} · ${funFundWalletLabel(wallet, store.funFundAccounts)}`
}

async function handleExtraIncome() {
  if ((extraAmount.value || 0) <= 0) {
    ElMessage.warning('请输入有效金额')
    return
  }
  if (!extraNote.value.trim()) {
    ElMessage.warning('请填写来源')
    return
  }
  try {
    const modeText = extraDestination(extraMode.value, extraFunWallet.value)
    await ElMessageBox.confirm(
      `确认记入额外收入 ${moneyInBase(extraAmount.value, 'CNY')}（${extraNote.value.trim()}）→ ${modeText}？`,
      '额外收入入账',
      { confirmButtonText: '确认入账', cancelButtonText: '取消', type: 'info' },
    )
    store.recordExtraIncome({
      amount: extraAmount.value,
      note: extraNote.value,
      mode: extraMode.value,
      ...(extraMode.value === 'to_fun' ? { wallet: extraFunWallet.value } : {}),
    })
    ElMessage.success('额外收入已入账')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handleRevokeExtra(id: string) {
  try {
    await ElMessageBox.confirm('撤销这笔额外收入？', '撤销额外收入', {
      confirmButtonText: '撤销',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.revokeExtraIncome(id)
    ElMessage.success('已撤销')
  } catch {
    /* cancelled */
  }
}

async function handleConfirm() {
  if (!payday.value.canConfirm) {
    ElMessage.warning(payday.value.status === 'waiting' ? '尚未到发薪日' : '本月已入账')
    return
  }
  if ((salaryInput.value || 0) <= 0) {
    ElMessage.warning('请输入有效工资金额')
    return
  }
  try {
    const isCatchUp = payday.value.status === 'overdue'
    await ElMessageBox.confirm(
      `账期 ${yearMonth.value} 按 ${moneyInBase(salaryInput.value, 'CNY')} 入账，预期储蓄率 ${formatPercent(preview.value.projectedSavingsRate)}？`,
      isCatchUp ? '补录本月入账' : '确认入账',
      {
        confirmButtonText: isCatchUp ? '确认补录' : '确认',
        cancelButtonText: '取消',
        type: isCatchUp ? 'warning' : 'info',
      },
    )
    store.confirmAllocation(salaryInput.value, yearMonth.value)
    ElMessage.success('本月工资已入账')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handleRevoke() {
  if (!existingRecord.value) return
  try {
    await ElMessageBox.confirm(`撤销 ${yearMonth.value} 的入账？`, '撤销本月', {
      confirmButtonText: '撤销',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.revokeAllocation(yearMonth.value)
    ElMessage.success('已撤销本月入账')
  } catch {
    /* cancelled */
  }
}

async function openRemitDialog() {
  if (store.usSeedParking <= 0) {
    ElMessage.warning('美股种子暂存余额为 0')
    return
  }
  syncRemitPricesFromStore()
  showRemitDialog.value = true
  await refreshRemitQuotes()
}

async function refreshRemitQuotes() {
  remitQuoteRefreshing.value = true
  try {
    const result = await store.refreshStockMarketPrices()
    syncRemitPricesFromStore()
    ElMessage.success(`已拉取 ${result.updated} 只现价`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    remitQuoteRefreshing.value = false
  }
}

async function confirmRemit() {
  try {
    syncRemitPricesFromStore()
    const amount = store.markUsSeedRemitted(remitPrices.value)
    showRemitDialog.value = false
    ElMessage.success(`已标记汇出 ${moneyInBase(amount, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function handleTravelSpend() {
  if (travelSpendAmount.value <= 0) {
    ElMessage.warning('请输入花销金额')
    return
  }
  try {
    await ElMessageBox.confirm(
      `扣除 ${moneyInBase(travelSpendAmount.value, 'CNY')}，剩余 ${moneyInBase(travelRemainingAfterSpend.value, 'CNY')}？`,
      '记入旅游花销',
      { confirmButtonText: '确认扣除', cancelButtonText: '取消', type: 'info' },
    )
    store.spendTravelFund(travelSpendAmount.value)
    travelSpendAmount.value = 0
    ElMessage.success('已从旅游基金扣除')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handleReleaseObservation() {
  try {
    await ElMessageBox.confirm(
      `将观察仓 ${moneyInBase(store.cashObservation, 'CNY')} 释放至美股种子？`,
      '释放观察仓',
      { confirmButtonText: '释放', cancelButtonText: '取消', type: 'info' },
    )
    const amount = store.releaseObservationToSeed()
    ElMessage.success(`已释放 ${moneyInBase(amount, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}
</script>

<template>
  <div class="space-y-16">
    <div class="flex flex-wrap items-baseline justify-between gap-4">
      <h1 class="section-title">工资</h1>
      <div class="flex flex-wrap items-center gap-6 text-[14px] text-ink-muted">
        <span class="stat-num">{{ yearMonth }}</span>
        <span v-if="store.isPeGuardActive" class="text-alert">
          PE {{ store.settings.rules.nasdaq_pe_current }}
        </span>
        <span v-if="existingRecord" class="stat-num text-accent">
          已入账 {{ moneyInBase(existingRecord.salary, 'CNY') }}
        </span>
      </div>
    </div>

    <PaydayStatusBanner :payday="payday" />

    <SafetyPadStatus />

    <section class="panel flex flex-wrap items-end justify-between gap-6 p-6 md:p-8">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">本月工资 (CNY)</label>
        <AmountInput
          v-model="salaryInput"
          :min="0"
          class="w-60!"
          :disabled="payday.status === 'waiting'"
        />
        <p class="stat-num text-[14px] text-ink-muted">
          预期储蓄率 {{ formatPercent(preview.projectedSavingsRate) }}
        </p>
      </div>
      <div class="flex flex-wrap gap-3">
        <el-button type="primary" :disabled="!payday.canConfirm" @click="handleConfirm">
          {{ payday.buttonLabel }}
        </el-button>
        <el-button v-if="existingRecord" type="danger" plain @click="handleRevoke">
          撤销本月
        </el-button>
      </div>
    </section>

    <SalaryAllocationTable :preview="preview" :deferred="payday.allocationDeferred" />

    <section class="grid gap-8 lg:grid-cols-3">
      <FunFundPocket />

      <div class="panel flex flex-col justify-between gap-6 p-6 md:p-8">
        <div class="space-y-2">
          <h2 class="section-title">旅游基金</h2>
          <p class="stat-num text-[28px] font-semibold text-ink">
            {{ moneyInBase(store.travelFundPocket, 'CNY') }}
          </p>
        </div>
        <div class="space-y-3">
          <label class="block text-[14px] text-ink-muted">花销 (CNY)</label>
          <div class="flex flex-wrap items-center gap-3">
            <AmountInput
              v-model="travelSpendAmount"
              :min="0"
              :max="store.travelFundPocket"
              class="w-40!"
            />
            <el-button
              type="primary"
              :disabled="(travelSpendAmount || 0) <= 0"
              @click="handleTravelSpend"
            >
              记入
            </el-button>
          </div>
          <p
            v-if="(travelSpendAmount || 0) > 0"
            class="stat-num text-[14px]"
            :class="travelRemainingAfterSpend >= 0 ? 'text-ink-muted' : 'text-alert'"
          >
            剩余 {{ moneyInBase(travelRemainingAfterSpend, 'CNY') }}
          </p>
        </div>
      </div>

      <div class="panel flex flex-col justify-between gap-6 p-6 md:p-8">
        <div class="space-y-2">
          <h2 class="section-title">现金观察仓</h2>
          <p class="stat-num text-[28px] font-semibold text-ink">
            {{ moneyInBase(store.cashObservation, 'CNY') }}
          </p>
          <p v-if="store.cashObservation > 0" class="stat-num text-[14px] text-ink-muted">
            {{ formatMoney(observationFx.hkd, 'HKD') }} ·
            {{ formatMoney(observationFx.usd, 'USD') }}
          </p>
        </div>
        <div>
          <el-button
            type="primary"
            :disabled="store.cashObservation <= 0 || store.isPeGuardActive"
            @click="handleReleaseObservation"
          >
            释放至美股种子
          </el-button>
        </div>
      </div>
    </section>

    <section class="grid gap-8 lg:grid-cols-2">
      <div class="panel flex flex-col justify-between gap-6 p-6 md:p-8">
        <div class="space-y-2">
          <h2 class="section-title">美股种子暂存</h2>
          <p class="stat-num text-[28px] font-semibold text-ink">
            {{ moneyInBase(store.usSeedParking, 'CNY') }}
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ store.monthsSinceLastRemit }} / {{ store.salary.settings.us_seed_remit_months }} 个月
          </p>
          <p v-if="store.usSeedParking > 0" class="stat-num text-[14px] text-ink-muted">
            {{ formatMoney(seedParkingFx.hkd, 'HKD') }} ·
            {{ formatMoney(seedParkingFx.usd, 'USD') }}
          </p>
        </div>
        <div>
          <el-button type="primary" @click="openRemitDialog">标记已汇出</el-button>
        </div>
      </div>

      <SafetyFundPanel />
    </section>

    <section class="space-y-8">
      <h2 class="section-title">额外收入</h2>
      <div class="panel space-y-6 p-6 md:p-8">
        <div class="grid gap-6 md:grid-cols-3">
          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">金额 (CNY)</label>
            <AmountInput v-model="extraAmount" :min="0" class="w-full!" />
          </div>
          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">来源</label>
            <el-input v-model="extraNote" maxlength="40" />
          </div>
          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">去向</label>
            <el-select v-model="extraMode" class="w-full!">
              <el-option
                v-for="item in extraModes"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </div>
        </div>
        <div v-if="extraMode === 'to_fun'" class="space-y-2">
          <label class="block text-[14px] text-ink-muted">口袋</label>
          <el-select v-model="extraFunWallet" class="w-60!">
            <el-option
              v-for="account in store.funFundAccounts"
              :key="account.id"
              :label="account.name"
              :value="account.id"
            />
          </el-select>
        </div>
        <el-button type="primary" @click="handleExtraIncome">记入额外收入</el-button>
      </div>

      <SalaryAllocationTable v-if="extraPreview && extraAmount > 0" :preview="extraPreview" />

      <div v-if="extraHistory.length" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <span class="stat-num text-[14px] text-ink-muted">
            合计 {{ moneyInBase(filteredExtraTotal, 'CNY') }} · {{ filteredExtraHistory.length }} 笔
          </span>
          <el-select v-model="extraYear" clearable placeholder="全部年份" class="w-36!">
            <el-option
              v-for="year in extraYearOptions"
              :key="year"
              :label="`${year} 年`"
              :value="year"
            />
          </el-select>
        </div>
        <el-table :data="filteredExtraHistory" class="w-full">
          <el-table-column prop="year_month" label="账期" min-width="96" />
          <el-table-column prop="note" label="来源" min-width="140" show-overflow-tooltip />
          <el-table-column label="金额" min-width="116" align="right">
            <template #default="{ row }">
              <span class="stat-num">{{ moneyInBase(row.amount, 'CNY') }}</span>
            </template>
          </el-table-column>
          <el-table-column label="去向" min-width="140">
            <template #default="{ row }">
              <span class="text-ink-muted">{{ extraDestination(row.mode, row.wallet) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="88" fixed="right">
            <template #default="{ row }">
              <div class="intent-actions">
                <el-button link type="danger" @click="handleRevokeExtra(row.id)">撤销</el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

    <LedgerHistory />

    <el-dialog v-model="showRemitDialog" title="标记美股种子已汇出" width="92%" class="max-w-lg">
      <div class="space-y-4">
        <div
          v-for="row in remitPrices"
          :key="row.id"
          class="flex items-center justify-between gap-4 text-[14px]"
        >
          <span class="font-mono font-medium text-ink">{{ row.symbol }}</span>
          <span class="stat-num font-semibold text-ink">
            {{ formatMoney(row.market_price, 'USD') }}
          </span>
        </div>
      </div>
      <template #footer>
        <el-button @click="showRemitDialog = false">取消</el-button>
        <el-button :loading="remitQuoteRefreshing" @click="refreshRemitQuotes">刷新现价</el-button>
        <el-button type="primary" :disabled="remitQuoteRefreshing" @click="confirmRemit">
          确认汇出
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>
