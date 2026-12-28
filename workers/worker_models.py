# Kaggle script kernel: SDXL Turbo, SD 1.5, Wan 2.1 1.3B, CogVideoX 2B.
import gc
import json
import subprocess
import sys
import time
from pathlib import Path

MODEL = "__MODEL__"
PROMPTS = __PROMPTS_JSON__
KERNEL_ID = "__KERNEL_ID__"
ORIENTATION = "__ORIENTATION__"
QUALITY = "__QUALITY__"
DURATION_SECONDS = __DURATION_SECONDS__

OUT = Path("/kaggle/working/results")
OUT.mkdir(parents=True, exist_ok=True)


def install_runtime():
    # Preserve Kaggle's preinstalled CUDA-enabled torch.
    # Some Kaggle images include torchao builds compiled for a different
    # PyTorch ABI. Diffusers auto-detects torchao even when quantization is
    # unused, and importing CogVideoX can then fail inside torch.sparse.
    # This pipeline does not use torchao, so remove the optional package.
    print("Removing unused optional torchao package if present.", flush=True)
    subprocess.run(
        [sys.executable, "-m", "pip", "uninstall", "-y", "torchao"],
        check=False
    )
    subprocess.check_call([
        sys.executable, "-m", "pip", "install", "-q", "--upgrade",
        "diffusers>=0.35.0,<1.0",
        "transformers>=4.48.0,<5.0.0",
        "accelerate>=1.2.1,<2.0.0",
        "safetensors", "sentencepiece", "ftfy",
        "imageio", "imageio-ffmpeg"
    ])


def cleanup(torch):
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


def generator(torch, i):
    return torch.Generator(device="cuda").manual_seed(27012026 + i)


def target_dimensions():
    short_side = int(QUALITY[:-1])
    long_side = int(((short_side * 16 / 9 + 8) // 16) * 16)
    if ORIENTATION == "portrait":
        return short_side, long_side
    return long_side, short_side


def generation_dimensions():
    # Use each model's practical inference size, then scale/crop to the
    # selected delivery size. 720p is an output-size upscale, not a claim
    # that these small checkpoints are native 720p models.
    if QUALITY == "360p":
        width, height = 656, 368
    elif MODEL == "wan-2.1-1.3b":
        width, height = 832, 480
    else:
        width, height = 720, 480

    if ORIENTATION == "portrait":
        return height, width
    return width, height


def export_scaled_video(frames, target, fps, source_width, source_height, seconds=None):
    from diffusers.utils import export_to_video
    import imageio_ffmpeg

    target_width, target_height = target_dimensions()
    raw = target.with_name(target.stem + "_raw.mp4")
    export_to_video(frames, str(raw), fps=fps)

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    video_filter = (
        f"scale={target_width}:{target_height}:"
        "force_original_aspect_ratio=increase:flags=lanczos,"
        f"crop={target_width}:{target_height}"
    )
    command = [
        ffmpeg, "-y", "-i", str(raw),
        "-vf", video_filter,
        "-t", str(seconds if seconds is not None else DURATION_SECONDS),
        "-an", "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(target)
    ]
    subprocess.run(command, check=True)
    raw.unlink(missing_ok=True)
    return target_width, target_height


def make_video_record(target, prompt, seed, fps, frame_count, source_width, source_height, seconds):
    target_width, target_height = target_dimensions()
    return {
        "file": target.name,
        "prompt": prompt,
        "seed": seed,
        "orientation": ORIENTATION,
        "duration_seconds": seconds,
        "fps": fps,
        "frames_generated": frame_count,
        "source_resolution": f"{source_width}x{source_height}",
        "output_resolution": f"{target_width}x{target_height}",
        "quality_setting": QUALITY,
        "seconds": seconds
    }


def image_job(torch):
    from diffusers import AutoPipelineForText2Image, StableDiffusionPipeline

    if MODEL == "sdxl-turbo":
        model_id = "stabilityai/sdxl-turbo"
        pipe = AutoPipelineForText2Image.from_pretrained(
            model_id, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
        steps, guidance = 4, 0.0
    else:
        model_id = "stable-diffusion-v1-5/stable-diffusion-v1-5"
        pipe = StableDiffusionPipeline.from_pretrained(
            model_id, torch_dtype=torch.float16, use_safetensors=True)
        steps, guidance = 25, 7.0

    pipe.to("cuda")
    if hasattr(pipe, "enable_attention_slicing"):
        pipe.enable_attention_slicing("max")
    if hasattr(pipe, "enable_vae_slicing"):
        pipe.enable_vae_slicing()

    items = []
    for i, prompt in enumerate(PROMPTS, 1):
        started = time.time()
        image = pipe(
            prompt=prompt, num_inference_steps=steps, guidance_scale=guidance,
            width=512, height=512, generator=generator(torch, i)
        ).images[0]
        target = OUT / f"{MODEL.replace('-', '_')}_{i:03d}.png"
        image.save(target, format="PNG", optimize=True)
        items.append({
            "file": target.name, "prompt": prompt, "seed": 27012026 + i,
            "resolution": "512x512", "steps": steps,
            "seconds": round(time.time() - started, 2)
        })
        del image
        cleanup(torch)

    del pipe
    cleanup(torch)
    return model_id, items, "text-to-image"


def generate_segments(torch, pipe, prompt, i, fps, width, height, model):
    # Short independent shots keep VRAM usage bounded on a free T4.
    # The final MP4 is a montage, not a single temporally continuous shot.
    import imageio_ffmpeg
    import tempfile
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    target = OUT / f"{model}_{i:03d}.mp4"
    remaining = DURATION_SECONDS
    total_frames = 0
    segment = 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        parts = []
        while remaining > 0:
            seconds = min(5, remaining)
            segment += 1
            seed = 27012026 + i + (segment - 1) * 1000
            kwargs = dict(prompt=prompt, height=height, width=width,
                          generator=torch.Generator(device="cuda").manual_seed(seed))
            if model == "wan_2_1_1_3b":
                kwargs.update(num_frames=seconds * fps + 1,
                              num_inference_steps=20, guidance_scale=5.0)
            else:
                kwargs.update(num_frames=seconds * fps,
                              num_videos_per_prompt=1, num_inference_steps=30,
                              guidance_scale=6.0)
            frames = pipe(**kwargs).frames[0]
            total_frames += len(frames)
            part = tmp / f"part_{segment:03d}.mp4"
            # Trim each shot to its requested duration before concatenation.
            export_scaled_video(frames, part, fps, width, height, seconds)
            parts.append(part)
            del frames
            cleanup(torch)
            remaining -= seconds
        if len(parts) == 1:
            import shutil
            shutil.copyfile(parts[0], target)
        else:
            listing = tmp / "concat.txt"
            listing.write_text("".join("file '" + p.name + "'\n" for p in parts))
            subprocess.run([ffmpeg, "-y", "-f", "concat", "-safe", "0",
                            "-i", str(listing), "-c", "copy",
                            "-movflags", "+faststart", str(target)], check=True)
    record = make_video_record(target, prompt, 27012026 + i, fps, total_frames,
                               width, height, DURATION_SECONDS)
    record["segments"] = segment
    record["segment_seconds_max"] = 5
    record["continuity"] = "independent shots, concatenated"
    return record


def wan_job(torch):
    from diffusers import AutoencoderKLWan, WanPipeline
    from diffusers.schedulers.scheduling_unipc_multistep import UniPCMultistepScheduler
    model_id = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
    width, height = generation_dimensions()
    vae = AutoencoderKLWan.from_pretrained(
        model_id, subfolder="vae", torch_dtype=torch.float32)
    pipe = WanPipeline.from_pretrained(
        model_id, vae=vae, torch_dtype=torch.float16)
    pipe.scheduler = UniPCMultistepScheduler.from_config(
        pipe.scheduler.config, flow_shift=3.0)
    pipe.enable_model_cpu_offload()
    for method in ("enable_slicing", "enable_tiling"):
        if hasattr(pipe.vae, method):
            getattr(pipe.vae, method)()
    items = []
    for i, prompt in enumerate(PROMPTS, 1):
        started = time.time()
        items.append(generate_segments(torch, pipe, prompt, i, 16, width, height,
                                       "wan_2_1_1_3b"))
        items[-1]["generation_seconds"] = round(time.time() - started, 2)
    del pipe, vae
    cleanup(torch)
    return model_id, items, "text-to-video"


def cog_job(torch):
    from diffusers import CogVideoXPipeline
    model_id = "THUDM/CogVideoX-2b"
    width, height = generation_dimensions()
    pipe = CogVideoXPipeline.from_pretrained(model_id, torch_dtype=torch.float16)
    pipe.enable_sequential_cpu_offload()
    for method in ("enable_slicing", "enable_tiling"):
        if hasattr(pipe.vae, method):
            getattr(pipe.vae, method)()
    items = []
    for i, prompt in enumerate(PROMPTS, 1):
        started = time.time()
        items.append(generate_segments(torch, pipe, prompt, i, 8, width, height,
                                       "cogvideox_2b"))
        items[-1]["generation_seconds"] = round(time.time() - started, 2)
    del pipe
    cleanup(torch)
    return model_id, items, "text-to-video"


def main():
    import torch

    if MODEL not in (
        "sdxl-turbo", "stable-diffusion-1.5",
        "wan-2.1-1.3b", "cogvideox-2b"
    ):
        raise ValueError("Unsupported model: " + MODEL)
    if ORIENTATION not in ("landscape", "portrait"):
        raise ValueError("Orientation must be landscape or portrait.")
    if QUALITY not in ("360p", "480p", "720p"):
        raise ValueError("Quality must be 360p, 480p or 720p.")
    if not 2 <= DURATION_SECONDS <= 30:
        raise ValueError("Video duration must be between 2 and 30 seconds.")

    if not torch.cuda.is_available():
        raise RuntimeError("Kaggle did not provide a CUDA GPU.")

    print("GPU:", torch.cuda.get_device_name(0), flush=True)
    print("VRAM GiB:", round(
        torch.cuda.get_device_properties(0).total_memory / 1024**3, 2), flush=True)
    print("Model:", MODEL, flush=True)
    print("Orientation:", ORIENTATION, flush=True)
    print("Output quality:", QUALITY, flush=True)
    print("Requested duration:", DURATION_SECONDS, "seconds", flush=True)

    install_runtime()
    if MODEL in ("sdxl-turbo", "stable-diffusion-1.5"):
        model_id, items, task = image_job(torch)
    elif MODEL == "wan-2.1-1.3b":
        model_id, items, task = wan_job(torch)
    else:
        model_id, items, task = cog_job(torch)

    (OUT / "manifest.json").write_text(json.dumps({
        "kernel": KERNEL_ID,
        "engine": MODEL,
        "model_id": model_id,
        "task": task,
        "settings": {
            "orientation": ORIENTATION,
            "quality": QUALITY,
            "duration_seconds": DURATION_SECONDS if task == "text-to-video" else None
        },
        "items": items
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    print("GENERATION COMPLETE", flush=True)


if __name__ == "__main__":
    main()
