import type { ChineseScript, LangCode } from '../types';
import { UI_STRINGS } from '../i18n/uiStrings';
import { formatChinese } from '../i18n/chineseScript';

export interface ResultSummary {
  outcome: 'legend' | 'walkaway' | 'breach';
  finalPrizeUsd: number;
  tiersCleared: number;
  shakenOutCount: number;
  badges: string[];
  breachReason?: string;
  missedQuestionId?: string;
  lang: LangCode;
  script: ChineseScript;
}

/**
 * Renders a 1080x1350 Propfirms Drama v5 editorial PNG card for viral X / Discord / Telegram sharing
 */
export function downloadResultCardPNG(summary: ResultSummary): void {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const ui = UI_STRINGS[summary.lang];
  const tc = (s: string) => formatChinese(s, summary.lang, summary.script);
  const isBreach = summary.outcome === 'breach';
  const accent = isBreach ? '#ff6f6f' : summary.outcome === 'legend' ? '#f6b93b' : '#36d896';

  // Obsidian background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#090c11');
  bgGrad.addColorStop(1, '#05070a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle top glow
  const rad = ctx.createRadialGradient(W / 2, 120, 20, W / 2, 120, 620);
  rad.addColorStop(0, isBreach ? 'rgba(255,111,111,0.18)' : 'rgba(246,185,59,0.2)');
  rad.addColorStop(1, 'rgba(7,9,12,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // Hairline outer frame
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  // Top gold/status rule
  ctx.fillStyle = accent;
  ctx.fillRect(48, 48, W - 96, 8);

  // Kicker
  ctx.fillStyle = '#8c97a8';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('PROPFIRMS DRAMA · 3D RISK COMMITTEE BROADCAST', 92, 118);

  // Stamp Box
  const stampText = tc(
    summary.outcome === 'legend'
      ? ui.legendStamp
      : summary.outcome === 'walkaway'
        ? ui.payoutStamp
        : ui.breachStamp
  );
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(92, 152, W - 184, 72);
  ctx.fillStyle = accent;
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillText(stampText, 116, 198);

  // Big Allocation Figure
  ctx.fillStyle = '#8c97a8';
  ctx.font = '600 24px -apple-system, "PingFang HK", sans-serif';
  ctx.fillText(tc(ui.finalAllocation).toUpperCase(), 92, 294);

  ctx.fillStyle = '#f1f3f6';
  ctx.font = '700 118px "JetBrains Mono", monospace';
  ctx.fillText('$' + summary.finalPrizeUsd.toLocaleString('en-US'), 88, 412);

  // Rank Badge
  const rankObj = ui.ranks.find((r) => summary.tiersCleared >= r.minTier) || ui.ranks[ui.ranks.length - 1];
  ctx.fillStyle = '#f6b93b';
  ctx.font = '700 42px -apple-system, "PingFang HK", sans-serif';
  ctx.fillText(tc(rankObj.title), 92, 492);

  // Metric Boxes
  const drawBox = (x: number, y: number, w: number, h: number, label: string, val: string) => {
    ctx.fillStyle = '#10141a';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#8c97a8';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(label, x + 24, y + 42);
    ctx.fillStyle = '#f1f3f6';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText(val, x + 24, y + 102);
  };
  drawBox(92, 540, 428, 134, tc(ui.tierReached), `${summary.tiersCleared} / 15`);
  drawBox(560, 540, 428, 134, tc(ui.shakenOutCount), `${summary.shakenOutCount}`);

  // Compliance Breach Reason / Notes Card
  ctx.fillStyle = '#10141a';
  ctx.fillRect(92, 712, W - 184, 270);
  ctx.strokeStyle = isBreach ? 'rgba(255,111,111,0.45)' : 'rgba(54,216,150,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 712, W - 184, 270);

  ctx.fillStyle = accent;
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText(
    isBreach
      ? `${tc(ui.breachClauseLabel)} (${summary.missedQuestionId || 'RISK'})`
      : 'DESK PERFORMANCE SUMMARY',
    120,
    760
  );

  const note = tc(
    summary.breachReason ||
      (summary.lang === 'zh-HK'
        ? '成功守住風控紀律，冇俾主持人同魔鬼條款陰到！'
        : summary.lang === 'zh-CN'
          ? '成功守住风控纪律，没有被主持人和魔鬼条款坑到！'
          : 'Maintained strict institutional risk discipline across the Risk Committee hot seat.')
  );
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 30px -apple-system, "PingFang HK", sans-serif';
  wrapText(ctx, note, 120, 816, W - 240, 44);

  // Achievements / Badges
  if (summary.badges.length > 0) {
    ctx.fillStyle = '#f6b93b';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText('BADGES: ' + summary.badges.join('  •  '), 92, 1044);
  }

  // Bottom Traffic-Loop Footer -> propfirmsdrama.com
  ctx.fillStyle = '#141922';
  ctx.fillRect(48, H - 220, W - 96, 172);
  ctx.fillStyle = '#f6b93b';
  ctx.font = '700 38px "Barlow Condensed", sans-serif';
  ctx.fillText('PROPFIRMSDRAMA.COM', 92, H - 142);
  ctx.fillStyle = '#b0bac7';
  ctx.font = '500 24px -apple-system, "PingFang HK", sans-serif';
  ctx.fillText(
    tc(
      summary.lang === 'en'
        ? 'Can you survive 15 PropFirm & Trading traps? Compare verified rules & promos.'
        : summary.lang === 'zh-CN'
          ? '你扛得住几关不爆仓？即上 propfirmsdrama.com 查核实规则与专属折扣码'
          : '你頂得住幾多關唔爆倉？即上 propfirmsdrama.com 查核實規則與專屬折扣碼'
    ),
    92,
    H - 92
  );

  const link = document.createElement('a');
  link.download = `pfd-millionaire-${summary.outcome}-${summary.finalPrizeUsd}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const chars = Array.from(text);
  let line = '';
  let cy = y;
  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, cy);
      line = chars[i];
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}
