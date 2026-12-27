import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
worker = (root / "workers/worker_models.py").read_text(encoding="utf-8")
submit = (root / "scripts/submit_models.py").read_text(encoding="utf-8")

assert "__MODEL__" in worker
assert "__PROMPTS_JSON__" in worker
assert "__KERNEL_ID__" in worker
assert "KAGGLE_API_TOKEN" in submit and "KAGGLE_KEY" in submit

for model in ("sdxl-turbo", "stable-diffusion-1.5", "wan-2.1-1.3b", "cogvideox-2b"):
    code = worker.replace("__MODEL__", model)
    code = code.replace("__PROMPTS_JSON__", json.dumps(["test prompt"]))
    code = code.replace("__KERNEL_ID__", "ausreyner/validation-kernel")
    compile(code, "worker_" + model + ".py", "exec")
compile(submit, "submit_models.py", "exec")
print("All four worker variants and the Kaggle submitter compile.")
