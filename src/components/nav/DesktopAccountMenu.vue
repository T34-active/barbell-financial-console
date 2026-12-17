<script setup lang="ts">
import AppIcon from '@/components/common/AppIcon.vue'
import { useFinanceStore } from '@/stores/finance'
import { useFinanceFormat } from '@/composables/useFinanceFormat'
import { isNavFundAccount } from '@/utils/fund-nav'
import { add } from '@/utils/decimal'
import { isMovingInsideSafeTriangle, type Point2D } from '@/utils/menu-safe-triangle'

const route = useRoute()
const router = useRouter()
const store = useFinanceStore()
const { money } = useFinanceFormat()

const OPEN_DELAY_MS = 120
const CLOSE_DELAY_MS = 220
const TRIANGLE_HOLD_MS = 280

interface SubEntry {
  id: string
  label: string
  valueText: string
  routeName: string
}

interface PoolMenuGroup {
  id: string
  routeName: string
  label: string
  valueText: string
  items: SubEntry[]
}

const isAccountRoute = computed(() => route.matched.some((record) => record.name === 'accounts'))

const groups = computed<PoolMenuGroup[]>(() => {
  const neutralIds = new Set(store.settings.asset_classification.neutral_assets)
  const safeRmb = store.accounts.rmb_pool.filter((a) => !neutralIds.has(a.id))
  const rmbVal = safeRmb.reduce((s, a) => add(s, store.toBase(a.amount, a.currency)), 0)

  const neutralList = [
    ...store.accounts.rmb_pool.filter((a) => neutralIds.has(a.id)),
    ...store.accounts.crypto_pool,
  ]
  const neutralVal = neutralList.reduce((s, a) => add(s, store.toBase(a.amount, a.currency)), 0)

  return [
    {
      id: 'rmb',
      routeName: 'accounts-rmb',
      label: '人民币安全',
      valueText: money(rmbVal),
      items: safeRmb.slice(0, 6).map((a) => ({
        id: a.id,
        label: a.name,
        valueText: money(store.toBase(a.amount, a.currency)),
        routeName: 'accounts-rmb',
      })),
    },
    {
      id: 'hkd',
      routeName: 'accounts-hkd',
      label: '港币池',
      valueText: money(store.hkdPoolValue),
      items: store.accounts.hkd_pool.slice(0, 6).map((a) => ({
        id: a.id,
        label: a.name,
        valueText: money(store.toBase(a.amount, a.currency)),
        routeName: 'accounts-hkd',
      })),
    },
    {
      id: 'us',
      routeName: 'accounts-us',
      label: '美股池',
      valueText: money(store.usStockValue),
      items: store.accounts.us_stock_pool.slice(0, 6).map((s) => ({
        id: s.id,
        label: s.symbol,
        valueText: `${s.shares} 股`,
        routeName: 'accounts-us',
      })),
    },
    {
      id: 'neutral',
      routeName: 'accounts-neutral',
      label: '中性与加密',
      valueText: money(neutralVal),
      items: neutralList.slice(0, 6).map((a) => ({
        id: a.id,
        label: isNavFundAccount(a) ? a.name : a.name,
        valueText: money(store.toBase(a.amount, a.currency)),
        routeName: 'accounts-neutral',
      })),
    },
  ]
})

const menuOpen = ref(false)
const activeGroupId = ref<string>('rmb')
const submenuRef = ref<HTMLElement | null>(null)

let openTimer: ReturnType<typeof setTimeout> | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null
let switchTimer: ReturnType<typeof setTimeout> | null = null
let lastMousePoint: Point2D | null = null
let pendingGroupId: string | null = null

const activeGroup = computed(
  () => groups.value.find((g) => g.id === activeGroupId.value) ?? groups.value[0],
)

function clearTimers() {
  if (openTimer) {
    clearTimeout(openTimer)
    openTimer = null
  }
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
  if (switchTimer) {
    clearTimeout(switchTimer)
    switchTimer = null
  }
}

function scheduleOpen() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
  if (menuOpen.value) return
  if (openTimer) clearTimeout(openTimer)
  openTimer = setTimeout(() => {
    menuOpen.value = true
    const current = groups.value.find((g) => g.routeName === route.name)
    if (current) activeGroupId.value = current.id
    openTimer = null
  }, OPEN_DELAY_MS)
}

function scheduleClose() {
  if (openTimer) {
    clearTimeout(openTimer)
    openTimer = null
  }
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    menuOpen.value = false
    lastMousePoint = null
    pendingGroupId = null
    closeTimer = null
  }, CLOSE_DELAY_MS)
}

function cancelClose() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function onParentMouseMove(event: MouseEvent) {
  const current: Point2D = { x: event.clientX, y: event.clientY }
  if (pendingGroupId && submenuRef.value && lastMousePoint) {
    const rect = submenuRef.value.getBoundingClientRect()
    const inTriangle = isMovingInsideSafeTriangle(current, lastMousePoint, rect)
    if (!inTriangle) {
      activeGroupId.value = pendingGroupId
      pendingGroupId = null
      if (switchTimer) {
        clearTimeout(switchTimer)
        switchTimer = null
      }
    }
  }
  lastMousePoint = current
}

function onParentItemEnter(groupId: string, event: MouseEvent) {
  if (groupId === activeGroupId.value) {
    pendingGroupId = null
    if (switchTimer) {
      clearTimeout(switchTimer)
      switchTimer = null
    }
    return
  }

  const current: Point2D = { x: event.clientX, y: event.clientY }
  const rect = submenuRef.value?.getBoundingClientRect()

  if (rect && lastMousePoint && isMovingInsideSafeTriangle(current, lastMousePoint, rect)) {
    pendingGroupId = groupId
    if (switchTimer) clearTimeout(switchTimer)
    switchTimer = setTimeout(() => {
      if (pendingGroupId === groupId) {
        activeGroupId.value = groupId
        pendingGroupId = null
      }
      switchTimer = null
    }, TRIANGLE_HOLD_MS)
    return
  }

  pendingGroupId = null
  if (switchTimer) {
    clearTimeout(switchTimer)
    switchTimer = null
  }
  activeGroupId.value = groupId
}

function onSubmenuEnter() {
  cancelClose()
  pendingGroupId = null
  if (switchTimer) {
    clearTimeout(switchTimer)
    switchTimer = null
  }
}

function navigateTo(routeName: string) {
  clearTimers()
  menuOpen.value = false
  router.push({ name: routeName })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && menuOpen.value) {
    clearTimers()
    menuOpen.value = false
  }
}

onBeforeUnmount(() => {
  clearTimers()
})
</script>

<template>
  <div class="relative" @mouseenter="scheduleOpen" @mouseleave="scheduleClose" @keydown="onKeydown">
    <RouterLink
      to="/accounts"
      class="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors"
      :class="isAccountRoute || menuOpen ? 'text-ink' : 'text-ink-muted hover:text-ink'"
      @focus="scheduleOpen"
      @click="menuOpen = false"
    >
      <AppIcon name="wallet" />
      <span>账户</span>
      <AppIcon
        name="chevron-down"
        class="transition-transform duration-150"
        :class="menuOpen ? 'rotate-180 text-ink' : 'text-ink-muted'"
      />
    </RouterLink>

    <Transition name="fade">
      <div
        v-if="menuOpen"
        role="menu"
        class="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3 lg:left-0 lg:translate-x-0"
        @mouseenter="cancelClose"
        @mouseleave="scheduleClose"
      >
        <div
          class="flex overflow-hidden rounded-[20px] border border-solid border-surface-line bg-surface"
        >
          <div class="w-[224px] p-3" @mousemove="onParentMouseMove">
            <button
              v-for="group in groups"
              :key="group.id"
              type="button"
              class="flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-3 text-left transition-colors"
              :class="
                activeGroupId === group.id
                  ? 'bg-surface-raised text-ink'
                  : 'text-ink-muted hover:text-ink'
              "
              @mouseenter="(e) => onParentItemEnter(group.id, e)"
              @focus="activeGroupId = group.id"
              @click="navigateTo(group.routeName)"
            >
              <span class="min-w-0">
                <span class="block text-[14px] font-medium text-ink">{{ group.label }}</span>
                <span class="stat-num block text-[14px] font-normal text-ink-muted">
                  {{ group.valueText }}
                </span>
              </span>
              <AppIcon
                name="chevron-right"
                :class="activeGroupId === group.id ? 'text-ink' : 'text-ink-muted'"
              />
            </button>
          </div>

          <div
            ref="submenuRef"
            class="w-[264px] bg-surface-raised p-4"
            @mouseenter="onSubmenuEnter"
          >
            <div class="mb-3 flex items-center justify-between px-2">
              <span class="text-[14px] font-semibold text-ink">{{ activeGroup.label }}</span>
              <button
                type="button"
                class="text-[14px] font-medium text-accent hover:underline"
                @click="navigateTo(activeGroup.routeName)"
              >
                进入
              </button>
            </div>
            <ul class="space-y-1">
              <li v-for="entry in activeGroup.items" :key="entry.id">
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-3 rounded-[8px] px-2 py-2 text-left text-[14px] transition-colors hover:bg-surface"
                  @click="navigateTo(entry.routeName)"
                >
                  <span class="truncate font-normal text-ink">{{ entry.label }}</span>
                  <span class="stat-num shrink-0 font-normal text-ink-muted">
                    {{ entry.valueText }}
                  </span>
                </button>
              </li>
              <li v-if="!activeGroup.items.length" class="px-2 py-3 text-[14px] text-ink-muted">
                暂无项目
              </li>
            </ul>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
