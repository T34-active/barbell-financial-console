<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import type { FunFundCarryoverRule, FunFundChargePayment, FunFundWallet } from '@/types/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { useScrollProximity } from '@/composables/useScrollProximity'
import { formatMoney } from '@/utils/currency'
import { beijingWallTime, todayBeijingDate } from '@/utils/datetime'
import { formatPaydayZh, formatPaydayWithWeekday } from '@/utils/payday'
import { add, round, sub } from '@/utils/decimal'
import { FUN_FUND_CARRYOVER_OPTIONS, funFundWalletLabel } from '@/utils/salary-allocation'

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)

const funSpendAmount = ref(0)
const spendWallet = ref<FunFundWallet>(store.defaultFunWallet())
const editDrafts = ref<Record<string, number>>({})
const showCarryDialog = ref(false)
const showAddDialog = ref(false)
const newAccountName = ref('')
const renamingId = ref<string | null>(null)
const renameValue = ref('')
const carryRule = ref<FunFundCarryoverRule>(store.settings.rules.carryover_rule)
const yearMonth = computed(() => store.openFunFundPeriod() ?? store.salary.history[0]?.year_month)
const funPeriod = computed(() => store.openFunFundPeriod() ?? yearMonth.value ?? '')
const funAllocated = computed(() =>
  funPeriod.value ? store.funFundAllocatedForMonth(funPeriod.value) : 0,
)
const funSpentRecorded = computed(
  () => store.getRecordByMonth(funPeriod.value)?.fun_fund_spent ?? 0,
)
const reserve = computed(() => store.funFundReserve)
const spendable = computed(() => store.funFundSpendable)
const accounts = computed(() => store.funFundAccounts)
const walletBalance = computed(
  () => accounts.value.find((item) => item.id === spendWallet.value)?.amount ?? 0,
)
const walletSpendable = computed(() => round(Math.min(walletBalance.value, spendable.value), 2))
const remainingAfterSpend = computed(() =>
  round(sub(walletSpendable.value, funSpendAmount.value || 0), 2),
)
const alreadyCarried = computed(
  () => store.getRecordByMonth(funPeriod.value)?.fun_fund_carried ?? false,
)
const primaryLine = computed(() => reserve.value.lines[0] ?? null)

watch(
  accounts,
  (list) => {
    const next: Record<string, number> = {}
    for (const item of list) {
      next[item.id] = item.amount
    }
    editDrafts.value = next
    if (!list.some((item) => item.id === spendWallet.value)) {
      spendWallet.value = store.defaultFunWallet()
    }
  },
  { immediate: true, deep: true },
)

function walletsChanged() {
  return accounts.value.some((item) => {
    const draft = round(editDrafts.value[item.id] || 0, 2)
    return Math.abs(draft - round(item.amount, 2)) > 0.001
  })
}

const pendingReimbursements = computed(() => {
  const charges = store.salary.settings.fun_fund_charges ?? []
  return (store.salary.fun_fund_charge_history ?? [])
    .filter((item) => item.reimburse_due && !item.reimbursed_at)
    .map((payment) => ({
      payment,
      label: charges.find((item) => item.id === payment.charge_id)?.label ?? '订阅',
    }))
})

function fridayDateKeyOfBeijingWeek(now = new Date()) {
  const todayKey = todayBeijingDate(now)
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
  }).format(dayjs(`${todayKey}T12:00:00+08:00`).toDate())
  const index = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday)
  const delta = 5 - (index < 0 ? 0 : index)
  return dayjs(todayKey).add(delta, 'day').format('YYYY-MM-DD')
}

function reimbursementText(payment: FunFundChargePayment, label: string) {
  const due = payment.reimburse_due ?? ''
  const [year, month, day] = due.split('-')
  const when =
    due === fridayDateKeyOfBeijingWeek()
      ? `本周五 ${Number(month)}月${Number(day)}日`
      : formatPaydayWithWeekday(beijingWallTime(year, month, day))
  const amountDigits = Number.isInteger(payment.amount) ? 0 : 2
  return `${label} ${formatMoney(payment.amount, payment.currency, { digits: amountDigits })} · ${when}可报销`
}

function labelOf(wallet?: FunFundWallet) {
  return funFundWalletLabel(wallet, accounts.value)
}

async function handleFunSpend() {
  if (funSpendAmount.value <= 0) {
    ElMessage.warning('请输入本次花了多少')
    return
  }
  try {
    await ElMessageBox.confirm(
      `从${labelOf(spendWallet.value)}支出 ${moneyInBase(funSpendAmount.value, 'CNY')}？`,
      '记入花销',
      { confirmButtonText: '确认扣除', cancelButtonText: '取消', type: 'info' },
    )
    store.spendFunFund(funSpendAmount.value, funPeriod.value, spendWallet.value)
    funSpendAmount.value = 0
    ElMessage.success('已从快乐基金扣除')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handlePayCharge(chargeId: string) {
  const line = reserve.value.lines.find((item) => item.charge.id === chargeId)
  if (!line) return
  try {
    await ElMessageBox.confirm(
      `从${labelOf(spendWallet.value)}扣除 ${line.charge.label} ${formatMoney(line.charge.amount, line.charge.currency)}？`,
      line.due ? '扣除订阅' : '预扣订阅',
      { confirmButtonText: '确认', cancelButtonText: '取消', type: line.due ? 'warning' : 'info' },
    )
    const result = store.payFunFundCharge(chargeId, funPeriod.value, spendWallet.value)
    ElMessage.success(`已扣 ${moneyInBase(result.amountCny, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handleMarkReimbursed(paymentId: string) {
  const row = pendingReimbursements.value.find((item) => item.payment.id === paymentId)
  if (!row) return
  try {
    const backWallet = row.payment.wallet || store.defaultFunWallet()
    const pocketAfter = round(add(store.funFundPocket, row.payment.amount_cny), 2)
    await ElMessageBox.confirm(
      `退回 ${moneyInBase(row.payment.amount_cny, 'CNY')} 到${labelOf(backWallet)}，口袋约 ${moneyInBase(pocketAfter, 'CNY')}？`,
      '报销到账',
      { confirmButtonText: '确认到账', cancelButtonText: '取消', type: 'warning' },
    )
    const result = store.markFunFundChargeReimbursed(paymentId)
    ElMessage.success(`已退回 ${moneyInBase(result.amountCny, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

function openCarryDialog() {
  carryRule.value = store.settings.rules.carryover_rule
  showCarryDialog.value = true
}

async function handleCarryOver() {
  try {
    const result = store.carryOverFunFund(funPeriod.value, carryRule.value)
    showCarryDialog.value = false
    ElMessage.success(`已结转 ${moneyInBase(result.amount, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

function countdownText(days: number) {
  if (days > 0) return `${days} 天`
  if (days === 0) return '今日'
  return `逾期 ${Math.abs(days)} 天`
}

async function handleSaveWallets() {
  if (!walletsChanged()) return
  try {
    await ElMessageBox.confirm('按实际余额更新各口袋？', '更新余额', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.setFunFundAccountBalances(
      accounts.value.map((item) => ({
        id: item.id,
        amount: editDrafts.value[item.id] || 0,
      })),
    )
    ElMessage.success(`口袋现为 ${moneyInBase(store.funFundPocket, 'CNY')}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

function openAddDialog() {
  newAccountName.value = ''
  showAddDialog.value = true
}

async function handleAddAccount() {
  try {
    const id = store.addFunFundAccount(newAccountName.value)
    showAddDialog.value = false
    newAccountName.value = ''
    spendWallet.value = id
    ElMessage.success('已新增口袋')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

function startRename(id: string, name: string) {
  renamingId.value = id
  renameValue.value = name
}

async function handleRename() {
  if (!renamingId.value) return
  try {
    store.renameFunFundAccount(renamingId.value, renameValue.value)
    renamingId.value = null
    ElMessage.success('已改名')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function handleRemoveAccount(id: string, name: string) {
  try {
    await ElMessageBox.confirm(`删除口袋「${name}」？`, '删除口袋', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.removeFunFundAccount(id)
    ElMessage.success(`已删除「${name}」`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}
</script>

<template>
  <div
    ref="rootRef"
    class="intent-zone panel space-y-6 p-6 md:p-8"
    :data-intent-active="isNear ? 'true' : undefined"
  >
    <div class="flex items-start justify-between gap-4">
      <div class="space-y-1">
        <h2 class="section-title">快乐基金</h2>
        <p class="stat-num text-[28px] font-semibold text-ink">
          {{ moneyInBase(store.funFundPocket, 'CNY') }}
        </p>
      </div>
      <el-button class="intent-actions" link type="primary" @click="openAddDialog">新增</el-button>
    </div>

    <div class="space-y-4">
      <div v-for="account in accounts" :key="account.id" class="space-y-2">
        <div class="flex items-center justify-between gap-2 text-[14px]">
          <span class="text-ink-muted">{{ account.name }}</span>
          <div class="intent-actions flex items-center gap-1">
            <el-button link @click="startRename(account.id, account.name)">改名</el-button>
            <el-button
              link
              type="danger"
              :disabled="accounts.length <= 1"
              @click="handleRemoveAccount(account.id, account.name)"
            >
              删除
            </el-button>
          </div>
        </div>
        <AmountInput v-model="editDrafts[account.id]" :min="0" class="w-full!" />
      </div>
      <el-button v-if="walletsChanged()" type="primary" @click="handleSaveWallets">
        保存口袋余额
      </el-button>
    </div>

    <div
      v-for="row in pendingReimbursements"
      :key="row.payment.id"
      class="flex items-center justify-between gap-3 text-[14px]"
    >
      <p class="text-ink">{{ reimbursementText(row.payment, row.label) }}</p>
      <el-button link type="primary" @click="handleMarkReimbursed(row.payment.id)">
        已报销
      </el-button>
    </div>

    <div v-if="primaryLine" class="flex items-center justify-between gap-3 text-[14px]">
      <div class="space-y-1">
        <p class="font-medium text-ink">
          {{ primaryLine.charge.label }}
          <span class="stat-num ml-1">
            {{ formatMoney(primaryLine.charge.amount, primaryLine.charge.currency) }}
          </span>
        </p>
        <p class="stat-num text-ink-muted">
          {{ formatPaydayZh(primaryLine.billingDate) }} · {{ countdownText(primaryLine.daysUntil) }}
        </p>
      </div>
      <el-button
        :type="primaryLine.due ? 'primary' : 'default'"
        :disabled="reserve.shortfallCny > 0"
        @click="handlePayCharge(primaryLine.charge.id)"
      >
        {{ primaryLine.due ? '扣除' : '预扣' }}
      </el-button>
    </div>

    <dl class="grid grid-cols-2 gap-4 text-[14px]">
      <div>
        <dt class="text-ink-muted">额度</dt>
        <dd class="stat-num mt-1 font-medium text-ink">{{ moneyInBase(funAllocated, 'CNY') }}</dd>
      </div>
      <div>
        <dt class="text-ink-muted">已花</dt>
        <dd class="stat-num mt-1 font-medium text-ink">
          {{ moneyInBase(funSpentRecorded, 'CNY') }}
        </dd>
      </div>
      <div>
        <dt class="text-ink-muted">可支配</dt>
        <dd class="stat-num mt-1 font-medium text-ink">{{ moneyInBase(spendable, 'CNY') }}</dd>
      </div>
      <div>
        <dt class="text-ink-muted">账期</dt>
        <dd class="stat-num mt-1 font-medium text-ink">{{ funPeriod || '—' }}</dd>
      </div>
    </dl>

    <div class="space-y-3">
      <el-select v-model="spendWallet" class="w-full!">
        <el-option
          v-for="account in accounts"
          :key="account.id"
          :label="account.name"
          :value="account.id"
        />
      </el-select>
      <div class="flex flex-wrap items-center gap-3">
        <AmountInput v-model="funSpendAmount" :min="0" :max="walletSpendable" class="w-40!" />
        <el-button type="primary" :disabled="(funSpendAmount || 0) <= 0" @click="handleFunSpend">
          记入
        </el-button>
        <el-button
          class="intent-actions"
          :disabled="alreadyCarried || store.funFundPocket <= 0 || reserve.reserveCny > 0"
          @click="openCarryDialog"
        >
          结转
        </el-button>
      </div>
      <p
        v-if="(funSpendAmount || 0) > 0"
        class="stat-num text-[14px]"
        :class="remainingAfterSpend >= 0 ? 'text-ink-muted' : 'text-alert'"
      >
        剩余 {{ moneyInBase(remainingAfterSpend, 'CNY') }}
      </p>
    </div>

    <el-dialog v-model="showCarryDialog" title="月末结转" width="92%" class="max-w-md">
      <div class="space-y-4">
        <p class="stat-num text-[14px] text-ink-muted">
          剩余 {{ moneyInBase(store.funFundPocket, 'CNY') }}
        </p>
        <el-select v-model="carryRule" class="w-full!">
          <el-option
            v-for="item in FUN_FUND_CARRYOVER_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </div>
      <template #footer>
        <el-button @click="showCarryDialog = false">取消</el-button>
        <el-button type="primary" @click="handleCarryOver">确认结转</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showAddDialog" title="新增口袋" width="92%" class="max-w-md">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">名称</label>
        <el-input
          v-model="newAccountName"
          maxlength="24"
          placeholder="招行 / 支付宝"
          @keyup.enter="handleAddAccount"
        />
      </div>
      <template #footer>
        <el-button @click="showAddDialog = false">取消</el-button>
        <el-button type="primary" :disabled="!newAccountName.trim()" @click="handleAddAccount">
          新增
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="!!renamingId"
      title="改名"
      width="92%"
      class="max-w-md"
      @update:model-value="(open: boolean) => !open && (renamingId = null)"
    >
      <el-input v-model="renameValue" maxlength="24" @keyup.enter="handleRename" />
      <template #footer>
        <el-button @click="renamingId = null">取消</el-button>
        <el-button type="primary" :disabled="!renameValue.trim()" @click="handleRename">
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>
