<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { formatMoney } from '@/utils/currency'
import type { LoanFundSource, LoanRecord } from '@/types/finance'

const store = useFinanceStore()

function todayKey() {
  return dayjs().format('YYYY-MM-DD')
}

function monthEndKey(base = dayjs()) {
  return dayjs(base).endOf('month').format('YYYY-MM-DD')
}

const createVisible = ref(false)
const editVisible = ref(false)
const showHistory = ref(false)
const editingId = ref('')

const form = ref({
  counterparty: '',
  amount: 800,
  lent_at: todayKey(),
  due_at: monthEndKey(),
  funded_from: 'yulibao' as LoanFundSource,
  note: '',
})

const editForm = ref({
  counterparty: '',
  amount: 0,
  lent_at: todayKey(),
  due_at: monthEndKey(),
  note: '',
  repayAmount: 0,
  repayTo: 'yulibao' as LoanFundSource,
  repaidAt: todayKey(),
})

const openLoans = computed(() =>
  store.loans.items.filter((item) => item.status === 'open' || item.status === 'partial'),
)

const closedLoans = computed(() =>
  store.loans.items.filter((item) => item.status === 'repaid' || item.status === 'written_off'),
)

const editingLoan = computed(
  () => store.loans.items.find((item) => item.id === editingId.value) ?? null,
)

const canEditAmount = computed(() => {
  const loan = editingLoan.value
  if (!loan) return false
  return loan.status === 'open' && loan.repayments.length === 0
})

const fundOptions: Array<{ value: LoanFundSource; label: string }> = [
  { value: 'yulibao', label: '余利宝（应急金）' },
  { value: 'cash_rmb', label: '手头现金' },
]

function statusLabel(status: LoanRecord['status']) {
  if (status === 'open') return '待还'
  if (status === 'partial') return '部分还'
  if (status === 'repaid') return '已还清'
  return '已核销'
}

function statusTone(status: LoanRecord['status']) {
  if (status === 'open') return 'text-alert'
  if (status === 'partial') return 'text-accent'
  return 'text-ink-muted'
}

function isOverdue(loan: LoanRecord) {
  if (loan.status === 'repaid' || loan.status === 'written_off') return false
  if (!loan.due_at) return false
  return loan.due_at < todayKey()
}

function daysHint(loan: LoanRecord) {
  if (!loan.due_at) return ''
  if (loan.status === 'repaid' || loan.status === 'written_off') return ''
  const due = dayjs(`${loan.due_at}T00:00:00`)
  const today = dayjs(`${todayKey()}T00:00:00`)
  const diff = Math.round(due.diff(today) / 86400000)
  if (diff < 0) return `逾期 ${-diff} 天`
  if (diff === 0) return '今日'
  return `${diff} 天`
}

function resetCreateForm() {
  form.value = {
    counterparty: '',
    amount: 800,
    lent_at: todayKey(),
    due_at: monthEndKey(),
    funded_from: 'yulibao',
    note: '',
  }
}

function openCreate() {
  resetCreateForm()
  createVisible.value = true
}

function fillEditForm(loan: LoanRecord) {
  editForm.value = {
    counterparty: loan.counterparty,
    amount: loan.amount,
    lent_at: loan.lent_at,
    due_at: loan.due_at,
    note: loan.note,
    repayAmount: loan.remaining,
    repayTo: loan.funded_from,
    repaidAt: todayKey(),
  }
}

function openEdit(loan: LoanRecord) {
  editingId.value = loan.id
  fillEditForm(loan)
  editVisible.value = true
}

async function submitLend() {
  try {
    const sourceLabel = store.fundSourceLabel(form.value.funded_from)
    await ElMessageBox.confirm(
      `从${sourceLabel}借出 ¥${form.value.amount} 给「${form.value.counterparty || '？'}」，约定 ${form.value.due_at} 还？`,
      '确认借出',
      { confirmButtonText: '确认借出', cancelButtonText: '取消', type: 'warning' },
    )
    const record = store.lendOut({
      amount: form.value.amount,
      counterparty: form.value.counterparty,
      due_at: form.value.due_at,
      funded_from: form.value.funded_from,
      lent_at: form.value.lent_at,
      note: form.value.note,
    })
    createVisible.value = false
    ElMessage.success(`已借出 ¥${record.amount} 给 ${record.counterparty}`)
  } catch (error) {
    if (error instanceof Error && error.message && error.message !== 'cancel') {
      ElMessage.error(error.message)
    }
  }
}

async function saveEdit() {
  const loan = editingLoan.value
  if (!loan) return
  try {
    const next = store.updateLoan({
      id: loan.id,
      counterparty: editForm.value.counterparty,
      amount: canEditAmount.value ? editForm.value.amount : undefined,
      due_at: editForm.value.due_at,
      lent_at: editForm.value.lent_at,
      note: editForm.value.note,
    })
    fillEditForm(next)
    ElMessage.success(`已修改 ${next.counterparty}`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

async function submitRepay() {
  const loan = editingLoan.value
  if (!loan) return
  try {
    await ElMessageBox.confirm(
      `收回 ¥${editForm.value.repayAmount} 入账「${store.fundSourceLabel(editForm.value.repayTo)}」？`,
      '确认收款',
      { confirmButtonText: '确认', cancelButtonText: '取消', type: 'success' },
    )
    const next = store.repayLoan({
      id: loan.id,
      amount: editForm.value.repayAmount,
      to_account: editForm.value.repayTo,
      repaid_at: editForm.value.repaidAt,
    })
    if (next.status === 'repaid' || next.status === 'written_off') {
      editVisible.value = false
    } else {
      fillEditForm(next)
    }
    ElMessage.success(
      next.status === 'repaid' ? `${next.counterparty} 已还清` : `已收回，剩余 ¥${next.remaining}`,
    )
  } catch (error) {
    if (error instanceof Error && error.message && error.message !== 'cancel') {
      ElMessage.error(error.message)
    }
  }
}

async function submitWriteOff() {
  const loan = editingLoan.value
  if (!loan) return
  try {
    await ElMessageBox.confirm(
      `核销「${loan.counterparty}」剩余 ¥${loan.remaining}？`,
      '核销坏账',
      {
        confirmButtonText: '确认核销',
        cancelButtonText: '取消',
        type: 'error',
      },
    )
    const remaining = loan.remaining
    store.writeOffLoan(loan.id, '坏账核销')
    editVisible.value = false
    ElMessage.warning(`已核销 ${loan.counterparty} ¥${remaining}`)
  } catch (error) {
    if (error instanceof Error && error.message && error.message !== 'cancel') {
      ElMessage.error(error.message)
    }
  }
}

defineExpose({ openCreate })
</script>

<template>
  <section class="intent-zone space-y-6">
    <div class="flex flex-wrap items-baseline justify-between gap-4">
      <div class="flex flex-wrap items-baseline gap-4">
        <h2 class="section-title">借出应收</h2>
        <span class="stat-num text-[14px] text-ink-muted">
          {{ formatMoney(store.openLendReceivableCny, 'CNY') }} · {{ openLoans.length }} 笔
        </span>
      </div>
      <el-button class="intent-actions" @click="openCreate">登记借出</el-button>
    </div>

    <el-table :data="openLoans" empty-text="暂无在途" class="w-full" @row-click="openEdit">
      <el-table-column prop="counterparty" label="借款人" min-width="116" show-overflow-tooltip />
      <el-table-column label="状态" min-width="108">
        <template #default="{ row }">
          <span :class="isOverdue(row as LoanRecord) ? 'text-alert' : statusTone(row.status)">
            {{ isOverdue(row as LoanRecord) ? '逾期' : statusLabel(row.status) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="未收回" min-width="112" align="right">
        <template #default="{ row }">
          <span class="stat-num">{{ formatMoney(row.remaining, 'CNY') }}</span>
        </template>
      </el-table-column>
      <el-table-column label="本金" min-width="108" align="right">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">{{ formatMoney(row.amount, 'CNY') }}</span>
        </template>
      </el-table-column>
      <el-table-column label="到期" min-width="156">
        <template #default="{ row }">
          <span class="stat-num">{{ row.due_at || '—' }}</span>
          <span v-if="daysHint(row as LoanRecord)" class="ml-2 text-ink-muted">
            {{ daysHint(row as LoanRecord) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="来源" min-width="124" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="text-ink-muted">{{ store.fundSourceLabel(row.funded_from) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="120" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="text-ink-muted">{{ row.note || '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="88" fixed="right">
        <template #default="{ row }">
          <div class="intent-actions">
            <el-button link type="primary" @click.stop="openEdit(row as LoanRecord)">
              修改
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="closedLoans.length" class="space-y-4">
      <button
        type="button"
        class="text-[14px] text-ink-muted hover:text-ink"
        @click="showHistory = !showHistory"
      >
        {{ showHistory ? '收起' : '展开' }}已结束 ({{ closedLoans.length }})
      </button>
      <el-table v-if="showHistory" :data="closedLoans" class="w-full" @row-click="openEdit">
        <el-table-column prop="counterparty" label="借款人" min-width="116" show-overflow-tooltip />
        <el-table-column label="状态" min-width="96">
          <template #default="{ row }">{{ statusLabel(row.status) }}</template>
        </el-table-column>
        <el-table-column label="本金" min-width="108" align="right">
          <template #default="{ row }">
            <span class="stat-num">{{ formatMoney(row.amount, 'CNY') }}</span>
          </template>
        </el-table-column>
        <el-table-column label="到期" min-width="116" align="right">
          <template #default="{ row }">
            <span class="stat-num text-ink-muted">{{ row.due_at || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="88" fixed="right">
          <template #default="{ row }">
            <div class="intent-actions">
              <el-button link type="primary" @click.stop="openEdit(row as LoanRecord)">
                查看
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </section>

  <el-dialog
    v-model="createVisible"
    title="登记借出"
    width="92%"
    class="max-w-md"
    append-to-body
    destroy-on-close
  >
    <div class="space-y-5">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">借款人</label>
        <el-input v-model="form.counterparty" maxlength="32" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">金额 (CNY)</label>
        <AmountInput v-model="form.amount" :min="0.01" class="w-full!" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">扣款来源</label>
        <el-select v-model="form.funded_from" class="w-full!">
          <el-option
            v-for="opt in fundOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">借出日</label>
        <el-date-picker
          v-model="form.lent_at"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">约定还款日</label>
        <el-date-picker
          v-model="form.due_at"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">备注</label>
        <el-input v-model="form.note" maxlength="64" />
      </div>
    </div>
    <template #footer>
      <el-button @click="createVisible = false">取消</el-button>
      <el-button type="primary" @click="submitLend">确认借出</el-button>
    </template>
  </el-dialog>

  <el-dialog
    v-model="editVisible"
    :title="editingLoan ? `修改 ${editingLoan.counterparty}` : '修改借出'"
    width="92%"
    class="max-w-md"
    append-to-body
    destroy-on-close
  >
    <div v-if="editingLoan" class="space-y-5">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">借款人</label>
        <el-input v-model="editForm.counterparty" maxlength="32" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">本金 (CNY)</label>
        <AmountInput
          v-model="editForm.amount"
          :min="0.01"
          :disabled="!canEditAmount"
          class="w-full!"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">借出日</label>
        <el-date-picker
          v-model="editForm.lent_at"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">约定还款日</label>
        <el-date-picker
          v-model="editForm.due_at"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">备注</label>
        <el-input v-model="editForm.note" maxlength="64" />
      </div>

      <div
        v-if="editingLoan.status === 'open' || editingLoan.status === 'partial'"
        class="space-y-4 pt-4"
      >
        <p class="text-[16px] font-semibold text-ink">收回</p>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">收回金额</label>
          <AmountInput
            v-model="editForm.repayAmount"
            :min="0.01"
            :max="editingLoan.remaining"
            class="w-full!"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">入账账户</label>
          <el-select v-model="editForm.repayTo" class="w-full!">
            <el-option
              v-for="opt in fundOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">收款日</label>
          <el-date-picker
            v-model="editForm.repaidAt"
            type="date"
            value-format="YYYY-MM-DD"
            class="w-full!"
          />
        </div>
      </div>
    </div>
    <template #footer>
      <el-button
        v-if="editingLoan && (editingLoan.status === 'open' || editingLoan.status === 'partial')"
        type="danger"
        plain
        @click="submitWriteOff"
      >
        核销
      </el-button>
      <el-button @click="editVisible = false">关闭</el-button>
      <el-button @click="saveEdit">保存</el-button>
      <el-button
        v-if="editingLoan && (editingLoan.status === 'open' || editingLoan.status === 'partial')"
        type="primary"
        @click="submitRepay"
      >
        确认收回
      </el-button>
    </template>
  </el-dialog>
</template>
