#!/usr/bin/env python3
"""Submit one model to a private Kaggle GPU kernel and download its outputs."""
import argparse, json, os, shutil, subprocess, tempfile, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = {
    "sdxl-turbo": "image",
    "stable-diffusion-1.5": "image",
    "wan-2.1-1.3b": "video",
    "cogvideox-2b": "video",
}

def run(cmd, check=True, capture=False):
    print("+", " ".join(map(str, cmd)), flush=True)
    return subprocess.run(list(map(str, cmd)), check=check, text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.STDOUT if capture else None)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--model", choices=sorted(MODELS), required=True)
    p.add_argument("--count", type=int, default=1)
    p.add_argument("--prompt", required=True)
    p.add_argument("--owner", default=os.getenv("KAGGLE_USERNAME", "ausreyner"))
    p.add_argument("--wait-minutes", type=int, default=320)
    p.add_argument("--output-dir", required=True)
    a = p.parse_args()

    token = os.getenv("KAGGLE_API_TOKEN", "").strip()
    key = os.getenv("KAGGLE_KEY", "").strip()
    if not token and not key:
        raise SystemExit("Add KAGGLE_API_TOKEN or KAGGLE_KEY to GitHub Actions secrets.")
    if not 1 <= a.count <= 3 or not a.prompt.strip():
        raise SystemExit("Count must be 1–3 and prompt must not be empty.")
    owner = a.owner.strip()
    if not owner:
        raise SystemExit("Kaggle username/account handle is required.")
    os.environ["KAGGLE_USERNAME"] = owner

    run_id = os.getenv("GITHUB_RUN_ID", str(int(time.time())))
    slug = "ghai-" + a.model.replace(".", "").replace("-", "") + "-" + run_id
    kernel_id = owner + "/" + slug
    output = Path(a.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    source = (ROOT / "workers/worker_models.py").read_text(encoding="utf-8")
    code = source.replace("__MODEL__", a.model)
    code = code.replace("__PROMPTS_JSON__", json.dumps([a.prompt.strip()] * a.count, ensure_ascii=False))
    code = code.replace("__KERNEL_ID__", kernel_id)

    with tempfile.TemporaryDirectory(prefix="ghai-model-") as tmp:
        folder = Path(tmp)
        (folder / "worker.py").write_text(code, encoding="utf-8")
        metadata = {
            "id": kernel_id, "title": "GITHUB AI Studio " + a.model,
            "code_file": "worker.py", "language": "python", "kernel_type": "script",
            "is_private": "true", "enable_gpu": "true", "enable_internet": "true",
            "machine_shape": "NvidiaTeslaT4", "dataset_sources": [],
            "competition_sources": [], "kernel_sources": [], "model_sources": []
        }
        (folder / "kernel-metadata.json").write_text(json.dumps(metadata, indent=2))
        run(["kaggle", "kernels", "push", "-p", folder])

        deadline = time.time() + a.wait_minutes * 60
        state = "timeout"
        while time.time() < deadline:
            r = run(["kaggle", "kernels", "status", kernel_id], check=False, capture=True)
            status = (r.stdout or "").strip()
            print(status, flush=True)
            value = status.lower()
            if "complete" in value:
                state = "complete"
                break
            if any(s in value for s in ("error", "failed", "cancelled", "canceled")):
                state = "failed"
                break
            time.sleep(75)
        if state != "complete":
            raise SystemExit(f"Kaggle job {kernel_id}: {state}. Inspect https://www.kaggle.com/code/{kernel_id}")
        run(["kaggle", "kernels", "output", kernel_id, "-p", output])
        files = sorted(x for x in output.rglob("*") if x.is_file())
        if not files:
            raise SystemExit("Kaggle completed but returned no output files.")
        (output / "download_manifest.json").write_text(json.dumps({
            "kernel": kernel_id, "model": a.model, "kind": MODELS[a.model],
            "count": a.count, "files": [str(x.relative_to(output)) for x in files]
        }, indent=2), encoding="utf-8")
        shutil.make_archive(str(output.parent / (a.model + "-" + run_id)), "zip", output)
        print("Downloaded", len(files), "file(s).", flush=True)
        print("Kaggle kernel:", "https://www.kaggle.com/code/" + kernel_id, flush=True)

if __name__ == "__main__":
    main()
