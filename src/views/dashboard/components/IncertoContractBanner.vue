<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useScrollProximity } from '@/composables/useScrollProximity'
import {
  nextHearingDueDate,
  normalizeIncertoContract,
  resolveIncertoStatus,
} from '@/utils/incerto-contract'

const store = useFinanceStore()
const rootRef = ref<HTMLElement | null>(null)
const { isNear } = useScrollProximity(rootRef)

const contract = computed(() => normalizeIncertoContract(store.settings.incerto_contract))
const status = computed(() => resolveIncertoStatus(contract.value))

const visible = computed(
  () =>
    contract.value.enabled &&
    (status.value.kind === 'hearing_due' ||
      status.value.kind === 'mid_due' ||
      status.value.kind === 'ended' ||
      status.value.kind === 'penalty' ||
      status.value.kind === 'active'),
)

const isAlert = computed(
  () =>
    status.value.kind === 'hearing_due' ||
    status.value.kind === 'mid_due' ||
    status.value.kind === 'ended' ||
    status.value.kind === 'penalty',
)
</script>

<template>
  <section
    v-if="visible"
    ref="rootRef"
    class="intent-zone panel flex flex-wrap items-center justify-between gap-4 p-6"
    :data-intent-active="isNear ? 'true' : undefined"
  >
    <div class="space-y-1">
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="section-title">Incerto 契约</h2>
        <span class="text-[14px] font-medium" :class="isAlert ? 'text-alert' : 'text-ink-muted'">
          {{ status.label }}
        </span>
      </div>
      <p
        v-if="contract.biweekly_hearing && status.kind === 'active'"
        class="stat-num text-[14px] text-ink-muted"
      >
        下次听证 {{ nextHearingDueDate(contract) }} · 截止 {{ contract.end_date }}
      </p>
      <p v-else class="text-[14px] text-ink-muted">{{ status.detail }}</p>
    </div>

    <RouterLink
      to="/settings"
      class="intent-actions rounded-[8px] px-3 py-2 text-[14px] font-medium text-accent transition-colors hover:bg-surface"
    >
      查看
    </RouterLink>
  </section>
</template>
