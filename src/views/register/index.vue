<script setup lang="ts">
import { ElMessage } from 'element-plus'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon.vue'
import { useTheme, type ThemeMode } from '@/composables/useTheme'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const { mode: themeMode, setMode: setThemeMode } = useTheme()

const themeOptions: ReadonlyArray<{ value: ThemeMode; icon: AppIconName; label: string }> = [
  { value: 'light', icon: 'sun', label: '白天模式' },
  { value: 'dark', icon: 'moon', label: '黑夜模式' },
  { value: 'system', icon: 'laptop', label: '跟随系统' },
]

const form = reactive({
  username: '',
  password: '',
  inviteCode: '',
})
const loading = ref(false)
const errorMessage = ref('')

async function handleSubmit() {
  if (loading.value) return
  errorMessage.value = ''
  const username = form.username.trim()
  if (!username || !form.password || !form.inviteCode.trim()) {
    errorMessage.value = '请填写账号、密码和邀请码'
    return
  }
  if (form.password.length < 8) {
    errorMessage.value = '密码至少 8 位'
    return
  }

  loading.value = true
  try {
    await auth.register(username, form.password, form.inviteCode)
    ElMessage.success('注册成功，已自动登录')
    await router.replace('/')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '注册失败，请稍后再试'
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
        <h1 class="text-[22px] font-semibold tracking-[-0.01em] text-ink">注册</h1>
        <p class="mt-2 text-[14px] leading-6 text-ink-muted">
          每个账号的账本相互独立；邀请码由管理员发放。
        </p>

        <form class="mt-8 space-y-5" @submit.prevent="handleSubmit">
          <div class="space-y-2">
            <label for="register-username" class="block text-[14px] text-ink-muted">账号</label>
            <el-input
              id="register-username"
              v-model="form.username"
              size="large"
              autocomplete="username"
              placeholder="2-64 位字母、数字、中文或 . _ -"
              :disabled="loading"
            />
          </div>

          <div class="space-y-2">
            <label for="register-password" class="block text-[14px] text-ink-muted">密码</label>
            <el-input
              id="register-password"
              v-model="form.password"
              size="large"
              type="password"
              show-password
              autocomplete="new-password"
              placeholder="至少 8 位"
              :disabled="loading"
            />
          </div>

          <div class="space-y-2">
            <label for="register-invite" class="block text-[14px] text-ink-muted">邀请码</label>
            <el-input
              id="register-invite"
              v-model="form.inviteCode"
              size="large"
              autocomplete="off"
              placeholder="向管理员获取"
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
            注册
          </el-button>

          <div class="text-center text-[13px]">
            <router-link
              class="text-ink-muted transition-colors hover:text-ink"
              :to="{ name: 'login' }"
            >
              已有账号？去登录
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
