<script setup lang="ts">
import AppIcon, { type AppIconName } from '@/components/common/AppIcon.vue'
import DesktopAccountMenu from '@/components/nav/DesktopAccountMenu.vue'
import GlobalFxBar from '@/components/fx/GlobalFxBar.vue'
import { useTheme } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'
import { ElMessage, ElMessageBox } from 'element-plus'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { isDark, mode, setMode, toggleDark } = useTheme()

const githubRepoUrl = import.meta.env.VITE_GITHUB_REPO_URL

const mobileNavItems: ReadonlyArray<{
  name: string
  label: string
  icon: AppIconName
  to: string
}> = [
  { name: 'dashboard', label: '总览', icon: 'home', to: '/' },
  { name: 'accounts', label: '账户', icon: 'wallet', to: '/accounts' },
  { name: 'salary', label: '工资', icon: 'banknote', to: '/salary' },
  { name: 'settings', label: '设置', icon: 'settings', to: '/settings' },
]

function cycleTheme() {
  if (mode.value === 'light') setMode('dark')
  else if (mode.value === 'dark') setMode('system')
  else setMode('light')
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

const themeTitle = computed(() => {
  if (mode.value === 'system') return `跟随系统（当前${isDark.value ? '暗' : '亮'}）`
  return mode.value === 'dark' ? '黑夜模式' : '白天模式'
})

const themeIcon = computed<AppIconName>(() =>
  mode.value === 'system' ? 'laptop' : isDark.value ? 'moon' : 'sun',
)
</script>

<template>
  <div class="page-shell">
    <header class="intent-zone sticky top-0 z-40 bg-surface/92 backdrop-blur-md">
      <div
        class="mx-auto flex max-w-[1160px] items-center justify-between gap-4 px-6 py-4 lg:px-12"
      >
        <RouterLink to="/" class="flex shrink-0 items-center gap-2 whitespace-nowrap text-ink">
          <AppIcon name="chart-bar" />
          <span class="text-[18px] font-semibold tracking-[-0.01em]">Personal Barbell</span>
        </RouterLink>

        <nav class="hidden items-center gap-2 md:flex lg:gap-6">
          <RouterLink
            to="/"
            class="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors"
            :class="
              route.matched.some((record) => record.name === 'dashboard')
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            "
          >
            <AppIcon name="home" />
            <span>总览</span>
          </RouterLink>

          <DesktopAccountMenu />

          <RouterLink
            to="/salary"
            class="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors"
            :class="
              route.matched.some((record) => record.name === 'salary')
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            "
          >
            <AppIcon name="banknote" />
            <span>工资</span>
          </RouterLink>

          <RouterLink
            to="/settings"
            class="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors"
            :class="
              route.matched.some((record) => record.name === 'settings')
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            "
          >
            <AppIcon name="settings" />
            <span>设置</span>
          </RouterLink>
        </nav>

        <div class="intent-actions flex shrink-0 items-center gap-2">
          <a
            v-if="githubRepoUrl"
            :href="githubRepoUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink"
            title="GitHub"
            aria-label="GitHub"
          >
            <AppIcon name="code" />
          </a>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink"
            :title="themeTitle"
            :aria-label="themeTitle"
            @click="cycleTheme"
            @contextmenu.prevent="toggleDark"
          >
            <AppIcon :name="themeIcon" />
          </button>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink"
            :title="`退出登录（${auth.username ?? ''}）`"
            aria-label="退出登录"
            @click="handleLogout"
          >
            <AppIcon name="logout" />
          </button>
        </div>
      </div>

      <GlobalFxBar />
    </header>

    <main class="mx-auto w-full max-w-[1160px] px-6 py-12 md:px-12 md:py-16">
      <slot />
    </main>

    <nav
      class="fixed inset-x-0 bottom-0 z-40 border-t border-surface-line bg-surface/95 backdrop-blur-md md:hidden"
      style="padding-bottom: env(safe-area-inset-bottom)"
    >
      <div class="mx-auto grid max-w-lg grid-cols-4 gap-2 px-4 py-2">
        <RouterLink
          v-for="item in mobileNavItems"
          :key="item.name"
          :to="item.to"
          class="flex flex-col items-center gap-1 rounded-[8px] px-2 py-2 text-[14px] transition-colors"
          :class="
            route.matched.some((record) => record.name === item.name)
              ? 'font-medium text-ink'
              : 'font-normal text-ink-muted'
          "
        >
          <AppIcon :name="item.icon" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>
    </nav>

    <div class="h-24 md:hidden" />
  </div>
</template>
