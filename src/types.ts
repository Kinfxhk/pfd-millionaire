export type LangCode = 'zh-HK' | 'zh-CN' | 'en';
export type ChineseScript = 'hant' | 'hans';
export type ChoiceKey = 'A' | 'B' | 'C' | 'D';

export type CategoryCode =
  | 'C01' // PropFirm 規則與風控
  | 'C02' // 技術指標底層與陷阱
  | 'C03' // 交易工具與程式回測
  | 'C04' // 交易策略與市場派別
  | 'C05' // 交易大賽與傳奇爆倉史
  | 'C06' // PropFirm 行業大瓜
  | 'C07' // 撮合微結構與法規
  | 'C08' // 期貨外匯永續合約規格
  | 'C09' // 交易數學與統計偏差
  | 'C10'; // 宏觀黑天鵝與交易心理

export interface LocalizedQuestionContent {
  question: string;
  options: Record<ChoiceKey, string>;
  riskManagerHint: string;
  xrayTip: string;
  breachReason: string;
  explanation: string;
}

export interface QuestionItem {
  id: string;
  tier: number; // 1..15
  category: CategoryCode;
  correct: ChoiceKey;
  fiftyFiftyKeep: [ChoiceKey, ChoiceKey]; // [correct, strongestTrap]
  retailPoll: Record<ChoiceKey, number>; // sums to 100
  keywords?: string[]; // highlighted when Session Freeze / X-Ray triggers
  firmRef?: string; // optional PropFirm slug for propfirmsdrama.com CTA
  isParametric?: boolean;
  i18n: {
    'zh-HK': LocalizedQuestionContent;
    'zh-CN': LocalizedQuestionContent;
    en: LocalizedQuestionContent;
  };
}

export type LifelineId =
  | 'fifty_fifty'
  | 'freeze_time'
  | 'retail_poll'
  | 'double_dip'
  | 'switch_q'
  | 'risk_manager'
  | 'xray_clause';

export type RiskMode = 'eod_safe' | 'intraday_gambler';

export type CameraPreset =
  | 'CRANE_ORBIT'
  | 'TWO_SHOT'
  | 'HOST_CU'
  | 'CONTESTANT_CU'
  | 'OTS_DESK'
  | 'FINAL_DOLLY'
  | 'CROWD_SWEEP';

export interface LadderStep {
  tier: number;
  prizeUsd: number;
  timeLimitSec: number;
  milestone?: 'SAFE_1' | 'SAFE_2' | 'LEGEND';
  label: Record<LangCode, string>;
}

export const LADDER: LadderStep[] = [
  { tier: 1, prizeUsd: 1000, timeLimitSec: 30, label: { 'zh-HK': '模擬起手', 'zh-CN': '模拟起手', en: 'Sim Trial' } },
  { tier: 2, prizeUsd: 5000, timeLimitSec: 30, label: { 'zh-HK': '微型入門', 'zh-CN': '微型入门', en: 'Micro Starter' } },
  { tier: 3, prizeUsd: 10000, timeLimitSec: 30, label: { 'zh-HK': '一階中段', 'zh-CN': '一阶中段', en: 'Phase 1 Mid' } },
  { tier: 4, prizeUsd: 25000, timeLimitSec: 35, label: { 'zh-HK': '二階驗證', 'zh-CN': '二阶验证', en: 'Phase 2 Verify' } },
  { tier: 5, prizeUsd: 50000, timeLimitSec: 35, milestone: 'SAFE_1', label: { 'zh-HK': '通過考核', 'zh-CN': '通过考核', en: 'Eval Passed' } },
  { tier: 6, prizeUsd: 75000, timeLimitSec: 40, label: { 'zh-HK': '一致性審核', 'zh-CN': '一致性审核', en: 'Consistency Audit' } },
  { tier: 7, prizeUsd: 100000, timeLimitSec: 40, label: { 'zh-HK': '資金擴容', 'zh-CN': '资金扩容', en: 'Funded Scaling' } },
  { tier: 8, prizeUsd: 150000, timeLimitSec: 40, label: { 'zh-HK': '績效帳戶', 'zh-CN': '绩效账户', en: 'Performance Acct' } },
  { tier: 9, prizeUsd: 200000, timeLimitSec: 45, label: { 'zh-HK': '轉實盤覆核', 'zh-CN': '转实盘复核', en: 'Live Review' } },
  { tier: 10, prizeUsd: 300000, timeLimitSec: 45, milestone: 'SAFE_2', label: { 'zh-HK': '首筆出金', 'zh-CN': '首笔出金', en: 'Verified Payout' } },
  { tier: 11, prizeUsd: 400000, timeLimitSec: 50, label: { 'zh-HK': '風控委員會', 'zh-CN': '风控委员会', en: 'Risk Committee' } },
  { tier: 12, prizeUsd: 500000, timeLimitSec: 55, label: { 'zh-HK': '多帳滿配', 'zh-CN': '多账满配', en: 'Max Allocation' } },
  { tier: 13, prizeUsd: 650000, timeLimitSec: 55, label: { 'zh-HK': '量化風控台', 'zh-CN': '量化风控台', en: 'Quant Desk' } },
  { tier: 14, prizeUsd: 800000, timeLimitSec: 60, label: { 'zh-HK': '頂級流動性', 'zh-CN': '顶级流动性', en: 'Prime Liquidity' } },
  { tier: 15, prizeUsd: 1000000, timeLimitSec: 60, milestone: 'LEGEND', label: { 'zh-HK': '百萬實盤傳奇', 'zh-CN': '百万实盘传奇', en: 'Live $1M Legend' } },
];
