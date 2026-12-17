<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { formatMoney, formatPercent } from '@/utils/currency'
import { formatBeijingHourLabel } from '@/utils/datetime'
import { HTX_HOURS_PER_YEAR, htxHourlyRate } from '@/utils/htx-rebalance'
import { quoteToneClass } from '@/composables/useQuoteColor'
import { currentYearMonth, shiftYearMonth } from '@/utils/salary-allocation'
import type { YuanGouOutcome, YuanGouRecord } from '@/types/finance'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'
import HtxDailyYieldDialog from '@/components/accounts/HtxDailyYieldDialog.vue'

const props = defineProps<{
  venueId: string
}>()

const store = useFinanceStore()
const isOkx = computed(() => props.venueId === 'okx_earn_usdt')
const yuanGouEnabled = computed(() => store.yuanGou.enabled === true)
const now = useNow({ interval: 1000 })
const status = computed(() => store.htxYieldAt(now.value))
const htxHourlyRateText = computed(() => htxHourlyRate(status.value.rate).toFixed(9))
const yieldDialogVisible = ref(false)

function todayKey() {
  return dayjs().format('YYYY-MM-DD')
}

function lastDayOfMonth(monthKey: string) {
  return dayjs(`${monthKey}-01`).endOf('month').format('YYYY-MM-DD')
}

function defaultCheckInForMonth(monthKey: string) {
  if (monthKey === currentYearMonth()) return todayKey()
  return lastDayOfMonth(monthKey)
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_RE.test(value)
}

const selectedMonthKey = ref(currentYearMonth())
const checkInDate = ref<string | null>(todayKey())
const htxDraft = ref(store.htxEarnUsdt)
const okxDraft = ref(store.okxEarnUsdt)

watch(
  () => store.htxEarnUsdt,
  (v) => {
    htxDraft.value = v
  },
)
watch(
  () => store.okxEarnUsdt,
  (v) => {
    okxDraft.value = v
  },
)

const period = computed(() => store.yuanGouStatsForMonth(selectedMonthKey.value))
const tableScope = ref<'month' | 'total'>('month')
const canGoNextMonth = computed(() => selectedMonthKey.value < currentYearMonth())

const hasCheckInDate = computed(() => isDateKey(checkInDate.value))
const isBackfill = computed(() => hasCheckInDate.value && checkInDate.value !== todayKey())
const dateAlreadyRecorded = computed(
  () =>
    hasCheckInDate.value && store.yuanGou.history.some((item) => item.date === checkInDate.value),
)
const canCheckIn = computed(() => hasCheckInDate.value && !dateAlreadyRecorded.value)

watch(checkInDate, (value) => {
  if (isDateKey(value)) return
  checkInDate.value = defaultCheckInForMonth(selectedMonthKey.value)
})

const yuanGouTable = computed(() => {
  const seen = new Set<string>()
  const prefix = selectedMonthKey.value
  return store.yuanGou.history.filter((item) => {
    if (tableScope.value === 'month' && !item.date.startsWith(prefix)) return false
    if (seen.has(item.date)) return false
    seen.add(item.date)
    return true
  })
})

function shiftSelectedMonth(delta: number) {
  const next = shiftYearMonth(selectedMonthKey.value, delta)
  if (delta > 0 && next > currentYearMonth()) return
  selectedMonthKey.value = next
  checkInDate.value = defaultCheckInForMonth(next)
  tableScope.value = 'month'
}

function disableFutureDate(d: Date) {
  if (d.getTime() > Date.now()) return true
  return currentYearMonth(d) !== selectedMonthKey.value
}

function asYuanGouRow(row: unknown): YuanGouRecord {
  return row as YuanGouRecord
}

function outcomeOf(row: unknown): YuanGouOutcome {
  const item = asYuanGouRow(row)
  if (!item.participated || item.cost_cny <= 0) return 'none'
  return 'hit'
}

function statusLabel(row: unknown) {
  return outcomeOf(row) === 'hit' ? '买了' : '未购买'
}

function formatRecordTime(iso: string) {
  if (!iso) return '—'
  const d = dayjs(iso)
  if (!d.isValid()) return iso.slice(0, 16)
  return d.format('YYYY-MM-DD HH:mm')
}

function fundedLabel(from: YuanGouRecord['funded_from'] | string) {
  if (from === 'none') return '—'
  return '支付宝'
}

async function checkIn(outcome: YuanGouOutcome) {
  if (!isDateKey(checkInDate.value)) {
    ElMessage.warning('请先选择日期')
    return
  }
  try {
    const date = checkInDate.value
    const cost = period.value.dailyCostCny
    const reward = period.value.rewardUsdt
    const verb = isBackfill.value ? '补录' : '打卡'
    const confirmText =
      outcome === 'none'
        ? `${verb} ${date}「未购买」？`
        : `${verb} ${date}「买了」：¥${cost} → +${reward}U？`
    await ElMessageBox.confirm(confirmText, '一元购确认', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: outcome === 'hit' ? 'success' : 'info',
    })
    const result = store.recordYuanGou({ date, outcome })
    ElMessage.success(
      result.outcome === 'none'
        ? `${result.date} 已记未购买`
        : `${result.date} 已记 ¥${result.costCny} → +${result.gotUsdt}U`,
    )
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function reviseRow(row: unknown, outcome: YuanGouOutcome) {
  const item = asYuanGouRow(row)
  const label = outcome === 'none' ? '未购买' : '买了'
  try {
    await ElMessageBox.confirm(`将 ${item.date} 改为「${label}」？`, '修正打卡', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const result = store.reviseYuanGou(item.date, outcome)
    ElMessage.success(result.changed ? `${item.date} 已改为「${label}」` : '状态未变化')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

function saveBalances() {
  try {
    if (isOkx.value) {
      store.updateOkxEarnAmount(okxDraft.value)
      ElMessage.success('OKX 余额已更新')
      return
    }
    store.updateHtxEarnAmount(htxDraft.value)
    ElMessage.success('HTX 余额已更新')
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function handleOverflow() {
  try {
    const plan = store.htxYieldStatus.plan
    if (!plan.needsAction) {
      ElMessage.info(plan.reason)
      return
    }
    if (!plan.canExecute) {
      ElMessage.warning(plan.reason)
      store.rebalanceHtxOverflow(false)
      return
    }
    await ElMessageBox.confirm(
      `将溢出 ${plan.transferAmount} USDT 转至 OKX，HTX 锁定为 ${plan.htxAfter} U？`,
      '执行溢流转存',
      { confirmButtonText: '确认转存', cancelButtonText: '取消', type: 'warning' },
    )
    const result = store.rebalanceHtxOverflow()
    if (result.executed) ElMessage.success(`已转存 ${result.transferAmount} USDT → OKX`)
    else ElMessage.warning(result.reason)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}
</script>

<template>
  <section class="space-y-10">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h2 class="section-title">{{ isOkx ? 'OKX' : 'HTX' }}</h2>
      <span
        v-if="!isOkx"
        class="inline-flex items-center gap-2 text-[14px] font-medium"
        :class="status.highYield ? 'text-ink-muted' : 'text-alert'"
      >
        <span class="status-dot" :class="status.highYield ? 'bg-ink' : 'bg-alert'" />
        {{ status.label }}
      </span>
    </div>

    <div class="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
      <div v-if="!isOkx" class="space-y-1">
        <p class="text-[14px] text-ink-muted">HTX 持仓</p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(store.htxEarnUsdt, 'USDT') }}
        </p>
        <p class="stat-num text-[14px] text-ink-muted">年化 {{ formatPercent(status.rate) }}</p>
      </div>
      <div v-else class="space-y-1">
        <p class="text-[14px] text-ink-muted">OKX 持仓</p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(store.okxEarnUsdt, 'USDT') }}
        </p>
        <p class="stat-num text-[14px] text-ink-muted">
          年化 {{ formatPercent(store.settings.rules.okx_yield_rate) }}
        </p>
      </div>

      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">持仓合计</p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(period.holdingsUsdt, 'USDT') }}
        </p>
      </div>

      <div v-if="!isOkx" class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            每小时收益
            <template #content>
              <p>时利率 = 年化 ÷ {{ HTX_HOURS_PER_YEAR }} = {{ htxHourlyRateText }}</p>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num text-[24px] font-semibold text-ink">
          {{ formatMoney(status.hourly, 'USDT', { digits: 8 }) }}
        </p>
        <p class="stat-num text-[14px] text-ink-muted">
          下笔
          {{
            formatBeijingHourLabel(
              status.waitingFirstPayout && status.firstPayoutAt
                ? status.firstPayoutAt
                : status.nextPayoutAt,
            )
          }}
        </p>
      </div>

      <div v-if="!isOkx" class="space-y-1">
        <p class="text-[14px] text-ink-muted">今日收益</p>
        <button
          type="button"
          class="stat-num text-left text-[24px] font-semibold text-accent hover:underline"
          @click="yieldDialogVisible = true"
        >
          {{ formatMoney(status.daily, 'USDT', { digits: 8 }) }}
        </button>
        <p class="stat-num text-[14px] text-ink-muted">
          已到账 {{ formatMoney(status.creditedToday, 'USDT', { digits: 8 }) }}
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-end gap-4">
      <div v-if="!isOkx" class="space-y-2">
        <label class="block text-[14px] text-ink-muted">HTX 余额</label>
        <AmountInput v-model="htxDraft" :min="0" class="w-44!" />
      </div>
      <div v-else class="space-y-2">
        <label class="block text-[14px] text-ink-muted">OKX 余额</label>
        <AmountInput v-model="okxDraft" :min="0" class="w-44!" />
      </div>
      <el-button type="primary" @click="saveBalances">保存余额</el-button>
      <el-button v-if="!isOkx" :disabled="!status.plan.needsAction" @click="handleOverflow">
        溢流转存
      </el-button>
    </div>

    <div v-if="!isOkx && yuanGouEnabled" class="space-y-8">
      <div class="grid gap-8 md:grid-cols-2">
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-4">
            <h3 class="section-title">{{ period.monthKey }}</h3>
            <div class="flex gap-2">
              <el-button @click="shiftSelectedMonth(-1)">上月</el-button>
              <el-button :disabled="!canGoNextMonth" @click="shiftSelectedMonth(1)">下月</el-button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-6 text-[14px] sm:grid-cols-4">
            <div>
              <p class="text-ink-muted">花费</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ formatMoney(period.month.spendCny, 'CNY') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">USDT</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ formatMoney(period.month.gotUsdt, 'USDT') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">净盈亏</p>
              <p class="stat-num mt-1 font-medium" :class="quoteToneClass(period.month.netCny)">
                {{ formatMoney(period.month.netCny, 'CNY') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">天数</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ period.month.hitDays }} / {{ period.month.noneDays }}
              </p>
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <h3 class="section-title">累计</h3>
          <div class="grid grid-cols-2 gap-6 text-[14px] sm:grid-cols-4">
            <div>
              <p class="text-ink-muted">花费</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ formatMoney(period.total.spendCny, 'CNY') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">USDT</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ formatMoney(period.total.gotUsdt, 'USDT') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">净盈亏</p>
              <p class="stat-num mt-1 font-medium" :class="quoteToneClass(period.total.netCny)">
                {{ formatMoney(period.total.netCny, 'CNY') }}
              </p>
            </div>
            <div>
              <p class="text-ink-muted">天数</p>
              <p class="stat-num mt-1 font-medium text-ink">
                {{ period.total.hitDays }} / {{ period.total.noneDays }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-end gap-4">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">打卡日期</label>
          <el-date-picker
            v-model="checkInDate"
            type="date"
            value-format="YYYY-MM-DD"
            :clearable="false"
            :disabled-date="disableFutureDate"
            class="w-44!"
          />
        </div>
        <el-button :disabled="!canCheckIn" @click="checkIn('none')">未购买</el-button>
        <el-button type="primary" :disabled="!canCheckIn" @click="checkIn('hit')">买了</el-button>
        <span v-if="dateAlreadyRecorded" class="text-[14px] text-ink-muted">已打卡</span>
      </div>

      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <h3 class="section-title">打卡记录</h3>
          <el-radio-group v-model="tableScope">
            <el-radio-button value="month">{{ period.monthKey }}</el-radio-button>
            <el-radio-button value="total">累计</el-radio-button>
          </el-radio-group>
        </div>

        <el-table :data="yuanGouTable" empty-text="暂无记录" max-height="360" class="w-full">
          <el-table-column prop="date" label="日期" min-width="116" sortable />
          <el-table-column label="状态" min-width="96">
            <template #default="{ row }">
              <span :class="outcomeOf(row) === 'hit' ? 'text-ink' : 'text-ink-muted'">
                {{ statusLabel(row) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="花费" min-width="88" align="right">
            <template #default="{ row }">
              <span class="stat-num">
                {{ outcomeOf(row) === 'none' ? '—' : `¥${asYuanGouRow(row).cost_cny}` }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="到账" min-width="88" align="right">
            <template #default="{ row }">
              <span class="stat-num">
                {{ outcomeOf(row) === 'none' ? '—' : `${asYuanGouRow(row).got_usdt} U` }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="来源" min-width="96">
            <template #default="{ row }">
              {{ outcomeOf(row) === 'none' ? '—' : fundedLabel(asYuanGouRow(row).funded_from) }}
            </template>
          </el-table-column>
          <el-table-column label="时间" min-width="148">
            <template #default="{ row }">
              <span class="stat-num text-ink-muted">
                {{ formatRecordTime(asYuanGouRow(row).created_at) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="修正" min-width="116" fixed="right">
            <template #default="{ row }">
              <div class="intent-actions">
                <el-button v-if="outcomeOf(row) === 'hit'" link @click="reviseRow(row, 'none')">
                  改为未购买
                </el-button>
                <el-button v-else link type="primary" @click="reviseRow(row, 'hit')">
                  改为买了
                </el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div v-if="!isOkx && store.cryptoOps.overflow_log.length" class="space-y-3">
      <h3 class="section-title">溢流日志</h3>
      <ul class="space-y-2 text-[14px] text-ink-muted">
        <li
          v-for="item in store.cryptoOps.overflow_log.slice(0, 5)"
          :key="item.id"
          class="flex flex-wrap justify-between gap-4"
        >
          <span class="stat-num">
            {{ item.created_at.slice(0, 10) }} ·
            {{ item.executed ? `转 ${item.amount} U` : '暂缓' }}
          </span>
          <span class="stat-num">HTX {{ item.htx_before }} → {{ item.htx_after }}</span>
        </li>
      </ul>
    </div>

    <HtxDailyYieldDialog
      v-model:visible="yieldDialogVisible"
      :rows="status.hourlyLedger"
      :total="status.daily"
      :waiting-first-payout="status.waitingFirstPayout"
    />
  </section>
</template>
