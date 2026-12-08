# Kaggle script kernel: LTX-Video 2B distilled, text-to-video and image+text-to-video.
import base64, json, subprocess, sys, time
from pathlib import Path

PROMPTS = __PROMPTS_JSON__
KERNEL_ID = "__KERNEL_ID__"
VIDEO_MODE = "__VIDEO_MODE__"
IMAGE_B64 = "__IMAGE_B64__"
WORK = Path("/kaggle/working")
OUT = WORK / "results"
OUT.mkdir(parents=True, exist_ok=True)
REPO = WORK / "LTX-Video"
RAW = WORK / "ltx_raw"
RAW.mkdir(exist_ok=True)

import torch
if not torch.cuda.is_available():
    raise RuntimeError("Kaggle did not provide a CUDA GPU.")
subprocess.check_call(["git", "clone", "--depth", "1",
    "https://github.com/Lightricks/LTX-Video.git", str(REPO)])
subprocess.check_call([sys.executable, "-m", "pip", "install", "-q",
    "-e", ".[inference]", "accelerate>=1.2.1", "imageio-ffmpeg"], cwd=REPO)

# FP16 + sequential CPU offload for Kaggle T4-class GPUs.
inference_py = REPO / "ltx_video" / "inference.py"
src = inference_py.read_text(encoding="utf-8")
old = '''elif precision == "bfloat16":
        return Transformer3DModel.from_pretrained(ckpt_path).to(torch.bfloat16)
    else:
        return Transformer3DModel.from_pretrained(ckpt_path)'''
new = '''elif precision == "float16":
        return Transformer3DModel.from_pretrained(ckpt_path).to(torch.float16)
    elif precision == "bfloat16":
        return Transformer3DModel.from_pretrained(ckpt_path).to(torch.bfloat16)
    else:
        return Transformer3DModel.from_pretrained(ckpt_path)'''
if old not in src:
    raise RuntimeError("LTX transformer precision patch did not match upstream source.")
src = src.replace(old, new)
src = src.replace("transformer = transformer.to(device)", "# moved by CPU offload hooks")
src = src.replace("vae = vae.to(device)", "# moved by CPU offload hooks")
src = src.replace("text_encoder = text_encoder.to(device)", "# moved by CPU offload hooks")
src = src.replace("vae = vae.to(torch.bfloat16)", "vae = vae.to(torch.float16)")
src = src.replace("text_encoder = text_encoder.to(torch.bfloat16)", "text_encoder = text_encoder.to(torch.float16)")
old_pipe = "pipeline = pipeline.to(device)"
new_pipe = '''if device == "cuda":
        pipeline.enable_model_cpu_offload(device=device)
    else:
        pipeline = pipeline.to(device)'''
if old_pipe not in src:
    raise RuntimeError("LTX CPU-offload insertion point did not match upstream source.")
inference_py.write_text(src.replace(old_pipe, new_pipe), encoding="utf-8")

import yaml
cfg_path = REPO / "configs" / "ltxv-2b-0.9.6-distilled.yaml"
cfg = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
cfg["precision"] = "float16"
cfg["prompt_enhancement_words_threshold"] = 0
custom_cfg = REPO / "configs" / "ghstudio-ltx-fp16.yaml"
custom_cfg.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")

image_path = WORK / "reference_frame.jpg"
if VIDEO_MODE == "image":
    if not IMAGE_B64:
        raise RuntimeError("No image was supplied to the image-to-video job.")
    image_path.write_bytes(base64.b64decode(IMAGE_B64))
    from PIL import Image
    with Image.open(image_path) as im:
        im.verify()
elif VIDEO_MODE != "text":
    raise RuntimeError(f"Unknown video mode: {VIDEO_MODE}")

manifest = []
for i, prompt in enumerate(PROMPTS, start=1):
    seed = 42000 + i
    raw_dir = RAW / f"job_{i:03d}"
    raw_dir.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, str(REPO / "inference.py"),
        "--prompt", prompt, "--pipeline_config", str(custom_cfg),
        "--height", "480", "--width", "832", "--num_frames", "41",
        "--frame_rate", "8", "--seed", str(seed), "--output_path", str(raw_dir)]
    if VIDEO_MODE == "image":
        cmd += ["--conditioning_media_paths", str(image_path),
            "--conditioning_start_frames", "0", "--conditioning_strengths", "1.0",
            "--image_cond_noise_scale", "0.12"]
    start = time.time()
    subprocess.check_call(cmd, cwd=REPO)
    generated = sorted(raw_dir.glob("*.mp4"))
    if not generated:
        raise RuntimeError(f"LTX created no MP4 in {raw_dir}")
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    target = OUT / f"{VIDEO_MODE}_video_{i:03d}.mp4"
    base = [ffmpeg, "-y", "-i", str(generated[-1]), "-t", "5.000"]
    smooth = base + ["-vf", "minterpolate=fps=24:mi_mode=mci", "-an",
        "-c:v", "libx264", "-preset", "fast", "-crf", "20",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target)]
    try:
        subprocess.run(smooth, check=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        interp = "minterpolate"
    except subprocess.CalledProcessError:
        fallback = base + ["-vf", "fps=24", "-an", "-c:v", "libx264",
            "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(target)]
        subprocess.run(fallback, check=True)
        interp = "fps-resample"
    if not target.exists() or target.stat().st_size == 0:
        raise RuntimeError(f"Video export failed: {target}")
    manifest.append({"file": target.name, "prompt": prompt, "seed": seed,
        "mode": VIDEO_MODE, "model": "LTX-Video-2B-0.9.6-distilled",
        "duration_seconds": 5, "fps": 24, "resolution": "832x480",
        "interpolation": interp, "seconds": round(time.time()-start, 2)})
    print(f"[{i}/{len(PROMPTS)}] {target}", flush=True)
(OUT / "manifest.json").write_text(json.dumps({
    "engine": "LTX-Video-2B-0.9.6-distilled", "kernel": KERNEL_ID,
    "video_mode": VIDEO_MODE, "items": manifest}, indent=2), encoding="utf-8")
print("VIDEO BATCH COMPLETE", flush=True)
