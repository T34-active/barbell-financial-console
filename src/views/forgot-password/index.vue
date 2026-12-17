<script setup lang="ts">
import AppIcon, { type AppIconName } from '@/components/common/AppIcon.vue'
import { useTheme, type ThemeMode } from '@/composables/useTheme'

const router = useRouter()
const { mode: themeMode, setMode: setThemeMode } = useTheme()

const themeOptions: ReadonlyArray<{ value: ThemeMode; icon: AppIconName; label: string }> = [
  { value: 'light', icon: 'sun', label: '白天模式' },
  { value: 'dark', icon: 'moon', label: '黑夜模式' },
  { value: 'system', icon: 'laptop', label: '跟随系统' },
]
</script>

<template>
  <div class="page-shell flex min-h-screen items-center justify-center px-6 py-12">
    <div class="w-full max-w-[420px]">
      <div class="mb-8 flex justify-end">
        <div
          class="flex items-center gap-1 rounded-[12px] border border-surface-line bg-surface-raised p-1"
          role="group"
          aria-label="外观"
        >
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors"
            :class="
              themeMode === option.value ? 'bg-ink text-surface' : 'text-ink-muted hover:text-ink'
            "
            :title="option.label"
            :aria-label="option.label"
            :aria-pressed="themeMode === option.value"
            @click="setThemeMode(option.value)"
          >
            <AppIcon :name="option.icon" />
          </button>
        </div>
      </div>

      <div class="mb-10 flex items-center gap-3">
        <span class="flex h-10 w-10 items-center justify-center rounded-[10px] bg-ink text-surface">
          <AppIcon name="chart-bar" />
        </span>
        <div>
          <p class="text-[18px] font-semibold tracking-[-0.01em] text-ink">Personal Barbell</p>
          <p class="mt-0.5 text-[13px] text-ink-muted">个人财务控制台</p>
        </div>
      </div>

      <div class="intent-zone p-6 sm:p-8">
        <h1 class="text-[22px] font-semibold tracking-[-0.01em] text-ink">找回密码</h1>
        <p class="mt-2 text-[14px] leading-6 text-ink-muted">
          当前版本通过管理员重置密码，不依赖邮箱或短信。
        </p>

        <ol class="mt-6 space-y-3 text-[14px] leading-6 text-ink-muted">
          <li class="flex gap-3">
            <span
              class="mt-1 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-ink text-[12px] text-surface"
            >
              1
            </span>
            <span>把账号名发给管理员，说明需要重置密码。</span>
          </li>
          <li class="flex gap-3">
            <span
              class="mt-1 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-ink text-[12px] text-surface"
            >
              2
            </span>
            <span>管理员重置后会把临时密码告诉你。</span>
          </li>
          <li class="flex gap-3">
            <span
              class="mt-1 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-ink text-[12px] text-surface"
            >
              3
            </span>
            <span>用临时密码登录，然后到「设置 → 修改密码」改成只有你知道的密码。</span>
          </li>
        </ol>

        <el-button class="mt-8 w-full!" size="large" @click="router.push({ name: 'login' })">
          返回登录
        </el-button>
      </div>
    </div>
  </div>
</template>
