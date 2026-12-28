import * as OpenCC from 'opencc-js';
import type { ChineseScript, LangCode } from '../types';

const cnToHkRaw = OpenCC.Converter({ from: 'cn', to: 'hk' });
const hkToCnRaw = OpenCC.Converter({ from: 'hk', to: 'cn' });

const MAX_CACHE = 4000;
const cache = new Map<string, string>();

function normalizeTraditionalFinance(text: string): string {
  return text
    .replace(/\u6237/g, '戶') // Normalize HK variant 户 -> 戶
    .replace(/賬戶/g, '帳戶')
    .replace(/賬號/g, '帳號')
    .replace(/裏面/g, '裡面')
    .replace(/「/g, '「')
    .replace(/“([^”\n]+)”/g, '「$1」')
    .replace(/‘([^’\n]+)’/g, '『$1』');
}

function normalizeSimplifiedFinance(text: string): string {
  return text
    .replace(/帐户/g, '账户')
    .replace(/帐号/g, '账号')
    .replace(/「([^」\n]+)」/g, '“$1”')
    .replace(/『([^』\n]+)』/g, '‘$1’');
}

/**
 * Formats any text into the user's chosen Chinese script ('hant' = 繁體, 'hans' = 简体).
 * - English ('en') passes through untouched.
 * - 'zh-HK' source is already Traditional -> only converts when user picks 'hans'.
 * - 'zh-CN' source is Simplified -> converts via phrase-level OpenCC when user picks 'hant' (default!).
 */
export function formatChinese(text: string, lang: LangCode, script: ChineseScript): string {
  if (!text || lang === 'en') return text;

  const needsS2T = lang === 'zh-CN' && script === 'hant';
  const needsT2S = lang === 'zh-HK' && script === 'hans';
  if (!needsS2T && !needsT2S) return text;

  const key = `${needsS2T ? 'T' : 'S'}:${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  const out = needsS2T
    ? normalizeTraditionalFinance(cnToHkRaw(text))
    : normalizeSimplifiedFinance(hkToCnRaw(text));

  if (cache.size >= MAX_CACHE) cache.clear();
  cache.set(key, out);
  return out;
}
