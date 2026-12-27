import argparse, base64, json, os, shutil, subprocess, tempfile, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def run(cmd, check=True, capture=False, cwd=None):
    print("+", " ".join(map(str, cmd)), flush=True)
    return subprocess.run(list(map(str, cmd)), check=check, text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.STDOUT if capture else None, cwd=cwd)

def prompts_from(path, count, override):
    if override.strip():
        prompts = [override.strip()]
    else:
        prompts = [x.strip() for x in Path(path).read_text().splitlines()
                   if x.strip() and not x.strip().startswith("#")]
    if not prompts or not 1 <= count <= 10:
        raise SystemExit("Need at least one prompt and count from 1 to 10.")
    return [prompts[i % len(prompts)] for i in range(count)]

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--mode", choices=["image", "video"], required=True)
    p.add_argument("--video-mode", choices=["image", "text"], default="text")
    p.add_argument("--count", type=int, required=True)
    p.add_argument("--prompts", required=True)
    p.add_argument("--prompt", default="")
    p.add_argument("--input-image", default="")
    p.add_argument("--owner", default="ausreyner")
    p.add_argument("--wait-minutes", type=int, default=330)
    p.add_argument("--output-dir", required=True)
    a = p.parse_args()
    if not (os.getenv("KAGGLE_API_TOKEN") or os.getenv("KAGGLE_KEY")):
        raise SystemExit("Add KAGGLE_API_TOKEN or KAGGLE_KEY in GitHub Actions secrets.")
    username = os.getenv("KAGGLE_USERNAME", a.owner).strip()
    items = prompts_from(a.prompts, a.count, a.prompt)
    run_id = os.getenv("GITHUB_RUN_ID", str(int(time.time())))
    slug = f"ghai-{a.mode}-{a.video_mode if a.mode == 'video' else 'sdxl'}-{run_id}".lower()
    kernel_id = f"{username}/{slug}"
    out = Path(a.output_dir); out.mkdir(parents=True, exist_ok=True)
    template = ROOT / "workers" / ("worker_image.py" if a.mode == "image" else "worker_video.py")
    code = template.read_text(encoding="utf-8")
    code = code.replace("__PROMPTS_JSON__", json.dumps(items, ensure_ascii=False))
    code = code.replace("__KERNEL_ID__", kernel_id)
    if a.mode == "video":
        code = code.replace("__VIDEO_MODE__", a.video_mode)
        encoded = ""
        if a.video_mode == "image":
            image_path = Path(a.input_image)
            if not image_path.is_file():
                raise SystemExit(f"Reference image missing: {image_path}")
            encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
        code = code.replace("__IMAGE_B64__", encoded)
    with tempfile.TemporaryDirectory(prefix="ghai-kaggle-") as tmp:
        folder = Path(tmp)
        (folder / "worker.py").write_text(code, encoding="utf-8")
        metadata = {
            "id": kernel_id, "title": f"GITHUB AI Studio {slug}",
            "code_file": "worker.py", "language": "python",
            "kernel_type": "script", "is_private": "true",
            "enable_gpu": "true", "enable_internet": "true",
            "machine_shape": "NvidiaTeslaT4", "dataset_sources": [],
            "competition_sources": [], "kernel_sources": [], "model_sources": []}
        (folder / "kernel-metadata.json").write_text(json.dumps(metadata, indent=2))
        run(["kaggle", "kernels", "push", "-p", folder])
        deadline = time.time() + a.wait_minutes * 60
        state = ""
        while time.time() < deadline:
            result = run(["kaggle", "kernels", "status", kernel_id], check=False, capture=True)
            status = (result.stdout or "").lower()
            print(status, flush=True)
            if "complete" in status:
                state = "complete"; break
            if any(x in status for x in ("kernelworkerstatus.error", "kernelworkerstatus.cancel", "failed")):
                state = "failed"; break
            time.sleep(90)
        if state != "complete":
            raise SystemExit(f"Kaggle kernel did not complete. Inspect https://www.kaggle.com/code/{kernel_id}")
        run(["kaggle", "kernels", "output", kernel_id, "-p", out])
        files = [x for x in out.rglob("*") if x.is_file()]
        if not files:
            raise SystemExit("Kaggle completed but returned no files.")
        (out / "submit_manifest.json").write_text(json.dumps({
            "kernel": kernel_id, "mode": a.mode, "video_mode": a.video_mode,
            "count": a.count, "files": [str(x.relative_to(out)) for x in files]}, indent=2))
        shutil.make_archive(str(out.parent / f"{a.mode}-{a.video_mode}-{run_id}"), "zip", out)
        print("OUTPUTS DOWNLOADED", flush=True)

if __name__ == "__main__":
    main()
