import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
values = {
    "__PROMPTS_JSON__": json.dumps(["A test scene"]),
    "__KERNEL_ID__": "ausreyner/ghai-validation-1",
    "__VIDEO_MODE__": "image",
    "__IMAGE_B64__": "aGVsbG8=",
}
for name in ("worker_image.py", "worker_video.py"):
    source = (root / "workers" / name).read_text(encoding="utf-8")
    for key, value in values.items():
        source = source.replace(key, value)
    compile(source, name, "exec")
print("Worker templates compile after placeholder substitution.")


# Validate that the bundled reference image is decodable before the GPU job is submitted.
import base64
asset = root / "assets" / "reference_frame.jpg.b64"
raw = base64.b64decode(asset.read_text(encoding="ascii").strip(), validate=True)
assert raw.startswith(bytes.fromhex("FFD8FF")) and raw.endswith(bytes.fromhex("FFD9"))

# Read JPEG SOF marker dimensions without requiring Pillow on the GitHub runner.
i = 2
width = height = None
while i + 9 < len(raw):
    if raw[i] != 0xFF:
        i += 1
        continue
    marker = raw[i + 1]
    if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
        height = int.from_bytes(raw[i + 5:i + 7], "big")
        width = int.from_bytes(raw[i + 7:i + 9], "big")
        break
    if marker in (0xD9, 0xDA):
        break
    segment_length = int.from_bytes(raw[i + 2:i + 4], "big")
    i += 2 + segment_length
assert (width, height) == (512, 288), (width, height)
print("Reference frame Base64/JPEG check passed.")
