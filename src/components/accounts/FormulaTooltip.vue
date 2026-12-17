<script setup lang="ts">
import AppIcon from '@/components/common/AppIcon.vue'

withDefaults(
  defineProps<{
    placement?: 'top' | 'top-start' | 'bottom' | 'bottom-start'
  }>(),
  { placement: 'top' },
)
</script>

<template>
  <span class="inline-flex items-center gap-1">
    <slot />
    <el-tooltip
      :placement="placement"
      :trigger="['hover', 'click']"
      :show-after="120"
      :hide-after="120"
      enterable
    >
      <template #content>
        <div class="max-w-[280px] space-y-2 p-1 text-left text-[14px] leading-6 whitespace-normal">
          <slot name="content" />
        </div>
      </template>
      <button
        type="button"
        class="inline-flex shrink-0 items-center text-ink-muted transition-colors hover:text-ink"
        aria-label="查看公式"
        @click.stop
        @mousedown.stop
      >
        <AppIcon name="help-circle" />
      </button>
    </el-tooltip>
  </span>
</template>
