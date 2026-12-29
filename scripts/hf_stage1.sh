#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJ="${PFD_MILLIONAIRE_ROOT:-$(cd "$SCRIPT_DIR/.." && pwd)}"
OUT="$PROJ/assets_raw"
mkdir -p "$OUT/concepts" "$OUT/sfx" "$OUT/music" "$OUT/logs"

gen_img() {
  local name="$1"
  local prompt="$2"
  echo "[IMG] $name ..."
  higgsfield generate create gpt_image_2_6 \
    --prompt "$prompt" \
    --aspect_ratio 1:1 \
    --resolution 2k \
    --wait --json > "$OUT/concepts/${name}.json" 2> "$OUT/logs/img_${name}.err"
  local url
  url=$(python3 -c "import json,sys; d=json.load(open('$OUT/concepts/${name}.json')); items=d if isinstance(d,list) else [d]; urls=[]; 
def walk(x):
  if isinstance(x,str) and x.startswith('http') and any(ext in x.lower() for ext in ('.png','.jpg','.jpeg','.webp')): urls.append(x)
  elif isinstance(x,dict): [walk(v) for v in x.values()]
  elif isinstance(x,list): [walk(v) for v in x]
walk(items); print(urls[0] if urls else '')")
  if [ -n "$url" ]; then
    curl -sL "$url" -o "$OUT/concepts/${name}.png"
    echo "[IMG OK] $name -> $OUT/concepts/${name}.png"
  else
    echo "[IMG WARN] no url for $name"
  fi
}

gen_sfx() {
  local name="$1"
  local prompt="$2"
  echo "[SFX] $name ..."
  higgsfield generate create seed_audio \
    --prompt "$prompt" \
    --wait --json > "$OUT/sfx/${name}.json" 2> "$OUT/logs/sfx_${name}.err"
  local url
  url=$(python3 -c "import json; d=json.load(open('$OUT/sfx/${name}.json')); urls=[];
def walk(x):
  if isinstance(x,str) and x.startswith('http') and any(ext in x.lower() for ext in ('.mp3','.wav','.ogg','.m4a','.flac','audio')): urls.append(x)
  elif isinstance(x,dict): [walk(v) for v in x.values()]
  elif isinstance(x,list): [walk(v) for v in x]
walk(d); print(urls[0] if urls else '')")
  if [ -n "$url" ]; then
    curl -sL "$url" -o "$OUT/sfx/${name}.raw"
    echo "[SFX OK] $name"
  else
    echo "[SFX WARN] no url for $name"
  fi
}

gen_music() {
  local name="$1"
  local prompt="$2"
  echo "[MUSIC] $name ..."
  higgsfield generate create sonilo_music \
    --prompt "$prompt" \
    --duration 30 \
    --wait --json > "$OUT/music/${name}.json" 2> "$OUT/logs/music_${name}.err"
  local url
  url=$(python3 -c "import json; d=json.load(open('$OUT/music/${name}.json')); urls=[];
def walk(x):
  if isinstance(x,str) and x.startswith('http') and any(ext in x.lower() for ext in ('.mp3','.wav','.ogg','.m4a','.flac','audio')): urls.append(x)
  elif isinstance(x,dict): [walk(v) for v in x.values()]
  elif isinstance(x,list): [walk(v) for v in x]
walk(d); print(urls[0] if urls else '')")
  if [ -n "$url" ]; then
    curl -sL "$url" -o "$OUT/music/${name}.raw"
    echo "[MUSIC OK] $name"
  else
    echo "[MUSIC WARN] no url for $name"
  fi
}

# Launch 6 concept images in parallel (Rule 1-3: single figure/object, clean pure white background, A-pose for characters, no shadows/text)
gen_img "host_ref" "Single full-body 3D stylized semi-realistic character of a charismatic 40-year-old male Wall Street TV quiz show host wearing a sharp tailored charcoal obsidian suit, crisp white dress shirt, subtle warm gold silk tie, slim gold-rimmed glasses, polished dark dress shoes. Standing upright facing forward in strict A-pose with arms clearly separated from torso at 45 degrees and legs slightly apart. Clean matte PBR finish, solid pure white background, no shadows, no text, no props, centered full body from head to toe." &
gen_img "contestant_ref" "Single full-body 3D stylized semi-realistic character of a sharp 28-year-old East Asian male day trader wearing a sleek matte obsidian dark jacket over charcoal mock-neck sweater, fitted dark trousers, minimalist dark sneakers, subtle gold smartwatch. Standing upright facing forward in strict A-pose with arms clearly separated from torso at 45 degrees and legs slightly apart. Clean matte PBR finish, solid pure white background, no shadows, no text, no props, centered full body from head to toe." &
gen_img "audience_ref" "Single full-body 3D stylized semi-realistic spectator character in smart-casual dark navy blazer, grey shirt, dark slacks and loafers. Standing upright facing forward in strict A-pose with arms clearly separated from torso at 45 degrees and legs slightly apart. Clean simple game-ready silhouette, matte finish, solid pure white background, no shadows, no text, centered full body from head to toe." &
gen_img "chair_ref" "Single 3D game prop of a luxury futuristic TV quiz show high swivel Hot Seat studio chair, matte obsidian black leather cushion, brushed warm gold metal pedestal base and sleek armrests with subtle amber trim. Three-quarter isometric view, full object centered, solid pure white background, no shadows, no text." &
gen_img "desk_ref" "Single 3D game prop of a sleek modern curved financial TV broadcast podium console desk, matte obsidian dark stone and brushed warm gold metallic frame, recessed sleek glass monitor bay on top. Three-quarter isometric view, full object centered, solid pure white background, no shadows, no text." &
gen_img "trophy_ref" "Single 3D game prop of a luxury brushed 24k warm gold charging bull statuette mounted on a sleek matte black obsidian octagonal pedestal. Three-quarter isometric view, full object centered, solid pure white background, no shadows, no text." &

# Launch 10 broadcast SFX in parallel (0.1 cr each)
gen_sfx "crowd_cheer_big" "Enthusiastic live television studio game show audience erupting into big applause, cheering and celebratory whistles, crisp broadcast room mic, no music, no speech" &
gen_sfx "crowd_applause" "Warm crisp live TV studio audience clapping politely in celebration for 3 seconds, dry studio acoustics, no music, no voice" &
gen_sfx "crowd_gasp_boo" "Live television game show studio audience collective shocked gasp followed by disappointed groans and soft boos, broadcast room ambience, no music, no speech" &
gen_sfx "crowd_walkaway" "Live TV quiz show audience letting out a sympathetic ooooh reaction followed by light respectful applause, no music, no speech" &
gen_sfx "crowd_murmur" "Soft tense live TV studio audience whispering and murmuring quietly in anticipation, no music, no clear words" &
gen_sfx "final_lock" "Dramatic deep cinematic bass boom and metallic television quiz show final answer lock-in impact sound, resonant sub drop, isolated SFX, no music" &
gen_sfx "red_news_alarm" "Urgent Wall Street trading floor breaking financial news digital alert chime, two sharp high-tech synth pulses, isolated SFX, no music" &
gen_sfx "fifty_fifty" "Crisp futuristic television game show electronic 50 50 lifeline zap and sweep eliminating two answers, isolated SFX, no music" &
gen_sfx "breach_slam" "Heavy dramatic low brass hit combined with heavy metallic vault lock slam signifying account failure, isolated SFX, no music" &
gen_sfx "lifeline_chime" "Elegant warm crystalline metallic chime and subtle riser activating a strategic lifeline card on a luxury TV game show, isolated SFX, no music" &

# Launch 3 adaptive tension bed loops in parallel (1.88 cr each)
gen_music "bed_phase1" "Instrumental television quiz show suspense background music loop, subtle pulsing deep bass synth, light ticking hi-hat, warm mysterious chords, sleek modern financial broadcast aesthetic, 108 BPM, seamless loop, no vocals" &
gen_music "bed_phase2" "Instrumental high-stakes prime-time quiz show tension music loop, darker pulsing sub-bass heartbeat, brooding low cellos, tense rhythmic percussion, dramatic spotlight atmosphere, 114 BPM, seamless loop, no vocals" &
gen_music "bed_phase3" "Instrumental ultimate million-dollar quiz show climax suspense orchestral synth music loop, intense heartbeat bass drum, trembling high strings, brass swells, ultra high stakes pressure, 120 BPM, seamless loop, no vocals" &

wait
echo "=== STAGE 1 COMPLETE ==="
ls -lh "$OUT/concepts/" "$OUT/sfx/" "$OUT/music/"
