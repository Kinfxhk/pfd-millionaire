#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJ="${PFD_MILLIONAIRE_ROOT:-$(cd "$SCRIPT_DIR/.." && pwd)}"
OUT="$PROJ/assets_raw/3d"
SCRIPTS="${HIGGSFIELD_SCRIPTS:?Set HIGGSFIELD_SCRIPTS to the higgsfield scripts directory}"
mkdir -p "$OUT/png" "$OUT/raw" "$OUT/clips" "$OUT/logs"

# Convert webp-bytes to true PNG first
for name in host_ref contestant_ref audience_ref chair_ref desk_ref trophy_ref; do
  ffmpeg -y -loglevel error -i "$PROJ/assets_raw/concepts/${name}.png" "$OUT/png/${name}.png"
done

extract_glb_url() {
  python3 -c "
import json, sys
d = json.load(open(sys.argv[1]))
urls = []
def walk(x):
    if isinstance(x, str) and x.startswith('http') and '.glb' in x.lower():
        urls.append(x)
    elif isinstance(x, dict):
        # prefer rigged/animation url if present
        for k in ('animation_glb_url', 'rigged_character_glb_url', 'glb', 'model_url', 'url'):
            if k in x: walk(x[k])
        for k, v in x.items():
            if k not in ('animation_glb_url', 'rigged_character_glb_url', 'glb', 'model_url', 'url'):
                walk(v)
    elif isinstance(x, list):
        for i in x: walk(i)
walk(d)
print(urls[0] if urls else '')
" "$1"
}

gen_prop() {
  local name="$1"
  local img="$OUT/png/${name}_ref.png"
  echo "[3D PROP] $name ..."
  higgsfield generate create image_to_3d \
    --image "$img" \
    --should_texture true \
    --enable_pbr true \
    --should_remesh true \
    --topology triangle \
    --target_polycount 8000 \
    --wait --wait-timeout 15m --json > "$OUT/raw/${name}.json" 2> "$OUT/logs/${name}.err"
  local url
  url=$(extract_glb_url "$OUT/raw/${name}.json")
  if [ -n "$url" ]; then
    curl -sL "$url" -o "$OUT/raw/${name}.glb"
    python3 "$SCRIPTS/glb_patch.py" "$OUT/raw/${name}.glb" "$PROJ/public/models/${name}.glb" 2>/dev/null || cp "$OUT/raw/${name}.glb" "$PROJ/public/models/${name}.glb"
    echo "[3D PROP OK] $name -> public/models/${name}.glb"
  else
    echo "[3D PROP FAIL] $name (check $OUT/raw/${name}.json)"
  fi
}

gen_char() {
  local name="$1"
  local poly="$2"
  local height="$3"
  local pbr="$4"
  local first_id="$5"
  local first_clip="$6"
  shift 6
  local img="$OUT/png/${name}_ref.png"
  echo "[3D CHAR BASE] $name (poly=$poly, action=$first_id:$first_clip) ..."
  higgsfield generate create image_to_3d \
    --image "$img" \
    --should_texture true \
    --enable_pbr "$pbr" \
    --should_remesh true \
    --topology triangle \
    --target_polycount "$poly" \
    --enable_rigging true \
    --enable_animation true \
    --pose_mode a-pose \
    --rigging_height_meters "$height" \
    --animation_action_id "$first_id" \
    --wait --wait-timeout 20m --json > "$OUT/raw/${name}_base.json" 2> "$OUT/logs/${name}_base.err"

  local base_url
  base_url=$(extract_glb_url "$OUT/raw/${name}_base.json")
  if [ -z "$base_url" ]; then
    echo "[3D CHAR BASE FAIL] $name"
    return 1
  fi
  curl -sL "$base_url" -o "$OUT/clips/${name}_${first_clip}.glb"
  echo "[3D CHAR BASE OK] $name base downloaded ($base_url)"

  # Fetch extra clips in parallel using 3d_rigging on the base_url
  local pids=()
  local merge_args=("$OUT/clips/${name}_${first_clip}.glb" "$OUT/clips/${name}_${first_clip}.glb:${first_clip}")
  for spec in "$@"; do
    local aid="${spec%%:*}"
    local cname="${spec##*:}"
    merge_args+=("$OUT/clips/${name}_${cname}.glb:${cname}")
    (
      echo "[3D CLIP] $name -> $aid:$cname ..."
      higgsfield generate create 3d_rigging \
        --model_url "$base_url" \
        --enable_animation true \
        --height_meters "$height" \
        --animation_action_id "$aid" \
        --wait --wait-timeout 15m --json > "$OUT/raw/${name}_${cname}.json" 2> "$OUT/logs/${name}_${cname}.err"
      local curl_u
      curl_u=$(extract_glb_url "$OUT/raw/${name}_${cname}.json")
      if [ -n "$curl_u" ]; then
        curl -sL "$curl_u" -o "$OUT/clips/${name}_${cname}.glb"
        echo "[3D CLIP OK] $name:$cname"
      else
        echo "[3D CLIP FAIL] $name:$cname"
      fi
    ) &
    pids+=($!)
  done
  for p in "${pids[@]}"; do wait "$p" || true; done

  # Filter only existing clips for merge
  local valid_args=("$OUT/clips/${name}_${first_clip}.glb")
  for pair in "${merge_args[@]:1}"; do
    local fpath="${pair%%:*}"
    if [ -s "$fpath" ]; then
      valid_args+=("$pair")
    fi
  done
  valid_args+=("$PROJ/public/models/${name}.glb")

  echo "[3D MERGE] $name (${#valid_args[@]} args) ..."
  python3 "$SCRIPTS/glb_merge_anims.py" "${valid_args[@]}" || cp "$OUT/clips/${name}_${first_clip}.glb" "$PROJ/public/models/${name}.glb"
  python3 "$SCRIPTS/glb_patch.py" "$PROJ/public/models/${name}.glb" "$PROJ/public/models/${name}.glb" 2>/dev/null || true
  echo "[3D INSPECT] $name:"
  python3 "$SCRIPTS/glb_inspect.py" "$PROJ/public/models/${name}.glb" || true
}

# Run all 3 props and 3 rigged animated characters concurrently!
gen_prop "chair" &
gen_prop "desk" &
gen_prop "trophy" &

gen_char "host" 18000 1.82 true 33 "ChairSitIdle" \
  "308:TalkPassionately" "313:TalkHandsOpen" "354:SittingClap" "311:StandAngry" &

gen_char "contestant" 18000 1.78 true 33 "ChairSitIdle" \
  "36:ConfusedScratch" "300:SitCheer" "59:VictoryCheer" "368:TantrumSit" &

gen_char "audience" 7000 1.75 false 354 "SittingClap" \
  "305:StandCheerSit" "33:ChairSitIdle" &

wait
echo "=== STAGE 2 3D COMPLETE ==="
ls -lh "$PROJ/public/models/"
