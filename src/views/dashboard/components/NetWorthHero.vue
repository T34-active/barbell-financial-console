<script setup lang="ts">
import FormulaTooltip from '@/components/accounts/FormulaTooltip.vue'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'

const store = useFinanceStore()
const { money, percent } = useFinanceFormat()

const yieldBreakdown = computed(() => store.estimatedAnnualIncomeBreakdown)
</script>

<template>
  <section class="space-y-10">
    <div class="space-y-3">
      <p class="text-[14px] font-medium text-ink-muted">净资产 · {{ store.baseCurrency }}</p>
      <p class="stat-num text-[44px] font-semibold leading-none text-ink md:text-[56px]">
        {{ money(store.netWorth) }}
      </p>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-[14px] text-ink-muted">
        <span>安全 {{ percent(store.barbell.safeRatio) }}</span>
        <span>中性 {{ percent(store.barbell.neutralRatio) }}</span>
        <span>进取 {{ percent(store.barbell.riskRatio) }}</span>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">人民币池</p>
        <p class="stat-num whitespace-nowrap text-[16px] font-semibold text-ink">
          {{ money(store.rmbPoolValue) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">港币池</p>
        <p class="stat-num whitespace-nowrap text-[16px] font-semibold text-ink">
          {{ money(store.hkdPoolValue) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">美股池</p>
        <p class="stat-num whitespace-nowrap text-[16px] font-semibold text-ink">
          {{ money(store.usStockValue) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">借出应收</p>
        <p class="stat-num whitespace-nowrap text-[16px] font-semibold text-ink">
          {{ money(store.openLendReceivableValue) }}
        </p>
      </div>
      <div class="space-y-1">
        <p class="text-[14px] text-ink-muted">
          <FormulaTooltip>
            预估年化
            <template #content>
              <div class="space-y-2">
                <p>人民币 {{ money(yieldBreakdown.cashYield) }}</p>
                <p>港币 {{ money(yieldBreakdown.hkdYield) }}</p>
                <p>加密 {{ money(yieldBreakdown.cryptoYield) }}</p>
                <p>股息 {{ money(yieldBreakdown.dividend) }}</p>
                <div v-if="yieldBreakdown.lines.length" class="space-y-1 pt-2">
                  <p
                    v-for="line in yieldBreakdown.lines"
                    :key="line.id"
                    class="flex justify-between gap-4"
                  >
                    <span class="truncate text-ink-muted">{{ line.name }}</span>
                    <span class="stat-num shrink-0 text-ink">{{ money(line.amount) }}</span>
                  </p>
                </div>
              </div>
            </template>
          </FormulaTooltip>
        </p>
        <p class="stat-num whitespace-nowrap text-[16px] font-semibold text-accent">
          {{ money(store.estimatedAnnualIncome) }}
        </p>
      </div>
    </div>
  </section>
</template>
