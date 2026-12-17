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
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { useTheme } from '@/composables/useTheme'
import { div } from '@/utils/decimal'

use([PieChart, TooltipComponent, LegendComponent, LabelLayout, CanvasRenderer])

type ECOption = ComposeOption<PieSeriesOption | TooltipComponentOption | LegendComponentOption>

const store = useFinanceStore()
const { money, percent } = useFinanceFormat()
const { isDark } = useTheme()

const BUCKET_META = [
  { key: 'emergency', label: '应急', colorKey: '--ink', fallback: '#181818' },
  { key: 'seed', label: '美股种子', colorKey: '--accent', fallback: '#0071e3' },
  { key: 'travel', label: '旅游', colorKey: '--ink-soft', fallback: '#52525b' },
  { key: 'observe', label: '观察仓', colorKey: '--ink-muted', fallback: '#8e8e93' },
] as const

function cssVar(name: string, fallback: string) {
  if (typeof window === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

const bucketSlices = computed(() => {
  const values: Record<(typeof BUCKET_META)[number]['key'], number> = {
    emergency: Math.max(store.emergencyReserve, 0),
    seed: Math.max(store.usSeedParking, 0),
    travel: Math.max(store.travelFundPocket, 0),
    observe: Math.max(store.cashObservation, 0),
  }
  const total = Object.values(values).reduce((sum, v) => sum + v, 0)
  return BUCKET_META.map((meta) => {
    const value = values[meta.key]
    return {
      ...meta,
      value,
      ratio: total > 0 ? div(value, total) : 0,
    }
  }).filter((item) => item.value > 0)
})

const chartOption = computed<ECOption>(() => {
  void isDark.value
  const inkMuted = cssVar('--ink-muted', '#6a6a6a')
  const surfaceRaised = cssVar('--surface-raised', '#f5f5f7')
  const surface = cssVar('--surface', '#ffffff')
  const surfaceLine = cssVar('--surface-line', '#e5e5ea')
  const ink = cssVar('--ink', '#181818')

  const data = bucketSlices.value.map((item) => ({
    name: item.label,
    value: item.value,
    ratio: item.ratio,
    itemStyle: { color: cssVar(item.colorKey, item.fallback) },
  }))

  return {
    animationDuration: 360,
    tooltip: {
      trigger: 'item',
      backgroundColor: surface,
      borderColor: surfaceLine,
      textStyle: { color: ink, fontSize: 14, fontFamily: '"Geist Variable", Geist, sans-serif' },
      formatter: (params: unknown) => {
        const p = params as {
          name: string
          value: number
          percent: number
          data: { ratio?: number }
        }
        const ratioText =
          typeof p.data?.ratio === 'number' ? percent(p.data.ratio) : `${p.percent.toFixed(1)}%`
        return `${p.name}<br/>${money(p.value, 'CNY')} · ${ratioText}`
      },
    },
    legend: {
      type: 'scroll',
      bottom: 0,
      left: 'center',
      width: '96%',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: {
        color: inkMuted,
        fontSize: 14,
        fontFamily: '"Geist Variable", Geist, sans-serif',
      },
      data: data.map((item) => item.name),
      formatter: (name: string) => {
        const slice = data.find((item) => item.name === name)
        if (!slice) return name
        return `${name} ${money(slice.value, 'CNY')}`
      },
    },
    series: [
      {
        name: '分桶',
        type: 'pie',
        radius: ['48%', '76%'],
        center: ['50%', '42%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: surfaceRaised,
          borderWidth: 2,
        },
        label: { show: false },
        labelLine: { show: false },
        data,
      },
    ],
  }
})
</script>

<template>
  <div v-if="bucketSlices.length" class="pt-4">
    <div class="h-56 w-full">
      <VChart class="h-full w-full" :option="chartOption" autoresize />
    </div>
  </div>
</template>
