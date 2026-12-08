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
