import type { FinanceState } from '@/types/finance'
import { defaultIncertoContract } from '@/utils/incerto-contract'

/**
 * 初始本地状态 / Schema 种子数据。
 *
 * 这里的数字全部是演示值，用来让首次打开时界面不空；真实账本从后端加载，
 * 不会被这份种子覆盖。
 */
export const seedFinanceState: FinanceState = {
  settings: {
    base_currency: 'HKD',
    hsbc_safety_line: 10000,
    fx_to_hkd: {
      HKD: 1,
      CNY: 1.08,
      USD: 7.8,
      /** USDT ≈ USD */
      USDT: 7.8,
      SGD: 6.1843,
    },
    fx_live: null,
    asset_classification: {
      safe_assets: ['hsbc', 'zabank', 'boc', 'starryblu', 'yulibao', 'cash_rmb'],
      offensive_assets: ['qqq', 'ko', 'schd'],
      neutral_assets: ['gold_etf', 'housing_fund'],
      crypto_assets: ['htx_earn_usdt', 'okx_earn_usdt'],
    },
    rules: {
      safety_cap: 20000,
      carryover_rule: 'split_50_50',
      pe_guard_enabled: true,
      nasdaq_pe_threshold: 30,
      nasdaq_pe_current: 28,
      /** 纳指估值平均中枢（历史中位附近参考） */
      avg_pivot: 25,
      /** CNN Fear & Greed：50 中性 */
      fear_greed_index: 50,
      fear_greed_rating: 'neutral',
      payday_day: 10,
      payday_postpone_weekend: true,
      htx_high_yield_threshold: 200,
      htx_high_yield_rate: 0.1,
      htx_low_yield_rate: 0.015,
      htx_target_balance: 199,
      htx_overflow_min_transfer: 2,
      okx_yield_rate: 0.0224,
    },
    incerto_contract: defaultIncertoContract(),
  },
  accounts: {
    rmb_pool: [
      {
        id: 'yulibao',
        name: '余利宝',
        type: 'cash',
        amount: 20000,
        currency: 'CNY',
        /** 业绩比较基准参考（净值型，可手改；非承诺收益） */
        yield_rate: 0.015,
        note: '示例：货币基金 / 现金管理',
      },
      {
        id: 'cash_rmb',
        name: '手头现金',
        type: 'cash',
        amount: 5000,
        currency: 'CNY',
      },
      {
        id: 'housing_fund',
        name: '住房公积金',
        type: 'bank',
        amount: 30000,
        currency: 'CNY',
        yield_rate: 0.015,
        note: '示例：个人账户余额 · 归中性端，不可删除',
      },
      {
        id: 'gold_etf',
        name: '黄金 ETF 联接',
        type: 'gold',
        amount: 2699.02,
        currency: 'CNY',
        fund_code: '002611',
        shares: 899.6717,
        cost_amount: 2600,
        nav: 3.0,
        nav_updated_at: '2026-03-15',
        profit_rate: 0.0381,
        note: '示例：基金定投 · 经支付宝持有',
        fund_lots: [
          {
            id: 'lot_20260115',
            confirm_date: '2026-01-15',
            amount: 1000,
            confirm_nav: 2.8,
            shares: 357.1429,
            note: '示例定投',
          },
          {
            id: 'lot_20260215',
            confirm_date: '2026-02-15',
            amount: 800,
            confirm_nav: 2.9,
            shares: 275.8621,
          },
          {
            id: 'lot_20260315',
            confirm_date: '2026-03-15',
            amount: 800,
            confirm_nav: 3.0,
            shares: 266.6667,
          },
        ],
      },
    ],
    hkd_pool: [
      {
        id: 'hsbc',
        name: '汇丰银行',
        type: 'bank',
        amount: 50000,
        currency: 'HKD',
        is_safety_line: true,
      },
      {
        id: 'zabank',
        name: '众安银行',
        type: 'bank',
        amount: 20000,
        currency: 'HKD',
        /** 活期/储蓄参考年化，可手改 */
        yield_rate: 0.003,
      },
      {
        id: 'boc',
        name: '中银香港',
        type: 'bank',
        amount: 5000,
        currency: 'HKD',
        note: '示例：中国银行（香港）',
      },
      {
        id: 'starryblu',
        name: 'starryblu',
        type: 'bank',
        amount: 800,
        currency: 'SGD',
        yield_rate: 0.0036,
      },
    ],
    us_stock_pool: [
      {
        id: 'ko',
        symbol: 'KO',
        name: '可口可乐',
        shares: 20,
        cost_price: 60.0,
        market_price: 62.0,
        currency: 'USD',
        est_div_yield: 0.031,
      },
      {
        id: 'qqq',
        symbol: 'QQQ',
        name: '纳斯达克100 ETF',
        shares: 5,
        cost_price: 500.0,
        market_price: 620.0,
        currency: 'USD',
        est_div_yield: 0.006,
      },
      {
        id: 'schd',
        symbol: 'SCHD',
        name: '嘉信高股息 ETF',
        shares: 10,
        cost_price: 28.0,
        market_price: 30.0,
        currency: 'USD',
        est_div_yield: 0.034,
      },
    ],
    us_broker_cash: {
      hkd: 20000,
      usd: 1000,
    },
    crypto_pool: [
      {
        id: 'htx_earn_usdt',
        name: 'HTX 赚币 USDT',
        type: 'crypto_earn',
        amount: 500,
        currency: 'USDT',
        yield_rate: 0.1,
        note: '示例：活期赚币 · 加密赌注池',
      },
      {
        id: 'okx_earn_usdt',
        name: 'OKX 活期 USDT',
        type: 'crypto_earn',
        amount: 100,
        currency: 'USDT',
        yield_rate: 0.0224,
        note: '示例：活期 · 年化 2.24%',
      },
    ],
  },
  salary: {
    settings: {
      currency: 'CNY',
      ratios: {
        parents: 0.3,
        safety_pad: 0.25,
        us_seed: 0.35,
        fun_fund: 0.1,
        travel_fund: 0,
      },
      ratio_items: [
        { id: 'ratio_parents', key: 'parents', label: '给爸妈', ratio: 0.3 },
        { id: 'ratio_safety_pad', key: 'safety_pad', label: '安全垫（硬存）', ratio: 0.25 },
        { id: 'ratio_us_seed', key: 'us_seed', label: '美股种子（攒着）', ratio: 0.35 },
        { id: 'ratio_fun_fund', key: 'fun_fund', label: '快乐基金', ratio: 0.1 },
        { id: 'ratio_travel_fund', key: 'travel_fund', label: '旅游基金', ratio: 0 },
      ],
      safety_pad_target: 20000,
      us_seed_remit_months: 3,
      fun_fund_charges: [
        {
          id: 'cursor_pro',
          label: 'Cursor Pro',
          amount: 60,
          currency: 'USD',
          billing_day: 28,
          enabled: true,
        },
      ],
    },
    buckets: {
      emergency_reserve: 5000,
      us_seed_parking: 0,
      cash_observation: 0,
      fun_fund_accounts: [
        { id: 'bank', name: '交行', amount: 0 },
        { id: 'wechat', name: '微信', amount: 0 },
      ],
      fun_fund_pocket: 0,
      travel_fund_pocket: 0,
    },
    history: [],
    extra_income_history: [],
    remit_history: [],
    carryover_history: [],
    fun_fund_charge_history: [],
    safety_fund_entries: [],
    last_remit_at: null,
  },
  yuan_gou: {
    enabled: false,
    daily_cost_cny: 1,
    reward_usdt: 1,
    daily_cost_usdt: 1,
    history: [],
  },
  crypto_ops: {
    overflow_log: [],
  },
  loans: {
    items: [],
  },
}
