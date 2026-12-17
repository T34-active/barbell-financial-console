<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import PoolAccountCard from '@/components/accounts/PoolAccountCard.vue'
import LoanPanel from '../components/LoanPanel.vue'
import { useFinanceStore } from '@/stores/finance'
import { formatMoney } from '@/utils/currency'
import { div, mul, round } from '@/utils/decimal'
import type { PoolAccount } from '@/types/finance'

const store = useFinanceStore()

const safeRmb = computed(() =>
  store.accounts.rmb_pool.filter(
    (a) => !store.settings.asset_classification.neutral_assets.includes(a.id),
  ),
)

const loanPanel = ref<{ openCreate: () => void } | null>(null)
const rmbDialogVisible = ref(false)
const rmbEditingId = ref<string | null>(null)
const rmbForm = ref({
  name: '',
  amount: 0,
  yieldPct: 0,
  note: '',
})

function yieldPctDigits(accountId: string | null) {
  return accountId === 'yulibao' ? 3 : 2
}

function openAddRmb() {
  rmbEditingId.value = null
  rmbForm.value = { name: '', amount: 0, yieldPct: 0, note: '' }
  rmbDialogVisible.value = true
}

function openRenameRmb(account: PoolAccount) {
  rmbEditingId.value = account.id
  const digits = yieldPctDigits(account.id)
  rmbForm.value = {
    name: account.name,
    amount: account.amount,
    yieldPct: round(mul(account.yield_rate ?? 0, 100), digits),
    note: account.note ?? '',
  }
  rmbDialogVisible.value = true
}

function createRmbId(name: string) {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_\u4e00-\u9fff]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || `cny_${Date.now().toString(36)}`
  if (!store.accounts.rmb_pool.some((account) => account.id === base)) return base
  return `${base}_${Date.now().toString(36)}`.slice(0, 32)
}

function saveRmbAccount() {
  try {
    const name = rmbForm.value.name.trim()
    if (!name) throw new Error('请填写银行名称')
    const editingId = rmbEditingId.value
    const dup = safeRmb.value.find((account) => account.name === name && account.id !== editingId)
    if (dup) throw new Error(`已有人民币账户「${name}」`)
    const yieldPct = rmbForm.value.yieldPct
    if (editingId) {
      const current = store.accounts.rmb_pool.find((account) => account.id === editingId)
      if (!current) throw new Error('账户已不存在')
      store.upsertPoolAccount('rmb_pool', {
        ...current,
        name,
        note: rmbForm.value.note.trim() || undefined,
      })
      ElMessage.success(`已修改 ${name}`)
    } else {
      store.upsertPoolAccount('rmb_pool', {
        id: createRmbId(name),
        name,
        type: 'bank',
        amount: rmbForm.value.amount,
        currency: 'CNY',
        yield_rate: yieldPct > 0 ? div(yieldPct, 100) : undefined,
        note: rmbForm.value.note.trim() || undefined,
      })
      ElMessage.success(`已添加人民币账户：${name}`)
    }
    rmbDialogVisible.value = false
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function removeRmb(account: PoolAccount) {
  try {
    await ElMessageBox.confirm(
      `确定删除人民币账户「${account.name}」？余额 ${formatMoney(account.amount, account.currency)} 将不再计入资产。`,
      '删除人民币账户',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
    store.removeAccount('rmb_pool', account.id)
    ElMessage.success(`已删除 ${account.name}`)
  } catch {
    /* cancel */
  }
}

function saveRmbAmount(id: string, amount: number) {
  store.updatePoolAmount('rmb_pool', id, amount)
}

function rmbTransferTargets(account: PoolAccount) {
  return safeRmb.value.filter((item) => item.id !== account.id)
}

function transferRmb(
  from: PoolAccount,
  payload: { toId: string; amount: number; received?: number },
) {
  try {
    const result = store.transferPoolAmount({
      fromPool: 'rmb_pool',
      fromId: from.id,
      toPool: 'rmb_pool',
      toId: payload.toId,
      amount: payload.amount,
      received: payload.received,
    })
    const target = store.accounts.rmb_pool.find((item) => item.id === payload.toId)
    const receivedText =
      result.fromCurrency === result.toCurrency
        ? ''
        : ` → ${formatMoney(result.received, result.toCurrency)}`
    ElMessage.success(
      `已从 ${from.name} 转出 ${formatMoney(result.amount, result.fromCurrency)}${receivedText} 到 ${target?.name ?? payload.toId}`,
    )
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    throw error
  }
}

function savePoolYield(id: string, yieldRate: number) {
  try {
    if (typeof store.updatePoolYieldRate === 'function') {
      store.updatePoolYieldRate('rmb_pool', id, yieldRate)
      return
    }
    const target = store.accounts.rmb_pool.find((item) => item.id === id)
    if (!target) throw new Error(`未找到账户 ${id}`)
    if (!(yieldRate >= 0) || yieldRate > 1) {
      throw new Error('年化收益率须在 0%–100% 之间')
    }
    target.yield_rate = round(yieldRate, 5)
    target.amount_updated_at = dayjs().toISOString()
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}
</script>

<template>
  <section class="space-y-12">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h2 class="section-title">人民币安全</h2>
      <div class="flex flex-wrap gap-3">
        <el-button @click="loanPanel?.openCreate()">登记借出</el-button>
        <el-button type="primary" @click="openAddRmb">新增账户</el-button>
      </div>
    </div>

    <div class="grid gap-6 sm:grid-cols-2">
      <PoolAccountCard
        v-for="account in safeRmb"
        :key="account.id"
        :account="account"
        editable
        editable-yield
        renamable
        removable
        :transfer-targets="rmbTransferTargets(account)"
        @save-amount="(amount) => saveRmbAmount(account.id, amount)"
        @save-yield="(rate) => savePoolYield(account.id, rate)"
        @transfer="(payload) => transferRmb(account, payload)"
        @rename="openRenameRmb(account)"
        @remove="removeRmb(account)"
      />
    </div>
    <p v-if="!safeRmb.length" class="text-[14px] text-ink-muted">暂无账户</p>

    <LoanPanel ref="loanPanel" />

    <el-dialog
      v-model="rmbDialogVisible"
      :title="rmbEditingId ? '修改账户' : '新增人民币账户'"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">名称</label>
          <el-input v-model="rmbForm.name" placeholder="招商银行" maxlength="32" />
        </div>
        <div v-if="!rmbEditingId" class="space-y-2">
          <label class="block text-[14px] text-ink-muted">初始余额 (CNY)</label>
          <AmountInput v-model="rmbForm.amount" :min="0" class="w-full!" />
        </div>
        <div v-if="!rmbEditingId" class="space-y-2">
          <label class="block text-[14px] text-ink-muted">年化 (%)</label>
          <el-input-number
            v-model="rmbForm.yieldPct"
            :min="0"
            :max="100"
            :step="0.01"
            :precision="2"
            controls-position="right"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">备注</label>
          <el-input v-model="rmbForm.note" maxlength="64" />
        </div>
      </div>
      <template #footer>
        <el-button @click="rmbDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveRmbAccount">
          {{ rmbEditingId ? '保存' : '添加' }}
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>
