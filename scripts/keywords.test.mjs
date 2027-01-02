import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { highlightPrompt, stripMarkdown } from '../src/engine/keywords.ts';

const hl = (s) => `<span class="kw-hl">${s}</span>`;

test('keywords do not match inside other words or numbers', () => {
  assert.equal(highlightPrompt('Price moves on ES from 24% to 4%', ['ES', '4%']), `Price moves on ${hl('ES')} from 24% to ${hl('4%')}`);
  assert.equal(highlightPrompt('MCL and CL', ['MCL', 'CL']), `${hl('MCL')} and ${hl('CL')}`);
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
