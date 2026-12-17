import type { Ref } from 'vue'

/**
 * 滚动靠近检测：元素进入视口中间活跃带时标记为活跃，
 * 与 :hover / :focus-within 共同驱动「按意图显示控件」。
 */
export function useScrollProximity(target: Ref<HTMLElement | null>) {
  const isNear = ref(false)
  let observer: IntersectionObserver | null = null

  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined' || !target.value) return
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        isNear.value = entry.isIntersecting
      },
      {
        rootMargin: '-28% 0px -36% 0px',
        threshold: 0.05,
      },
    )
    observer.observe(target.value)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })

  return { isNear }
}
