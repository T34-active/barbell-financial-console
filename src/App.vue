<script setup lang="ts">
import { ElMessage } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import AppLayout from '@/layouts/AppLayout.vue'
import { useFinanceCloudAutoSync } from '@/composables/useFinanceCloudAutoSync'
import { useFinanceStore } from '@/stores/finance'
import { useAuthStore } from '@/stores/auth'
import { withCloudAutoSyncMuted } from '@/utils/finance-cloud'

const store = useFinanceStore()
const cloudAuto = useFinanceCloudAutoSync()
const auth = useAuthStore()
const route = useRoute()

const isPublicRoute = computed(() => route.meta.public === true)
const booted = ref(false)

async function bootAfterAuth() {
  if (booted.value || !auth.isAuthenticated) return
  booted.value = true
  try {
    const sync = await withCloudAutoSyncMuted(async () => {
      const result = await store.syncGithubCloudOnBoot()
      // 云端为空时用本机账本初始化，避免用户以为已同步、实际服务端还是空的
      if (!result.cloud && auth.isAuthenticated) {
        await store.pushToGithubCloud('boot').catch(() => undefined)
      }
      return result
    })
    if (sync.applied) {
      ElMessage.success('已从云端同步最新财务数据')
    }
    cloudAuto.resume()
    await store.ensureDailyFxRates()
    await store.ensureDailyFundNav()
  } catch {
    cloudAuto.resume()
  }
}

onMounted(() => {
  if (auth.isAuthenticated) void bootAfterAuth()
})

watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (authenticated) {
      void bootAfterAuth()
      return
    }
    booted.value = false
    cloudAuto.pause()
  },
)

watch(
  () => route.meta.public,
  (isPublic) => {
    if (isPublic) cloudAuto.pause()
  },
)
</script>

<template>
  <el-config-provider :locale="zhCn">
    <RouterView v-if="isPublicRoute" v-slot="{ Component }">
      <Transition name="fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>

    <AppLayout v-else>
      <RouterView v-slot="{ Component }">
        <Transition name="fade" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </AppLayout>
  </el-config-provider>
</template>
