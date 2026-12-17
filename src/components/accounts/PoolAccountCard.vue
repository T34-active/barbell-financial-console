<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import type { PoolAccount } from '@/types/finance'
import { formatMoney, formatPercent } from '@/utils/currency'
import { formatBeijingDateTime, todayBeijingDate } from '@/utils/datetime'
import {
  demandBalance,
  isTermLocked,
  lockedPrincipal,
  maturityInterest,
  TERM_SHORTCUTS,
  termDays,
  termDaysLeft,
  termLengthLabel,
  termMaturityFromShortcut,
  type TermShortcutId,
} from '@/utils/term-lock'
import { add, div, mul, round, sub } from '@/utils/decimal'
import { HTX_HOURS_PER_YEAR, htxHourlyRate } from '@/utils/htx-rebalance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { quoteToneClass } from '@/composables/useQuoteColor'
import { useFinanceStore } from '@/stores/finance'
import { useScrollProximity } from '@/composables/useScrollProximity'
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'
import HtxDailyYieldDialog from '@/components/accounts/HtxDailyYieldDialog.vue'
import YulibaoBucketPie from '@/components/accounts/YulibaoBucketPie.vue'

const props = withDefaults(
  defineProps<{
    account: PoolAccount
    editable?: boolean
    editableYield?: boolean
    removable?: boolean
    renamable?: boolean
    transferTargets?: PoolAccount[]
    termLockable?: boolean
    deltaOnly?: boolean
  }>(),
  {
    editable: false,
    editableYield: false,
    removable: false,
    renamable: false,
    transferTargets: () => [],
    termLockable: false,
    deltaOnly: false,
  },
)

const emit = defineEmits<{
  saveAmount: [amount: number]
  saveYield: [yieldRate: number]
  remove: []
  rename: []
  transfer: [payload: { toId: string; amount: number; received?: number }]
  setTermLock: [payload: { start_date: string; maturity_date: string; rate: number }]
  breakTermLock: []
  creditTermMaturity: [interest: number]
}>()

const { moneyInBase } = useFinanceFormat()
const store = useFinanceStore()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)
const now = useNow({ interval: 1000 })
const isYulibao = computed(() => props.account.id === 'yulibao')
const isGold = computed(() => props.account.type === 'gold')
const isHtxEarn = computed(() => props.account.id === 'htx_earn_usdt')
const htxYield = computed(() => (isHtxEarn.value ? store.htxYieldAt(now.value) : null))
const htxHourlyRateText = computed(() =>
  htxYield.value ? htxHourlyRate(htxYield.value.rate).toFixed(9) : '',
)
const yieldDialogVisible = ref(false)
const editOpen = ref(false)

const amountTab = ref<'in' | 'out' | 'transfer' | 'total' | 'pnl'>(
  props.account.type === 'gold' ? 'pnl' : 'in',
)
const amountMode = computed(() => {
  if (amountTab.value === 'total') return 'total' as const
  if (amountTab.value === 'pnl') return 'pnl' as const
  if (amountTab.value === 'transfer') return 'transfer' as const
  return 'delta' as const
})
const deltaSign = computed<1 | -1>(() => (amountTab.value === 'out' ? -1 : 1))
const draftDelta = ref(0)
const draftAmount = ref(props.account.amount)
const draftDailyPnl = ref(0)
const yieldPctDigits = computed(() => (isYulibao.value ? 3 : 2))
const draftYieldPct = ref(
  round(mul(props.account.yield_rate ?? 0, 100), props.account.id === 'yulibao' ? 3 : 2),
)
const transferToId = ref('')
const transferAmount = ref(0)
const transferReceived = ref(0)

watch(
  () => props.account.amount,
  (v) => {
    draftAmount.value = v
    draftDelta.value = 0
    draftDailyPnl.value = 0
  },
)

watch(
  () => props.account.yield_rate,
  (v) => {
    draftYieldPct.value = round(mul(v ?? 0, 100), yieldPctDigits.value)
  },
)

watch(
  () => props.transferTargets,
  (targets) => {
    if (!targets.some((item) => item.id === transferToId.value)) {
      transferToId.value = targets[0]?.id ?? ''
    }
  },
  { immediate: true },
)

const transferTarget = computed(
  () => props.transferTargets.find((item) => item.id === transferToId.value) ?? null,
)
const transferCrossCurrency = computed(
  () => !!transferTarget.value && transferTarget.value.currency !== props.account.currency,
)

const signedDelta = computed(() => round(mul(draftDelta.value, deltaSign.value), 2))

const previewAmount = computed(() => {
  if (amountMode.value === 'total') return round(draftAmount.value, 2)
  if (amountMode.value === 'pnl') return round(add(props.account.amount, draftDailyPnl.value), 2)
  return round(add(props.account.amount, signedDelta.value), 2)
})

const dirtyAmount = computed(() => {
  if (amountMode.value === 'total') {
    return Math.abs(sub(draftAmount.value, props.account.amount)) > 1e-9
  }
  if (amountMode.value === 'pnl') return Math.abs(draftDailyPnl.value) > 1e-9
  return Math.abs(signedDelta.value) > 1e-9
})

const dirtyYield = computed(() => {
  const current = round(mul(props.account.yield_rate ?? 0, 100), yieldPctDigits.value)
  return Math.abs(sub(draftYieldPct.value, current)) > 1e-9
})

const termLock = computed(() => props.account.term_lock)
const termActive = computed(() => isTermLocked(termLock.value, now.value))
const termDayCount = computed(() =>
  termLock.value ? termDays(termLock.value.start_date, termLock.value.maturity_date) : 0,
)
const termDaysRemaining = computed(() =>
  termLock.value ? termDaysLeft(termLock.value, now.value) : 0,
)
const lockedPrincipalAmount = computed(() => lockedPrincipal(props.account.amount, termLock.value))
const demandAmount = computed(() => demandBalance(props.account.amount, termLock.value, now.value))
const termInterest = computed(() =>
  termLock.value?.rate
    ? maturityInterest(
        lockedPrincipalAmount.value,
        termLock.value.rate,
        termLock.value.start_date,
        termLock.value.maturity_date,
      )
    : 0,
)
const draftInterest = ref(0)
watch(
  termInterest,
  (value) => {
    draftInterest.value = value
  },
  { immediate: true },
)
watch(termActive, (locked) => {
  if (locked && (amountTab.value === 'total' || amountTab.value === 'pnl')) amountTab.value = 'in'
})
watch(amountTab, (tab) => {
  if (tab === 'total') draftAmount.value = props.account.amount
  else if (tab === 'pnl') draftDailyPnl.value = 0
  else if (tab === 'in' || tab === 'out') draftDelta.value = 0
})

watch(
  () => props.deltaOnly,
  (only) => {
    if (!only) return
    if (
      amountTab.value === 'total' ||
      amountTab.value === 'pnl' ||
      amountTab.value === 'transfer'
    ) {
      amountTab.value = 'in'
    }
  },
  { immediate: true },
)

const termSpanLabel = computed(() =>
  termLock.value
    ? termLengthLabel(termLock.value.start_date, termLock.value.maturity_date)
    : '定期',
)

const termDialogVisible = ref(false)
const termStart = ref('')
const termMaturity = ref('')
const termRatePct = ref(0)
const termShortcut = ref<TermShortcutId | ''>('')

const termDraftInterest = computed(() => {
  if (!termStart.value || !termMaturity.value || !(termRatePct.value > 0)) return null
  return maturityInterest(
    props.account.amount,
    div(termRatePct.value, 100),
    termStart.value,
    termMaturity.value,
  )
})

function openTermDialog() {
  termShortcut.value = ''
  termStart.value = todayBeijingDate()
  termMaturity.value = ''
  termRatePct.value = 0
  termDialogVisible.value = true
}

function applyTermShortcut(id: TermShortcutId) {
  if (!termStart.value) termStart.value = todayBeijingDate()
  termShortcut.value = id
  termMaturity.value = termMaturityFromShortcut(termStart.value, id)
}

watch(termStart, (start) => {
  if (!termShortcut.value || !start) return
  termMaturity.value = termMaturityFromShortcut(start, termShortcut.value)
})

function onTermMaturityChange() {
  if (!termShortcut.value || !termStart.value) return
  if (termMaturityFromShortcut(termStart.value, termShortcut.value) !== termMaturity.value) {
    termShortcut.value = ''
  }
}

function submitTermLock() {
  if (!termStart.value || !termMaturity.value) {
    ElMessage.warning('请填写起息日和到期日')
    return
  }
  if (!(termRatePct.value > 0) || termRatePct.value > 100) {
    ElMessage.warning('请填写大于 0 的定期年化')
    return
  }
  try {
    emit('setTermLock', {
      start_date: termStart.value,
      maturity_date: termMaturity.value,
      rate: div(round(termRatePct.value, 2), 100),
    })
    termDialogVisible.value = false
  } catch {
    /* handled by parent */
  }
}

async function confirmBreak() {
  try {
    await ElMessageBox.confirm(
      `提前支取将解除锁仓，不计定期利息，余额保持 ${formatMoney(props.account.amount, props.account.currency)}。`,
      '提前支取',
      { confirmButtonText: '解除锁仓', cancelButtonText: '取消', type: 'warning' },
    )
    emit('breakTermLock')
  } catch {
    /* cancel */
  }
}

async function confirmCredit() {
  const gain = round(draftInterest.value, 2)
  if (!(gain >= 0)) {
    ElMessage.warning('入账利息不能为负')
    return
  }
  try {
    await ElMessageBox.confirm(
      `将 ${formatMoney(gain, props.account.currency)} 利息计入余额，并解除锁仓？`,
      '到期入账',
      { confirmButtonText: '确认入账', cancelButtonText: '取消', type: 'warning' },
    )
    emit('creditTermMaturity', gain)
  } catch {
    /* cancel */
  }
}

function saveAmount() {
  const next = previewAmount.value
  if (next < 0) {
    ElMessage.warning('余额不能为负')
    return
  }
  if (termActive.value && amountMode.value === 'total') {
    ElMessage.warning('定期锁仓中不能改总额')
    return
  }
  if (termActive.value && next + 1e-9 < lockedPrincipalAmount.value) {
    ElMessage.warning(
      `活期只有 ${formatMoney(demandAmount.value, props.account.currency)}，定期本金不能取出`,
    )
    return
  }
  try {
    emit('saveAmount', next)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
    return
  }
  const delta = round(sub(next, props.account.amount), 2)
  const deltaText =
    Math.abs(delta) < 1e-9
      ? '无变动'
      : `${delta > 0 ? '+' : ''}${formatMoney(delta, props.account.currency)}`
  ElMessage.success(`${props.account.name} 已更新（${deltaText}）`)
  draftDelta.value = 0
  draftDailyPnl.value = 0
}

function saveYield() {
  if (draftYieldPct.value < 0 || draftYieldPct.value > 100) {
    ElMessage.warning('年化收益率须在 0%–100% 之间')
    return
  }
  emit('saveYield', div(round(draftYieldPct.value, 2), 100))
  ElMessage.success(`${props.account.name} 年化已更新`)
}

function submitTransfer() {
  const target = transferTarget.value
  if (!target) {
    ElMessage.warning('请选择转入账户')
    return
  }
  const amount = round(transferAmount.value, 2)
  if (!(amount > 0)) {
    ElMessage.warning('转出金额须大于 0')
    return
  }
  if (termActive.value && amount > demandAmount.value + 1e-9) {
    ElMessage.warning(
      `活期只有 ${formatMoney(demandAmount.value, props.account.currency)}，定期本金不能转出`,
    )
    return
  }
  if (props.account.amount + 1e-9 < amount) {
    ElMessage.warning('转出金额超过余额')
    return
  }
  const received = transferCrossCurrency.value ? round(transferReceived.value, 2) : undefined
  if (transferCrossCurrency.value && !(received! > 0)) {
    ElMessage.warning('跨币种请填写实际到账金额')
    return
  }
  try {
    emit('transfer', { toId: target.id, amount, received })
    transferAmount.value = 0
    transferReceived.value = 0
  } catch {
    /* handled by parent */
  }
}
</script>

<template>
  <article
    ref="rootRef"
    class="intent-zone panel flex flex-col gap-6 p-6 md:p-8"
    :data-intent-active="isNear || editOpen ? 'true' : undefined"
  >
    <div class="flex items-start justify-between gap-4">
      <div class="flex min-w-0 items-center gap-2">
        <h3 class="section-title truncate">{{ account.name }}</h3>
        <span v-if="account.is_safety_line" class="status-dot bg-alert" title="红线账户" />
      </div>

      <div class="intent-actions flex shrink-0 items-center gap-2">
        <el-button
          v-if="editable || editableYield"
          link
          type="primary"
          @click="editOpen = !editOpen"
        >
          {{ editOpen ? '收起' : '调整' }}
        </el-button>
        <el-button v-if="termLockable && !termLock" link @click="openTermDialog">定期</el-button>
        <el-button v-if="renamable" link @click="emit('rename')">改名</el-button>
        <el-button v-if="removable" link type="danger" @click="emit('remove')">删除</el-button>
      </div>
    </div>

    <div class="space-y-2">
      <p class="stat-num text-[28px] font-semibold leading-tight text-ink">
        {{ formatMoney(account.amount, account.currency) }}
      </p>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-muted">
        <span class="stat-num">≈ {{ moneyInBase(account.amount, account.currency) }}</span>
        <span v-if="account.yield_rate" class="stat-num">
          年化 {{ formatPercent(account.yield_rate, yieldPctDigits) }}
        </span>
        <span
          v-if="account.profit_rate != null"
          class="stat-num"
          :class="quoteToneClass(account.profit_rate)"
        >
          {{ account.profit_rate >= 0 ? '+' : '' }}{{ formatPercent(account.profit_rate) }}
        </span>
      </div>
      <p v-if="account.note" class="text-[14px] text-ink-muted">{{ account.note }}</p>
      <p v-if="account.amount_updated_at" class="stat-num text-[14px] text-ink-muted">
        {{ formatBeijingDateTime(account.amount_updated_at) }}
      </p>
    </div>

    <YulibaoBucketPie v-if="isYulibao" />

    <div v-if="termLock" class="space-y-3 text-[14px]">
      <p class="font-medium text-ink">
        <template v-if="termActive">{{ termSpanLabel }} · 剩 {{ termDaysRemaining }} 天</template>
        <template v-else>{{ termSpanLabel }}已到期 · {{ termLock.maturity_date }}</template>
      </p>
      <p class="stat-num text-ink-muted">
        定期 {{ formatMoney(lockedPrincipalAmount, account.currency) }} · 活期
        {{ formatMoney(demandAmount, account.currency) }}
      </p>
      <p class="stat-num text-ink">
        <FormulaTooltip>
          到期利息 {{ formatMoney(termInterest, account.currency) }}
          <template #content>
            <p>定期本金 × 年化 × 天数 / 365</p>
            <p class="font-mono">
              {{ formatMoney(lockedPrincipalAmount, account.currency) }} ×
              {{ formatPercent(termLock.rate ?? 0, 2) }} × {{ termDayCount }} / 365
            </p>
          </template>
        </FormulaTooltip>
      </p>
      <div v-if="termActive" class="intent-actions">
        <el-button link type="danger" @click="confirmBreak">提前支取</el-button>
      </div>
      <div v-else class="flex flex-wrap items-center gap-3">
        <AmountInput v-model="draftInterest" :min="0" class="w-44!" />
        <el-button type="primary" @click="confirmCredit">到期入账</el-button>
      </div>
    </div>

    <div v-if="htxYield" class="flex flex-wrap items-center gap-x-6 gap-y-2 text-[14px]">
      <span class="inline-flex items-center gap-1 text-ink-muted">
        <FormulaTooltip>
          小时
          <template #content>
            <p>年化 ÷ {{ HTX_HOURS_PER_YEAR }} = {{ htxHourlyRateText }}</p>
          </template>
        </FormulaTooltip>
        <span class="stat-num text-ink">
          {{ formatMoney(htxYield.hourly, account.currency, { digits: 8 }) }}
        </span>
      </span>
      <button
        type="button"
        class="stat-num font-medium text-accent hover:underline"
        @click="yieldDialogVisible = true"
      >
        今日 {{ formatMoney(htxYield.daily, account.currency, { digits: 8 }) }}
      </button>
    </div>

    <div v-if="editOpen && (editable || editableYield)" class="space-y-6 pt-2">
      <template v-if="editable">
        <el-tabs v-model="amountTab" class="amount-tabs">
          <el-tab-pane v-if="isGold && !deltaOnly" label="当日收益" name="pnl" />
          <el-tab-pane label="存入" name="in" />
          <el-tab-pane label="取出" name="out" />
          <el-tab-pane v-if="transferTargets.length && !deltaOnly" label="转出" name="transfer" />
          <el-tab-pane v-if="!termActive && !deltaOnly" label="改总额" name="total" />
        </el-tabs>

        <div v-if="amountMode === 'pnl'" class="space-y-3">
          <div class="flex flex-wrap items-center gap-3">
            <AmountInput v-model="draftDailyPnl" allow-negative class="w-44!" />
            <el-button type="primary" :disabled="!dirtyAmount" @click="saveAmount">计入</el-button>
          </div>
          <p class="stat-num text-[14px]" :class="quoteToneClass(draftDailyPnl)">
            → {{ formatMoney(previewAmount, account.currency) }}
          </p>
        </div>

        <div v-else-if="amountMode === 'delta'" class="space-y-3">
          <div class="flex flex-wrap items-center gap-3">
            <AmountInput v-model="draftDelta" :min="0" class="w-44!" />
            <el-button type="primary" :disabled="!dirtyAmount" @click="saveAmount">
              {{ amountTab === 'out' ? '取出' : '存入' }}
            </el-button>
          </div>
          <p class="stat-num text-[14px] text-ink-muted">
            →
            {{
              formatMoney(
                termActive ? round(add(demandAmount, signedDelta), 2) : previewAmount,
                account.currency,
              )
            }}
          </p>
        </div>

        <div v-else-if="amountMode === 'transfer'" class="space-y-3">
          <el-select v-model="transferToId" class="w-full!" placeholder="转入账户">
            <el-option
              v-for="target in transferTargets"
              :key="target.id"
              :label="`${target.name} · ${target.currency}`"
              :value="target.id"
            />
          </el-select>
          <div class="flex flex-wrap items-center gap-3">
            <AmountInput v-model="transferAmount" :min="0" class="w-44!" />
            <span class="text-[14px] text-ink-muted">{{ account.currency }}</span>
          </div>
          <div v-if="transferCrossCurrency" class="flex flex-wrap items-center gap-3">
            <AmountInput v-model="transferReceived" :min="0" class="w-44!" />
            <span class="text-[14px] text-ink-muted">{{ transferTarget?.currency }}</span>
          </div>
          <el-button type="primary" @click="submitTransfer">确认转出</el-button>
        </div>

        <div v-else class="space-y-3">
          <div class="flex flex-wrap items-center gap-3">
            <AmountInput v-model="draftAmount" :min="0" class="w-44!" />
            <el-button type="primary" :disabled="!dirtyAmount" @click="saveAmount">保存</el-button>
          </div>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ sub(previewAmount, account.amount) >= 0 ? '+' : ''
            }}{{ formatMoney(sub(previewAmount, account.amount), account.currency) }}
          </p>
        </div>
      </template>

      <div v-if="editableYield" class="space-y-3">
        <label class="block text-[14px] text-ink-muted">
          {{ termLockable ? '活期年化 (%)' : '年化收益率 (%)' }}
        </label>
        <div class="flex flex-wrap items-center gap-3">
          <el-input-number
            v-model="draftYieldPct"
            :min="0"
            :max="100"
            :step="isYulibao ? 0.001 : 0.01"
            :precision="yieldPctDigits"
            controls-position="right"
            class="w-40!"
          />
          <el-button type="primary" :disabled="!dirtyYield" @click="saveYield">保存年化</el-button>
        </div>
      </div>
    </div>
  </article>

  <HtxDailyYieldDialog
    v-if="htxYield"
    v-model:visible="yieldDialogVisible"
    :rows="htxYield.hourlyLedger"
    :total="htxYield.daily"
    :waiting-first-payout="htxYield.waitingFirstPayout"
  />

  <el-dialog
    v-model="termDialogVisible"
    title="设为定期"
    width="92%"
    class="max-w-md"
    append-to-body
  >
    <div class="space-y-5">
      <div class="space-y-2">
        <p class="text-[14px] text-ink-muted">期限</p>
        <div class="flex flex-wrap gap-2">
          <el-button
            v-for="shortcut in TERM_SHORTCUTS"
            :key="shortcut.id"
            :type="termShortcut === shortcut.id ? 'primary' : 'default'"
            @click="applyTermShortcut(shortcut.id)"
          >
            {{ shortcut.label }}
          </el-button>
        </div>
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">起息日</label>
        <el-date-picker v-model="termStart" type="date" value-format="YYYY-MM-DD" class="w-full!" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">到期日</label>
        <el-date-picker
          v-model="termMaturity"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
          @change="onTermMaturityChange"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">定期年化 (%)</label>
        <el-input-number
          v-model="termRatePct"
          :min="0"
          :max="100"
          :step="0.01"
          :precision="2"
          controls-position="right"
          class="w-full!"
        />
      </div>
      <p v-if="termDraftInterest != null" class="stat-num text-[14px] text-ink">
        到期利息 {{ formatMoney(termDraftInterest, account.currency) }}
      </p>
    </div>
    <template #footer>
      <el-button @click="termDialogVisible = false">取消</el-button>
      <el-button type="primary" @click="submitTermLock">锁仓</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.amount-tabs :deep(.el-tabs__header) {
  margin-bottom: 0;
}

.amount-tabs :deep(.el-tabs__content) {
  display: none;
}
</style>
