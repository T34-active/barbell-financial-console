<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { isNavFundAccount } from '@/utils/fund-nav'
import { add } from '@/utils/decimal'
import type { PoolAccount } from '@/types/finance'

const route = useRoute()
const store = useFinanceStore()
const { money } = useFinanceFormat()

const safeRmb = computed(() =>
  store.accounts.rmb_pool.filter(
    (a) => !store.settings.asset_classification.neutral_assets.includes(a.id),
  ),
)
const fundProducts = computed(() => {
  const ids = new Set(store.settings.asset_classification.neutral_assets)
  return store.accounts.rmb_pool.filter((a) => ids.has(a.id) && isNavFundAccount(a))
})
const housingFund = computed(
  () => store.accounts.rmb_pool.find((a) => a.id === 'housing_fund') ?? null,
)
const otherNeutral = computed(() => {
  const ids = new Set(store.settings.asset_classification.neutral_assets)
  return store.accounts.rmb_pool.filter(
    (a) => ids.has(a.id) && !isNavFundAccount(a) && a.id !== 'housing_fund',
  )
})
const cryptoAssets = computed(() => {
  const ids = new Set(store.settings.asset_classification.crypto_assets ?? [])
  return store.accounts.crypto_pool.filter((a) => ids.has(a.id))
})
const neutralAssets = computed(
  () =>
    [
      ...(housingFund.value ? [housingFund.value] : []),
      ...fundProducts.value,
      ...otherNeutral.value,
      ...cryptoAssets.value,
    ] as PoolAccount[],
)
const neutralValue = computed(() =>
  neutralAssets.value.reduce((sum, item) => add(sum, store.toBase(item.amount, item.currency)), 0),
)

const rmbSafeValue = computed(() =>
  safeRmb.value.reduce((sum, item) => add(sum, store.toBase(item.amount, item.currency)), 0),
)

const tabs = computed(() => [
  {
    name: 'accounts-rmb',
    label: '人民币安全',
    value: rmbSafeValue.value,
  },
  {
    name: 'accounts-hkd',
    label: '港币池',
    value: store.hkdPoolValue,
  },
  {
    name: 'accounts-us',
    label: '美股池',
    value: store.usStockValue,
  },
  {
    name: 'accounts-neutral',
    label: '中性与加密',
    value: neutralValue.value,
  },
])
</script>

<template>
  <div class="space-y-12">
    <h1 class="section-title">账户</h1>

    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.name"
        :to="{ name: tab.name }"
        class="rounded-[16px] px-5 py-5 text-left transition-colors"
        :class="
          route.name === tab.name
            ? 'bg-surface-raised text-ink'
            : 'bg-transparent text-ink-muted hover:bg-surface-raised/60 hover:text-ink'
        "
      >
        <p
          class="text-[14px] font-medium"
          :class="route.name === tab.name ? 'text-accent' : 'text-ink-muted'"
        >
          {{ tab.label }}
        </p>
        <p class="stat-num mt-2 whitespace-nowrap text-[18px] font-semibold text-ink">
          {{ money(tab.value) }}
        </p>
      </RouterLink>
    </div>

    <RouterView />
  </div>
</template>
