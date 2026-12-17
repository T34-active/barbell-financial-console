<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import type { IncertoContract } from '@/types/finance'
import {
  nextHearingDueDate,
  normalizeIncertoContract,
  resolveIncertoStatus,
} from '@/utils/incerto-contract'
import { todayBeijingDate } from '@/utils/datetime'

const store = useFinanceStore()

const contract = computed(() => normalizeIncertoContract(store.settings.incerto_contract))
const status = computed(() => resolveIncertoStatus(contract.value))
const nextDue = computed(() => nextHearingDueDate(contract.value))
const today = todayBeijingDate()

const hearingNote = ref('')
const hearingDate = ref(today)

const statusTone = computed(() => {
  switch (status.value.kind) {
    case 'penalty':
    case 'ended':
    case 'mid_due':
    case 'hearing_due':
      return 'text-alert'
    case 'active':
      return 'text-accent'
    default:
      return 'text-ink-muted'
  }
})

function patch(partial: Partial<IncertoContract>) {
  store.updateIncertoContract(partial)
}

const enabled = computed({
  get: () => contract.value.enabled,
  set: (value: boolean) => patch({ enabled: value }),
})

const biweekly = computed({
  get: () => contract.value.biweekly_hearing,
  set: (value: boolean) => patch({ biweekly_hearing: value }),
})

const startDate = computed({
  get: () => contract.value.start_date,
  set: (value: string | null) => {
    if (value) patch({ start_date: value })
  },
})

const endDate = computed({
  get: () => contract.value.end_date,
  set: (value: string | null) => {
    if (value) patch({ end_date: value })
  },
})

const midCheckpoint = computed({
  get: () => contract.value.mid_checkpoint,
  set: (value: string | null) => {
    if (value) patch({ mid_checkpoint: value })
  },
})

const careerTrack = computed({
  get: () => contract.value.career_track,
  set: (value: string) => patch({ career_track: value }),
})

const failureDefinition = computed({
  get: () => contract.value.failure_definition,
  set: (value: string) => patch({ failure_definition: value }),
})

const penalty = computed({
  get: () => contract.value.penalty,
  set: (value: string) => patch({ penalty: value }),
})

const assetSummary = computed({
  get: () => contract.value.asset_summary,
  set: (value: string) => patch({ asset_summary: value }),
})

const careerSummary = computed({
  get: () => contract.value.career_summary,
  set: (value: string) => patch({ career_summary: value }),
})

const hearingsDesc = computed(() =>
  [...contract.value.hearings].sort((a, b) => (a.date < b.date ? 1 : -1)),
)

function submitHearing() {
  try {
    const note = hearingNote.value
    const next = store.addIncertoHearing(note, hearingDate.value || today)
    hearingNote.value = ''
    const last = next.hearings.at(-1)
    if (
      last &&
      !last.has_evidence &&
      next.penalty_triggered &&
      next.consecutive_empty_hearings >= 2
    ) {
      ElMessage.warning('连续两次空听证：惩罚已触发')
    } else if (last && !last.has_evidence) {
      ElMessage.info(`已记录空听证（${next.consecutive_empty_hearings}/2）`)
    } else {
      ElMessage.success(`听证已记 · 下次 ${nextHearingDueDate(next)}`)
    }
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

async function handleTriggerPenalty() {
  try {
    await ElMessageBox.confirm('标记契约失败并触发惩罚？', '触发惩罚', {
      confirmButtonText: '触发',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.triggerIncertoPenalty()
    ElMessage.warning('惩罚已触发')
  } catch {
    /* cancelled */
  }
}

async function handleClearPenalty() {
  try {
    await ElMessageBox.confirm('清除惩罚标记与空听证计数？', '重置惩罚', {
      confirmButtonText: '清除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.clearIncertoPenalty()
    ElMessage.success('已清除惩罚状态')
  } catch {
    /* cancelled */
  }
}
</script>

<template>
  <section class="intent-zone space-y-8">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-wrap items-baseline gap-4">
        <h2 class="section-title">Incerto 契约</h2>
        <span class="text-[14px] font-medium" :class="statusTone">{{ status.label }}</span>
        <span v-if="enabled && biweekly" class="stat-num text-[14px] text-ink-muted">
          下次 {{ nextDue }} · 空听证 {{ contract.consecutive_empty_hearings }}/2
        </span>
      </div>
      <el-switch v-model="enabled" />
    </div>

    <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">起算日</label>
        <el-date-picker
          v-model="startDate"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
          :disabled="!enabled"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">中期节点</label>
        <el-date-picker
          v-model="midCheckpoint"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
          :disabled="!enabled"
        />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">截止日</label>
        <el-date-picker
          v-model="endDate"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
          :disabled="!enabled"
        />
      </div>
      <div class="flex items-end justify-between gap-4 pb-2">
        <span class="text-[14px] text-ink-muted">双周听证</span>
        <el-switch v-model="biweekly" :disabled="!enabled" />
      </div>
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">职业主轨</label>
        <el-input v-model="careerTrack" :disabled="!enabled" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">失败定义</label>
        <el-input v-model="failureDefinition" :disabled="!enabled" />
      </div>
      <div class="space-y-2 lg:col-span-2">
        <label class="block text-[14px] text-ink-muted">失败惩罚</label>
        <el-input v-model="penalty" type="textarea" :rows="3" :disabled="!enabled" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">资产契约</label>
        <el-input v-model="assetSummary" type="textarea" :rows="3" :disabled="!enabled" />
      </div>
      <div class="space-y-2">
        <label class="block text-[14px] text-ink-muted">职业契约</label>
        <el-input v-model="careerSummary" type="textarea" :rows="3" :disabled="!enabled" />
      </div>
    </div>

    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h3 class="text-[16px] font-semibold text-ink">双周听证</h3>
        <div class="intent-actions flex flex-wrap gap-3">
          <el-button
            type="danger"
            plain
            :disabled="!enabled || contract.penalty_triggered"
            @click="handleTriggerPenalty"
          >
            触发惩罚
          </el-button>
          <el-button
            :disabled="!enabled || !contract.penalty_triggered"
            @click="handleClearPenalty"
          >
            清除惩罚
          </el-button>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-[160px_1fr_auto]">
        <el-date-picker
          v-model="hearingDate"
          type="date"
          value-format="YYYY-MM-DD"
          class="w-full!"
          :disabled="!enabled"
        />
        <el-input
          v-model="hearingNote"
          placeholder="记录具体事件"
          :disabled="!enabled"
          @keyup.enter="submitHearing"
        />
        <el-button type="primary" :disabled="!enabled" @click="submitHearing">记一笔</el-button>
      </div>
    </div>

    <el-table v-if="hearingsDesc.length" :data="hearingsDesc" class="w-full">
      <el-table-column label="日期" width="128">
        <template #default="{ row }">
          <span class="stat-num text-ink-muted">{{ row.date }}</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="96">
        <template #default="{ row }">
          <span :class="row.has_evidence ? 'text-ink' : 'text-alert'">
            {{ row.has_evidence ? '有证据' : '空听证' }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="事件" min-width="240">
        <template #default="{ row }">
          <span>{{ row.note || '—' }}</span>
        </template>
      </el-table-column>
    </el-table>
  </section>
</template>
