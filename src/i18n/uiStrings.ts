import type { CategoryCode, LangCode, LifelineId } from '../types';

export interface UIStrings {
  showTitle: string;
  subtitle: string;
  startBtn: string;
  pickLoadout: string;
  loadoutHint: string;
  walkAway: string;
  lockOrder: string;
  changeOrder: string;
  nextQuestion: string;
  playAgain: string;
  downloadCard: string;
  visitPfd: string;
  visitPfdSub: string;
  questionProgress: (tier: number, prize: string) => string;
  ladderTitle: string;
  autoCam: string;
  soundOn: string;
  soundOff: string;
  readQOn: string;
  readQOff: string;
  hostSpeaker: string;
  riskSpeaker: string;
  newsAlertTitle: string;
  newsAlertDesc: string;
  doubleDipActive: string;
  switchedReveal: (ans: string) => string;
  pollDisclaimer: string;
  riskModeTitle: string;
  riskModeDesc: string;
  eodTitle: string;
  eodDesc: string;
  gamblerTitle: string;
  gamblerDesc: string;
  correctStamp: string;
  breachStamp: string;
  payoutStamp: string;
  legendStamp: string;
  finalAllocation: string;
  tierReached: string;
  shakenOutCount: string;
  yourRank: string;
  breachClauseLabel: string;
  bankCounter: (total: number, unseen: number) => string;
  categories: Record<CategoryCode, string>;
  lifelines: Record<LifelineId, { name: string; short: string; desc: string }>;
  ranks: { minTier: number; title: string }[];
}

export const UI_STRINGS: Record<LangCode, UIStrings> = {
  'zh-HK': {
    showTitle: '誰是通關百萬富翁？',
    subtitle: '3D 演播廳實境 × PropFirm 魔鬼條款 × 指標・工具・策略・交易大賽・金融黑天鵝。1,000+ 條三語題庫隨機防撞題，答錯一題即刻硬回撤爆倉！',
    startBtn: '坐上審判席開始考核',
    pickLoadout: '揀選 4 張風控錦囊卡（本局攜帶）',
    loadoutHint: '過咗 Q5 ($50K) 後仲可以揀「Intraday 賭徒模式」再換多 2 張！',
    walkAway: '提前出金',
    lockOrder: '確認鎖單 (Final Answer)',
    changeOrder: '反悔改單',
    nextQuestion: '晉級下一關 →',
    playAgain: '付 Reset Fee 再戰一局',
    downloadCard: '下載戰績／拒付證書 PNG',
    visitPfd: '去 propfirmsdrama.com 查最新規則優惠 →',
    visitPfdSub: '想避免實盤踩雷？查看全網已核實 PropFirm 規則對比同專屬折扣碼。',
    questionProgress: (t, p) => `第 ${t} / 15 關 · 目標資金 ${p}`,
    ladderTitle: '出資資金階梯',
    autoCam: 'AUTO 導播',
    soundOn: '🔊 語音/音效',
    soundOff: '🔇 靜音',
    readQOn: '🗣 唸題開',
    readQOff: '🗣 唸題關',
    hostSpeaker: '🎙 演播廳主持人',
    riskSpeaker: '🛡 資深風控官',
    newsAlertTitle: '🚨 紅字高波新聞突襲 (US CPI / NFP)',
    newsAlertDesc: '點差瞬間拉闊！選項將出現 1.8 秒滑點模糊並重排位置，穩住心態！',
    doubleDipActive: '⚔ 對沖鎖單進行中（禁止提前出金，兩次作答機會）',
    switchedReveal: (ans) => `已換新題！順帶揭曉頭先跳過嗰題正解係：${ans}`,
    pollDisclaimer: '⚠ 1,000 名線上散戶共識（高關卡隨時出現「散戶反指標」，切勿盲跟！）',
    riskModeTitle: 'Q5 安全點通關！簽署下階段風控合約',
    riskModeDesc: '你已經鎖定 $50,000 安全點。進入出金審核深水區前，揀你嘅風險架構：',
    eodTitle: 'EOD 穩健模式（保留 $300K 安全點）',
    eodDesc: '穩紮穩打：保留第 10 關 $300,000 安全點，答錯最多退返安全點。',
    gamblerTitle: 'Intraday 賭徒模式（放棄 $300K 安全點 → +2 張神卡）',
    gamblerDesc: '極限高風險：取消 Q10 安全點（錯一題直插 $50K），立即解鎖額外 2 張未帶錦囊卡＋傳奇勳章！',
    correctStamp: 'VERIFIED PASS · 精準止盈',
    breachStamp: 'ACCOUNT BREACHED · 硬回撤爆倉',
    payoutStamp: 'PAYOUT APPROVED · 安全出金',
    legendStamp: '$1,000,000 LIVE DESK LEGEND',
    finalAllocation: '最終帶走資金',
    tierReached: '通過關卡',
    shakenOutCount: '被主持嚇到改錯',
    yourRank: '風控段位評級',
    breachClauseLabel: '合規部違規清算理由',
    bankCounter: (tot, unseen) => `題庫 ${tot} 題 · 未見 ${unseen}`,
    categories: {
      C01: 'PropFirm 風控條款',
      C02: '技術指標陷阱',
      C03: '交易工具與回測',
      C04: '交易策略與派別',
      C05: '大賽與傳奇爆倉',
      C06: 'PropFirm 圈內大瓜',
      C07: '微結構與監管',
      C08: '期貨外匯永續規格',
      C09: '交易數學與量化',
      C10: '宏觀黑天鵝與心理',
    },
    lifelines: {
      fifty_fifty: { name: '點差砍半 50:50', short: '50:50', desc: '刪走 2 個錯選項，強制保留正解＋最強誘答' },
      freeze_time: { name: '延長盤時 +45s', short: '+45s', desc: '增加 45 秒思考時間並高亮題幹關鍵字' },
      retail_poll: { name: '散戶情緒投票', short: '散戶投票', desc: '查看千名散戶投票（小心 Q11+ 變反指標！）' },
      double_dip: { name: '對沖鎖單 x2', short: '雙重押注', desc: '擁有 2 次作答機會，但本題鎖死不可出金' },
      switch_q: { name: '換品種換題', short: '換題', desc: '換同難度新題，並殘忍揭曉舊題正解' },
      risk_manager: { name: '風控官低語', short: '問風控官', desc: '聽資深風控官用行內黑話點醒底層邏輯' },
      xray_clause: { name: '條款顯微鏡', short: '顯微鏡', desc: '透視題目魔鬼細則與核心數學公式' },
    },
    ranks: [
      { minTier: 15, title: '🏆 華爾街百萬實盤傳奇' },
      { minTier: 12, title: '💎 機構級量化風控總監' },
      { minTier: 10, title: '🛡 穩定出金全職操盤手' },
      { minTier: 7, title: '⚡ 資深 Funded 帳號倖存者' },
      { minTier: 5, title: '📈 通過一階考核新秀' },
      { minTier: 2, title: '🔥 差少少就出金嘅挑戰者' },
      { minTier: 0, title: '💀 連買十次 Reset 嘅韭菜' },
    ],
  },
  'zh-CN': {
    showTitle: '谁是通关百万富翁？',
    subtitle: '3D 演播厅实景 × PropFirm 魔鬼条款 × 指标・工具・策略・交易大赛・金融黑天鹅。1,000+ 道三语防撞题库，答错一步直接硬回撤爆仓！',
    startBtn: '坐上审判席开始考核',
    pickLoadout: '选择 4 张风控锦囊卡（本局携带）',
    loadoutHint: '通过 Q5 ($50K) 后还可选择「日内赌徒模式」额外换取 2 张神卡！',
    walkAway: '提前出金',
    lockOrder: '确认锁单 (Final Answer)',
    changeOrder: '反悔改单',
    nextQuestion: '晋级下一关 →',
    playAgain: '付 Reset Fee 再战一局',
    downloadCard: '下载战绩 / 拒付通知书 PNG',
    visitPfd: '前往 propfirmsdrama.com 查看最新规则优惠 →',
    visitPfdSub: '避免实盘踩坑？查看全网已核实 PropFirm 规则对比与专属折扣码。',
    questionProgress: (t, p) => `第 ${t} / 15 关 · 目标资金 ${p}`,
    ladderTitle: '出资资金阶梯',
    autoCam: 'AUTO 导播',
    soundOn: '🔊 语音/音效',
    soundOff: '🔇 静音',
    readQOn: '🗣 读题开',
    readQOff: '🗣 读题关',
    hostSpeaker: '🎙 演播厅主持人',
    riskSpeaker: '🛡 资深风控官',
    newsAlertTitle: '🚨 红字高波新闻突袭 (US CPI / NFP)',
    newsAlertDesc: '点差瞬间拉宽！选项将出现 1.8 秒滑点模糊并重排位置，稳住心态！',
    doubleDipActive: '⚔ 对冲锁单进行中（禁止提前出金，两次作答机会）',
    switchedReveal: (ans) => `已换新题！顺带揭晓刚才跳过那题的正解是：${ans}`,
    pollDisclaimer: '⚠ 1,000 名线上散户共识（高难度关卡可能出现「散户反指标」，切勿盲从！）',
    riskModeTitle: 'Q5 安全点通关！签署下阶段风控合约',
    riskModeDesc: '你已锁定 $50,000 安全点。进入出金审核深水区前，请选择你的风控方案：',
    eodTitle: 'EOD 稳健模式（保留 $300K 安全点）',
    eodDesc: '稳扎稳打：保留第 10 关 $300,000 安全点，答错退回最近安全点。',
    gamblerTitle: 'Intraday 赌徒模式（放弃 $300K 安全点 → +2 张神卡）',
    gamblerDesc: '极限高风险：取消 Q10 安全点（错一题直摔回 $50K），立刻解锁额外 2 张未携带锦囊卡！',
    correctStamp: 'VERIFIED PASS · 精准止盈',
    breachStamp: 'ACCOUNT BREACHED · 硬回撤爆仓',
    payoutStamp: 'PAYOUT APPROVED · 安全出金',
    legendStamp: '$1,000,000 LIVE DESK LEGEND',
    finalAllocation: '最终带走资金',
    tierReached: '通过关卡',
    shakenOutCount: '被主持吓到改错',
    yourRank: '风控段位评级',
    breachClauseLabel: '合规部违规清算理由',
    bankCounter: (tot, unseen) => `题库 ${tot} 题 · 未见 ${unseen}`,
    categories: {
      C01: 'PropFirm 风控条款',
      C02: '技术指标陷阱',
      C03: '交易工具与回测',
      C04: '交易策略与派别',
      C05: '大赛与传奇爆仓',
      C06: 'PropFirm 行业大瓜',
      C07: '微结构与监管',
      C08: '期货外汇永续规格',
      C09: '交易数学与量化',
      C10: '宏观黑天鹅与心理',
    },
    lifelines: {
      fifty_fifty: { name: '点差砍半 50:50', short: '50:50', desc: '删除 2 个错误选项，强制保留正解与最强诱答' },
      freeze_time: { name: '延长盘时 +45s', short: '+45s', desc: '增加 45 秒思考时间并高亮题干关键词' },
      retail_poll: { name: '散户情绪投票', short: '散户投票', desc: '查看千名散户投票（警惕 Q11+ 反指标！）' },
      double_dip: { name: '对冲锁单 x2', short: '双重押注', desc: '获得 2 次作答机会，但本题禁止提前出金' },
      switch_q: { name: '换品种换题', short: '换题', desc: '更换同难度新题，并残忍揭晓旧题正解' },
      risk_manager: { name: '风控官低语', short: '问风控官', desc: '听资深风控官用行业黑话点破底层逻辑' },
      xray_clause: { name: '条款显微镜', short: '显微镜', desc: '透视题目魔鬼细则与核心数学公式' },
    },
    ranks: [
      { minTier: 15, title: '🏆 华尔街百万实盘传奇' },
      { minTier: 12, title: '💎 机构级量化风控总监' },
      { minTier: 10, title: '🛡 稳定出金全职操盘手' },
      { minTier: 7, title: '⚡ 资深 Funded 账号幸存者' },
      { minTier: 5, title: '📈 通过一阶考核新秀' },
      { minTier: 2, title: '🔥 差一点就出金的挑战者' },
      { minTier: 0, title: '💀 连买十次 Reset 的韭菜' },
    ],
  },
  en: {
    showTitle: 'WHO WANTS TO BE A FUNDED MILLIONAIRE?',
    subtitle: '3D Broadcast Arena × Brutal PropFirm Clauses × Indicators, Tools, Strategies, Competitions & Black Swans. 1,000+ anti-collision questions. One slip triggers a Hard Breach.',
    startBtn: 'TAKE THE HOT SEAT',
    pickLoadout: 'SELECT 4 RISK LIFELINES',
    loadoutHint: 'Clear Q5 ($50K) to unlock the Intraday Gambler trade-off for 2 bonus cards!',
    walkAway: 'REQUEST PAYOUT',
    lockOrder: 'LOCK FINAL ORDER',
    changeOrder: 'CHANGE CHOICE',
    nextQuestion: 'NEXT TIER →',
    playAgain: 'PAY RESET FEE & RETRY',
    downloadCard: 'DOWNLOAD BREACH / PAYOUT PNG',
    visitPfd: 'CHECK VERIFIED RULES & PROMOS ON PROPFIRMSDRAMA.COM →',
    visitPfdSub: 'Don’t get caught by fine print live. Compare verified PropFirm rules & partner discounts.',
    questionProgress: (t, p) => `TIER ${t} / 15 · TARGET ALLOCATION ${p}`,
    ladderTitle: 'FUNDING LADDER',
    autoCam: 'AUTO CAM',
    soundOn: '🔊 AUDIO ON',
    soundOff: '🔇 MUTED',
    readQOn: '🗣 TTS ON',
    readQOff: '🗣 TTS OFF',
    hostSpeaker: '🎙 STUDIO HOST',
    riskSpeaker: '🛡 RISK DIRECTOR',
    newsAlertTitle: '🚨 RED-FOLDER NEWS EVENT (US CPI / NFP)',
    newsAlertDesc: 'Spreads blowing out! Options suffer a 1.8s slippage blur & shuffle—stay sharp!',
    doubleDipActive: '⚔ DOUBLE DIP ACTIVE (Walk-away locked, 2 shots allowed)',
    switchedReveal: (ans) => `Switched! By the way, the skipped question’s correct answer was: ${ans}`,
    pollDisclaimer: '⚠ 1,000 Retail Traders Consensus (WARNING: Inverse Retail kicks in at Q11–Q15!)',
    riskModeTitle: 'Q5 SAFETY NET LOCKED — SIGN YOUR RISK AGREEMENT',
    riskModeDesc: 'You secured $50,000. Before entering the Payout Audit zone, pick your drawdown regime:',
    eodTitle: 'EOD Conservative (Keep $300K Safety Net)',
    eodDesc: 'Play disciplined: retain the Q10 $300,000 milestone safety floor.',
    gamblerTitle: 'Intraday Gambler (Drop $300K Floor → +2 Lifelines)',
    gamblerDesc: 'High stakes: forfeit the Q10 safety net (any miss drops to $50K) in exchange for 2 extra lifelines!',
    correctStamp: 'VERIFIED PASS · TAKE PROFIT FILLED',
    breachStamp: 'ACCOUNT BREACHED · HARD LIQUIDATION',
    payoutStamp: 'PAYOUT APPROVED · WALKED AWAY GREEN',
    legendStamp: '$1,000,000 LIVE DESK LEGEND',
    finalAllocation: 'FINAL PAYOUT',
    tierReached: 'TIERS CLEARED',
    shakenOutCount: 'SHAKEN OUT BY HOST',
    yourRank: 'RISK DESK RANK',
    breachClauseLabel: 'COMPLIANCE TERMINATION CLAUSE',
    bankCounter: (tot, unseen) => `${tot} Qs · ${unseen} UNSEEN`,
    categories: {
      C01: 'PropFirm Rules',
      C02: 'Indicators & Math',
      C03: 'Tools & Backtesting',
      C04: 'Strategies & Options',
      C05: 'Contests & Blowups',
      C06: 'PropFirm Drama',
      C07: 'Microstructure & Regs',
      C08: 'Contract Specs',
      C09: 'Quant & Probability',
      C10: 'Macro & Psychology',
    },
    lifelines: {
      fifty_fifty: { name: 'Half Spread 50:50', short: '50:50', desc: 'Eliminates 2 wrong options, always leaving the nastiest trap' },
      freeze_time: { name: 'Extend Session +45s', short: '+45s', desc: 'Adds 45 seconds and highlights key wording in the prompt' },
      retail_poll: { name: 'Retail Sentiment Poll', short: 'Retail Poll', desc: 'Shows 1,000 retail votes (watch for Inverse Retail at Q11+!)' },
      double_dip: { name: 'Double Dip Hedge', short: 'Double Dip', desc: 'Two guesses allowed, but locks out Request Payout' },
      switch_q: { name: 'Switch Symbol', short: 'Switch', desc: 'Swap for a fresh same-tier question (reveals skipped answer!)' },
      risk_manager: { name: 'Ask Risk Manager', short: 'Risk Mgr', desc: 'Desk veteran drops a sharp institutional hint without letters' },
      xray_clause: { name: 'Fine-Print X-Ray', short: 'X-Ray', desc: 'Reveals the hidden formula or fine-print trigger clause' },
    },
    ranks: [
      { minTier: 15, title: '🏆 Wall Street $1M Desk Legend' },
      { minTier: 12, title: '💎 Institutional Quant Risk Director' },
      { minTier: 10, title: '🛡 Consistent Payout Pro Trader' },
      { minTier: 7, title: '⚡ Funded Account Survivor' },
      { minTier: 5, title: '📈 Phase 1 Evaluation Graduate' },
      { minTier: 2, title: '🔥 Almost-Funded Challenger' },
      { minTier: 0, title: '💀 Serial Reset-Fee Donor' },
    ],
  },
};
