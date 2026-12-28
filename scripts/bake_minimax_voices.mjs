#!/usr/bin/env node
/**
 * Offline MiniMax Speech-2.8 Trilingual Voice Baker
 * Reads MINIMAX_API_KEY from process.env or --key-file (NEVER hardcoded or printed).
 * Generates Cantonese (Chinese,Yue), Mandarin (Chinese), and English MP3 clips
 * normalized to -14 LUFS / -3 dBFS peak for GitHub Pages zero-key static hosting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
let keyFile = '';
let model = 'speech-2.8-hd';
let force = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--key-file' && args[i + 1]) keyFile = args[++i];
  if (args[i] === '--model' && args[i + 1]) model = args[++i];
  if (args[i] === '--force') force = true;
}

const apiKey = (keyFile ? fs.readFileSync(keyFile, 'utf8') : process.env.MINIMAX_API_KEY || '').trim();
if (!apiKey) {
  console.error('Missing MINIMAX_API_KEY env var or --key-file <path>');
  process.exit(1);
}

const manifestPath = path.resolve(process.cwd(), 'src/data/voice_lines.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const langs = ['zh-HK', 'zh-CN', 'en'];

const CANTONESE_PRON_DICT = {
  tone: ['夾/gep6', '平倉/ping4 cong1', '爆倉/baau3 cong1', '穿倉/cyun1 cong1'],
};

async function synthesize(text, voiceId, langBoost, emotion, outMp3) {
  const payload = {
    model,
    text,
    stream: false,
    voice_setting: {
      voice_id: voiceId,
      speed: langBoost === 'Chinese,Yue' ? 1.03 : 1.0,
      vol: 1.0,
      pitch: 0,
      emotion: emotion || 'neutral',
    },
    audio_setting: {
      sample_rate: 32000,
      bitrate: 128000,
      format: 'mp3',
      channel: 1,
    },
    language_boost: langBoost,
    ...(langBoost === 'Chinese,Yue' ? { pronunciation_dict: CANTONESE_PRON_DICT } : {}),
  };

  // Try api.minimax.io first, fallback to api.minimaxi.com if China key
  const endpoints = ['https://api.minimax.io/v1/t2a_v2', 'https://api.minimaxi.com/v1/t2a_v2'];
  let lastErr = '';
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const hex = data?.data?.audio;
      if (hex && typeof hex === 'string' && hex.length > 100) {
        const tmpRaw = outMp3 + '.raw.mp3';
        fs.writeFileSync(tmpRaw, Buffer.from(hex, 'hex'));
        execFileSync('ffmpeg', [
          '-y', '-loglevel', 'error', '-i', tmpRaw,
          '-af', 'loudnorm=I=-14:TP=-3:LRA=7',
          '-ar', '32000', '-ac', '1', '-b:a', '64k',
          outMp3,
        ]);
        fs.unlinkSync(tmpRaw);
        return true;
      }
      lastErr = JSON.stringify(data?.base_resp || data).slice(0, 180);
    } catch (e) {
      lastErr = String(e.message || e);
    }
  }
  throw new Error(`MiniMax TTS failed: ${lastErr}`);
}

let done = 0;
let skipped = 0;
let failed = 0;

for (const lang of langs) {
  const outDir = path.resolve(process.cwd(), 'public/audio/voice', lang);
  fs.mkdirSync(outDir, { recursive: true });
  const vConf = manifest.meta.voices[lang];

  for (const line of manifest.lines) {
    const outFile = path.join(outDir, `${line.id}.mp3`);
    if (!force && fs.existsSync(outFile) && fs.statSync(outFile).size > 2000) {
      skipped++;
      continue;
    }
    const voiceId = line.speaker === 'risk' ? vConf.risk : vConf.host;
    try {
      await synthesize(line[lang], voiceId, vConf.language_boost, line.emotion, outFile);
      done++;
      if (done % 10 === 0) console.log(`[MiniMax] Progress: ${done} baked, ${skipped} skipped`);
    } catch (err) {
      failed++;
      console.error(`[FAIL] ${lang}/${line.id}:`, err.message);
      if (failed >= 5 && done === 0) {
        console.error('Aborting early due to repeated API errors.');
        process.exit(2);
      }
    }
  }
}

console.log(`=== MINIMAX BAKE COMPLETE: baked=${done}, skipped=${skipped}, failed=${failed} ===`);
