export interface Point2D {
  x: number
  y: number
}

export interface RectBounds {
  left: number
  right: number
  top: number
  bottom: number
}

function crossSign(p1: Point2D, p2: Point2D, p3: Point2D): number {
  return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)
}

/**
 * 判断点 p 是否位于三角形 (a, b, c) 内部（含边界）
 */
export function isPointInTriangle(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const d1 = crossSign(p, a, b)
  const d2 = crossSign(p, b, c)
  const d3 = crossSign(p, c, a)
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNeg && hasPos)
}

/**
 * 桌面端多级菜单安全三角区判定：
 * 以当前起始鼠标坐标 apex 与子菜单 B 朝向父菜单一侧的上下边缘端点连成三角形。
 * 当下一个鼠标点 next 处于该三角形内时，保持子菜单 B 打开，暂缓切换到途经的其他菜单项。
 */
export function isMovingInsideSafeTriangle(
  next: Point2D,
  apex: Point2D,
  submenuRect: RectBounds,
  padding = 12,
): boolean {
  const submenuOnRight = submenuRect.left >= apex.x
  const edgeX = submenuOnRight ? submenuRect.left : submenuRect.right
  const topVertex: Point2D = { x: edgeX, y: submenuRect.top - padding }
  const bottomVertex: Point2D = { x: edgeX, y: submenuRect.bottom + padding }

  // 必须确实向子菜单方向水平移动
  if (submenuOnRight && next.x < apex.x) return false
  if (!submenuOnRight && next.x > apex.x) return false

  return isPointInTriangle(next, apex, topVertex, bottomVertex)
}
