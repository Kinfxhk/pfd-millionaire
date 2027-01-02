import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { highlightPrompt, stripMarkdown } from '../src/engine/keywords.ts';

const hl = (s) => `<span class="kw-hl">${s}</span>`;

test('keywords do not match inside other words or numbers', () => {
  assert.equal(highlightPrompt('Price moves on ES from 24% to 4%', ['ES', '4%']), `Price moves on ${hl('ES')} from 24% to ${hl('4%')}`);
  assert.equal(highlightPrompt('MCL and CL', ['MCL', 'CL']), `${hl('MCL')} and ${hl('CL')}`);
  assert.equal(highlightPrompt('quantitative quant model', ['quant']), `quantitative ${hl('quant')} model`);
  assert.equal(highlightPrompt('Manage $1M with 50K and 1.5D', ['$1', '50', '1.5']), `Manage ${hl('$1M')} with ${hl('50K')} and ${hl('1.5D')}`);
});

test('uppercase acronyms do not match lowercase words or plurals', () => {
  assert.match(highlightPrompt('mess pros 「靜態回撤」', ['MES', 'PRO']), /kw-hl">靜態回撤/);
  assert.ok(!highlightPrompt('mess pros 「靜態回撤」', ['MES', 'PRO']).includes(`${hl('mess')}`));
  assert.equal(highlightPrompt('Trade MESs and ETFs', ['MES', 'ETF']), `Trade ${hl('MESs')} and ${hl('ETFs')}`);
});

test('fallback cues are not starved by earlier rejected fragments', () => {
  const out = highlightPrompt('甲a11 乙b12 丙c13 丁d14 戊e15 己f16 庚g17 辛h18 必須 ES', []);
  assert.ok(out.includes(hl('ES')));
  assert.ok(out.includes(hl('必須')));
});

test('falls back when no keyword appears in the prompt', () => {
  assert.match(highlightPrompt('考一個「靜態回撤」考核', ['Static Drawdown']), /kw-hl">靜態回撤/);
  assert.match(highlightPrompt('a static-drawdown eval', ['Static Drawdown']), /kw-hl">static-drawdown/);
});

test('prompt text stays escaped', () => {
  assert.ok(!highlightPrompt('<b>ES</b>', ['ES']).includes('<b>'));
});

test('markdown markers are removed', () => {
  assert.equal(stripMarkdown('**bold** and `code`, f*'), 'bold and code, f*');
});

test('nearly every curated prompt gets a highlight', () => {
  const dir = new URL('../src/data/questions/', import.meta.url);
  let total = 0, missed = 0;
  for (const file of readdirSync(dir)) {
    for (const q of JSON.parse(readFileSync(new URL(file, dir), 'utf8'))) {
      for (const copy of Object.values(q.i18n)) {
        total++;
        if (!highlightPrompt(stripMarkdown(copy.question), q.keywords ?? []).includes('kw-hl')) missed++;
      }
    }
  }
  assert.ok(missed / total < 0.01, `${missed}/${total} prompts without highlight`);
});
