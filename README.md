# WHO WANTS TO BE A FUNDED MILLIONAIRE? (3D Broadcast Edition)

A Three.js 3D interactive broadcast game show testing traders on **PropFirm rules, technical indicators, trading platforms, strategies, trading competitions, market microstructure, contract specs, quant risk math, and macro black swans** — built for **PropFirms Drama (`propfirmsdrama.com`)**.

## Features
- **3D Broadcast Studio (Three.js + Propfirms Drama v5 Aesthetic)**: Obsidian dark stage (`#07090c`), brushed warm gold trim (`#f6b93b`), 16 animated holographic 3D K-line pillars, rigged multi-clip Host, Contestant & 18-seat live animated Audience (generated & rigged via Higgsfield CLI + local GLB animation merge/patch pipeline).
- **7-Camera Broadcast Director**: Automatic shot switching (`CRANE_ORBIT`, `TWO_SHOT`, `HOST_CU`, `CONTESTANT_CU`, `OTS_DESK`, `FINAL_DOLLY`, `CROWD_SWEEP`) with manual director override bar and camera shake on Hard Breach.
- **Trilingual Support (`廣東話` / `普通話` / `English`) + Broadcast Audio**:
  - Pre-baked MiniMax Speech-2.8 host & risk-manager voice acting (`public/audio/voice/{zh-HK,zh-CN,en}/*.mp3`) with real-time Web Audio `AnalyserNode` lip/head animation sync.
  - 10 broadcast SFX (audience big cheer, applause, collective gasp & boo, murmur, Final Answer boom, Red-Folder alarm, 50:50 zap, Hard Breach vault slam) + 3 adaptive tension background music beds + Web Audio millisecond countdown & heartbeat.
- **1,000+ Anti-Collision Question Bank**:
  - 700 curated trilingual questions across 10 trading domains (`C01`–`C10`), progressively scaled across Tiers 1–15 with equal-length near-miss distractors.
  - 360 mathematically verified parametric dynamic calculation variations (`src/data/parametric/generator.ts`).
  - `localStorage`-persisted per-tier shuffled decks so 50 concurrent players experience <1.5% collision.
- **Diabolical PropFirm Mechanics**:
  - 7 Risk Lifelines (choose 4 at start): Half Spread 50:50 (always keeps the nastiest trap), +45s Session Freeze + Keyword Highlight, Retail Sentiment Poll (with Q11–Q15 Inverse Retail law), Double Dip Hedge, Switch Symbol (reveals skipped answer!), Ask Risk Manager, Fine-Print X-Ray.
  - EOD Conservative vs Intraday Gambler Risk Mode trade-off after Q5 ($50K).
  - 5-second Final Answer Host Gaslighting window + Shaken-Out Counter.
  - Dynamic Idle Host Heckling at 65% / 35% / 15% remaining clock.
  - Random Red-Folder CPI/NFP News Event with 1.8s spread blur & option slippage shuffle.
  - Compliance Easter Eggs (`<1.5s` HFT Latency Arb Flag, Zero-Tick Last-Second Fill) & downloadable 1080×1350 PNG **Verified Payout Certificate / Compliance Breach Notice** linked to `propfirmsdrama.com`.

## Local Development
```bash
npm install
npm run validate:bank
npm test
npm run dev
```

## Baking MiniMax Trilingual Voice Pack (Offline, Zero Key Exposure)
```bash
MINIMAX_API_KEY="your-key" node scripts/bake_minimax_voices.mjs
```
All generated `.mp3` clips are normalized to `-14 LUFS` / `-3 dBFS` peak and saved to `public/audio/voice/`. Your API key is never committed or exposed in browser bundles.
