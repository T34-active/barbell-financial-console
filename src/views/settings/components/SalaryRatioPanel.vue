<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import type { SalaryLineKey, SalaryRatioItem } from '@/types/finance'
import {
  SALARY_LINE_KEYS,
  defaultRatioItems,
  salaryLineMeta,
  sumRatios,
} from '@/utils/salary-allocation'
import { div, mul, round, sub } from '@/utils/decimal'

const store = useFinanceStore()

const dialogVisible = ref(false)
const editingId = ref<string | null>(null)
const form = ref({
  label: '',
  key: 'safety_pad' as SalaryLineKey,
  percent: 0,
})

const items = computed(() => {
  const stored = store.salary.settings.ratio_items
  if (stored) return stored
  return defaultRatioItems(store.salary.settings.ratios)
})

const sumPercent = computed(() => round(mul(sumRatios(store.salary.settings.ratios), 100), 1))
const roomPercent = computed(() => round(sub(100, sumPercent.value), 1))

const destinations = SALARY_LINE_KEYS.map((key) => ({
  value: key,
  label: salaryLineMeta(key).label,
}))

function percentOf(ratio: number) {
  return round(mul(ratio, 100), 1)
}

function openAdd() {
  editingId.value = null
  form.value = { label: '', key: 'safety_pad', percent: 0 }
  dialogVisible.value = true
}

function openEdit(row: SalaryRatioItem) {
  editingId.value = row.id
  form.value = {
    label: row.label,
    key: row.key,
    percent: percentOf(row.ratio),
  }
  dialogVisible.value = true
}

function nextItems(): SalaryRatioItem[] {
  const percent = round(form.value.percent || 0, 1)
  const row: SalaryRatioItem = {
    id: editingId.value ?? `ratio_${Date.now().toString(36)}`,
    key: form.value.key,
    label: form.value.label.trim(),
    ratio: div(percent, 100),
  }
  if (editingId.value) {
    return items.value.map((item) => (item.id === editingId.value ? row : item))
  }
  return [...items.value, row]
}

function saveItem() {
  try {
    if (form.value.percent < 0) throw new Error('比例不能为负')
    store.saveSalaryRatioItems(nextItems())
    dialogVisible.value = false
    ElMessage.success(editingId.value ? '已修改' : '已新增')
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function removeItem(row: SalaryRatioItem) {
  try {
    await ElMessageBox.confirm(`删除「${row.label}」${percentOf(row.ratio)}%？`, '删除分配比例', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.saveSalaryRatioItems(items.value.filter((item) => item.id !== row.id))
    ElMessage.success('已删除')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}
</script>

<template>
  <section class="intent-zone space-y-6">
    <div class="flex flex-wrap items-baseline justify-between gap-4">
      <div class="flex flex-wrap items-baseline gap-4">
        <h2 class="section-title">工资分配比例</h2>
        <span
          class="stat-num text-[14px]"
          :class="sumPercent > 100 ? 'text-alert' : 'text-ink-muted'"
        >
          合计 {{ sumPercent }}%
          <template v-if="roomPercent > 0">· 剩余 {{ roomPercent }}%</template>
        </span>
      </div>
      <el-button class="intent-actions" type="primary" @click="openAdd">新增</el-button>
    </div>

    <el-table :data="items" empty-text="暂无分配比例" class="w-full">
      <el-table-column prop="label" label="名称" min-width="148" show-overflow-tooltip />
      <el-table-column label="去向" min-width="148" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="text-ink-muted">{{ salaryLineMeta(row.key).label }}</span>
        </template>
      </el-table-column>
      <el-table-column label="比例" min-width="96" align="right">
        <template #default="{ row }">
          <span class="stat-num">{{ percentOf(row.ratio) }}%</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <div class="intent-actions flex items-center gap-1">
            <el-button link type="primary" @click="openEdit(row as SalaryRatioItem)">
              修改
            </el-button>
            <el-button link type="danger" @click="removeItem(row as SalaryRatioItem)">
              删除
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '修改分配比例' : '新增分配比例'"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">名称</label>
          <el-input v-model="form.label" maxlength="20" />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">去向</label>
          <el-select v-model="form.key" class="w-full!">
            <el-option
              v-for="item in destinations"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">比例 (%)</label>
          <el-input-number
            v-model="form.percent"
            :min="0"
            :max="100"
            :step="0.1"
            :precision="1"
            controls-position="right"
            class="w-full!"
          />
        </div>
      </div>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveItem">{{ editingId ? '保存' : '添加' }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>
