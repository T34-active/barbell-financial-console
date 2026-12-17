<script setup lang="ts">
import { ElMessage } from 'element-plus'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon.vue'
import { useTheme, type ThemeMode } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { mode: themeMode, setMode: setThemeMode } = useTheme()

/** 登录页没有外层壳，外观切换只能放在这里；与「设置 → 外观」保持同一套取值 */
const themeOptions: ReadonlyArray<{ value: ThemeMode; icon: AppIconName; label: string }> = [
  { value: 'light', icon: 'sun', label: '白天模式' },
  { value: 'dark', icon: 'moon', label: '黑夜模式' },
  { value: 'system', icon: 'laptop', label: '跟随系统' },
]

const form = reactive({
  username: '',
  password: '',
})
const loading = ref(false)
const errorMessage = ref('')

function safeRedirect(): string {
  const target = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
  if (!target.startsWith('/') || target.startsWith('//')) return '/'
  return target
}

async function handleSubmit() {
  if (loading.value) return
  errorMessage.value = ''
  if (!form.username.trim() || !form.password) {
    errorMessage.value = '请输入账号和密码'
    return
  }

  loading.value = true
  try {
    await auth.login(form.username, form.password)
    ElMessage.success('登录成功')
    await router.replace(safeRedirect())
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登录失败，请稍后再试'
  } finally {
    loading.value = false
  }
}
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
        <h1 class="text-[22px] font-semibold tracking-[-0.01em] text-ink">登录</h1>
        <p class="mt-2 text-[14px] leading-6 text-ink-muted">
          账号由管理员开通或凭邀请码注册；登录后才能同步云端账本。
        </p>

        <form class="mt-8 space-y-5" @submit.prevent="handleSubmit">
          <div class="space-y-2">
            <label for="login-username" class="block text-[14px] text-ink-muted">账号</label>
            <el-input
              id="login-username"
              v-model="form.username"
              size="large"
              autocomplete="username"
              placeholder="请输入账号"
              :disabled="loading"
            />
          </div>

          <div class="space-y-2">
            <label for="login-password" class="block text-[14px] text-ink-muted">密码</label>
            <el-input
              id="login-password"
              v-model="form.password"
              size="large"
              type="password"
              show-password
              autocomplete="current-password"
              placeholder="请输入密码"
              :disabled="loading"
            />
          </div>

          <p
            v-if="errorMessage"
            class="alert-note rounded-[8px] border px-3 py-2 text-[13px] leading-5"
            role="alert"
          >
            {{ errorMessage }}
          </p>

          <el-button
            type="primary"
            size="large"
            native-type="submit"
            class="w-full!"
            :loading="loading"
          >
            登录
          </el-button>

          <div class="flex items-center justify-between text-[13px]">
            <router-link
              class="text-ink-muted transition-colors hover:text-ink"
              :to="{ name: 'forgot-password' }"
            >
              忘记密码？
            </router-link>
            <router-link
              class="text-ink-muted transition-colors hover:text-ink"
              :to="{ name: 'register' }"
            >
              使用邀请码注册
            </router-link>
          </div>
        </form>
      </div>

      <p class="mt-6 text-center text-[12px] leading-5 text-ink-muted">
        数据默认只存在你自己的服务器与本机浏览器中。
      </p>
    </div>
  </div>
</template>
