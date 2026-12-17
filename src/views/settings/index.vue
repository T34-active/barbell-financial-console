<script setup lang="ts">
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useFinanceStore } from '@/stores/finance'
import { useAuthStore } from '@/stores/auth'
import { useTheme, type ThemeMode } from '@/composables/useTheme'
import { useQuoteColor, type QuoteColorScheme } from '@/composables/useQuoteColor'
import type { BaseCurrency, FunFundCarryoverRule } from '@/types/finance'
import { FUN_FUND_CARRYOVER_OPTIONS } from '@/utils/salary-allocation'
import SalaryRatioPanel from './components/SalaryRatioPanel.vue'
import IncertoContractPanel from './components/IncertoContractPanel.vue'
import { CURSOR_PRO_CHARGE_ID } from '@/utils/fun-fund-charge'
import { formatBeijingDateTime } from '@/utils/datetime'
import { div, mul, round } from '@/utils/decimal'
import { resolveFearGreedLabel } from '@/utils/fear-greed'
import FearGreedMeter from '@/components/summary/FearGreedMeter.vue'

const store = useFinanceStore()
const auth = useAuthStore()
const router = useRouter()
const { mode: themeMode, setMode: setThemeMode } = useTheme()
const { scheme: quoteScheme, setScheme: setQuoteScheme } = useQuoteColor()

const baseCurrency = computed({
  get: () => store.settings.base_currency,
  set: (value: BaseCurrency) => store.updateSettings({ base_currency: value }),
})

const safetyLine = computed({
  get: () => store.settings.hsbc_safety_line,
  set: (value: number) => store.updateSettings({ hsbc_safety_line: value }),
})

const cnyRate = computed({
  get: () => store.settings.fx_to_hkd.CNY,
  set: (value: number) => store.updateFxRate('CNY', value),
})

const usdRate = computed({
  get: () => store.settings.fx_to_hkd.USD,
  set: (value: number) => store.updateFxRate('USD', value),
})

const sgdRate = computed({
  get: () => store.settings.fx_to_hkd.SGD,
  set: (value: number) => store.updateFxRate('SGD', value),
})

const fxLive = computed(() => store.settings.fx_live)
const fxRefreshing = ref(false)

async function handleRefreshFx(force = true) {
  fxRefreshing.value = true
  try {
    const result = await store.refreshLiveFxRates(force)
    ElMessage.success(
      result.updated ? `汇率已更新 · USD/CNH ${result.quotes.usd_cnh}` : '今日汇率已是最新',
    )
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('汇率拉取失败')
  } finally {
    fxRefreshing.value = false
  }
}

function formatFxTime(iso?: string | null) {
  if (!iso) return '—'
  const d = dayjs(iso)
  if (!d.isValid()) return iso
  return d.format('MM-DD HH:mm')
}

const safetyPadTarget = computed({
  get: () => store.settings.rules.safety_cap,
  set: (value: number) => store.updateRules({ safety_cap: value }),
})

const peGuardEnabled = computed({
  get: () => store.settings.rules.pe_guard_enabled,
  set: (value: boolean) => store.updateRules({ pe_guard_enabled: value }),
})

const peThreshold = computed({
  get: () => store.settings.rules.nasdaq_pe_threshold,
  set: (value: number) => store.updateRules({ nasdaq_pe_threshold: value }),
})

const peCurrent = computed({
  get: () => store.settings.rules.nasdaq_pe_current,
  set: (value: number) => store.updateRules({ nasdaq_pe_current: value }),
})

const peRefreshing = ref(false)

async function handleRefreshPe() {
  peRefreshing.value = true
  try {
    const quote = await store.refreshNasdaqPe()
    ElMessage.success(`纳指 PE 已更新为 ${quote.pe}`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('纳指 PE 拉取失败')
  } finally {
    peRefreshing.value = false
  }
}

const avgPivot = computed({
  get: () => store.settings.rules.avg_pivot ?? 25,
  set: (value: number) => store.updateRules({ avg_pivot: value }),
})

const fearGreedIndex = computed({
  get: () => store.settings.rules.fear_greed_index ?? 50,
  set: (value: number) => store.updateRules({ fear_greed_index: value }),
})

const fearGreedLabel = computed(() =>
  resolveFearGreedLabel(fearGreedIndex.value, store.settings.rules.fear_greed_rating),
)

const peVsPivot = computed(() => {
  const pe = peCurrent.value
  const pivot = avgPivot.value
  if (!(pivot > 0)) return null
  const pct = round(mul(div(pe - pivot, pivot), 100), 1)
  return { pe, pivot, pct }
})

const fearGreedRefreshing = ref(false)

async function handleRefreshFearGreed() {
  fearGreedRefreshing.value = true
  try {
    const quote = await store.refreshFearGreedIndex()
    ElMessage.success(`恐贪指数已更新为 ${quote.score}`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
    else ElMessage.error('恐贪指数拉取失败')
  } finally {
    fearGreedRefreshing.value = false
  }
}

const carryoverRule = computed({
  get: () => store.settings.rules.carryover_rule,
  set: (value: FunFundCarryoverRule) => store.updateCarryoverRule(value),
})

const cursorCharge = computed(
  () =>
    store.salary.settings.fun_fund_charges?.find((item) => item.id === CURSOR_PRO_CHARGE_ID) ?? {
      id: CURSOR_PRO_CHARGE_ID,
      label: 'Cursor Pro',
      amount: 60,
      currency: 'USD' as const,
      billing_day: 28,
      enabled: true,
    },
)

const cursorChargeEnabled = computed({
  get: () => cursorCharge.value.enabled !== false,
  set: (value: boolean) => store.updateFunFundCharge(CURSOR_PRO_CHARGE_ID, { enabled: value }),
})

const cursorChargeUsd = computed({
  get: () => cursorCharge.value.amount,
  set: (value: number) => store.updateFunFundCharge(CURSOR_PRO_CHARGE_ID, { amount: value }),
})

const cursorBillingDay = computed({
  get: () => cursorCharge.value.billing_day,
  set: (value: number) => store.updateFunFundCharge(CURSOR_PRO_CHARGE_ID, { billing_day: value }),
})

const paydayDay = computed({
  get: () => store.settings.rules.payday_day ?? 10,
  set: (value: number) => store.updateRules({ payday_day: value }),
})

const paydayPostpone = computed({
  get: () => store.settings.rules.payday_postpone_weekend ?? true,
  set: (value: boolean) => store.updateRules({ payday_postpone_weekend: value }),
})

const htxThreshold = computed({
  get: () => store.settings.rules.htx_high_yield_threshold ?? 200,
  set: (value: number) => store.updateRules({ htx_high_yield_threshold: value }),
})

const okxYieldPercent = computed({
  get: () => mul(store.settings.rules.okx_yield_rate ?? 0.0224, 100),
  set: (value: number) => store.updateRules({ okx_yield_rate: div(value, 100) }),
})

async function handleReset() {
  try {
    await ElMessageBox.confirm('清除本地修改并恢复种子数据？', '重置数据', {
      confirmButtonText: '重置',
      cancelButtonText: '取消',
      type: 'warning',
    })
    store.resetToSeed()
    ElMessage.success('已恢复初始数据')
  } catch {
    /* cancelled */
  }
}

function handleExportBackup() {
  try {
    const json = store.exportBackupJson()
    const stamp = dayjs().toISOString().slice(0, 10)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pbfc-backup-${stamp}.json`
    a.click()
    URL.revokeObjectURL(url)
    ElMessage.success('已导出备份')
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  }
}

const cloudBusy = ref(false)

async function handlePushCloud() {
  cloudBusy.value = true
  try {
    const backup = await store.pushToGithubCloud()
    ElMessage.success(`已写入云仓（${backup.exported_at}）`)
  } catch (error) {
    if (error instanceof Error) ElMessage.error(error.message)
  } finally {
    cloudBusy.value = false
  }
}

async function handlePullCloud() {
  cloudBusy.value = true
  try {
    await ElMessageBox.confirm('用云仓覆盖当前本地数据？', '从云仓拉取', {
      confirmButtonText: '覆盖拉取',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const result = await store.pullFromGithubCloud(true)
    if (result.applied) ElMessage.success(`已拉取云仓（${result.cloud.exported_at}）`)
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  } finally {
    cloudBusy.value = false
  }
}

const importInputRef = ref<HTMLInputElement | null>(null)

function triggerImport() {
  importInputRef.value?.click()
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    await ElMessageBox.confirm(`用「${file.name}」覆盖当前数据？`, '导入备份', {
      confirmButtonText: '覆盖导入',
      cancelButtonText: '取消',
      type: 'warning',
    })
    const text = await file.text()
    store.importBackupJson(text)
    ElMessage.success('备份已恢复')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
  }
}

const passwordBusy = ref(false)
const passwordForm = reactive({
  current: '',
  next: '',
  confirm: '',
})

async function handleChangePassword() {
  if (passwordForm.next.length < 8) {
    ElMessage.error('新密码至少 8 位')
    return
  }
  if (passwordForm.next.length > 72) {
    ElMessage.error('新密码最多 72 位')
    return
  }
  if (passwordForm.next !== passwordForm.confirm) {
    ElMessage.error('两次输入的新密码不一致')
    return
  }
  if (passwordForm.next === passwordForm.current) {
    ElMessage.error('新密码不能与当前密码相同')
    return
  }

  passwordBusy.value = true
  try {
    await auth.changePassword(passwordForm.current, passwordForm.next)
    passwordForm.current = ''
    passwordForm.next = ''
    passwordForm.confirm = ''
    ElMessage.success('密码已更新，其他设备需重新登录')
  } catch (error) {
    if (error instanceof Error && error.message) ElMessage.error(error.message)
    else ElMessage.error('修改密码失败')
  } finally {
    passwordBusy.value = false
  }
}

async function handleLogout() {
  try {
    await ElMessageBox.confirm('退出后需要重新登录才能查看账本。', '退出登录', {
      type: 'warning',
      confirmButtonText: '退出',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  auth.logout()
  ElMessage.success('已退出登录')
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="space-y-16">
    <h1 class="section-title">设置</h1>

    <section class="grid gap-12 lg:grid-cols-2">
      <div class="space-y-8">
        <h2 class="section-title">偏好与汇率</h2>

        <div class="space-y-6">
          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">外观</label>
            <el-radio-group
              :model-value="themeMode"
              @update:model-value="(v) => setThemeMode(v as ThemeMode)"
            >
              <el-radio-button value="light">白天</el-radio-button>
              <el-radio-button value="dark">黑夜</el-radio-button>
              <el-radio-button value="system">跟随系统</el-radio-button>
            </el-radio-group>
          </div>

          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">涨跌配色</label>
            <div class="flex flex-wrap items-center gap-4">
              <el-radio-group
                :model-value="quoteScheme"
                @update:model-value="(v) => setQuoteScheme(v as QuoteColorScheme)"
              >
                <el-radio-button value="cn">红涨绿跌</el-radio-button>
                <el-radio-button value="us">绿涨红跌</el-radio-button>
              </el-radio-group>
              <span class="stat-num text-[14px]">
                <span class="text-up">+1.24%</span>
                <span class="ml-3 text-down">-0.86%</span>
              </span>
            </div>
          </div>

          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">基准币种</label>
            <el-radio-group v-model="baseCurrency">
              <el-radio-button value="HKD">HKD</el-radio-button>
              <el-radio-button value="CNY">CNY</el-radio-button>
              <el-radio-button value="USD">USD</el-radio-button>
            </el-radio-group>
          </div>

          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">汇丰安全红线 (HKD)</label>
            <AmountInput v-model="safetyLine" :min="0" class="w-full!" />
          </div>
        </div>

        <div class="intent-zone space-y-6 pt-2">
          <div class="flex items-center justify-between gap-4">
            <div class="flex items-baseline gap-3">
              <h3 class="text-[16px] font-semibold text-ink">实时汇率</h3>
              <span class="stat-num text-[14px] text-ink-muted">
                {{ formatFxTime(fxLive?.fetched_at) }}
              </span>
            </div>
            <el-button
              class="intent-actions"
              :loading="fxRefreshing"
              @click="handleRefreshFx(true)"
            >
              刷新
            </el-button>
          </div>

          <div class="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <div>
              <p class="text-[14px] text-ink-muted">USD/CNH</p>
              <p class="stat-num mt-1 text-[16px] font-semibold text-ink">
                {{ fxLive?.usd_cnh?.toFixed(4) ?? '—' }}
              </p>
            </div>
            <div>
              <p class="text-[14px] text-ink-muted">CNY/HKD</p>
              <p class="stat-num mt-1 text-[16px] font-semibold text-ink">
                {{ fxLive?.cny_hkd?.toFixed(4) ?? '—' }}
              </p>
            </div>
            <div>
              <p class="text-[14px] text-ink-muted">USD/HKD</p>
              <p class="stat-num mt-1 text-[16px] font-semibold text-ink">
                {{ fxLive?.usd_hkd?.toFixed(4) ?? '—' }}
              </p>
            </div>
            <div>
              <p class="text-[14px] text-ink-muted">SGD/HKD</p>
              <p class="stat-num mt-1 text-[16px] font-semibold text-ink">
                {{ fxLive?.sgd_hkd?.toFixed(4) ?? store.settings.fx_to_hkd.SGD.toFixed(4) }}
              </p>
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">CNY → HKD</label>
              <el-input-number
                v-model="cnyRate"
                :min="0.01"
                :step="0.01"
                :precision="4"
                controls-position="right"
                class="w-full!"
              />
            </div>
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">USD → HKD</label>
              <el-input-number
                v-model="usdRate"
                :min="0.01"
                :step="0.01"
                :precision="4"
                controls-position="right"
                class="w-full!"
              />
            </div>
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">SGD → HKD</label>
              <el-input-number
                v-model="sgdRate"
                :min="0.01"
                :step="0.01"
                :precision="4"
                controls-position="right"
                class="w-full!"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="space-y-8">
        <h2 class="section-title">规则与估值</h2>

        <div class="grid gap-6 sm:grid-cols-2">
          <div class="space-y-2 sm:col-span-2">
            <label class="block text-[14px] text-ink-muted">安全垫目标 (CNY)</label>
            <AmountInput v-model="safetyPadTarget" :min="0" class="w-full!" />
          </div>

          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">HTX 阈值 (USDT)</label>
            <AmountInput v-model="htxThreshold" :min="1" :precision="0" class="w-full!" />
          </div>
          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">OKX 年化 (%)</label>
            <el-input-number
              v-model="okxYieldPercent"
              :min="0"
              :max="100"
              :step="0.01"
              :precision="2"
              controls-position="right"
              class="w-full!"
            />
          </div>

          <div class="space-y-2">
            <label class="block text-[14px] text-ink-muted">发薪日</label>
            <el-input-number
              v-model="paydayDay"
              :min="1"
              :max="28"
              :step="1"
              controls-position="right"
              class="w-full!"
            />
          </div>
          <div class="flex items-end justify-between gap-4 pb-2">
            <span class="text-[14px] text-ink-muted">周末顺延</span>
            <el-switch v-model="paydayPostpone" />
          </div>

          <div class="space-y-2 sm:col-span-2">
            <label class="block text-[14px] text-ink-muted">快乐基金月末结转</label>
            <el-select v-model="carryoverRule" class="w-full!">
              <el-option
                v-for="item in FUN_FUND_CARRYOVER_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </div>
        </div>

        <div class="space-y-4">
          <div class="flex items-center justify-between gap-4">
            <span class="text-[16px] font-semibold text-ink">Cursor Pro 订阅</span>
            <el-switch v-model="cursorChargeEnabled" />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">月费 (USD)</label>
              <AmountInput
                v-model="cursorChargeUsd"
                :min="1"
                :precision="0"
                class="w-full!"
                :disabled="!cursorChargeEnabled"
              />
            </div>
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">扣款日</label>
              <el-input-number
                v-model="cursorBillingDay"
                :min="1"
                :max="28"
                :step="1"
                controls-position="right"
                class="w-full!"
                :disabled="!cursorChargeEnabled"
              />
            </div>
          </div>
        </div>

        <div class="intent-zone space-y-4">
          <div class="flex items-center justify-between gap-4">
            <span class="text-[16px] font-semibold text-ink">PE 保险丝</span>
            <el-switch v-model="peGuardEnabled" />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">阈值</label>
              <el-input-number
                v-model="peThreshold"
                :min="1"
                :step="1"
                :precision="1"
                controls-position="right"
                class="w-full!"
              />
            </div>
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">当前 PE</label>
              <div class="flex items-center gap-2">
                <el-input-number
                  v-model="peCurrent"
                  :min="1"
                  :step="0.1"
                  :precision="1"
                  controls-position="right"
                  class="flex-1!"
                />
                <el-button class="intent-actions" :loading="peRefreshing" @click="handleRefreshPe">
                  拉取
                </el-button>
              </div>
            </div>
          </div>
          <p
            v-if="store.settings.rules.nasdaq_pe_updated_at"
            class="stat-num text-[14px] text-ink-muted"
          >
            {{ formatBeijingDateTime(store.settings.rules.nasdaq_pe_updated_at) }}
          </p>
        </div>

        <div class="intent-zone grid gap-6 sm:grid-cols-2 sm:items-center">
          <div class="space-y-4">
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">估值中枢</label>
              <el-input-number
                v-model="avgPivot"
                :min="1"
                :step="0.1"
                :precision="1"
                controls-position="right"
                class="w-full!"
              />
              <p v-if="peVsPivot" class="stat-num text-[14px] text-ink-muted">
                偏离
                <span :class="peVsPivot.pct > 0 ? 'text-alert' : 'text-ink'">
                  {{ peVsPivot.pct > 0 ? '+' : '' }}{{ peVsPivot.pct }}%
                </span>
              </p>
            </div>
            <div class="space-y-2">
              <label class="block text-[14px] text-ink-muted">恐贪指数</label>
              <div class="flex items-center gap-2">
                <el-input-number
                  v-model="fearGreedIndex"
                  :min="0"
                  :max="100"
                  :step="0.1"
                  :precision="1"
                  controls-position="right"
                  class="flex-1!"
                />
                <el-button
                  class="intent-actions"
                  :loading="fearGreedRefreshing"
                  @click="handleRefreshFearGreed"
                >
                  拉取
                </el-button>
              </div>
            </div>
          </div>
          <FearGreedMeter :score="fearGreedIndex" :label="fearGreedLabel" compact />
        </div>
      </div>
    </section>

    <IncertoContractPanel />

    <SalaryRatioPanel />

    <section class="intent-zone space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 class="section-title">账号与安全</h2>
          <p class="mt-2 text-[13px] text-ink-muted">当前登录：{{ auth.username }}</p>
        </div>
        <el-button @click="handleLogout">退出登录</el-button>
      </div>

      <form class="grid gap-4 sm:grid-cols-3" @submit.prevent="handleChangePassword">
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">当前密码</label>
          <el-input
            v-model="passwordForm.current"
            type="password"
            show-password
            autocomplete="current-password"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">新密码</label>
          <el-input
            v-model="passwordForm.next"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </div>
        <div class="space-y-2">
          <label class="block text-[14px] text-ink-muted">确认新密码</label>
          <el-input
            v-model="passwordForm.confirm"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </div>
        <div class="flex flex-wrap items-center gap-4 sm:col-span-3">
          <el-button type="primary" native-type="submit" :loading="passwordBusy">
            修改密码
          </el-button>
          <span class="text-[13px] text-ink-muted">修改后其他设备上的登录会立即失效</span>
        </div>
      </form>
    </section>

    <section class="grid gap-12 lg:grid-cols-2">
      <div class="space-y-4">
        <h2 class="section-title">云仓同步</h2>
        <div class="flex flex-wrap gap-3">
          <el-button type="primary" :loading="cloudBusy" @click="handlePushCloud">
            写入云仓
          </el-button>
          <el-button :loading="cloudBusy" @click="handlePullCloud">拉取覆盖</el-button>
        </div>
      </div>

      <div class="space-y-4">
        <h2 class="section-title">数据备份</h2>
        <div class="flex flex-wrap gap-3">
          <el-button type="primary" @click="handleExportBackup">导出 JSON</el-button>
          <el-button @click="triggerImport">导入 JSON</el-button>
          <el-button type="danger" plain @click="handleReset">重置数据</el-button>
          <input
            ref="importInputRef"
            type="file"
            accept="application/json,.json"
            class="hidden"
            @change="handleImportFile"
          />
        </div>
      </div>
    </section>
  </div>
</template>
