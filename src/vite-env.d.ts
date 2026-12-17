/// <reference types="vite/client" />

/** 变量来源见仓库根目录的 .env.development（dev）与 .env.production（build） */
interface ImportMetaEnv {
  /** 顶栏 GitHub 图标链接；vite.config.ts 从环境文件读取，空值回落到默认仓库 */
  readonly VITE_GITHUB_REPO_URL: string
  /** 本地联调 Java 的后端地址；只在 vite.config.ts 里使用，前端代码不应直接读 */
  readonly VITE_API_TARGET?: string
}

declare module 'virtual:uno.css'
