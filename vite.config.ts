import { copyFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type ProxyOptions, type ViteDevServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { financeCloudPlugin } from './vite-plugin-finance-cloud.js'

const chromeUA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'

function apiProxy(
  prefix: string,
  target: string,
  referer: string,
  extraHeaders?: Record<string, string>,
): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    rewrite: (path) => path.replace(new RegExp(`^${prefix}`), ''),
    headers: {
      Referer: referer,
      'User-Agent': chromeUA,
      ...extraHeaders,
    },
  }
}

const apiProxies: Record<string, ProxyOptions> = {
  // 腾讯美股行情（主源；新浪对部分服务器出口 IP 直接 403，留作兜底）
  '/api/tencent': apiProxy('/api/tencent', 'https://qt.gtimg.cn', 'https://gu.qq.com/'),
  // 新浪美股行情（国内可访问；雪球有 WAF，服务端代理不稳定）
  '/api/sina-hq': apiProxy('/api/sina-hq', 'https://hq.sinajs.cn', 'https://finance.sina.com.cn'),
  '/api/danjuan': apiProxy('/api/danjuan', 'https://danjuanfunds.com', 'https://danjuanfunds.com/'),
  // CNN 美股恐贪指数
  '/api/cnn-fg': apiProxy(
    '/api/cnn-fg',
    'https://production.dataviz.cnn.io',
    'https://www.cnn.com/',
    { Origin: 'https://www.cnn.com' },
  ),
  // 东方财富美股 F10 / 分红（股息率 TTM；浏览器直连可能 CORS）
  '/api/eastmoney': apiProxy(
    '/api/eastmoney',
    'https://datacenter.eastmoney.com',
    'https://emweb.eastmoney.com/',
  ),
  // 天天基金 / 东财公募净值（历史净值 LSJZ）
  '/api/fund-eastmoney': apiProxy(
    '/api/fund-eastmoney',
    'https://api.fund.eastmoney.com',
    'https://fundf10.eastmoney.com/',
  ),
  // 天天基金代码检索：添加基金时核对代码并带回官方简称
  '/api/fund-suggest': apiProxy(
    '/api/fund-suggest',
    'https://fundsuggest.eastmoney.com',
    'https://fund.eastmoney.com/',
  ),
  // 东财美股代码检索：添加持仓时核对代码并带回中文简称
  '/api/em-suggest': apiProxy(
    '/api/em-suggest',
    'https://searchapi.eastmoney.com',
    'https://www.eastmoney.com/',
  ),
  // 东财 push2 行情：美股现价第三兜底（ulist.np 批量，无盘前/盘后价）
  '/api/em-quote': apiProxy(
    '/api/em-quote',
    'https://push2.eastmoney.com',
    'https://quote.eastmoney.com/',
  ),
}

const elementPlusResolver = ElementPlusResolver({ importStyle: 'css' })

/** 默认仓库地址；.env 里的 VITE_GITHUB_REPO_URL 可覆盖（公开仓构建时指向公开仓） */
const DEFAULT_GITHUB_REPO_URL = 'https://github.com/T34-active/barbell-financial-console'

/** 公开演示站路径，对应 https://<owner>.github.io/barbell-financial-console/ */
const githubPagesBase = '/barbell-financial-console/'

function githubPagesSpaFallback(enabled: boolean) {
  return {
    name: 'github-pages-spa-fallback',
    apply: 'build' as const,
    closeBundle() {
      if (!enabled) return
      const dist = fileURLToPath(new URL('./dist', import.meta.url))
      copyFileSync(join(dist, 'index.html'), join(dist, '404.html'))
    },
  }
}

/**
 * public/pbfc-finance 只是开发期的本地账本；如果被原样拷进 dist，
 * 上传服务器就等于把账户、工资、贷款流水公开成静态文件。
 * 生产环境的数据只走 DATA_DIR（见 server/index.mjs），构建产物一律剔除。
 */
function stripPrivateLedger() {
  return {
    name: 'strip-private-ledger',
    apply: 'build' as const,
    closeBundle() {
      const dist = fileURLToPath(new URL('./dist', import.meta.url))
      rmSync(join(dist, 'pbfc-finance'), { recursive: true, force: true })
      rmSync(join(dist, 'pbfc-finance.json'), { force: true })
    },
  }
}

/**
 * 开发期把浏览器自带的 Origin 去掉再交给 Vite 代理。
 * 浏览器对 POST 也会带 Origin（http://localhost:8888、局域网 IP 等），后端按
 * app.cors-allowed-origins 校验来源，不在白名单时 Spring 会直接回
 * 403 "Invalid CORS request"；开发代理充当同源服务端，删掉 Origin 即可走后端的
 * 非 CORS 分支（JWT 走 Authorization 头，不依赖 cookie）。
 * 必须用中间件而不是 http-proxy 的 proxyReq 钩子：带 Expect: 100-continue 的
 * 请求 Vite 不会触发 proxyReq 事件，那时删 Origin 就失效了。
 */
function devStripOriginHeader() {
  return {
    name: 'dev-strip-origin-header',
    apply: 'serve' as const,
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.startsWith('/api/')) delete req.headers.origin
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // 配置按模式读仓库根目录的环境文件：npm run dev → .env.development，
  // npm run build → .env.production（Vite 会依次叠加 .env、.env.local、.env.[mode].local）。
  // 第三个参数传 '' 表示不限制 VITE_ 前缀，GITHUB_PAGES 这类构建开关也能写进环境文件。
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')
  const apiTarget = env.VITE_API_TARGET?.trim().replace(/\/+$/, '') || ''
  const githubPages = env.GITHUB_PAGES === 'true'
  const githubRepoUrl = env.VITE_GITHUB_REPO_URL?.trim() || DEFAULT_GITHUB_REPO_URL

  /**
   * 转发 /api 到 Java 后端。
   * 代理本身只在 changeOrigin 上动手，Origin 的清理交给 devStripOriginHeader。
   */
  const backendProxy = (target: string): ProxyOptions => ({
    target,
    changeOrigin: true,
  })

  /** 只有配了后端地址才代理 /api；否则退回内置 financeCloud 插件直接读写本地账本 */
  const backendProxies: Record<string, ProxyOptions> = apiTarget
    ? {
        '/api/auth': backendProxy(apiTarget),
        '/api/finance-cloud': backendProxy(apiTarget),
        '/api/finance': backendProxy(apiTarget),
        '/api/health': backendProxy(apiTarget),
      }
    : {}

  const devProxies: Record<string, ProxyOptions> = {
    ...apiProxies,
    ...backendProxies,
  }

  return {
    base: githubPages ? githubPagesBase : '/',
    define: {
      'import.meta.env.VITE_GITHUB_REPO_URL': JSON.stringify(githubRepoUrl),
    },
    plugins: [
      vue(),
      UnoCSS(),
      apiTarget ? null : financeCloudPlugin(),
      apiTarget ? devStripOriginHeader() : null,
      githubPagesSpaFallback(githubPages),
      stripPrivateLedger(),
      AutoImport({
        imports: ['vue', 'vue-router', 'pinia', '@vueuse/core'],
        resolvers: [elementPlusResolver],
        dts: 'src/auto-imports.d.ts',
        eslintrc: {
          enabled: true,
          filepath: './.eslintrc-auto-import.json',
          globalsPropValue: true,
        },
      }),
      Components({
        resolvers: [elementPlusResolver],
        dts: 'src/components.d.ts',
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    optimizeDeps: {
      include: [
        'element-plus/es',
        'element-plus/es/components/base/style/css',
        'element-plus/es/components/autocomplete/style/css',
        'element-plus/es/components/button/style/css',
        'element-plus/es/components/config-provider/style/css',
        'element-plus/es/components/date-picker/style/css',
        'element-plus/es/components/dialog/style/css',
        'element-plus/es/components/input/style/css',
        'element-plus/es/components/input-number/style/css',
        'element-plus/es/components/message/style/css',
        'element-plus/es/components/message-box/style/css',
        'element-plus/es/components/option/style/css',
        'element-plus/es/components/pagination/style/css',
        'element-plus/es/components/radio/style/css',
        'element-plus/es/components/radio-button/style/css',
        'element-plus/es/components/radio-group/style/css',
        'element-plus/es/components/select/style/css',
        'element-plus/es/components/switch/style/css',
        'element-plus/es/components/table/style/css',
        'element-plus/es/components/table-column/style/css',
        'element-plus/es/components/tooltip/style/css',
      ],
    },
    server: {
      host: true,
      port: 8888,
      warmup: {
        clientFiles: ['./src/views/**/*.vue', './src/components/**/*.vue'],
      },
      proxy: devProxies,
    },
    preview: {
      proxy: devProxies,
    },
  }
})
