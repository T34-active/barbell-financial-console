<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { formatBeijingDateTime } from '@/utils/datetime'
import { round } from '@/utils/decimal'
import type { SafetyFundEntry } from '@/types/finance'

const store = useFinanceStore()
const { moneyInBase } = useFinanceFormat()

const dialogVisible = ref(false)
const editingId = ref<string | null>(null)
const form = ref({
  note: '',
  direction: 'in' as 'in' | 'out',
  amount: 0,
})

const entries = computed(() => store.salary.safety_fund_entries ?? [])

function openAdd() {
  editingId.value = null
  form.value = { note: '', direction: 'in', amount: 0 }
  dialogVisible.value = true
}

function openEdit(row: SafetyFundEntry) {
  editingId.value = row.id
  form.value = {
    note: row.note,
    direction: row.amount < 0 ? 'out' : 'in',
    amount: round(Math.abs(row.amount), 2),
  }
  dialogVisible.value = true
}

function signedAmount() {
  const amount = round(form.value.amount || 0, 2)
  return form.value.direction === 'out' ? round(amount * -1, 2) : amount
}

function saveEntry() {
  try {
    const amount = signedAmount()
    if (form.value.amount <= 0) throw new Error('请填写金额')
    store.saveSafetyFundEntry({
      ...(editingId.value ? { id: editingId.value } : {}),
      amount,
      note: form.value.note,
    })
    dialogVisible.value = false
    ElMessage.success(editingId.value ? '已修改' : '已记入')
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function removeEntry(row: SafetyFundEntry) {
  try {
    await ElMessageBox.confirm(`删除「${row.note}」${amountText(row.amount)}？`, '删除记录', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.removeSafetyFundEntry(row.id)
    ElMessage.success('已删除')
  } catch (error) {
    if (error instanceof Error && error.message && error.message !== 'cancel') {
      ElMessage.error(error.message)
    }
  }
}

function amountText(amount: number) {
  const sign = amount > 0 ? '+' : ''
  return `${sign}${moneyInBase(amount, 'CNY')}`
}
</script>

<template>
  <div class="intent-zone panel space-y-6 p-6 md:p-8">
    <div class="flex items-start justify-between gap-4">
      <div class="space-y-1">
        <h2 class="section-title">安全基金</h2>
        <p class="stat-num text-[28px] font-semibold text-ink">
          {{ moneyInBase(store.emergencyReserve, 'CNY') }}
        </p>
      </div>
      <el-button class="intent-actions" type="primary" @click="openAdd">新增</el-button>
    </div>

    <el-table :data="entries" empty-text="暂无手工存取" class="w-full">
      <el-table-column label="时间" min-width="148">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">{{ formatBeijingDateTime(row.created_at) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="note" label="备注" min-width="120" show-overflow-tooltip />
      <el-table-column label="金额" min-width="116" align="right">
        <template #default="{ row }">
          <span class="stat-num" :class="row.amount < 0 ? 'text-alert' : 'text-ink'">
            {{ amountText(row.amount) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <div class="intent-actions flex items-center gap-1">
            <el-button link type="primary" @click="openEdit(row as SafetyFundEntry)">
              修改
            </el-button>
            <el-button link type="danger" @click="removeEntry(row as SafetyFundEntry)">
              删除
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '修改安全基金' : '新增安全基金'"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">备注</label>
          <el-input v-model="form.note" maxlength="40" />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">方向</label>
          <el-select v-model="form.direction" class="w-full!">
            <el-option label="存入" value="in" />
            <el-option label="取出" value="out" />
          </el-select>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">金额 (CNY)</label>
          <AmountInput v-model="form.amount" :min="0" class="w-full!" />
        </div>
      </div>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEntry">{{ editingId ? '保存' : '记入' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>
