import { defineConfig, presetAttributify, presetUno } from 'unocss'

export default defineConfig({
  presets: [presetUno(), presetAttributify()],
  theme: {
    colors: {
      ink: {
        DEFAULT: 'var(--ink)',
        soft: 'var(--ink-soft)',
        muted: 'var(--ink-muted)',
      },
      surface: {
        DEFAULT: 'var(--surface)',
        raised: 'var(--surface-raised)',
        line: 'var(--surface-line)',
        tint: 'var(--surface-tint)',
      },
      safe: {
        DEFAULT: 'var(--safe)',
        soft: 'var(--safe-soft)',
      },
      risk: {
        DEFAULT: 'var(--risk)',
        soft: 'var(--risk-soft)',
      },
      alert: {
        DEFAULT: 'var(--alert)',
        soft: 'var(--alert-soft)',
      },
      accent: {
        DEFAULT: 'var(--accent)',
        soft: 'var(--accent-soft)',
      },
      up: {
        DEFAULT: 'var(--up)',
        soft: 'var(--up-soft)',
      },
      down: {
        DEFAULT: 'var(--down)',
        soft: 'var(--down-soft)',
      },
    },
    fontFamily: {
      display:
        '"Geist Variable", "Geist", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
      sans: '"Geist Variable", "Geist", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
      mono: '"Geist Mono Variable", "Geist Mono", "Geist Variable", ui-monospace, SFMono-Regular, monospace',
    },
  },
  safelist: ['text-up', 'text-down', 'bg-up-soft', 'bg-down-soft'],
  shortcuts: {
    'page-shell': 'min-h-screen bg-surface text-ink font-sans',
    panel: 'bg-surface-raised rounded-[20px]',
    'stat-num': 'font-mono tabular-nums tracking-tight',
    'section-title': 'text-[18px] font-semibold leading-7 tracking-[-0.01em] text-ink',
    'stat-label': 'text-[14px] font-normal text-ink-muted',
    hint: 'text-[14px] font-normal text-ink-muted',
  },
})
