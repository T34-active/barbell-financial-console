<script setup lang="ts">
import type { Component } from 'vue'
import ChartBar from 'reicon-vue/icons/ChartBar'
import ChartPie from 'reicon-vue/icons/ChartPie'
import Home from 'reicon-vue/icons/Home'
import Wallet from 'reicon-vue/icons/Wallet'
import Banknote from 'reicon-vue/icons/Banknote'
import Settings from 'reicon-vue/icons/Settings'
import Sun from 'reicon-vue/icons/Sun'
import Moon from 'reicon-vue/icons/Moon'
import Laptop from 'reicon-vue/icons/Laptop'
import Refresh from 'reicon-vue/icons/Refresh'
import CheckCircle from 'reicon-vue/icons/CheckCircle'
import Clock from 'reicon-vue/icons/Clock'
import AlertTriangle from 'reicon-vue/icons/AlertTriangle'
import Document from 'reicon-vue/icons/Document'
import HelpCircle from 'reicon-vue/icons/HelpCircle'
import ChevronRight from 'reicon-vue/icons/ChevronRight'
import ChevronDown from 'reicon-vue/icons/ChevronDown'
import Code from 'reicon-vue/icons/Code'
import Logout from 'reicon-vue/icons/Logout'
import Plus from 'reicon-vue/icons/Plus'

export type AppIconName =
  | 'home'
  | 'chart-bar'
  | 'chart-pie'
  | 'wallet'
  | 'banknote'
  | 'settings'
  | 'sun'
  | 'moon'
  | 'laptop'
  | 'refresh'
  | 'check-circle'
  | 'clock'
  | 'alert-triangle'
  | 'document'
  | 'help-circle'
  | 'chevron-right'
  | 'chevron-down'
  | 'code'
  | 'logout'
  | 'plus'

const ICON_MAP: Record<AppIconName, Component> = {
  home: Home,
  'chart-bar': ChartBar,
  'chart-pie': ChartPie,
  wallet: Wallet,
  banknote: Banknote,
  settings: Settings,
  sun: Sun,
  moon: Moon,
  laptop: Laptop,
  refresh: Refresh,
  'check-circle': CheckCircle,
  clock: Clock,
  'alert-triangle': AlertTriangle,
  document: Document,
  'help-circle': HelpCircle,
  'chevron-right': ChevronRight,
  'chevron-down': ChevronDown,
  code: Code,
  logout: Logout,
  plus: Plus,
}

const props = withDefaults(
  defineProps<{
    name: AppIconName
    spin?: boolean
    decorative?: boolean
    label?: string
  }>(),
  {
    spin: false,
    decorative: true,
    label: undefined,
  },
)

const iconComp = computed(() => ICON_MAP[props.name])
</script>

<template>
  <span
    class="inline-flex h-6 w-6 shrink-0 items-center justify-center bg-transparent"
    :aria-hidden="decorative && !label ? 'true' : undefined"
    :role="label ? 'img' : undefined"
    :aria-label="label"
  >
    <component
      :is="iconComp"
      :size="18"
      :stroke-width="1.5"
      weight="Outline"
      :class="spin ? 'animate-spin' : ''"
    />
  </span>
</template>
