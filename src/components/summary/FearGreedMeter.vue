<script setup lang="ts">
import { fearGreedBandZh } from '@/utils/fear-greed'

const props = withDefaults(
  defineProps<{
    score: number
    label?: string
    compact?: boolean
  }>(),
  { compact: false },
)

const VB_W = 320
const VB_H = 180
const CX = 160
const CY = 152
const R = 112
const STROKE = 12

const clampedScore = computed(() =>
  Math.min(100, Math.max(0, Number.isFinite(props.score) ? props.score : 50)),
)

const displayLabel = computed(() => props.label || fearGreedBandZh(clampedScore.value))

const activeColor = computed(() => (clampedScore.value >= 75 ? 'var(--alert)' : 'var(--accent)'))

function angleOf(score: number) {
  return (180 - (score / 100) * 180) * (Math.PI / 180)
}

function point(radius: number, score: number) {
  const a = angleOf(score)
  return {
    x: CX + radius * Math.cos(a),
    y: CY - radius * Math.sin(a),
  }
}

function arcPath(fromScore: number, toScore: number, radius = R) {
  const start = point(radius, fromScore)
  const end = point(radius, toScore)
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

const trackPath = computed(() => arcPath(0, 100, R))
const valuePath = computed(() => (clampedScore.value > 0 ? arcPath(0, clampedScore.value, R) : ''))
const markerPoint = computed(() => point(R, clampedScore.value))
</script>

<template>
  <div
    class="relative mx-auto w-full min-w-0 overflow-visible"
    :class="compact ? 'max-w-[240px]' : 'max-w-[288px]'"
    :style="{ aspectRatio: `${VB_W} / ${VB_H}` }"
  >
    <svg
      class="absolute inset-0 h-full w-full overflow-visible"
      :viewBox="`0 0 ${VB_W} ${VB_H}`"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      :aria-label="`恐贪指数 ${clampedScore.toFixed(0)} ${displayLabel}`"
    >
      <path
        :d="trackPath"
        fill="none"
        stroke="var(--surface-tint)"
        :stroke-width="STROKE"
        stroke-linecap="round"
      />
      <path
        v-if="valuePath"
        :d="valuePath"
        fill="none"
        :stroke="activeColor"
        :stroke-width="STROKE"
        stroke-linecap="round"
      />
      <circle
        :cx="markerPoint.x"
        :cy="markerPoint.y"
        r="6"
        fill="var(--surface)"
        :stroke="activeColor"
        stroke-width="3"
      />
    </svg>

    <div class="pointer-events-none absolute inset-x-0 flex flex-col items-center" style="top: 44%">
      <p class="stat-num text-[32px] font-semibold leading-none text-ink">
        {{ Math.round(clampedScore) }}
      </p>
      <p class="mt-2 text-[14px] font-medium text-ink-muted">
        {{ displayLabel }}
      </p>
    </div>
  </div>
</template>
