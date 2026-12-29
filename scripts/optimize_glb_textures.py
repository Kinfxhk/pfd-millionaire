import os, sys, glob, json, struct, shutil, tempfile, subprocess

PROJ = os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC_DIR = os.path.join(PROJ, "public/models")
BAK_DIR = os.path.join(PROJ, "assets_raw/3d/uncompressed")
os.makedirs(BAK_DIR, exist_ok=True)

def compress_glb(path, max_dim=1024):
    name = os.path.basename(path)
    bak = os.path.join(BAK_DIR, name)
    if not os.path.exists(bak):
        shutil.copy2(path, bak)

    raw = open(bak, "rb").read()
    magic, version, length = struct.unpack_from("<III", raw, 0)
    assert magic == 0x46546C67, f"Not a GLB: {path}"
    jlen, jtype = struct.unpack_from("<II", raw, 12)
    g = json.loads(raw[20:20+jlen].decode("utf-8"))
    blen, btype = struct.unpack_from("<II", raw, 20+jlen)
    bin_start = 28 + jlen
    bin_data = raw[bin_start:bin_start+blen]

    imgs = g.get("images", [])
    bvs = g.get("bufferViews", [])
    img_bv_indices = {im["bufferView"] for im in imgs if "bufferView" in im}

    # Build new BIN chunk: copy non-image bufferViews verbatim, replace image bufferViews with 1024px compressed JPEG
    new_bin = bytearray()
    with tempfile.TemporaryDirectory() as td:
        for idx, bv in enumerate(bvs):
            off = bv.get("byteOffset", 0)
            sz = bv["byteLength"]
            chunk = bin_data[off:off+sz]
            if idx in img_bv_indices:
                # Find matching image entry
                im = next(im for im in imgs if im.get("bufferView") == idx)
                in_p = os.path.join(td, f"in_{idx}")
                out_p = os.path.join(td, f"out_{idx}.jpg")
                open(in_p, "wb").write(chunk)
                dim = 768 if name == "audience.glb" else max_dim
                subprocess.run([
                    "ffmpeg", "-y", "-loglevel", "error", "-i", in_p,
                    "-vf", f"scale='min({dim},iw)':'min({dim},ih)':force_original_aspect_ratio=decrease",
                    "-q:v", "4", out_p
                ], check=True)
                new_chunk = open(out_p, "rb").read()
                if len(new_chunk) < len(chunk):
                    chunk = new_chunk
                    im["mimeType"] = "image/jpeg"
            # 4-byte align
            while len(new_bin) % 4 != 0:
                new_bin.append(0)
            bv["byteOffset"] = len(new_bin)
            bv["byteLength"] = len(chunk)
            new_bin.extend(chunk)

    while len(new_bin) % 4 != 0:
        new_bin.append(0)
    g["buffers"][0]["byteLength"] = len(new_bin)

    new_json = json.dumps(g, separators=(",", ":")).encode("utf-8")
    while len(new_json) % 4 != 0:
        new_json += b" "

    total_len = 12 + 8 + len(new_json) + 8 + len(new_bin)
    out = bytearray()
    out.extend(struct.pack("<III", 0x46546C67, 2, total_len))
    out.extend(struct.pack("<II", len(new_json), 0x4E4F534A))
    out.extend(new_json)
    out.extend(struct.pack("<II", len(new_bin), 0x004E4942))
    out.extend(new_bin)
    open(path, "wb").write(out)
    print(f"{name:16} {len(raw)/1e6:5.2f}MB -> {len(out)/1e6:5.2f}MB")

for p in sorted(glob.glob(os.path.join(SRC_DIR, "*.glb"))):
    compress_glb(p)
