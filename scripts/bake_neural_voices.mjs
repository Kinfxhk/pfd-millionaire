#!/usr/bin/env node
/**
 * Neural Broadcast Voice Baker (Cantonese / Mandarin / English)
 * Uses Microsoft Neural Broadcast voices (zh-HK-WanLungNeural, zh-CN-YunjianNeural, en-US-GuyNeural)
 * to pre-bake all 105 host & risk-manager voice clips for instant zero-key GitHub Pages playback.
 * Run `MINIMAX_API_KEY=... node scripts/bake_minimax_voices.mjs --force` anytime to upgrade to MiniMax Speech-2.8-HD.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const manifest = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/voice_lines.json'), 'utf8'));
const langs = ['zh-HK', 'zh-CN', 'en'];

const VOICE_PROFILES = {
  'zh-HK': { host: 'zh-HK-WanLungNeural', risk: 'zh-HK-HiuMaanNeural' },
  'zh-CN': { host: 'zh-CN-YunjianNeural', risk: 'zh-CN-YunxiNeural' },
  en: { host: 'en-US-GuyNeural', risk: 'en-US-AndrewNeural' },
};

async function synthOne(text, voiceName, outMp3) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(text);
  const chunks = [];
  await new Promise((resolve, reject) => {
    audioStream.on('data', (c) => chunks.push(c));
    audioStream.on('end', resolve);
    audioStream.on('error', reject);
  });
  const rawBuf = Buffer.concat(chunks);
  if (rawBuf.length < 400) throw new Error(`Empty audio (${rawBuf.length} bytes)`);
  const tmpRaw = outMp3 + '.raw.mp3';
  fs.writeFileSync(tmpRaw, rawBuf);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', tmpRaw,
    '-af', 'loudnorm=I=-14:TP=-3:LRA=7',
    '-ar', '32000', '-ac', '1', '-b:a', '64k',
    outMp3,
  ]);
  fs.unlinkSync(tmpRaw);
}

let baked = 0;
let failed = 0;

for (const lang of langs) {
  const outDir = path.resolve(process.cwd(), 'public/audio/voice', lang);
  fs.mkdirSync(outDir, { recursive: true });
  const prof = VOICE_PROFILES[lang];

  // Process in batches of 5 concurrently for blazing speed
  const lines = manifest.lines;
  for (let i = 0; i < lines.length; i += 5) {
    const batch = lines.slice(i, i + 5);
    await Promise.all(
      batch.map(async (line) => {
        const outFile = path.join(outDir, `${line.id}.mp3`);
        if (fs.existsSync(outFile) && fs.statSync(outFile).size > 2000) return;
        const vName = line.speaker === 'risk' ? prof.risk : prof.host;
        try {
          await synthOne(line[lang], vName, outFile);
          baked++;
        } catch (err) {
          failed++;
          console.error(`[FAIL] ${lang}/${line.id}:`, err.message);
        }
      })
    );
  }
  console.log(`[VOICE] ${lang} complete (${baked} baked, ${failed} failed)`);
}

console.log(`=== NEURAL VOICE BAKE DONE: baked=${baked}, failed=${failed} ===`);
if (failed > 0 && baked === 0) process.exit(1);
