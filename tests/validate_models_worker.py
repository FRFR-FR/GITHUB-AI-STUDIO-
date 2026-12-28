import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
worker = (root / "workers/worker_models.py").read_text(encoding="utf-8")
submit = (root / "scripts/submit_models.py").read_text(encoding="utf-8")
workflow = (root / ".github/workflows/generate-models.yml").read_text(encoding="utf-8")

for placeholder in (
    "__MODEL__", "__PROMPTS_JSON__", "__KERNEL_ID__",
    "__ORIENTATION__", "__QUALITY__", "__DURATION_SECONDS__"
):
    assert placeholder in worker, f"Missing worker template placeholder: {placeholder}"

assert "KAGGLE_API_TOKEN" in submit and "KAGGLE_KEY" in submit
assert 'title = slug' in submit
assert 'https://www.kaggle.com/code/' in submit
assert 'cannot access kernel' in submit
assert '"landscape", "portrait"' in submit
assert '"360p", "480p", "720p"' in submit
assert "duration-seconds" in submit
assert '["kaggle", "kernels", "logs", kernel_id]' in submit
assert '"--accelerator", "NvidiaTeslaT4"' in submit
assert "kaggle_kernel_logs.txt" in submit

for field in ("duration_seconds:", "orientation:", "resolution:"):
    assert field in workflow, f"Missing workflow control: {field}"

for model in (
    "sdxl-turbo", "stable-diffusion-1.5",
    "wan-2.1-1.3b", "cogvideox-2b"
):
    code = worker.replace("__MODEL__", model)
    code = code.replace("__PROMPTS_JSON__", json.dumps(["test prompt"]))
    code = code.replace("__KERNEL_ID__", "ausreyner/validation-kernel")
    code = code.replace("__ORIENTATION__", "landscape")
    code = code.replace("__QUALITY__", "480p")
    code = code.replace("__DURATION_SECONDS__", "3")
    compile(code, "worker_" + model + ".py", "exec")

compile(submit, "submit_models.py", "exec")
print("All four worker variants compile; workflow controls and Kaggle slug safeguards are present.")

assert "30" in workflow and "generate_segments" in worker
assert '"torchao"' in worker and '"uninstall"' in worker
