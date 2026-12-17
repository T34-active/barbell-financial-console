<script setup lang="ts">
import AppIcon, { type AppIconName } from '@/components/common/AppIcon.vue'
import { formatPaydayZh, type PaydayStatus } from '@/utils/payday'

defineProps<{
  payday: PaydayStatus
}>()

const iconMap: Record<PaydayStatus['status'], AppIconName> = {
  payday_today: 'check-circle',
  waiting: 'clock',
  overdue: 'alert-triangle',
  confirmed: 'document',
}

const titleMap: Record<PaydayStatus['status'], string> = {
  payday_today: '今日发薪日',
  waiting: '等待发薪',
  overdue: '待补录',
  confirmed: '本月已入账',
}

function dateSummary(payday: PaydayStatus) {
  if (payday.status === 'confirmed') return `下次 ${formatPaydayZh(payday.nextPayday)}`
  return `发薪日 ${formatPaydayZh(payday.actualPayday)}`
}

function badgeText(payday: PaydayStatus) {
  if (payday.status === 'waiting') return `D-${payday.daysUntilNext}`
  if (payday.status === 'overdue') return `逾期 ${payday.daysOverdue} 天`
  if (payday.status === 'payday_today') return '待确认'
  return '已完成'
}
</script>

<template>
  <section class="panel flex items-center justify-between gap-6 p-6">
    <div class="flex min-w-0 items-center gap-4">
      <AppIcon
        :name="iconMap[payday.status]"
        :class="
          payday.status === 'overdue'
            ? 'text-alert'
            : payday.status === 'payday_today'
              ? 'text-accent'
              : 'text-ink-muted'
        "
      />
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-baseline gap-3">
          <h2 class="section-title">{{ titleMap[payday.status] }}</h2>
          <span class="stat-num text-[14px] text-ink-muted">{{ payday.periodYearMonth }}</span>
        </div>
        <p class="stat-num text-[14px] text-ink-muted">{{ dateSummary(payday) }}</p>
      </div>
    </div>

    <span
      class="stat-num shrink-0 text-[14px] font-medium"
      :class="
        payday.status === 'overdue'
          ? 'text-alert'
          : payday.status === 'payday_today'
            ? 'text-accent'
            : 'text-ink-muted'
      "
    >
      {{ badgeText(payday) }}
    </span>
  </section>
</template>
