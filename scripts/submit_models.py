#!/usr/bin/env python3
"""Submit one image/video model to Kaggle and download its generated outputs."""
import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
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
    result = subprocess.run(
        list(map(str, cmd)), check=check, text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.STDOUT if capture else None
    )
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=sorted(MODELS), required=True)
    parser.add_argument("--count", type=int, default=1)
    parser.add_argument("--prompt", required=True)
    parser.add_argument("--owner", default=os.getenv("KAGGLE_USERNAME", "ausreyner"))
    parser.add_argument("--duration-seconds", type=int, choices=list(range(2, 7)) + [10, 15, 20, 25, 30], default=3)
    parser.add_argument("--orientation", choices=("landscape", "portrait"), default="landscape")
    parser.add_argument("--quality", choices=("360p", "480p", "720p"), default="480p")
    parser.add_argument("--wait-minutes", type=int, default=320)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    token = os.getenv("KAGGLE_API_TOKEN", "").strip()
    key = os.getenv("KAGGLE_KEY", "").strip()
    if not token and not key:
        raise SystemExit(
            "Add KAGGLE_API_TOKEN or KAGGLE_KEY to GitHub Actions repository secrets.")
    if not 1 <= args.count <= 3 or not args.prompt.strip():
        raise SystemExit("Count must be 1–3 and prompt must not be empty.")
    if args.wait_minutes < 1:
        raise SystemExit("--wait-minutes must be a positive integer.")

    owner = args.owner.strip()
    if not owner:
        raise SystemExit("Kaggle username/account handle is required.")
    os.environ["KAGGLE_USERNAME"] = owner

    run_id = os.getenv("GITHUB_RUN_ID", str(int(time.time())))
    slug = "ghai-" + args.model.replace(".", "").replace("-", "") + "-" + run_id
    kernel_id = owner + "/" + slug

    # Kaggle derives a new kernel's URL slug from its title. Keep title and
    # metadata id aligned, otherwise push succeeds but status checks the wrong URL.
    title = slug
    if title.lower().replace(" ", "-") != slug.lower():
        raise SystemExit(f"Internal Kaggle title/slug mismatch: {title!r} vs {slug!r}")

    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    source = (ROOT / "workers/worker_models.py").read_text(encoding="utf-8")
    code = source.replace("__MODEL__", args.model)
    code = code.replace(
        "__PROMPTS_JSON__",
        json.dumps([args.prompt.strip()] * args.count, ensure_ascii=False)
    )
    code = code.replace("__KERNEL_ID__", kernel_id)
    code = code.replace("__ORIENTATION__", args.orientation)
    code = code.replace("__QUALITY__", args.quality)
    code = code.replace("__DURATION_SECONDS__", str(args.duration_seconds))

    with tempfile.TemporaryDirectory(prefix="ghai-model-") as temp_dir:
        folder = Path(temp_dir)
        (folder / "worker.py").write_text(code, encoding="utf-8")
        metadata = {
            "id": kernel_id,
            "title": title,
            "code_file": "worker.py",
            "language": "python",
            "kernel_type": "script",
            "is_private": "true",
            "enable_gpu": "true",
            "enable_internet": "true",
            "machine_shape": "NvidiaTeslaT4",
            "dataset_sources": [],
            "competition_sources": [],
            "kernel_sources": [],
            "model_sources": []
        }
        (folder / "kernel-metadata.json").write_text(
            json.dumps(metadata, indent=2), encoding="utf-8")

        push = run(
            ["kaggle", "kernels", "push", "-p", folder,
             "--timeout", args.wait_minutes * 60,
             "--accelerator", "NvidiaTeslaT4"],
            capture=True
        )
        push_text = push.stdout or ""
        print(push_text, end="" if push_text.endswith("\n") else "\n", flush=True)

        pushed_urls = re.findall(
            r"https?://www\.kaggle\.com/code/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)",
            push_text
        )
        if pushed_urls:
            pushed_id = "/".join(pushed_urls[-1])
            if pushed_id.lower() != kernel_id.lower():
                raise SystemExit(
                    "Kaggle created a different kernel URL than requested. "
                    f"Expected {kernel_id}, received {pushed_id}. "
                    "The title and metadata id must resolve to the same slug."
                )
        print("Kaggle kernel URL:", "https://www.kaggle.com/code/" + kernel_id, flush=True)

        deadline = time.time() + args.wait_minutes * 60
        state = "timeout"
        while time.time() < deadline:
            result = run(
                ["kaggle", "kernels", "status", kernel_id],
                check=False, capture=True
            )
            status = (result.stdout or "").strip()
            print(status or "Kaggle returned an empty status response.", flush=True)
            value = status.lower()

            if any(marker in value for marker in (
                "permission", "cannot access kernel", "no notebook has this slug",
                "not found", "does not exist", "access denied"
            )):
                raise SystemExit(
                    "Kaggle rejected the kernel status lookup immediately. "
                    f"Kernel: {kernel_id}. Check that the configured Kaggle "
                    "credential belongs to the owner in --owner and that the "
                    "kernel URL printed above matches the pushed kernel."
                )
            if "complete" in value or "successfully completed" in value:
                state = "complete"
                break
            if any(marker in value for marker in (
                "kernelworkerstatus.error", "kernelworkerstatus.cancelled",
                "kernelworkerstatus.canceled", "failed", "cancelled", "canceled"
            )):
                state = "failed"
                break
            time.sleep(75)

        if state != "complete":
            # Kaggle stores the Python traceback separately from the status API.
            # Preserve it in the Actions log and artifact so failures are actionable.
            print(f"\n=== Kaggle kernel logs: {kernel_id} ===", flush=True)
            try:
                log_result = run(
                    ["kaggle", "kernels", "logs", kernel_id],
                    check=False, capture=True
                )
                kernel_logs = (log_result.stdout or "").strip()
                if kernel_logs:
                    log_path = output / "kaggle_kernel_logs.txt"
                    log_path.write_text(kernel_logs + "\n", encoding="utf-8")
                    print(kernel_logs[-30000:], flush=True)
                    print(f"Saved Kaggle traceback to: {log_path}", flush=True)
                else:
                    print(
                        "Kaggle returned no saved logs. "
                        f"logs command exit code: {log_result.returncode}",
                        flush=True
                    )
            except Exception as exc:
                print(f"Could not retrieve Kaggle logs: {exc}", flush=True)

            raise SystemExit(
                f"Kaggle job {kernel_id}: {state}. "
                f"Inspect https://www.kaggle.com/code/{kernel_id} "
                "and the Kaggle log output above."
            )

        run(["kaggle", "kernels", "output", kernel_id, "-p", output])
        files = sorted(path for path in output.rglob("*") if path.is_file())
        if not files:
            raise SystemExit("Kaggle completed but returned no output files.")

        manifest = {
            "kernel": kernel_id,
            "kernel_url": "https://www.kaggle.com/code/" + kernel_id,
            "model": args.model,
            "kind": MODELS[args.model],
            "count": args.count,
            "duration_seconds": args.duration_seconds if MODELS[args.model] == "video" else None,
            "orientation": args.orientation if MODELS[args.model] == "video" else None,
            "quality": args.quality if MODELS[args.model] == "video" else None,
            "files": [str(path.relative_to(output)) for path in files]
        }
        (output / "download_manifest.json").write_text(
            json.dumps(manifest, indent=2), encoding="utf-8")
        archive = output.parent / (args.model + "-" + run_id)
        shutil.make_archive(str(archive), "zip", output)
        print("Downloaded", len(files), "file(s).", flush=True)
        print("Kaggle kernel:", "https://www.kaggle.com/code/" + kernel_id, flush=True)


if __name__ == "__main__":
    main()
