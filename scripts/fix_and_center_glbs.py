import os, json, glob, struct, subprocess, urllib.request

PROJ = os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(PROJ, "assets_raw/3d/raw")
CLIPS = os.path.join(PROJ, "assets_raw/3d/clips_real")
SCRIPTS = os.environ.get("HIGGSFIELD_SCRIPTS", "")
if not SCRIPTS:
    raise SystemExit("Set HIGGSFIELD_SCRIPTS to the higgsfield scripts directory")
os.makedirs(CLIPS, exist_ok=True)

def get_result_url(json_path):
    d = json.load(open(json_path))
    item = d[0] if isinstance(d, list) else d
    return item.get("result_url", "")

def download(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 50000:
        return
    print(f"  downloading {os.path.basename(dest)} ...")
    subprocess.run(["curl", "-sL", url, "-o", dest], check=True)

chars = {
    "host": [
        ("base", "ChairSitIdle"),
        ("TalkPassionately", "TalkPassionately"),
        ("TalkHandsOpen", "TalkHandsOpen"),
        ("SittingClap", "SittingClap"),
        ("StandAngry", "StandAngry"),
    ],
    "contestant": [
        ("base", "ChairSitIdle"),
        ("ConfusedScratch", "ConfusedScratch"),
        ("SitCheer", "SitCheer"),
        ("VictoryCheer", "VictoryCheer"),
        ("TantrumSit", "TantrumSit"),
    ],
    "audience": [
        ("base", "SittingClap"),
        ("StandCheerSit", "StandCheerSit"),
        ("ChairSitIdle", "ChairSitIdle"),
    ],
}

def center_hips_in_glb(glb_path, target_x=0.0, target_z=-0.04, target_sit_y=None):
    """
    Re-centers the Hips translation track X & Z of EVERY animation clip so the character
    always sits/stands centered cleanly at (target_x, Y, target_z) on the chair cushion!
    Preserves all relative motion deltas within each clip.
    """
    b = bytearray(open(glb_path, "rb").read())
    jlen = struct.unpack_from("<I", b, 12)[0]
    g = json.loads(b[20:20+jlen].decode("utf-8"))
    bin_off = 28 + jlen
    nodes = g["nodes"]
    acc = g["accessors"]
    bvs = g["bufferViews"]
    hips_idx = next((i for i, n in enumerate(nodes) if "hips" in n.get("name", "").lower()), None)
    if hips_idx is None:
        print("  WARN: no Hips node in", glb_path)
        return

    # Track already-adjusted accessors so shared accessors aren't shifted twice
    done_acc = set()
    for anim in g.get("animations", []):
        cname = anim.get("name", "?")
        for ch in anim["channels"]:
            if ch["target"].get("node") == hips_idx and ch["target"].get("path") == "translation":
                samp = anim["samplers"][ch["sampler"]]
                ai = samp["output"]
                if ai in done_acc:
                    continue
                done_acc.add(ai)
                a = acc[ai]
                bv = bvs[a["bufferView"]]
                off = bin_off + bv.get("byteOffset", 0) + a.get("byteOffset", 0)
                cnt = a["count"]
                vals = [struct.unpack_from("<fff", b, off + i*12) for i in range(cnt)]
                # Compute mean X, Y, Z across frames
                mx = sum(v[0] for v in vals) / cnt
                my = sum(v[1] for v in vals) / cnt
                mz = sum(v[2] for v in vals) / cnt
                dx = target_x - mx
                dz = target_z - mz
                # Only adjust Y gently if sitting clip (my < 0.78) and target_sit_y specified
                dy = (target_sit_y - my) if (target_sit_y is not None and my < 0.78) else 0.0
                new_min = [1e9, 1e9, 1e9]
                new_max = [-1e9, -1e9, -1e9]
                for i, (vx, vy, vz) in enumerate(vals):
                    nx, ny, nz = vx + dx, vy + dy, vz + dz
                    struct.pack_into("<fff", b, off + i*12, nx, ny, nz)
                    new_min[0] = min(new_min[0], nx); new_max[0] = max(new_max[0], nx)
                    new_min[1] = min(new_min[1], ny); new_max[1] = max(new_max[1], ny)
                    new_min[2] = min(new_min[2], nz); new_max[2] = max(new_max[2], nz)
                a["min"] = new_min
                a["max"] = new_max
                print(f"  centered {os.path.basename(glb_path)} [{cname:18}]: ({mx:+.3f},{my:+.3f},{mz:+.3f}) -> ({mx+dx:+.3f},{my+dy:+.3f},{mz+dz:+.3f})")

    # Re-write JSON chunk with updated accessor min/max
    new_json = json.dumps(g, separators=(",", ":")).encode("utf-8")
    while len(new_json) % 4 != 0:
        new_json += b" "
    bin_bytes = b[bin_off:]
    total_len = 12 + 8 + len(new_json) + 8 + len(bin_bytes)
    out = bytearray()
    out.extend(struct.pack("<III", 0x46546C67, 2, total_len))
    out.extend(struct.pack("<II", len(new_json), 0x4E4F534A))
    out.extend(new_json)
    out.extend(struct.pack("<II", len(bin_bytes), 0x004E4942))
    out.extend(bin_bytes)
    open(glb_path, "wb").write(out)

for char, spec_list in chars.items():
    print(f"\n=== REBUILDING {char}.glb FROM TRUE result_url CLIPS ===")
    clip_paths = []
    for suffix, cname in spec_list:
        jp = os.path.join(RAW, f"{char}_{suffix}.json")
        url = get_result_url(jp)
        dest = os.path.join(CLIPS, f"{char}_{cname}.glb")
        download(url, dest)
        clip_paths.append((dest, cname))

    base_glb = clip_paths[0][0]
    out_glb = os.path.join(PROJ, "public/models", f"{char}.glb")
    cmd = ["python3", os.path.join(SCRIPTS, "glb_merge_anims.py"), base_glb]
    for dp, cname in clip_paths:
        cmd.append(f"{dp}:{cname}")
    cmd.append(out_glb)
    subprocess.run(cmd, check=True)
    subprocess.run(["python3", os.path.join(SCRIPTS, "glb_patch.py"), out_glb, out_glb], check=False)

    # Center Hips cleanly onto the chair cushion!
    # Chair seat top is at Y=0.557 (for 1.12m chair), backrest front Z=-0.124 -> sitting Hips at (0, 0.61, -0.02) puts thighs resting RIGHT on cushion!
    center_hips_in_glb(out_glb, target_x=0.0, target_z=-0.02, target_sit_y=0.61)

    # Update uncompressed backup so optimize_glb_textures uses the fixed multi-clip GLB!
    bak = os.path.join(PROJ, "assets_raw/3d/uncompressed", f"{char}.glb")
    subprocess.run(["cp", out_glb, bak], check=True)

print("\n=== RE-OPTIMIZING EMBEDDED TEXTURES ===")
subprocess.run(["python3", os.path.join(PROJ, "scripts/optimize_glb_textures.py")], check=True)
