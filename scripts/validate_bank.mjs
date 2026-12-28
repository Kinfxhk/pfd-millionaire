#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const qDir = path.resolve(process.cwd(), 'src/data/questions');
const files = fs.readdirSync(qDir).filter((f) => f.endsWith('.json')).sort();

const VALID_CHOICES = new Set(['A', 'B', 'C', 'D']);
const VALID_LANGS = ['zh-HK', 'zh-CN', 'en'];

let total = 0;
let errors = [];
const idSet = new Set();
const stemNormSet = new Map();
const tierCounts = Array.from({ length: 16 }, () => 0);
const keyCounts = { A: 0, B: 0, C: 0, D: 0 };
const catCounts = {};

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

for (const file of files) {
  const full = path.join(qDir, file);
  let arr;
  try {
    arr = JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (e) {
    errors.push(`${file}: invalid JSON: ${e.message}`);
    continue;
  }
  if (!Array.isArray(arr)) {
    errors.push(`${file}: root must be an array`);
    continue;
  }
  for (let i = 0; i < arr.length; i++) {
    const q = arr[i];
    const tag = `${file}[${i}](${q?.id || 'NO_ID'})`;
    total++;

    if (!q.id || typeof q.id !== 'string') errors.push(`${tag}: missing id`);
    else if (idSet.has(q.id)) errors.push(`${tag}: duplicate id ${q.id}`);
    else idSet.add(q.id);

    if (!Number.isInteger(q.tier) || q.tier < 1 || q.tier > 15) {
      errors.push(`${tag}: invalid tier ${q.tier}`);
    } else {
      tierCounts[q.tier]++;
    }

    if (!q.category) errors.push(`${tag}: missing category`);
    else catCounts[q.category] = (catCounts[q.category] || 0) + 1;

    if (!VALID_CHOICES.has(q.correct)) errors.push(`${tag}: invalid correct=${q.correct}`);
    else keyCounts[q.correct]++;

    if (!Array.isArray(q.fiftyFiftyKeep) || q.fiftyFiftyKeep.length !== 2 || !q.fiftyFiftyKeep.includes(q.correct) || q.fiftyFiftyKeep[0] === q.fiftyFiftyKeep[1]) {
      errors.push(`${tag}: invalid fiftyFiftyKeep=${JSON.stringify(q.fiftyFiftyKeep)} for correct=${q.correct}`);
    }

    if (!q.retailPoll || typeof q.retailPoll !== 'object') {
      errors.push(`${tag}: missing retailPoll`);
    } else {
      const sum = ['A', 'B', 'C', 'D'].reduce((a, k) => a + Number(q.retailPoll[k] || 0), 0);
      if (sum !== 100) errors.push(`${tag}: retailPoll sum=${sum} (must be 100)`);
    }

    if (!q.i18n || typeof q.i18n !== 'object') {
      errors.push(`${tag}: missing i18n`);
      continue;
    }

    for (const lang of VALID_LANGS) {
      const loc = q.i18n[lang];
      if (!loc) {
        errors.push(`${tag}: missing i18n.${lang}`);
        continue;
      }
      if (!loc.question || loc.question.trim().length < 10) errors.push(`${tag}.${lang}: question too short`);
      if (!loc.options || !['A', 'B', 'C', 'D'].every((k) => typeof loc.options[k] === 'string' && loc.options[k].trim().length >= 1)) {
        errors.push(`${tag}.${lang}: missing one of A/B/C/D options`);
      } else {
        const vals = ['A', 'B', 'C', 'D'].map((k) => norm(loc.options[k]));
        if (new Set(vals).size < 4) errors.push(`${tag}.${lang}: duplicate options detected`);
      }
      for (const req of ['riskManagerHint', 'xrayTip', 'breachReason', 'explanation']) {
        if (!loc[req] || loc[req].trim().length < 4) errors.push(`${tag}.${lang}: missing ${req}`);
      }
    }

    if (q.i18n?.en?.question) {
      const enKey = norm(q.i18n.en.question).slice(0, 72);
      if (stemNormSet.has(enKey)) {
        errors.push(`${tag}: near-duplicate EN stem with ${stemNormSet.get(enKey)}`);
      } else {
        stemNormSet.set(enKey, q.id);
      }
    }
  }
}

console.log(`=== BANK VALIDATION SUMMARY ===`);
console.log(`Files: ${files.length} | Curated Questions: ${total}`);
console.log(`Categories:`, catCounts);
console.log(`Answer Keys:`, keyCounts);
console.log(`Tiers 1-15:`, tierCounts.slice(1).map((c, idx) => `Q${idx + 1}:${c}`).join(' '));
console.log(`Errors: ${errors.length}`);
if (errors.length) {
  console.log(errors.slice(0, 40).join('\n'));
  process.exit(1);
}
