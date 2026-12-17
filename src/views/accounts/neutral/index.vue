<script setup lang="ts">
import { ElMessage } from 'element-plus'
import FundProductPanel from '../components/FundProductPanel.vue'
import YuanGouPanel from '../components/YuanGouPanel.vue'
import PoolAccountCard from '@/components/accounts/PoolAccountCard.vue'
import { useFinanceStore } from '@/stores/finance'
import { formatMoney } from '@/utils/currency'
import { isNavFundAccount, searchFunds, type FundProfile } from '@/utils/fund-nav'

const store = useFinanceStore()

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

const addFundVisible = ref(false)
const fundForm = ref({
  name: '',
  fundCode: '',
})
const fundQuery = ref('')
const fundLookup = ref<FundProfile | null>(null)
const fundLookingUp = ref(false)
const fundSaving = ref(false)
let fundSuggestSeq = 0

interface FundSuggestItem extends FundProfile {
  value: string
}

function openAddFund() {
  fundForm.value = { name: '', fundCode: '' }
  fundQuery.value = ''
  fundLookup.value = null
  fundLookingUp.value = false
  addFundVisible.value = true
}

function applyFundPick(hit: FundProfile) {
  fundForm.value.fundCode = hit.fund_code
  fundForm.value.name = hit.name
  fundLookup.value = hit
  fundQuery.value = `${hit.fund_code} ${hit.name}`
}

async function queryFundSuggestions(query: string, cb: (items: FundSuggestItem[]) => void) {
  const key = query.trim()
  const seq = ++fundSuggestSeq
  if (!key) {
    fundLookingUp.value = false
    cb([])
    return
  }
  fundLookingUp.value = true
  try {
    const list = await searchFunds(key)
    if (seq !== fundSuggestSeq) return
    cb(
      list.map((item) => ({
        ...item,
        value: `${item.fund_code} ${item.name}`,
      })),
    )
  } catch {
    if (seq !== fundSuggestSeq) return
    cb([])
  } finally {
    if (seq === fundSuggestSeq) fundLookingUp.value = false
  }
}

function onFundSuggestSelect(item: Record<string, unknown>) {
  const fundCode = String(item.fund_code ?? '').trim()
  const name = String(item.name ?? '').trim()
  if (!fundCode || !name) return
  applyFundPick({
    fund_code: fundCode,
    name,
    fund_type: typeof item.fund_type === 'string' ? item.fund_type : undefined,
    company: typeof item.company === 'string' ? item.company : undefined,
  })
}

watch(fundQuery, (query) => {
  const selected = fundLookup.value
  if (!selected) return
  const label = `${selected.fund_code} ${selected.name}`
  if (query.trim() !== label && query.trim() !== selected.fund_code) {
    fundLookup.value = null
    fundForm.value.fundCode = ''
    fundForm.value.name = ''
  }
})

const sectionTab = ref<'housing' | 'crypto' | 'fund'>('housing')
const cryptoVenue = ref('htx_earn_usdt')

function saveHousingAmount(amount: number) {
  try {
    store.updatePoolAmount('rmb_pool', 'housing_fund', amount)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

watch(
  cryptoAssets,
  (list) => {
    if (!list.length) return
    if (!list.some((account) => account.id === cryptoVenue.value)) {
      cryptoVenue.value = list[0].id
    }
  },
  { immediate: true },
)

const activeCrypto = computed(
  () => cryptoAssets.value.find((account) => account.id === cryptoVenue.value) ?? null,
)

function cryptoTabLabel(id: string, name: string) {
  if (id === 'htx_earn_usdt') return 'HTX'
  if (id === 'okx_earn_usdt') return 'OKX'
  return name
}

const fundReady = computed(() => fundLookup.value != null)
const fundLookupHint = computed(() => {
  const hit = fundLookup.value
  if (!hit) return ''
  return [hit.fund_code, hit.name, hit.fund_type, hit.company].filter(Boolean).join(' · ')
})

async function saveAddFund() {
  const selected = fundLookup.value
  if (fundSaving.value || !selected) return
  fundSaving.value = true
  try {
    const account = store.addFundProduct({
      name: fundForm.value.name.trim() || selected.name,
      fundCode: selected.fund_code,
    })
    addFundVisible.value = false
    ElMessage.success(`已添加基金：${account.name}（${account.fund_code}）`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    fundSaving.value = false
  }
}
</script>

<template>
  <section class="space-y-8">
    <el-tabs v-model="sectionTab" class="section-tabs">
      <el-tab-pane label="公积金" name="housing">
        <div class="pt-4">
          <PoolAccountCard
            v-if="housingFund"
            :account="housingFund"
            editable
            delta-only
            @save-amount="saveHousingAmount"
          />
          <p v-else class="text-[14px] text-ink-muted">公积金账户未加载</p>
        </div>
      </el-tab-pane>

      <el-tab-pane label="加密池" name="crypto">
        <div class="space-y-10 pt-4">
          <el-tabs v-if="cryptoAssets.length" v-model="cryptoVenue" class="venue-tabs">
            <el-tab-pane
              v-for="account in cryptoAssets"
              :key="account.id"
              :label="cryptoTabLabel(account.id, account.name)"
              :name="account.id"
            />
          </el-tabs>

          <YuanGouPanel :venue-id="cryptoVenue" />

          <div v-if="activeCrypto" class="space-y-4">
            <div class="flex flex-wrap items-baseline justify-between gap-4">
              <h3 class="section-title">持仓账户</h3>
              <p v-if="store.yuanGou.enabled" class="stat-num text-[14px] text-ink-muted">
                本月 {{ formatMoney(store.yuanGouPeriodStats.month.spendCny, 'CNY') }} · 累计
                {{ formatMoney(store.yuanGouPeriodStats.total.spendCny, 'CNY') }} ·
                {{ formatMoney(store.yuanGouPeriodStats.total.gotUsdt, 'USDT') }}
              </p>
            </div>
            <PoolAccountCard :account="activeCrypto" />
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="公募基金" name="fund">
        <div class="space-y-12 pt-4">
          <div class="flex items-center justify-between gap-4">
            <h2 class="section-title">公募基金</h2>
            <el-button type="primary" @click="openAddFund">添加基金</el-button>
          </div>
          <p v-if="!fundProducts.length" class="text-[14px] text-ink-muted">暂无基金产品</p>
          <FundProductPanel v-for="account in fundProducts" :key="account.id" :account="account" />
          <div v-if="otherNeutral.length" class="grid gap-6 sm:grid-cols-2">
            <PoolAccountCard v-for="account in otherNeutral" :key="account.id" :account="account" />
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      v-model="addFundVisible"
      title="添加基金"
      width="92%"
      class="max-w-md"
      destroy-on-close
    >
      <div class="space-y-5">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">搜索基金</label>
          <el-autocomplete
            v-model="fundQuery"
            :fetch-suggestions="queryFundSuggestions"
            :debounce="300"
            :trigger-on-focus="false"
            highlight-first-item
            placeholder="002611 / 黄金"
            class="w-full!"
            @select="onFundSuggestSelect"
          >
            <template #default="{ item }">
              <div class="flex min-w-0 items-center justify-between gap-3">
                <span class="font-mono">{{ item.fund_code }}</span>
                <span class="truncate text-ink-muted">{{ item.name }}</span>
              </div>
            </template>
          </el-autocomplete>
          <p v-if="fundLookingUp" class="text-[14px] text-ink-muted">搜索中…</p>
          <p v-else-if="fundLookup" class="text-[14px] text-accent">{{ fundLookupHint }}</p>
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">名称</label>
          <el-input v-model="fundForm.name" maxlength="48" />
        </div>
      </div>
      <template #footer>
        <el-button @click="addFundVisible = false">取消</el-button>
        <el-button type="primary" :loading="fundSaving" :disabled="!fundReady" @click="saveAddFund">
          添加
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.section-tabs :deep(.el-tabs__header) {
  margin-bottom: 16px;
}
.venue-tabs :deep(.el-tabs__header) {
  margin-bottom: 0;
}
.venue-tabs :deep(.el-tabs__content) {
  display: none;
}
</style>
