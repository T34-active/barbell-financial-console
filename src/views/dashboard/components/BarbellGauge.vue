<script setup lang="ts">
import { use } from 'echarts/core'
import { PieChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent } from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import type { ComposeOption } from 'echarts/core'
import type { PieSeriesOption } from 'echarts/charts'
import type { LegendComponentOption, TooltipComponentOption } from 'echarts/components'
import VChart from 'vue-echarts'
import AppIcon from '@/components/common/AppIcon.vue'
import type { BarbellPart, BarbellSleeve } from '@/types/finance'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { useTheme } from '@/composables/useTheme'
import { add, div, sub } from '@/utils/decimal'
import { normalizeIncertoContract, resolveRiskStyle } from '@/utils/incerto-contract'

use([PieChart, TooltipComponent, LegendComponent, LabelLayout, CanvasRenderer])

type ECOption = ComposeOption<PieSeriesOption | TooltipComponentOption | LegendComponentOption>

const store = useFinanceStore()
const { money, percent } = useFinanceFormat()
const { isDark } = useTheme()

const contract = computed(() => normalizeIncertoContract(store.settings.incerto_contract))

const SLEEVE_META: Record<BarbellSleeve, { name: string; colorKey: string; fallback: string }> = {
  safe: {
    name: '安全端',
    colorKey: '--ink',
    fallback: '#181818',
  },
  neutral: {
    name: '另类噪音',
    colorKey: '--ink-muted',
    fallback: '#8e8e93',
  },
  risk: {
    name: '进取端',
    colorKey: '--accent',
    fallback: '#0071e3',
  },
}

function cssVar(name: string, fallback: string) {
  if (typeof window === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

function mixHex(hex: string, toward: '#000000' | '#ffffff', amount: number) {
  const raw = hex.replace('#', '')
  if (raw.length !== 6) return hex
  const t = toward === '#ffffff' ? 255 : 0
  const ch = (i: number) => {
    const c = Number.parseInt(raw.slice(i, i + 2), 16)
    return Math.round(c + (t - c) * amount)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${ch(0)}${ch(2)}${ch(4)}`
}

const sleeveTotals = computed(() => {
  const b = store.barbell
  return (
    [
      { sleeve: 'safe' as const, value: Math.max(b.safeValue, 0), ratio: b.safeRatio },
      { sleeve: 'neutral' as const, value: Math.max(b.neutralValue, 0), ratio: b.neutralRatio },
      { sleeve: 'risk' as const, value: Math.max(b.riskValue, 0), ratio: b.riskRatio },
    ] as const
  ).filter((item) => item.value > 0)
})

const detailParts = computed(() => store.barbell.parts.filter((part) => part.value > 0))

const partsBySleeve = computed(() => {
  const map: Record<BarbellSleeve, BarbellPart[]> = {
    safe: [],
    neutral: [],
    risk: [],
  }
  for (const part of detailParts.value) {
    map[part.sleeve].push(part)
  }
  return map
})

const barbellCore = computed(() => {
  const safe = Math.max(store.barbell.safeValue, 0)
  const risk = Math.max(store.barbell.riskValue, 0)
  const core = add(safe, risk)
  return {
    safe,
    risk,
    core,
    safeRatio: core > 0 ? div(safe, core) : 0,
    riskRatio: core > 0 ? div(risk, core) : 0,
  }
})

const targetSafe = computed(() => contract.value.safe_target_ratio)
const targetRisk = computed(() =>
  contract.value.risk_target_ratio > 0
    ? contract.value.risk_target_ratio
    : Math.max(0, sub(1, targetSafe.value)),
)

const safeGap = computed(() => sub(barbellCore.value.safeRatio, targetSafe.value))
const riskGap = computed(() => sub(barbellCore.value.riskRatio, targetRisk.value))

const riskSplit = computed(() => {
  let dividend = 0
  let convex = 0
  let parking = 0
  for (const part of partsBySleeve.value.risk) {
    const style = resolveRiskStyle(part.id, contract.value)
    if (style === 'dividend') dividend = add(dividend, part.value)
    else if (style === 'convex') convex = add(convex, part.value)
    else parking = add(parking, part.value)
  }
  const deployed = add(dividend, convex)
  const total = add(deployed, parking)
  return {
    dividend,
    convex,
    parking,
    deployed,
    total,
    dividendShare: deployed > 0 ? div(dividend, deployed) : 0,
    convexShare: deployed > 0 ? div(convex, deployed) : 0,
    parkingShare: total > 0 ? div(parking, total) : 0,
  }
})

const dividendTarget = computed(() => contract.value.dividend_of_risk_target)
const convexTarget = computed(() => Math.max(0, sub(1, dividendTarget.value)))

const observationValue = computed(
  () => partsBySleeve.value.safe.find((p) => p.id === 'cash_observation')?.value ?? 0,
)
const seedParkingValue = computed(
  () => partsBySleeve.value.risk.find((p) => p.id === 'us_seed_parking')?.value ?? 0,
)

function formatGap(gap: number) {
  const abs = Math.abs(gap)
  if (abs < 0.005) return '贴合'
  return gap > 0 ? `高 ${percent(abs)}` : `低 ${percent(abs)}`
}

const chartOption = computed<ECOption>(() => {
  void isDark.value
  const inkMuted = cssVar('--ink-muted', '#6a6a6a')
  const surface = cssVar('--surface', '#ffffff')
  const surfaceLine = cssVar('--surface-line', '#e5e5ea')
  const ink = cssVar('--ink', '#181818')
  const toward: '#000000' | '#ffffff' = isDark.value ? '#000000' : '#ffffff'

  const shadeIndex: Record<BarbellSleeve, number> = {
    safe: 0,
    neutral: 0,
    risk: 0,
  }

  const innerData = sleeveTotals.value.map((item) => {
    const meta = SLEEVE_META[item.sleeve]
    return {
      name: meta.name,
      value: item.value,
      ratio: item.ratio,
      sleeve: item.sleeve,
      itemStyle: { color: cssVar(meta.colorKey, meta.fallback) },
    }
  })

  const outerData = detailParts.value.map((part) => {
    const meta = SLEEVE_META[part.sleeve]
    const base = cssVar(meta.colorKey, meta.fallback)
    const idx = shadeIndex[part.sleeve]++
    const color = mixHex(base, toward, Math.min(0.6, 0.16 + idx * 0.1))
    const sleeveTotal =
      part.sleeve === 'safe'
        ? store.barbell.safeValue
        : part.sleeve === 'neutral'
          ? store.barbell.neutralValue
          : store.barbell.riskValue
    return {
      name: part.name,
      value: part.value,
      sleeve: part.sleeve,
      sleeveName: meta.name,
      sleeveShare: sleeveTotal > 0 ? div(part.value, sleeveTotal) : 0,
      itemStyle: { color },
    }
  })

  return {
    animationDuration: 360,
    tooltip: {
      trigger: 'item',
      backgroundColor: surface,
      borderColor: surfaceLine,
      textStyle: { color: ink, fontSize: 14, fontFamily: '"Geist Variable", Geist, sans-serif' },
      formatter: (params: unknown) => {
        const p = params as {
          seriesName?: string
          name: string
          value: number
          percent: number
          data: { ratio?: number; sleeveName?: string; sleeveShare?: number }
        }
        if (p.seriesName === '三端') {
          const ratioText =
            typeof p.data?.ratio === 'number' ? percent(p.data.ratio) : `${p.percent.toFixed(1)}%`
          return `${p.name}<br/>${money(p.value)} · ${ratioText}`
        }
        const within =
          typeof p.data?.sleeveShare === 'number'
            ? percent(p.data.sleeveShare)
            : `${p.percent.toFixed(1)}%`
        return `${p.data.sleeveName ?? ''} · ${p.name}<br/>${money(p.value)} · 端内 ${within} · 总资产 ${p.percent.toFixed(1)}%`
      },
    },
    legend: {
      type: 'scroll',
      bottom: 0,
      left: 'center',
      width: '92%',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: {
        color: inkMuted,
        fontSize: 14,
        fontFamily: '"Geist Variable", Geist, sans-serif',
      },
      data: outerData.map((item) => item.name),
    },
    series: [
      {
        name: '三端',
        type: 'pie',
        radius: ['0%', '38%'],
        center: ['50%', '46%'],
        silent: false,
        label: {
          position: 'inner',
          color: isDark.value ? '#0a0a0a' : '#ffffff',
          fontSize: 13,
          fontFamily: '"Geist Variable", Geist, sans-serif',
          formatter: '{b}\n{d}%',
        },
        labelLine: { show: false },
        itemStyle: {
          borderColor: surface,
          borderWidth: 2,
        },
        data: innerData,
      },
      {
        name: '明细',
        type: 'pie',
        radius: ['48%', '74%'],
        center: ['50%', '46%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: surface,
          borderWidth: 2,
        },
        label: {
          color: ink,
          formatter: '{b} {d}%',
          fontSize: 13,
          fontFamily: '"Geist Variable", Geist, sans-serif',
          lineHeight: 18,
        },
        labelLine: {
          length: 16,
          length2: 8,
          lineStyle: { color: surfaceLine },
        },
        emphasis: {
          scale: true,
          scaleSize: 4,
          label: { fontWeight: 600 },
        },
        data: outerData,
      },
    ],
  }
})
</script>

<template>
  <section class="space-y-10">
    <div class="flex items-center justify-between gap-4">
      <h2 class="section-title">哑铃结构</h2>
      <AppIcon name="chart-pie" class="text-ink-muted" />
    </div>

    <div class="grid gap-8 md:grid-cols-3">
      <div class="space-y-2">
        <div class="flex items-baseline justify-between gap-2 text-[14px]">
          <span class="text-ink-muted">安全主比</span>
          <span
            class="stat-num"
            :class="Math.abs(safeGap) < 0.05 ? 'text-ink-muted' : 'text-alert'"
          >
            {{ formatGap(safeGap) }}
          </span>
        </div>
        <p class="stat-num text-[18px] font-semibold text-ink">
          {{ percent(barbellCore.safeRatio) }}
          <span class="ml-2 text-[14px] font-normal text-ink-muted">
            / {{ percent(targetSafe) }}
          </span>
        </p>
        <div class="h-1 overflow-hidden rounded-[8px] bg-surface-tint">
          <div
            class="h-full rounded-[8px] bg-ink"
            :style="{ width: `${Math.min(barbellCore.safeRatio * 100, 100)}%` }"
          />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-baseline justify-between gap-2 text-[14px]">
          <span class="text-ink-muted">进取主比</span>
          <span
            class="stat-num"
            :class="Math.abs(riskGap) < 0.05 ? 'text-ink-muted' : 'text-alert'"
          >
            {{ formatGap(riskGap) }}
          </span>
        </div>
        <p class="stat-num text-[18px] font-semibold text-accent">
          {{ percent(barbellCore.riskRatio) }}
          <span class="ml-2 text-[14px] font-normal text-ink-muted">
            / {{ percent(targetRisk) }}
          </span>
        </p>
        <div class="h-1 overflow-hidden rounded-[8px] bg-surface-tint">
          <div
            class="h-full rounded-[8px] bg-accent"
            :style="{ width: `${Math.min(barbellCore.riskRatio * 100, 100)}%` }"
          />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-baseline justify-between gap-2 text-[14px]">
          <span class="whitespace-nowrap text-ink-muted">分红 / 凸性</span>
          <span class="stat-num whitespace-nowrap text-ink-muted">
            {{ percent(dividendTarget) }} / {{ percent(convexTarget) }}
          </span>
        </div>
        <p class="stat-num text-[18px] font-semibold text-ink">
          {{ percent(riskSplit.dividendShare) }}
          <span class="mx-1 text-ink-muted">/</span>
          {{ percent(riskSplit.convexShare) }}
        </p>
        <div class="flex h-1 overflow-hidden rounded-[8px] bg-surface-tint">
          <div
            class="h-full bg-accent"
            :style="{ width: `${Math.min(riskSplit.dividendShare * 100, 100)}%` }"
          />
          <div
            class="h-full bg-ink-muted"
            :style="{ width: `${Math.min(riskSplit.convexShare * 100, 100)}%` }"
          />
        </div>
        <p
          v-if="observationValue > 0 || seedParkingValue > 0"
          class="stat-num pt-1 text-[14px] text-alert"
        >
          <template v-if="observationValue > 0">观察仓 {{ money(observationValue) }}</template>
          <template v-if="observationValue > 0 && seedParkingValue > 0">·</template>
          <template v-if="seedParkingValue > 0">待开枪 {{ money(seedParkingValue) }}</template>
        </p>
      </div>
    </div>

    <div class="h-[420px] w-full md:h-[520px]">
      <VChart class="h-full w-full" :option="chartOption" autoresize />
    </div>

    <div class="grid gap-10 md:grid-cols-3">
      <div class="space-y-4">
        <div class="space-y-1">
          <p class="text-[14px] font-medium text-ink-muted">安全端</p>
          <p class="stat-num text-[24px] font-semibold text-ink">
            {{ money(store.barbell.safeValue) }}
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ percent(store.barbell.safeRatio) }} · 主比 {{ percent(barbellCore.safeRatio) }}
          </p>
        </div>
        <ul class="space-y-2 text-[14px]">
          <li
            v-for="part in partsBySleeve.safe"
            :key="part.id"
            class="flex items-baseline justify-between gap-4"
          >
            <span :class="part.id === 'cash_observation' ? 'text-alert' : 'text-ink-muted'">
              {{ part.name }}
            </span>
            <span class="stat-num shrink-0 text-ink">{{ money(part.value) }}</span>
          </li>
          <li v-if="!partsBySleeve.safe.length" class="text-ink-muted">暂无</li>
        </ul>
      </div>

      <div class="space-y-4">
        <div class="space-y-1">
          <p class="text-[14px] font-medium text-ink-muted">另类噪音</p>
          <p class="stat-num text-[24px] font-semibold text-ink">
            {{ money(store.barbell.neutralValue) }}
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ percent(store.barbell.neutralRatio) }}
          </p>
        </div>
        <ul class="space-y-2 text-[14px]">
          <li
            v-for="part in partsBySleeve.neutral"
            :key="part.id"
            class="flex items-baseline justify-between gap-4"
          >
            <span class="text-ink-muted">{{ part.name }}</span>
            <span class="stat-num shrink-0 text-ink">{{ money(part.value) }}</span>
          </li>
          <li v-if="!partsBySleeve.neutral.length" class="text-ink-muted">暂无</li>
        </ul>
      </div>

      <div class="space-y-4">
        <div class="space-y-1">
          <p class="text-[14px] font-medium text-accent">进取端</p>
          <p class="stat-num text-[24px] font-semibold text-ink">
            {{ money(store.barbell.riskValue) }}
          </p>
          <p class="stat-num text-[14px] text-ink-muted">
            {{ percent(store.barbell.riskRatio) }} · 主比 {{ percent(barbellCore.riskRatio) }}
          </p>
        </div>
        <ul class="space-y-2 text-[14px]">
          <li
            v-for="part in partsBySleeve.risk"
            :key="part.id"
            class="flex items-baseline justify-between gap-4"
          >
            <span class="text-ink-muted">
              {{ part.name }}
              <template v-if="resolveRiskStyle(part.id, contract) === 'dividend'">· 分红</template>
              <template v-else-if="resolveRiskStyle(part.id, contract) === 'convex'">
                · 凸性
              </template>
              <template v-else>· 待开枪</template>
            </span>
            <span class="stat-num shrink-0 text-ink">{{ money(part.value) }}</span>
          </li>
          <li v-if="!partsBySleeve.risk.length" class="text-ink-muted">暂无</li>
        </ul>
      </div>
    </div>
  </section>
</template>
