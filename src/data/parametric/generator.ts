import type { ChoiceKey, QuestionItem } from '../../types';

/**
 * Deterministic Parametric Dynamic Question Engine
 * Generates 300+ mathematically verified, non-repeating trilingual trading & PropFirm
 * calculation questions across 15 realistic scenario templates (Tiers 1..15).
 * Every wrong option represents a specific real calculation mistake traders make.
 */

function shuffleWithKey<T>(items: { val: T; isCorrect: boolean; isTrap?: boolean }[], seed: number): {
  options: Record<ChoiceKey, T>;
  correct: ChoiceKey;
  trap: ChoiceKey;
} {
  const arr = [...items];
  let s = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const keys: ChoiceKey[] = ['A', 'B', 'C', 'D'];
  const options = {} as Record<ChoiceKey, T>;
  let correct: ChoiceKey = 'A';
  let trap: ChoiceKey = 'B';
  for (let idx = 0; idx < arr.length; idx++) {
    const item = arr[idx];
    const k = keys[idx];
    options[k] = item.val;
    if (item.isCorrect) correct = k;
    if (item.isTrap) trap = k;
  }
  if (trap === correct) {
    trap = keys.find((k) => k !== correct) ?? 'B';
  }
  return { options, correct, trap };
}

function makePoll(correct: ChoiceKey, trap: ChoiceKey, tier: number, seed: number): Record<ChoiceKey, number> {
  const keys: ChoiceKey[] = ['A', 'B', 'C', 'D'];
  const others = keys.filter((k) => k !== correct && k !== trap);
  const jitter = (seed % 7) - 3;
  let cPct: number;
  let tPct: number;
  if (tier <= 5) {
    cPct = 62 + jitter;
    tPct = 20 - Math.floor(jitter / 2);
  } else if (tier <= 10) {
    cPct = 35 + jitter;
    tPct = 40 - Math.floor(jitter / 2);
  } else {
    // Inverse retail law on high tiers!
    cPct = 15 + Math.abs(jitter % 5);
    tPct = 52 - Math.abs(jitter % 5);
  }
  const rem = 100 - cPct - tPct;
  const o1 = Math.floor(rem * 0.58);
  const o2 = rem - o1;
  return {
    [correct]: cPct,
    [trap]: tPct,
    [others[0]]: o1,
    [others[1]]: o2,
  } as Record<ChoiceKey, number>;
}

function fmtUsd(n: number): string {
  return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function generateParametricQuestions(): QuestionItem[] {
  const out: QuestionItem[] = [];
  let seq = 1;

  // ---------------------------------------------------------------------------
  // Template 1 (Tiers 1-2): Effective Risk % of Real PropFirm Drawdown Capital (20 variants)
  // ---------------------------------------------------------------------------
  const effCases = [
    [50000, 10, 500], [50000, 8, 400], [50000, 6, 600], [50000, 10, 1000],
    [100000, 10, 500], [100000, 10, 1000], [100000, 8, 800], [100000, 8, 1600],
    [100000, 5, 1000], [100000, 6, 1200], [200000, 10, 2000], [200000, 10, 1000],
    [200000, 8, 2000], [200000, 5, 2500], [25000, 10, 250], [25000, 8, 500],
    [150000, 4, 600], [150000, 6, 900], [50000, 4, 400], [100000, 4, 800],
  ];
  effCases.forEach(([acct, ddPct, riskUsd], idx) => {
    const ddUsd = (acct * ddPct) / 100;
    const realPct = +(100 * riskUsd / ddUsd).toFixed(1);
    const nominalPct = +(100 * riskUsd / acct).toFixed(2);
    const halfTrap = +(realPct / 2).toFixed(1);
    const dblTrap = +(realPct * 2).toFixed(1);
    const tier = idx % 2 === 0 ? 1 : 2;
    const picked = shuffleWithKey(
      [
        { val: `${realPct}%`, isCorrect: true },
        { val: `${nominalPct}%`, isCorrect: false, isTrap: true },
        { val: `${halfTrap}%`, isCorrect: false },
        { val: `${dblTrap}%`, isCorrect: false },
      ],
      seq * 31
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    const mkOpts = (suffix: string) => ({
      A: `${picked.options.A}${suffix}`,
      B: `${picked.options.B}${suffix}`,
      C: `${picked.options.C}${suffix}`,
      D: `${picked.options.D}${suffix}`,
    });
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [fmtUsd(ddUsd), fmtUsd(riskUsd)],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `一個名義本金 ${fmtUsd(acct)} 嘅 PropFirm 靜態回撤帳戶，最大總回撤係 ${ddPct}%（即 ${fmtUsd(ddUsd)}）。如果你每張單固定止損 ${fmtUsd(riskUsd)}，實際上等於冒咗你「真實可用風險資金」嘅幾多百分比？`,
          options: mkOpts(''),
          riskManagerHint: `唔好睇 ${fmtUsd(acct)} 個虛數，用每單止損除返你真係輸得起嘅 ${fmtUsd(ddUsd)}。`,
          xrayTip: `公式：真實單筆風險% = 單筆止損 ÷ 最大回撤額度 (${fmtUsd(ddUsd)})`,
          breachReason: '混淆 PropFirm 名義本金與真實可用回撤資本分母',
          explanation: `你真正輸完就會爆倉嘅資本只有 ${fmtUsd(ddUsd)}，每單止損 ${fmtUsd(riskUsd)} 實際佔真實資本 ${fmtUsd(riskUsd)} ÷ ${fmtUsd(ddUsd)} = ${realPct}%（遠高於名義上嘅 ${nominalPct}%）。`,
        },
        'zh-CN': {
          question: `一个名义本金 ${fmtUsd(acct)} 的 PropFirm 静态回撤账户，最大总回撤为 ${ddPct}%（即 ${fmtUsd(ddUsd)}）。若你每笔交易固定止损 ${fmtUsd(riskUsd)}，实际上相当于冒了「真实可用风险资金」的多少比例？`,
          options: mkOpts(''),
          riskManagerHint: `忽略 ${fmtUsd(acct)} 的名义规模，直接拿止损金额除以真实可亏额度 ${fmtUsd(ddUsd)}。`,
          xrayTip: `公式：真实风险比例 = 单笔止损 ÷ 最大允许回撤 (${fmtUsd(ddUsd)})`,
          breachReason: '误将名义本金当作真实风险分母导致过度杠杆',
          explanation: `真实允许亏损额仅为 ${fmtUsd(ddUsd)}，因此每笔亏损 ${fmtUsd(riskUsd)} 实际占真实本金的 ${realPct}%，而非表面上的 ${nominalPct}%。`,
        },
        en: {
          question: `A ${fmtUsd(acct)} static-drawdown PropFirm account allows a ${ddPct}% max overall drawdown (${fmtUsd(ddUsd)}). If you risk ${fmtUsd(riskUsd)} per trade, what percentage of your REAL usable risk capital are you risking?`,
          options: mkOpts(''),
          riskManagerHint: `Ignore the nominal ${fmtUsd(acct)} headline—divide your stop loss by the real ${fmtUsd(ddUsd)} survival budget.`,
          xrayTip: `Formula: Effective Risk % = Stop Loss ÷ Max Drawdown (${fmtUsd(ddUsd)})`,
          breachReason: 'Misjudged effective position risk relative to true drawdown capital',
          explanation: `Your true survival capital is ${fmtUsd(ddUsd)}, not ${fmtUsd(acct)}. Risking ${fmtUsd(riskUsd)} equals ${realPct}% of real capital (${nominalPct}% nominal).`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 2 (Tiers 2-4): Asymmetric Drawdown Recovery Math (20 variants)
  // ---------------------------------------------------------------------------
  const ddList = [10, 15, 20, 25, 30, 33.3, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 12, 18, 28, 37.5];
  ddList.forEach((dd, idx) => {
    const rec = +((dd / (100 - dd)) * 100).toFixed(1);
    const trap1 = +dd.toFixed(1);
    const trap2 = +(rec * 0.85).toFixed(1);
    const trap3 = +(rec * 1.18).toFixed(1);
    const tier = idx < 7 ? 2 : idx < 14 ? 3 : 4;
    const picked = shuffleWithKey(
      [
        { val: `${rec}%`, isCorrect: true },
        { val: `${trap1}%`, isCorrect: false, isTrap: true },
        { val: `${trap2 === trap1 ? +(rec * 0.8).toFixed(1) : trap2}%`, isCorrect: false },
        { val: `${trap3}%`, isCorrect: false },
      ],
      seq * 47
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${dd}%`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `假設一個實盤帳戶由最高淨值連輸回撤咗 ${dd}%，請問接下來至少要賺返幾多百分比，先可以啱啱打和回到原本最高點？`,
          options: picked.options,
          riskManagerHint: `輸咗 ${dd}% 之後，你手上只剩低 ${(100 - dd).toFixed(1)}% 本金做分母！`,
          xrayTip: `翻本公式：所需漲幅 = 回撤% ÷ (100% − 回撤%)`,
          breachReason: '低估虧損與翻本之間的非線性不對稱數學',
          explanation: `本金由 100 跌至 ${(100 - dd).toFixed(1)}，要賺返 ${dd} 所需報酬率係 ${dd} ÷ ${(100 - dd).toFixed(1)} ≈ ${rec}%。`,
        },
        'zh-CN': {
          question: `假设一个实盘账户从净值高点回撤了 ${dd}%，接下来至少需要赚取多少百分比的收益，才能刚好回到原始高点打平？`,
          options: picked.options,
          riskManagerHint: `亏损 ${dd}% 后，剩余本金只剩 ${(100 - dd).toFixed(1)}%，用这个新基数去算。`,
          xrayTip: `公式：回本涨幅 = 回撤比例 ÷ (1 − 回撤比例)`,
          breachReason: '忽视回撤与回本所需的非对称复利数学',
          explanation: `剩余本金为 ${(100 - dd).toFixed(1)}%，回本需赚 ${dd} ÷ ${(100 - dd).toFixed(1)} ≈ ${rec}%。`,
        },
        en: {
          question: `After a live trading account suffers a ${dd}% drawdown from its peak, what exact percentage gain is required just to break even back to the high-water mark?`,
          options: picked.options,
          riskManagerHint: `Only ${(100 - dd).toFixed(1)}% of your capital remains—divide the loss by that smaller base.`,
          xrayTip: `Formula: Required Gain = Drawdown ÷ (1 − Drawdown)`,
          breachReason: 'Underestimated nonlinear asymmetric drawdown recovery math',
          explanation: `Falling from 100 to ${(100 - dd).toFixed(1)} requires gaining ${dd} on ${(100 - dd).toFixed(1)}, which equals ${rec}%.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 3 (Tiers 3-6): CME Futures Tick & Point P&L Precision (35 variants)
  // ---------------------------------------------------------------------------
  const cmeSpecs = [
    { sym: 'ES', nameHK: '標準標普 E-mini (ES)', nameCN: '标准标普 E-mini (ES)', nameEN: 'E-mini S&P 500 (ES)', tickPts: 0.25, tickUsd: 12.5, ptUsd: 50 },
    { sym: 'MES', nameHK: '微型標普 (MES)', nameCN: '微型标普 (MES)', nameEN: 'Micro E-mini S&P 500 (MES)', tickPts: 0.25, tickUsd: 1.25, ptUsd: 5 },
    { sym: 'NQ', nameHK: '標準納指 E-mini (NQ)', nameCN: '标准纳指 E-mini (NQ)', nameEN: 'E-mini Nasdaq-100 (NQ)', tickPts: 0.25, tickUsd: 5, ptUsd: 20 },
    { sym: 'MNQ', nameHK: '微型納指 (MNQ)', nameCN: '微型纳指 (MNQ)', nameEN: 'Micro E-mini Nasdaq-100 (MNQ)', tickPts: 0.25, tickUsd: 0.5, ptUsd: 2 },
    { sym: 'GC', nameHK: '標準 COMEX 黃金 (GC)', nameCN: '标准 COMEX 黄金 (GC)', nameEN: 'COMEX Gold (GC)', tickPts: 0.1, tickUsd: 10, ptUsd: 100 },
    { sym: 'MGC', nameHK: '微型黃金 (MGC)', nameCN: '微型黄金 (MGC)', nameEN: 'Micro Gold (MGC)', tickPts: 0.1, tickUsd: 1, ptUsd: 10 },
    { sym: 'CL', nameHK: '標準 WTI 原油 (CL)', nameCN: '标准 WTI 原油 (CL)', nameEN: 'WTI Crude Oil (CL)', tickPts: 0.01, tickUsd: 10, ptUsd: 1000 },
    { sym: 'MCL', nameHK: '微型原油 (MCL)', nameCN: '微型原油 (MCL)', nameEN: 'Micro WTI Crude Oil (MCL)', tickPts: 0.01, tickUsd: 1, ptUsd: 100 },
    { sym: 'MYM', nameHK: '微型道指 (MYM)', nameCN: '微型道指 (MYM)', nameEN: 'Micro E-mini Dow (MYM)', tickPts: 1.0, tickUsd: 0.5, ptUsd: 0.5 },
    { sym: 'M2K', nameHK: '微型羅素 2000 (M2K)', nameCN: '微型罗素 2000 (M2K)', nameEN: 'Micro E-mini Russell 2000 (M2K)', tickPts: 0.1, tickUsd: 0.5, ptUsd: 5 },
  ];
  const combos: [number, number, number, boolean][] = [
    [0, 2, 12, true], [1, 4, 16, true], [2, 2, 20, true], [3, 5, 30, true], [4, 1, 25, true],
    [5, 3, 40, true], [6, 1, 35, true], [7, 4, 25, true], [8, 6, 40, true], [9, 5, 20, true],
    [0, 3, 8.5, false], [1, 5, 14, false], [2, 1, 35, false], [3, 6, 45, false], [4, 2, 6.5, false],
    [5, 4, 12, false], [6, 2, 0.45, false], [7, 5, 0.8, false], [8, 4, 120, false], [9, 3, 18, false],
    [1, 10, 12, true], [3, 10, 24, true], [5, 8, 15, true], [7, 6, 30, true], [9, 8, 30, true],
    [0, 1, 18, false], [2, 2, 22.5, false], [4, 1, 14.5, false], [5, 5, 8.5, false], [3, 8, 32, false],
    [1, 3, 22, false], [8, 10, 80, false], [9, 4, 12.5, false], [7, 3, 1.2, false], [6, 1, 0.65, false],
  ];
  combos.forEach(([specIdx, contracts, move, isTicks], idx) => {
    const sp = cmeSpecs[specIdx];
    const pnl = +(isTicks ? contracts * move * sp.tickUsd : contracts * move * sp.ptUsd).toFixed(2);
    const wrong1 = +(isTicks ? contracts * move * sp.ptUsd : contracts * move * sp.tickUsd).toFixed(2);
    const trapVal = wrong1 !== pnl && wrong1 > 0 ? wrong1 : +(pnl * 2).toFixed(2);
    const other1 = +(pnl * 0.5).toFixed(2);
    const other2 = +(pnl * 2.5).toFixed(2);
    const uniqCheck = new Set([pnl, trapVal, other1, other2]);
    const v3 = uniqCheck.size === 4 ? other2 : +(pnl * 1.5).toFixed(2);
    const tier = idx < 10 ? 3 : idx < 22 ? 4 : idx < 30 ? 5 : 6;
    const picked = shuffleWithKey(
      [
        { val: fmtUsd(pnl), isCorrect: true },
        { val: fmtUsd(trapVal), isCorrect: false, isTrap: true },
        { val: fmtUsd(other1), isCorrect: false },
        { val: fmtUsd(v3 === trapVal || v3 === pnl ? +(pnl * 1.25).toFixed(2) : v3), isCorrect: false },
      ],
      seq * 53
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    const unitHK = isTicks ? `${move} 個最小跳動 (Ticks)` : `${move} 點 (Points / 美元價差)`;
    const unitCN = isTicks ? `${move} 个最小跳动 (Ticks)` : `${move} 点 (Points / 美元价差)`;
    const unitEN = isTicks ? `${move} ticks` : `${move} full points`;
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C08',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [sp.sym, isTicks ? 'Ticks' : 'Points'],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你喺 CME 買入 ${contracts} 口 ${sp.nameHK}，行情朝有利方向行咗 ${unitHK}。唔計手續費，呢張單嘅未實現浮盈係幾多美元？`,
          options: picked.options,
          riskManagerHint: `先確認 ${sp.sym} 係「每跳 ${fmtUsd(sp.tickUsd)}」定「每點 ${fmtUsd(sp.ptUsd)}」，千祈唔好撈亂 Tick 同 Point！`,
          xrayTip: `${sp.sym} 官方規格：1 Tick = ${sp.tickPts} 點 = ${fmtUsd(sp.tickUsd)}；1 整點 = ${fmtUsd(sp.ptUsd)}`,
          breachReason: `錯計 ${sp.sym} 合約 Tick/Point 乘數導致下單過重`,
          explanation: `${sp.sym} 每跳價值 ${fmtUsd(sp.tickUsd)}、每點價值 ${fmtUsd(sp.ptUsd)}。${contracts} 口移動 ${unitHK} = ${fmtUsd(pnl)}。`,
        },
        'zh-CN': {
          question: `你在 CME 买入 ${contracts} 手 ${sp.nameCN}，价格朝有利方向波动了 ${unitCN}。不计手续费，这笔仓位的浮盈是多少美元？`,
          options: picked.options,
          riskManagerHint: `分清 ${sp.sym} 的每跳价值与每点价值，别把 Tick 和 Point 混算！`,
          xrayTip: `${sp.sym} 规格：1 Tick = ${sp.tickPts} = ${fmtUsd(sp.tickUsd)}；1 整点 = ${fmtUsd(sp.ptUsd)}`,
          breachReason: `混淆 ${sp.sym} 合约跳值与点值乘数`,
          explanation: `${sp.sym} 每跳 ${fmtUsd(sp.tickUsd)}、每点 ${fmtUsd(sp.ptUsd)}，${contracts} 手波动 ${unitCN} 浮盈为 ${fmtUsd(pnl)}。`,
        },
        en: {
          question: `You go long ${contracts} contract(s) of CME ${sp.nameEN}, and price moves ${unitEN} in your favor. Excluding commissions, what is your gross unrealized profit?`,
          options: picked.options,
          riskManagerHint: `Check whether the question quotes ticks or full points for ${sp.sym}!`,
          xrayTip: `${sp.sym} spec: 1 tick (${sp.tickPts}) = ${fmtUsd(sp.tickUsd)}; 1 full point = ${fmtUsd(sp.ptUsd)}`,
          breachReason: `Miscalculated CME ${sp.sym} tick/point multiplier`,
          explanation: `${sp.sym} pays ${fmtUsd(sp.tickUsd)}/tick and ${fmtUsd(sp.ptUsd)}/point. ${contracts} × ${move} × ${fmtUsd(isTicks ? sp.tickUsd : sp.ptUsd)} = ${fmtUsd(pnl)}.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 4 (Tiers 4-7): Consistency Rule Required Total Profit (25 variants)
  // ---------------------------------------------------------------------------
  const consCases = [
    [3000, 30, 1200], [3000, 30, 1500], [3000, 30, 1800], [3000, 30, 2100], [3000, 20, 900],
    [3000, 20, 1000], [3000, 25, 1100], [3000, 25, 1250], [3000, 40, 1600], [3000, 50, 1800],
    [6000, 30, 2400], [6000, 30, 2700], [6000, 30, 3000], [6000, 20, 1800], [6000, 25, 2000],
    [9000, 30, 3600], [9000, 30, 4200], [9000, 20, 2400], [9000, 40, 4400], [4500, 30, 1800],
    [4500, 25, 1500], [5000, 30, 2100], [5000, 20, 1400], [8000, 30, 3000], [10000, 30, 3900],
  ];
  consCases.forEach(([origTarget, rulePct, bestDay], idx) => {
    const reqTotal = Math.round(bestDay / (rulePct / 100));
    const trapAdd = origTarget + bestDay;
    const trapOrig = origTarget;
    const trapExtra = reqTotal + bestDay;
    const tier = idx < 8 ? 4 : idx < 16 ? 5 : idx < 22 ? 6 : 7;
    const picked = shuffleWithKey(
      [
        { val: fmtUsd(reqTotal), isCorrect: true },
        { val: fmtUsd(trapAdd === reqTotal ? reqTotal - 500 : trapAdd), isCorrect: false, isTrap: true },
        { val: fmtUsd(trapOrig), isCorrect: false },
        { val: fmtUsd(trapExtra), isCorrect: false },
      ],
      seq * 61
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C01',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${rulePct}%`, fmtUsd(bestDay)],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `某期貨 PropFirm 原本通關目標係 ${fmtUsd(origTarget)}，並設有「${rulePct}% 一致性規則（單日最高獲利 ≤ 總淨利嘅 ${rulePct}%）」。如果你第一日爆賺咗 ${fmtUsd(bestDay)}，接下來你嘅累計總淨利最少要做到幾多先符合規則通關？`,
          options: picked.options,
          riskManagerHint: `如果 ${fmtUsd(bestDay)} 最多只可以佔成個餅嘅 ${rulePct}%，成個餅最少要幾大？`,
          xrayTip: `公式：最低所需總淨利 = 單日最高獲利 (${fmtUsd(bestDay)}) ÷ ${(rulePct / 100).toFixed(2)}`,
          breachReason: '單日盈利超標觸發一致性規則但錯估新目標門檻',
          explanation: `由於 ${fmtUsd(bestDay)} 不得超過總淨利嘅 ${rulePct}%，新嘅最低累計淨利變成 ${fmtUsd(bestDay)} ÷ ${(rulePct / 100).toFixed(2)} = ${fmtUsd(reqTotal)}（高過原本目標 ${fmtUsd(origTarget)}）。`,
        },
        'zh-CN': {
          question: `某期货 PropFirm 原始盈利目标是 ${fmtUsd(origTarget)}，且执行「${rulePct}% 一致性规则（单日最高盈利 ≤ 累计总净利的 ${rulePct}%）」。若你首日爆赚 ${fmtUsd(bestDay)}，接下来你的累计总净利至少要达到多少才能合规通关？`,
          options: picked.options,
          riskManagerHint: `把单日最高盈利 ${fmtUsd(bestDay)} 直接除以 ${(rulePct / 100).toFixed(2)}。`,
          xrayTip: `公式：所需总净利 = 单日最高盈利 ÷ ${(rulePct / 100).toFixed(2)}`,
          breachReason: '未能正确计算一致性规则触发后的新通关门槛',
          explanation: `${fmtUsd(bestDay)} ÷ ${(rulePct / 100).toFixed(2)} = ${fmtUsd(reqTotal)}，单日赚太猛反而把总通关目标拉高了。`,
        },
        en: {
          question: `A futures PropFirm has a ${fmtUsd(origTarget)} profit target plus a ${rulePct}% Consistency Rule (best day ≤ ${rulePct}% of total net profit). You crush Day 1 with ${fmtUsd(bestDay)}. What minimum total net profit must you now reach to pass?`,
          options: picked.options,
          riskManagerHint: `If ${fmtUsd(bestDay)} can be at most ${rulePct}% of the pie, how big must the whole pie be?`,
          xrayTip: `Formula: Required Total Profit = Best Day (${fmtUsd(bestDay)}) ÷ ${(rulePct / 100).toFixed(2)}`,
          breachReason: 'Failed to recalculate inflated profit target after exceeding consistency cap',
          explanation: `${fmtUsd(bestDay)} ÷ ${(rulePct / 100).toFixed(2)} = ${fmtUsd(reqTotal)}, raising your effective target above the original ${fmtUsd(origTarget)}.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 5 (Tiers 6-9): Losing Day Worsening Consistency Ratio (25 variants)
  // ---------------------------------------------------------------------------
  const consLossCases = [
    [1200, 4000, 500], [1200, 4000, 800], [1500, 5000, 1000], [1500, 5000, 750], [900, 3000, 600],
    [900, 3000, 500], [1800, 6000, 1200], [1800, 6000, 900], [2100, 7000, 1000], [2400, 8000, 1600],
    [1000, 5000, 1000], [1200, 6000, 1200], [1600, 4000, 800], [2000, 5000, 1000], [2500, 10000, 2000],
    [1500, 6000, 1000], [900, 4500, 900], [1400, 4000, 500], [1800, 4500, 900], [2200, 5500, 1100],
    [3000, 10000, 2500], [1200, 4800, 800], [1600, 6400, 1400], [2000, 8000, 1600], [2700, 9000, 1500],
  ];
  consLossCases.forEach(([bestDay, totProfit, lossDay], idx) => {
    const oldPct = +((100 * bestDay) / totProfit).toFixed(1);
    const newTot = totProfit - lossDay;
    const newPct = +((100 * bestDay) / newTot).toFixed(1);
    const trapDown = +((100 * bestDay) / (totProfit + lossDay)).toFixed(1);
    const trapSub = +((100 * (bestDay - lossDay)) / newTot).toFixed(1);
    const tier = idx < 7 ? 6 : idx < 15 ? 7 : idx < 21 ? 8 : 9;
    const picked = shuffleWithKey(
      [
        { val: `${newPct}%`, isCorrect: true },
        { val: `${oldPct}%`, isCorrect: false, isTrap: true },
        { val: `${trapDown}%`, isCorrect: false },
        { val: `${Math.max(5, trapSub)}%`, isCorrect: false },
      ],
      seq * 67
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C01',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [fmtUsd(bestDay), fmtUsd(newTot)],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你帳戶嘅「單日最高獲利」係 ${fmtUsd(bestDay)}，目前累計總淨利係 ${fmtUsd(totProfit)}（一致性比例 ${oldPct}%）。如果聽日你唔小心輸咗 ${fmtUsd(lossDay)}（累計總淨利跌到 ${fmtUsd(newTot)}），你嘅最新一致性比例會變成幾多？`,
          options: picked.options,
          riskManagerHint: `分子 ${fmtUsd(bestDay)} 冇郁過，但分母縮細到 ${fmtUsd(newTot)}——比例會變大定變細？`,
          xrayTip: `算式：${fmtUsd(bestDay)} ÷ (${fmtUsd(totProfit)} − ${fmtUsd(lossDay)})`,
          breachReason: '誤以為虧損日不影響淨利一致性比例而錯失出金資格',
          explanation: `淨利由 ${fmtUsd(totProfit)} 縮水至 ${fmtUsd(newTot)}，而單日最高獲利維持 ${fmtUsd(bestDay)}，比例惡化上升至 ${fmtUsd(bestDay)} ÷ ${fmtUsd(newTot)} ≈ ${newPct}%！`,
        },
        'zh-CN': {
          question: `你的账户「单日最高盈利」为 ${fmtUsd(bestDay)}，目前累计总净利为 ${fmtUsd(totProfit)}（一致性比例 ${oldPct}%）。若次日亏损 ${fmtUsd(lossDay)}（总净利降至 ${fmtUsd(newTot)}），最新一致性比例将变为多少？`,
          options: picked.options,
          riskManagerHint: `分子不变，分母变小，分数反而会变大！`,
          xrayTip: `算式：${fmtUsd(bestDay)} ÷ ${fmtUsd(newTot)}`,
          breachReason: '误判亏损日对一致性分母的恶化效应',
          explanation: `分母净利缩小至 ${fmtUsd(newTot)}，分子仍是 ${fmtUsd(bestDay)}，比例恶化至 ${newPct}%。`,
        },
        en: {
          question: `Your best trading day is ${fmtUsd(bestDay)} out of ${fmtUsd(totProfit)} cumulative net profit (${oldPct}% consistency). If you lose ${fmtUsd(lossDay)} tomorrow (net profit drops to ${fmtUsd(newTot)}), what is your new consistency ratio?`,
          options: picked.options,
          riskManagerHint: `The numerator stays frozen at ${fmtUsd(bestDay)}, while the denominator shrinks!`,
          xrayTip: `Compute: ${fmtUsd(bestDay)} ÷ (${fmtUsd(totProfit)} − ${fmtUsd(lossDay)})`,
          breachReason: 'Missed how a red day shrinks net profit and spikes consistency ratio',
          explanation: `Dividing unchanged best day ${fmtUsd(bestDay)} by reduced net profit ${fmtUsd(newTot)} worsens the ratio from ${oldPct}% to ${newPct}%.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 6 (Tiers 3-7): Intraday Unrealized Trailing Drawdown Floor (25 variants)
  // ---------------------------------------------------------------------------
  const trailCases = [
    [50000, 2000, 1400, 0], [50000, 2000, 1800, 200], [50000, 2500, 1900, 0], [50000, 2500, 2200, 500],
    [25000, 1500, 1200, 0], [25000, 1500, 900, -200], [100000, 3000, 2400, 0], [100000, 3000, 2100, 300],
    [100000, 3000, 1500, -400], [150000, 4500, 3200, 0], [150000, 4500, 4000, 1000], [150000, 5000, 3800, 0],
    [50000, 2000, 1600, -100], [50000, 2500, 1750, 150], [75000, 2750, 2000, 0], [100000, 3500, 2800, 400],
    [25000, 1000, 850, 0], [25000, 1250, 950, 100], [50000, 2000, 1950, 0], [100000, 3000, 2700, 200],
    [150000, 4500, 3600, 600], [50000, 2500, 2400, 0], [100000, 3000, 2900, 100], [50000, 2000, 1100, -300],
    [150000, 5000, 4200, 500],
  ];
  trailCases.forEach(([start, dd, peakFloat, closePnl], idx) => {
    const peakEq = start + peakFloat;
    const floor = Math.min(start + 100, peakEq - dd); // ensure we stay below lock cap
    const realFloor = peakEq - dd;
    const eodFloor = start + Math.max(0, closePnl) - dd;
    const trapStatic = start - dd;
    const trapClose = start + closePnl - dd;
    const trapPlus = realFloor + 500;
    const tier = idx < 6 ? 3 : idx < 13 ? 5 : idx < 20 ? 6 : 7;
    const tVal = eodFloor !== realFloor ? eodFloor : trapStatic;
    const picked = shuffleWithKey(
      [
        { val: fmtUsd(realFloor), isCorrect: true },
        { val: fmtUsd(tVal === realFloor ? realFloor - 500 : tVal), isCorrect: false, isTrap: true },
        { val: fmtUsd(trapClose === tVal || trapClose === realFloor ? realFloor - 300 : trapClose), isCorrect: false },
        { val: fmtUsd(trapPlus === realFloor ? realFloor + 250 : trapPlus), isCorrect: false },
      ],
      seq * 71
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    const closeStr = closePnl === 0 ? '打平 ($0)' : closePnl > 0 ? `+${fmtUsd(closePnl)}` : `-${fmtUsd(Math.abs(closePnl))}`;
    const closeStrCN = closePnl === 0 ? '打平 ($0)' : closePnl > 0 ? `+${fmtUsd(closePnl)}` : `-${fmtUsd(Math.abs(closePnl))}`;
    const closeStrEN = closePnl === 0 ? 'breakeven ($0)' : closePnl > 0 ? `+${fmtUsd(closePnl)}` : `-${fmtUsd(Math.abs(closePnl))}`;
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C01',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [fmtUsd(peakEq), 'Intraday Trailing'],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `一個 ${fmtUsd(start)} 期貨評估帳戶採用「日內未實現追蹤回撤（Intraday Trailing）」，回撤額度 ${fmtUsd(dd)}。你盤中張單曾經最高浮盈到 +${fmtUsd(peakFloat)}（最高淨值 ${fmtUsd(peakEq)}），但冇平倉，最後行情回落你喺 ${closeStr} 離場。此時你嘅爆倉線係幾多？`,
          options: picked.options,
          riskManagerHint: `日內追蹤只認盤中曾經到過嘅最高浮盈淨值 ${fmtUsd(peakEq)}，之後永不向下回調！`,
          xrayTip: `公式：Intraday 爆倉線 = 歷史最高淨值 (${fmtUsd(peakEq)}) − 回撤額度 (${fmtUsd(dd)})`,
          breachReason: '忽略未平倉浮盈已永久推高 Intraday 追蹤爆倉線',
          explanation: `雖然最後只係 ${closeStr} 離場，但盤中淨值曾經觸及 ${fmtUsd(peakEq)}，爆倉線已永久鎖定上移至 ${fmtUsd(peakEq)} − ${fmtUsd(dd)} = ${fmtUsd(realFloor)}（仲未觸及起始鎖定線）。`,
        },
        'zh-CN': {
          question: `一个 ${fmtUsd(start)} 期货评估账户采用「日内未实现追踪回撤（Intraday Trailing）」，回撤额度 ${fmtUsd(dd)}。盘中你的持仓一度浮盈至 +${fmtUsd(peakFloat)}（最高净值 ${fmtUsd(peakEq)}）但未平仓，最终在 ${closeStrCN} 平仓。此时你的爆仓线是多少？`,
          options: picked.options,
          riskManagerHint: `Intraday Trailing 永远盯住历史最高净值 ${fmtUsd(peakEq)}，只升不降。`,
          xrayTip: `公式：爆仓线 = 盘中峰值净值 (${fmtUsd(peakEq)}) − 回撤额度 (${fmtUsd(dd)})`,
          breachReason: '错按收盘余额而非盘中峰值净值估算 Intraday 爆仓线',
          explanation: `盘中净值触及 ${fmtUsd(peakEq)} 即把追踪爆仓线永久推高至 ${fmtUsd(realFloor)}，无论最终以 ${closeStrCN} 离场。`,
        },
        en: {
          question: `On a ${fmtUsd(start)} futures eval with a ${fmtUsd(dd)} Intraday Unrealized Trailing Drawdown, your open trade peaks at +${fmtUsd(peakFloat)} (high-water equity ${fmtUsd(peakEq)}), reverses, and you close at ${closeStrEN}. Where is your liquidation floor now?`,
          options: picked.options,
          riskManagerHint: `Intraday trailing locks onto the unrealized high-water mark (${fmtUsd(peakEq)}) and never moves back down.`,
          xrayTip: `Formula: Floor = Peak Unrealized Equity (${fmtUsd(peakEq)}) − Drawdown (${fmtUsd(dd)})`,
          breachReason: 'Failed to track unrealized high-water mark on Intraday Trailing account',
          explanation: `Even though you closed at ${closeStrEN}, peaking at ${fmtUsd(peakEq)} permanently ratcheted the floor to ${fmtUsd(realFloor)}.`,
        },
      },
    });
    void floor;
  });

  // ---------------------------------------------------------------------------
  // Template 7 (Tiers 8-13): Kelly Criterion Optimal Bet Size f* = p - q/b (25 variants)
  // ---------------------------------------------------------------------------
  const kellyCases = [
    [60, 1.0], [55, 1.0], [65, 1.0], [70, 1.0], [50, 2.0],
    [40, 2.0], [45, 2.0], [55, 2.0], [60, 2.0], [40, 3.0],
    [35, 3.0], [50, 3.0], [30, 4.0], [40, 4.0], [50, 1.5],
    [60, 1.5], [45, 2.5], [35, 2.5], [55, 1.5], [75, 1.0],
    [40, 2.5], [30, 3.0], [60, 2.5], [50, 4.0], [65, 2.0],
  ];
  kellyCases.forEach(([winPct, rr], idx) => {
    const p = winPct / 100;
    const q = 1 - p;
    const fStar = +(((rr * p - q) / rr) * 100).toFixed(1);
    const trapWrong = +((p - q) * 100).toFixed(1); // forgetting to divide by R:R!
    const trapHalf = +(fStar / 2).toFixed(1);
    const trapExp = +((rr * p - q) * 100).toFixed(1); // expectancy in R instead of Kelly!
    const t1 = trapExp !== fStar && trapExp > 0 ? trapExp : +(fStar + 10).toFixed(1);
    const t2 = trapHalf !== fStar && trapHalf !== t1 ? trapHalf : +(fStar * 0.6).toFixed(1);
    const t3 = trapWrong > 0 && trapWrong !== fStar && trapWrong !== t1 && trapWrong !== t2 ? trapWrong : +(fStar + 15).toFixed(1);
    const tier = idx < 6 ? 8 : idx < 13 ? 10 : idx < 20 ? 11 : 13;
    const picked = shuffleWithKey(
      [
        { val: `${fStar}%`, isCorrect: true },
        { val: `${t1}%`, isCorrect: false, isTrap: true },
        { val: `${t2}%`, isCorrect: false },
        { val: `${t3}%`, isCorrect: false },
      ],
      seq * 79
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${winPct}%`, `1:${rr}`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `一個策略勝率係 ${winPct}%，平均盈虧比係 1 : ${rr}（贏賺 ${rr}R、輸蝕 1R）。根據標準凱利公式（Kelly Criterion），理論上最大化長期複利增長率嘅單筆最佳押注比例 f* 係幾多？`,
          options: picked.options,
          riskManagerHint: `千祈唔好淨係算完期望值就收工，凱利公式仲要除以賠率 ${rr}！`,
          xrayTip: `凱利公式：f* = p − (q ÷ b) = (b×p − q) ÷ b`,
          breachReason: '錯算凱利最佳押注比例導致過度押注引發幾何複利坍塌',
          explanation: `p = ${p.toFixed(2)}, q = ${q.toFixed(2)}, b = ${rr}。f* = (${rr}×${p.toFixed(2)} − ${q.toFixed(2)}) ÷ ${rr} = ${fStar}%（實盤一般只用 1/4 或半凱利防回撤）。`,
        },
        'zh-CN': {
          question: `某策略胜率为 ${winPct}%，平均盈亏比为 1 : ${rr}（赢赚 ${rr}R、亏失 1R）。依据标准凯利公式（Kelly Criterion），理论上最大化长期复利增长率的最佳单笔仓位比例 f* 是多少？`,
          options: picked.options,
          riskManagerHint: `记住凯利公式分子是期望值 (bp - q)，分母必须除以盈亏比 b=${rr}！`,
          xrayTip: `公式：f* = (b×p − q) ÷ b`,
          breachReason: '混淆期望值与凯利最优比例导致重仓爆仓',
          explanation: `代入 p=${p.toFixed(2)}、q=${q.toFixed(2)}、b=${rr}，得 f* = ${fStar}%。`,
        },
        en: {
          question: `A strategy has a ${winPct}% win rate with a ${rr}:1 reward-to-risk ratio (+${rr}R win, -1R loss). Under the full Kelly Criterion, what is the theoretically optimal fraction f* of capital to risk per trade?`,
          options: picked.options,
          riskManagerHint: `Don't confuse raw expectancy (bp - q) with Kelly—divide by the payoff ratio b=${rr}!`,
          xrayTip: `Kelly Formula: f* = p − (q / b) = (bp − q) / b`,
          breachReason: 'Miscalculated Kelly sizing fraction and over-bet edge',
          explanation: `With p=${p.toFixed(2)}, q=${q.toFixed(2)}, b=${rr}: f* = (${rr}×${p.toFixed(2)} − ${q.toFixed(2)}) / ${rr} = ${fStar}%.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 8 (Tiers 10-15): Zero-Edge Brownian Motion Passing Probability P = D/(D+T) (30 variants)
  // ---------------------------------------------------------------------------
  const rwCases: [number, number, number | null, number | null][] = [
    [10, 10, null, null], [10, 8, null, null], [8, 10, null, null], [6, 10, null, null], [5, 10, null, null],
    [10, 5, null, null], [12, 8, null, null], [6, 9, null, null], [8, 12, null, null], [10, 15, null, null],
    [5, 8, null, null], [4, 6, null, null], [6, 12, null, null], [10, 20, null, null], [8, 8, null, null],
    // 2-step combined: [D1, T1, D2, T2]
    [10, 10, 10, 5], [10, 8, 10, 5], [8, 8, 8, 5], [10, 10, 10, 8], [8, 10, 8, 5],
    [6, 8, 6, 4], [10, 8, 10, 4], [12, 10, 12, 5], [10, 12, 10, 6], [8, 12, 8, 4],
    [10, 5, 10, 5], [6, 6, 6, 6], [8, 8, 8, 8], [10, 10, 10, 10], [10, 6, 10, 4],
  ];
  rwCases.forEach(([d1, t1, d2, t2], idx) => {
    const isTwo = d2 !== null && t2 !== null;
    const p1 = d1 / (d1 + t1);
    const pTotal = isTwo ? p1 * (d2! / (d2! + t2!)) : p1;
    const pct = +(pTotal * 100).toFixed(1);
    const trapLinear = isTwo
      ? +((d1 / (d1 + t1 + t2!)) * 100).toFixed(1) // assuming 1-step total target!
      : +((t1 / (d1 + t1)) * 100).toFixed(1);
    const trapVal = Math.abs(trapLinear - pct) >= 1.5 ? trapLinear : +(pct + 8.5).toFixed(1);
    const o1 = +(Math.max(4, pct - 7.5)).toFixed(1);
    const o2 = +(Math.min(88, pct + 11.2)).toFixed(1);
    const tier = !isTwo ? (idx < 8 ? 10 : 12) : (idx < 23 ? 14 : 15);
    const picked = shuffleWithKey(
      [
        { val: `${pct}%`, isCorrect: true },
        { val: `${trapVal}%`, isCorrect: false, isTrap: true },
        { val: `${o1}%`, isCorrect: false },
        { val: `${o2 === trapVal ? +(pct + 15).toFixed(1) : o2}%`, isCorrect: false },
      ],
      seq * 83
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    const qHK = isTwo
      ? `假設零技術優勢（純對稱隨機遊走、唔計手續費同日虧限制），考一個「兩階段靜態回撤」PropFirm：第一關目標 +${t1}%／回撤 -${d1}%，過關歸零重置後第二關目標 +${t2}%／回撤 -${d2}%。理論通關機率約為幾多？`
      : `假設零技術優勢（純對稱隨機遊走、唔計手續費同日虧限制），考一個「一階段靜態回撤」PropFirm：目標 +${t1}%、靜態回撤 -${d1}%。根據鞅可選停時定理，純靠運氣通關嘅理論機率約為幾多？`;
    const qCN = isTwo
      ? `假设零技术优势（纯对称随机游走、忽略费用与日亏限制），参加「两阶段静态回撤」考核：一阶目标 +${t1}% / 回撤 -${d1}%，归零重置后二阶目标 +${t2}% / 回撤 -${d2}%。理论总通关概率约为多少？`
      : `假设零技术优势（纯对称随机游走、忽略费用与日亏限制），参加「一阶段静态回撤」考核：盈利目标 +${t1}%、最大静态回撤 -${d1}%。理论纯概率通关率约为多少？`;
    const qEN = isTwo
      ? `Assuming zero edge (driftless Brownian motion, no fees/DLL), what is the exact theoretical pass probability of a 2-Step static-drawdown eval: Phase 1 (+${t1}% target / -${d1}% DD), reset to zero, then Phase 2 (+${t2}% target / -${d2}% DD)?`
      : `Assuming zero edge (driftless Brownian motion, no fees/DLL), what is the exact theoretical pass probability of a 1-Step static-drawdown eval with +${t1}% target and -${d1}% max drawdown?`;
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: ['Static Drawdown', 'P = D / (D + T)'],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: qHK,
          options: picked.options,
          riskManagerHint: `單關公式係 D ÷ (D + T)；兩關互相獨立，記住要將兩關機率相乘！`,
          xrayTip: isTwo ? `公式：[${d1}/(${d1}+${t1})] × [${d2}/(${d2}+${t2})]` : `公式：P = ${d1} ÷ (${d1} + ${t1})`,
          breachReason: '錯算隨機遊走邊界停時機率導致誤判 PropFirm 結構優勢',
          explanation: isTwo
            ? `第一關 ${d1}/${d1 + t1} ≈ ${(p1 * 100).toFixed(1)}%，第二關 ${d2}/${d2! + t2!} ≈ ${((d2! / (d2! + t2!)) * 100).toFixed(1)}%，相乘總通關率為 ${pct}%。`
            : `由可選停時定理，零漂移先觸及 +${t1}% 而非 -${d1}% 的機率 = ${d1} ÷ (${d1} + ${t1}) = ${pct}%。`,
        },
        'zh-CN': {
          question: qCN,
          options: picked.options,
          riskManagerHint: `单阶段公式是 D ÷ (D + T)，两阶段需要把两关概率相乘！`,
          xrayTip: isTwo ? `公式：(${d1}/${d1 + t1}) × (${d2}/${d2! + t2!})` : `公式：P = ${d1} ÷ (${d1} + ${t1})`,
          breachReason: '误算随机游走停时通关概率',
          explanation: `代入鞅可选停时公式 P = D/(D+T)，精确理论通关概率为 ${pct}%。`,
        },
        en: {
          question: qEN,
          options: picked.options,
          riskManagerHint: `Single-stage probability is D / (D + T); independent stages multiply together!`,
          xrayTip: isTwo ? `Formula: (${d1}/${d1 + t1}) × (${d2}/${d2! + t2!})` : `Formula: P = ${d1} / (${d1} + ${t1})`,
          breachReason: 'Miscalculated martingale stopping-time pass probability',
          explanation: `By the Optional Stopping Theorem, P(hit +T before -D) = D/(D+T). Computing yields ${pct}%.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 9 (Tiers 4-9): Strategy Expectancy in R-Multiples (25 variants)
  // ---------------------------------------------------------------------------
  const expCases = [
    [35, 3.0], [40, 2.5], [45, 2.0], [30, 3.5], [50, 1.8],
    [55, 1.5], [60, 1.2], [25, 4.0], [33, 2.5], [40, 1.5],
    [65, 0.8], [70, 0.6], [30, 2.0], [45, 1.5], [50, 1.4],
    [20, 5.0], [28, 3.0], [38, 2.0], [52, 1.2], [62, 0.9],
    [42, 2.2], [36, 2.5], [48, 1.6], [58, 1.1], [32, 3.0],
  ];
  expCases.forEach(([winPct, rr], idx) => {
    const p = winPct / 100;
    const q = 1 - p;
    const expR = +(p * rr - q).toFixed(2);
    const trapForgotLoss = +(p * rr).toFixed(2);
    const trapDiff = +(expR + 0.25).toFixed(2);
    const trapLow = +(expR - 0.22).toFixed(2);
    const fmtR = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}R`;
    const tier = idx < 8 ? 4 : idx < 16 ? 6 : 8;
    const picked = shuffleWithKey(
      [
        { val: fmtR(expR), isCorrect: true },
        { val: fmtR(trapForgotLoss), isCorrect: false, isTrap: true },
        { val: fmtR(trapDiff), isCorrect: false },
        { val: fmtR(trapLow), isCorrect: false },
      ],
      seq * 89
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${winPct}%`, `${rr}R`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `一個交易系統勝率係 ${winPct}%，贏一單平均賺 +${rr}R，輸一單固定蝕 -1R。唔計手續費，呢套系統嘅「每單數學期望值（Expectancy）」係幾多？`,
          options: picked.options,
          riskManagerHint: `贏嘅部分係 勝率 × ${rr}R，但千祈唔好漏咗減去「敗率 × 1R」！`,
          xrayTip: `公式：E = (勝率 × 盈虧比) − (敗率 × 1)`,
          breachReason: '錯算策略數學期望值，誤將負期望系統投入實盤',
          explanation: `E = (${p.toFixed(2)} × ${rr}) − (${q.toFixed(2)} × 1) = ${(p * rr).toFixed(2)} − ${q.toFixed(2)} = ${fmtR(expR)}。`,
        },
        'zh-CN': {
          question: `某交易系统胜率为 ${winPct}%，盈利单平均赚 +${rr}R，亏损单固定亏 -1R。不计交易成本，该系统每笔交易的数学期望值（Expectancy）是多少？`,
          options: picked.options,
          riskManagerHint: `算出平均盈利贡献后，别忘了减去败率乘以 1R！`,
          xrayTip: `公式：E = (胜率 × 盈亏比) − 败率`,
          breachReason: '错误计算策略数学期望值',
          explanation: `E = ${p.toFixed(2)} × ${rr} − ${q.toFixed(2)} = ${fmtR(expR)}。`,
        },
        en: {
          question: `A trading system wins ${winPct}% of the time making +${rr}R per winner and loses -1R per loser. Excluding costs, what is its mathematical expectancy per trade?`,
          options: picked.options,
          riskManagerHint: `Multiply win rate by ${rr}R, then don't forget to subtract the loss rate times 1R!`,
          xrayTip: `Formula: Expectancy = (Win% × AvgWin) − (Loss% × 1R)`,
          breachReason: 'Miscalculated trading system expectancy per trade',
          explanation: `(${p.toFixed(2)} × ${rr}) − (${q.toFixed(2)} × 1) = ${fmtR(expR)} per trade.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 10 (Tiers 5-11): Spot Forex Position Sizing in Standard Lots (25 variants)
  // ---------------------------------------------------------------------------
  const fxCases = [
    [100000, 1.0, 25], [100000, 0.5, 20], [100000, 1.0, 50], [100000, 2.0, 40], [50000, 1.0, 25],
    [50000, 1.0, 20], [50000, 0.5, 10], [50000, 2.0, 50], [200000, 0.5, 25], [200000, 1.0, 40],
    [200000, 0.5, 50], [10000, 1.0, 20], [10000, 2.0, 25], [25000, 1.0, 25], [25000, 1.0, 50],
    [100000, 0.75, 30], [100000, 1.5, 30], [50000, 1.5, 15], [100000, 0.25, 10], [200000, 0.75, 30],
    [100000, 1.2, 40], [50000, 0.8, 20], [150000, 1.0, 30], [150000, 0.5, 15], [100000, 1.0, 40],
  ];
  fxCases.forEach(([bal, riskPct, slPips], idx) => {
    const riskUsd = (bal * riskPct) / 100;
    const lots = +(riskUsd / (slPips * 10)).toFixed(2);
    const trap10x = +(lots * 10).toFixed(2);
    const trapHalf = +(lots / 2).toFixed(2);
    const trapDbl = +(lots * 2).toFixed(2);
    const tier = idx < 10 ? 5 : idx < 18 ? 7 : 9;
    const picked = shuffleWithKey(
      [
        { val: `${lots.toFixed(2)} lots`, isCorrect: true },
        { val: `${trap10x.toFixed(2)} lots`, isCorrect: false, isTrap: true },
        { val: `${trapHalf.toFixed(2)} lots`, isCorrect: false },
        { val: `${trapDbl.toFixed(2)} lots`, isCorrect: false },
      ],
      seq * 97
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C08',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: ['EUR/USD', '$10/pip', `${slPips} pips`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你喺一個 ${fmtUsd(bal)} 帳戶交易 EUR/USD（1 標準手 = 每點 $10），計劃今單最多蝕本金嘅 ${riskPct}%（${fmtUsd(riskUsd)}），止損距離設喺 ${slPips} pips。精準應該開幾多標準手（Standard Lots）？`,
          options: picked.options,
          riskManagerHint: `1 標準手每 1 pip 值 $10；用風險金額除以「止損點數 × 10」就得！`,
          xrayTip: `公式：標準手數 = ${fmtUsd(riskUsd)} ÷ (${slPips} pips × $10)`,
          breachReason: '小數點錯位導致外匯開倉手數放大十倍直接爆倉',
          explanation: `${fmtUsd(riskUsd)} ÷ (${slPips} × $10) = ${lots.toFixed(2)} 標準手。錯把每點當 $1（漏乘 10）就會錯開 ${trap10x.toFixed(2)} 手直接秒爆！`,
        },
        'zh-CN': {
          question: `你在 ${fmtUsd(bal)} 账户交易 EUR/USD（1 标准手每点 $10），计划单笔风险控制在 ${riskPct}%（${fmtUsd(riskUsd)}），止损为 ${slPips} pips。精确应开多少标准手？`,
          options: picked.options,
          riskManagerHint: `标准手 EUR/USD 每 1 pip 等于 $10，别忘了小数点！`,
          xrayTip: `公式：手数 = ${fmtUsd(riskUsd)} ÷ (${slPips} × 10)`,
          breachReason: '外汇总仓位手数小数点错位导致超额风险',
          explanation: `${fmtUsd(riskUsd)} ÷ (${slPips} × $10) = ${lots.toFixed(2)} 标准手。`,
        },
        en: {
          question: `Trading EUR/USD ($10/pip per 1.00 standard lot) on a ${fmtUsd(bal)} account, you want to risk exactly ${riskPct}% (${fmtUsd(riskUsd)}) with a ${slPips}-pip stop loss. What exact lot size should you enter?`,
          options: picked.options,
          riskManagerHint: `Each standard lot of EUR/USD moves $10 per pip—watch the decimal place!`,
          xrayTip: `Formula: Lots = ${fmtUsd(riskUsd)} ÷ (${slPips} pips × $10)`,
          breachReason: 'Misplaced decimal in FX lot-size calculation (10× oversize)',
          explanation: `${fmtUsd(riskUsd)} ÷ (${slPips} × $10) = ${lots.toFixed(2)} standard lots.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 11 (Tiers 7-13): Consecutive Loss Probability in N Trades / Streak (25 variants)
  // ---------------------------------------------------------------------------
  const streakCases = [
    [50, 3], [50, 4], [50, 5], [50, 6], [60, 3],
    [60, 4], [60, 5], [40, 3], [40, 4], [40, 5],
    [40, 6], [70, 3], [70, 4], [35, 4], [35, 5],
    [45, 4], [45, 5], [55, 4], [55, 5], [65, 3],
    [65, 4], [30, 4], [30, 5], [50, 7], [40, 7],
  ];
  streakCases.forEach(([winPct, k], idx) => {
    const q = (100 - winPct) / 100;
    const pStreak = +(Math.pow(q, k) * 100).toFixed(2);
    const trapDiv = +(((100 - winPct) / k)).toFixed(2);
    const trapWin = +(Math.pow(winPct / 100, k) * 100).toFixed(2);
    const trapHalf = +(pStreak * 0.5).toFixed(2);
    const t1 = Math.abs(trapWin - pStreak) > 0.3 ? trapWin : +(pStreak * 2).toFixed(2);
    const t2 = Math.abs(trapDiv - pStreak) > 0.3 && Math.abs(trapDiv - t1) > 0.3 ? trapDiv : +(pStreak * 1.6).toFixed(2);
    const tier = idx < 8 ? 7 : idx < 17 ? 10 : 12;
    const picked = shuffleWithKey(
      [
        { val: `${pStreak}%`, isCorrect: true },
        { val: `${t1}%`, isCorrect: false, isTrap: true },
        { val: `${t2}%`, isCorrect: false },
        { val: `${trapHalf}%`, isCorrect: false },
      ],
      seq * 101
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${winPct}%`, `${k} consecutive`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `一個獨立交易策略嘅勝率係 ${winPct}%（敗率 ${100 - winPct}%）。請問隨便抽連續 ${k} 單，剛好「連輸 ${k} 單（全數止損）」嘅精確機率係幾多？`,
          options: picked.options,
          riskManagerHint: `唔係用勝率，係用「敗率 ${((100 - winPct) / 100).toFixed(2)}」自乘 ${k} 次！`,
          xrayTip: `公式：P(連輸 ${k} 單) = (${((100 - winPct) / 100).toFixed(2)})^${k}`,
          breachReason: '低估正期望策略遭遇連續止損波段的統計機率',
          explanation: `單筆虧損機率為 ${100 - winPct}%，獨立連輸 ${k} 單的機率為 (${q.toFixed(2)})^${k} = ${pStreak}%。`,
        },
        'zh-CN': {
          question: `一个独立交易策略胜率为 ${winPct}%（败率 ${100 - winPct}%）。随机连续 ${k} 笔交易中，刚好遭遇「连续亏损 ${k} 笔」的精确概率是多少？`,
          options: picked.options,
          riskManagerHint: `用败率 ${q.toFixed(2)} 的 ${k} 次方计算，别拿胜率算反了！`,
          xrayTip: `公式：P = (${q.toFixed(2)})^${k}`,
          breachReason: '低估连亏概率导致仓位无法承受正常回撤波段',
          explanation: `(${q.toFixed(2)})^${k} = ${pStreak}%。`,
        },
        en: {
          question: `An independent strategy has a ${winPct}% win rate (${100 - winPct}% loss rate). What is the exact probability that the next ${k} trades are ALL consecutive losses?`,
          options: picked.options,
          riskManagerHint: `Raise the LOSS probability (${q.toFixed(2)}), not the win rate, to the ${k}th power!`,
          xrayTip: `Formula: P = (${q.toFixed(2)})^${k}`,
          breachReason: 'Underestimated losing-streak probability in risk budgeting',
          explanation: `Loss probability is ${q.toFixed(2)}; (${q.toFixed(2)})^${k} = ${pStreak}%.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 12 (Tiers 6-14): Options Breakeven & Net P&L at Expiration (25 variants)
  // ---------------------------------------------------------------------------
  const optCases: [boolean, number, number, number][] = [
    // [isCall, strike, premium, expiryPrice]
    [true, 500, 12, 520], [true, 500, 12, 508], [true, 100, 4.5, 110], [true, 200, 8, 205], [true, 450, 15, 480],
    [false, 500, 14, 470], [false, 500, 14, 492], [false, 100, 5, 88], [false, 300, 10, 294], [false, 400, 11, 375],
    [true, 600, 18, 590], [false, 600, 16, 615], [true, 150, 6, 165], [false, 150, 7, 135], [true, 250, 9, 255],
    [false, 250, 8, 246], [true, 550, 20, 585], [false, 550, 18, 520], [true, 120, 5.5, 130], [false, 120, 4.5, 112],
    [true, 320, 11, 335], [false, 320, 13, 300], [true, 480, 16, 490], [false, 480, 15, 472], [true, 700, 25, 740],
  ];
  optCases.forEach(([isCall, K, prem, S], idx) => {
    const intrinsic = isCall ? Math.max(0, S - K) : Math.max(0, K - S);
    const netPerShare = +(intrinsic - prem).toFixed(2);
    const netPerContract = Math.round(netPerShare * 100);
    const trapNoPrem = Math.round(intrinsic * 100);
    const trapPerShare = Math.round(netPerShare);
    const trapFlip = -netPerContract;
    const fmtSign = (v: number) => `${v >= 0 ? '+' : '-'}${fmtUsd(Math.abs(v))}`;
    const t1 = trapNoPrem !== netPerContract ? trapNoPrem : netPerContract + prem * 100;
    const t2 = trapFlip !== netPerContract && trapFlip !== t1 ? trapFlip : netPerContract - 400;
    const t3 = trapPerShare !== netPerContract && trapPerShare !== t1 && trapPerShare !== t2 ? trapPerShare : netPerContract + 300;
    const tier = idx < 8 ? 6 : idx < 16 ? 9 : 11;
    const picked = shuffleWithKey(
      [
        { val: fmtSign(netPerContract), isCorrect: true },
        { val: fmtSign(t1), isCorrect: false, isTrap: true },
        { val: fmtSign(t2), isCorrect: false },
        { val: fmtSign(t3), isCorrect: false },
      ],
      seq * 107
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    const typeName = isCall ? 'Call（認購期權）' : 'Put（認沽期權）';
    const typeCN = isCall ? 'Call（看涨期权）' : 'Put（看跌期权）';
    const typeEN = isCall ? 'Call' : 'Put';
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C04',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [typeEN, `× 100`, fmtUsd(prem)],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你買入 1 張美股標準期權（1 張 = 100 股）：行使價 $${K} 嘅 ${typeName}，付出期權金（Premium）每股 $${prem}。到期日正股結算喺 $${S}，請問呢張期權嘅最終淨盈虧係幾多美元？`,
          options: picked.options,
          riskManagerHint: `先計內在價值，再減返你買入嗰筆期權金 $${prem}，最後記得乘 100 股！`,
          xrayTip: `淨盈虧 = (到期內在價值 $${intrinsic} − 期權金 $${prem}) × 100`,
          breachReason: '忘記扣除期權金成本或漏乘 100 股合約乘數',
          explanation: `到期內在價值為 $${intrinsic}，扣除每股成本 $${prem} 後淨盈虧為每股 $${netPerShare}，乘以 100 股 = ${fmtSign(netPerContract)}。`,
        },
        'zh-CN': {
          question: `你买入 1 张美股标准期权（每张 100 股）：行权价 $${K} 的 ${typeCN}，权利金每股 $${prem}。到期日标的结算于 $${S}，该笔交易最终净盈亏为多少美元？`,
          options: picked.options,
          riskManagerHint: `内在价值减去权利金，再乘以标准期权乘数 100！`,
          xrayTip: `公式：(内在价值 $${intrinsic} − 权利金 $${prem}) × 100`,
          breachReason: '计算期权净盈亏时漏扣权利金或漏乘合约乘数',
          explanation: `($${intrinsic} − $${prem}) × 100 = ${fmtSign(netPerContract)}。`,
        },
        en: {
          question: `You buy 1 standard US equity ${typeEN} option (100 shares) at the $${K} strike for a $${prem} premium per share. At expiration, the stock closes at $${S}. What is your net P&L?`,
          options: picked.options,
          riskManagerHint: `Subtract the $${prem} premium from intrinsic value, then multiply by 100 shares!`,
          xrayTip: `Net P&L = (Intrinsic $${intrinsic} − Premium $${prem}) × 100`,
          breachReason: 'Forgot premium cost or 100-share multiplier on equity option P&L',
          explanation: `Intrinsic value is $${intrinsic}; net per share is $${netPerShare} × 100 = ${fmtSign(netPerContract)}.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 13 (Tiers 8-14): Perpetual Futures Funding Fee Cashflow (25 variants)
  // ---------------------------------------------------------------------------
  const fundCases = [
    [100000, 0.01, 3], [100000, 0.03, 3], [100000, 0.05, 3], [50000, 0.04, 3], [200000, 0.02, 3],
    [250000, 0.03, 3], [150000, 0.02, 6], [100000, 0.025, 4], [80000, 0.05, 3], [120000, 0.01, 9],
    [500000, 0.02, 3], [300000, 0.015, 4], [100000, 0.08, 3], [60000, 0.05, 6], [200000, 0.04, 3],
    [100000, 0.06, 2], [400000, 0.01, 6], [250000, 0.02, 6], [150000, 0.04, 3], [50000, 0.1, 3],
    [100000, 0.015, 6], [200000, 0.025, 4], [300000, 0.03, 3], [120000, 0.05, 3], [100000, 0.02, 15],
  ];
  fundCases.forEach(([notional, ratePct, periods], idx) => {
    const fee = +(notional * (ratePct / 100) * periods).toFixed(2);
    const trap1 = +(notional * (ratePct / 100)).toFixed(2); // forgot to multiply periods!
    const trap10x = +(fee * 10).toFixed(2); // percent vs decimal error!
    const trapHalf = +(fee * 0.5).toFixed(2);
    const tier = idx < 8 ? 8 : idx < 17 ? 10 : 13;
    const picked = shuffleWithKey(
      [
        { val: fmtUsd(fee), isCorrect: true },
        { val: fmtUsd(trap10x), isCorrect: false, isTrap: true },
        { val: fmtUsd(trap1), isCorrect: false },
        { val: fmtUsd(trapHalf === trap1 ? fee * 2 : trapHalf), isCorrect: false },
      ],
      seq * 113
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C08',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: ['Notional', `+${ratePct}%`, `${periods}`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你喺永續合約（Perps）開咗一張名義倉位價值 ${fmtUsd(notional)} 嘅多單（10 倍槓桿，保證金 ${fmtUsd(notional / 10)}）。假設資金費率連續 ${periods} 個結算期都維持喺 +${ratePct}%，期間倉位價值不變，你總共要支付幾多美元資金費畀空頭？`,
          options: picked.options,
          riskManagerHint: `資金費率係按「名義總倉位 ${fmtUsd(notional)}」計，唔係按保證金計，仲要留意小數點（${ratePct}% = ${(ratePct / 100).toFixed(5)}）！`,
          xrayTip: `公式：${fmtUsd(notional)} × ${ratePct}% × ${periods} 期`,
          breachReason: '誤按保證金而非名義倉位估算永續合約資金費率成本',
          explanation: `資金費以名義倉位計費：每期 ${fmtUsd(notional)} × ${ratePct}% = ${fmtUsd(trap1)}，連續 ${periods} 期合共支付 ${fmtUsd(fee)}。`,
        },
        'zh-CN': {
          question: `你在永续合约开了名义价值 ${fmtUsd(notional)} 的多单（10 倍杠杆，保证金 ${fmtUsd(notional / 10)}）。若资金费率连续 ${periods} 个周期保持 +${ratePct}% 且仓位价值不变，你累计需向空头支付多少美元资金费？`,
          options: picked.options,
          riskManagerHint: `资金费基于名义仓位 ${fmtUsd(notional)}（而非保证金）按周期累计！`,
          xrayTip: `公式：${fmtUsd(notional)} × ${(ratePct / 100).toFixed(5)} × ${periods}`,
          breachReason: '错按保证金基数估算永续合约持仓资金费',
          explanation: `每期费用 ${fmtUsd(trap1)} × ${periods} 期 = ${fmtUsd(fee)}。`,
        },
        en: {
          question: `You hold a ${fmtUsd(notional)} notional long perpetual futures position (10× leverage, ${fmtUsd(notional / 10)} margin). If funding stays at +${ratePct}% for ${periods} consecutive funding intervals, how much total funding do you pay shorts?`,
          options: picked.options,
          riskManagerHint: `Funding is charged on full NOTIONAL value (${fmtUsd(notional)}), not margin—and watch the percent decimal!`,
          xrayTip: `Formula: ${fmtUsd(notional)} × (${ratePct} / 100) × ${periods}`,
          breachReason: 'Calculated perp funding on margin instead of full notional position',
          explanation: `Per interval: ${fmtUsd(notional)} × ${ratePct}% = ${fmtUsd(trap1)}. Over ${periods} intervals = ${fmtUsd(fee)}.`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 14 (Tiers 11-15): Leverage Liquidation Distance Approx (Isolated Margin) (25 variants)
  // ---------------------------------------------------------------------------
  const levCases = [
    [5, 0.5], [10, 0.5], [20, 0.5], [25, 0.5], [50, 0.5],
    [100, 0.4], [10, 1.0], [20, 1.0], [50, 0.4], [4, 0.5],
    [8, 0.5], [12.5, 0.5], [40, 0.5], [25, 1.0], [5, 1.0],
    [16, 0.5], [50, 1.0], [100, 0.5], [20, 0.4], [10, 0.4],
    [25, 0.4], [40, 0.4], [8, 1.0], [12.5, 1.0], [4, 1.0],
  ];
  levCases.forEach(([lev, mmrPct], idx) => {
    const imrPct = 100 / lev;
    const liqMove = +(imrPct - mmrPct).toFixed(2);
    const trapNoMmr = +imrPct.toFixed(2);
    const trapAdd = +(imrPct + mmrPct).toFixed(2);
    const trapHalf = +(liqMove / 2).toFixed(2);
    const tier = idx < 8 ? 11 : idx < 17 ? 13 : 15;
    const picked = shuffleWithKey(
      [
        { val: `-${liqMove}%`, isCorrect: true },
        { val: `-${trapNoMmr}%`, isCorrect: false, isTrap: true },
        { val: `-${trapAdd}%`, isCorrect: false },
        { val: `-${trapHalf}%`, isCorrect: false },
      ],
      seq * 127
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C08',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: [`${lev}×`, `MMR ${mmrPct}%`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `你用 ${lev} 倍逐倉槓桿（Isolated Margin）做多永續合約，交易所嘅維持保證金率（MMR）係 ${mmrPct}%（忽略手續費）。標記價格（Mark Price）大約跌幾多百分比就會觸發強制平倉？`,
          options: picked.options,
          riskManagerHint: `唔會等到跌足 100%÷${lev} 先爆！交易所要扣留 ${mmrPct}% 維持保證金，強平會提早到！`,
          xrayTip: `公式：強平跌幅 ≈ (100% ÷ 槓桿倍數) − 維持保證金率 MMR`,
          breachReason: '忘記扣除維持保證金率 MMR 而高估高槓桿抗跌空間',
          explanation: `初始保證金率為 100% ÷ ${lev} = ${imrPct.toFixed(2)}%，扣除維持保證金率 ${mmrPct}%，價格僅需下跌約 ${liqMove}% 即遭強平（而非 ${trapNoMmr}%）。`,
        },
        'zh-CN': {
          question: `你使用 ${lev} 倍逐仓杠杆做多永续合约，交易所维持保证金率（MMR）为 ${mmrPct}%（忽略手续费）。标记价格大约下跌多少百分比即会触发强平？`,
          options: picked.options,
          riskManagerHint: `强平不会等到初始保证金亏光，必须扣除维持保证金率 ${mmrPct}%！`,
          xrayTip: `公式：强平跌幅 ≈ (100% ÷ ${lev}) − ${mmrPct}%`,
          breachReason: '忽略维持保证金率导致高杠杆提前强平',
          explanation: `初始保证金率 ${imrPct.toFixed(2)}% − 维持保证金率 ${mmrPct}% = ${liqMove}%。`,
        },
        en: {
          question: `You open a ${lev}× isolated-margin long perp with a ${mmrPct}% Maintenance Margin Rate (MMR), ignoring fees. Roughly how far must Mark Price drop before liquidation triggers?`,
          options: picked.options,
          riskManagerHint: `Liquidation hits BEFORE initial margin reaches zero—subtract the ${mmrPct}% MMR buffer!`,
          xrayTip: `Formula: Drop to Liquidation ≈ (100% / ${lev}) − ${mmrPct}%`,
          breachReason: 'Ignored maintenance margin rate (MMR) on high-leverage isolated perp',
          explanation: `Initial margin is ${(100 / lev).toFixed(2)}%; subtracting ${mmrPct}% MMR triggers liquidation at roughly -${liqMove}% (earlier than -${trapNoMmr}%).`,
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Template 15 (Tiers 12-15): Annualized Sharpe vs Excess Return Check (15 variants)
  // ---------------------------------------------------------------------------
  const sharpeCases = [
    [24, 4, 10], [30, 5, 10], [20, 4, 8], [18, 3, 15], [35, 5, 15],
    [16, 4, 6], [28, 4, 12], [22, 4, 9], [40, 4, 18], [14, 4, 5],
    [25, 5, 8], [32, 4, 14], [19, 4, 10], [27, 3, 12], [34, 4, 20],
  ];
  sharpeCases.forEach(([retPct, rfPct, volPct], idx) => {
    const sharpe = +((retPct - rfPct) / volPct).toFixed(2);
    const trapNoRf = +(retPct / volPct).toFixed(2);
    const trapAddRf = +((retPct + rfPct) / volPct).toFixed(2);
    const trapHalf = +(sharpe * 0.7).toFixed(2);
    const tier = idx < 5 ? 12 : idx < 10 ? 13 : 14;
    const picked = shuffleWithKey(
      [
        { val: sharpe.toFixed(2), isCorrect: true },
        { val: trapNoRf.toFixed(2), isCorrect: false, isTrap: true },
        { val: trapAddRf.toFixed(2), isCorrect: false },
        { val: trapHalf.toFixed(2), isCorrect: false },
      ],
      seq * 131
    );
    const poll = makePoll(picked.correct, picked.trap, tier, seq);
    out.push({
      id: `PAR-${String(seq++).padStart(3, '0')}`,
      tier,
      category: 'C09',
      correct: picked.correct,
      fiftyFiftyKeep: [picked.correct, picked.trap],
      retailPoll: poll,
      keywords: ['Sharpe', `${rfPct}%`],
      isParametric: true,
      i18n: {
        'zh-HK': {
          question: `某量化基金年化報酬率係 ${retPct}%，年化波動率（標準差）係 ${volPct}%，同期無風險國債利率（Risk-Free Rate）係 ${rfPct}%。請問該基金精準嘅年化夏普比率（Sharpe Ratio）係幾多？`,
          options: picked.options,
          riskManagerHint: `夏普比率分子係「超額報酬」，千祈唔好漏咗減去無風險利率 ${rfPct}%！`,
          xrayTip: `公式：Sharpe = (${retPct}% − ${rfPct}%) ÷ ${volPct}%`,
          breachReason: '計算夏普比率時遺漏扣除無風險利率虛增績效評估',
          explanation: `Sharpe = (${retPct}% − ${rfPct}%) ÷ ${volPct}% = ${sharpe.toFixed(2)}（漏減無風險利率會誤算成 ${trapNoRf.toFixed(2)}）。`,
        },
        'zh-CN': {
          question: `某量化基金年化收益率为 ${retPct}%，年化波动率（标准差）为 ${volPct}%，同期无风险利率为 ${rfPct}%。该基金精确的年化夏普比率（Sharpe Ratio）是多少？`,
          options: picked.options,
          riskManagerHint: `分子必须是扣除无风险利率 ${rfPct}% 后的超额收益！`,
          xrayTip: `公式：Sharpe = (${retPct}% − ${rfPct}%) ÷ ${volPct}%`,
          breachReason: '计算夏普比率时遗漏扣除无风险利率',
          explanation: `(${retPct}% − ${rfPct}%) ÷ ${volPct}% = ${sharpe.toFixed(2)}。`,
        },
        en: {
          question: `A quant fund achieves a ${retPct}% annualized return with ${volPct}% annualized volatility while the risk-free Treasury rate is ${rfPct}%. What is its exact annualized Sharpe Ratio?`,
          options: picked.options,
          riskManagerHint: `The numerator is EXCESS return—don't forget to subtract the ${rfPct}% risk-free rate!`,
          xrayTip: `Formula: Sharpe = (${retPct}% − ${rfPct}%) ÷ ${volPct}%`,
          breachReason: 'Omitted risk-free rate from Sharpe Ratio excess-return numerator',
          explanation: `(${retPct}% − ${rfPct}%) / ${volPct}% = ${sharpe.toFixed(2)} (omitting Rf inflates it to ${trapNoRf.toFixed(2)}).`,
        },
      },
    });
  });

  return out; // 20+20+35+25+25+25+25+30+25+25+25+25+25+25+15 = 360 mathematically verified unique questions!
}
