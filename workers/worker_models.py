# Kaggle script kernel: SDXL Turbo, SD 1.5, Wan 2.1 1.3B, CogVideoX 2B.
import gc, json, subprocess, sys, time
from pathlib import Path

MODEL = "__MODEL__"
PROMPTS = __PROMPTS_JSON__
KERNEL_ID = "__KERNEL_ID__"
OUT = Path("/kaggle/working/results")
OUT.mkdir(parents=True, exist_ok=True)

def install_runtime():
    # Preserve Kaggle's preinstalled CUDA-enabled torch.
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "--upgrade",
        "diffusers>=0.35.0", "transformers>=4.48.0", "accelerate>=1.2.1",
        "safetensors", "sentencepiece", "ftfy", "imageio", "imageio-ffmpeg"])

def cleanup(torch):
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

def generator(torch, i):
    return torch.Generator(device="cuda").manual_seed(27012026 + i)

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
        image = pipe(prompt=prompt, num_inference_steps=steps, guidance_scale=guidance,
            width=512, height=512, generator=generator(torch, i)).images[0]
        target = OUT / f"{MODEL.replace('-', '_')}_{i:03d}.png"
        image.save(target, format="PNG", optimize=True)
        items.append({"file": target.name, "prompt": prompt, "seed": 27012026+i,
            "resolution": "512x512", "steps": steps, "seconds": round(time.time()-started, 2)})
        del image
        cleanup(torch)
    del pipe
    cleanup(torch)
    return model_id, items, "text-to-image"

def wan_job(torch):
    from diffusers import AutoencoderKLWan, WanPipeline
    from diffusers.schedulers.scheduling_unipc_multistep import UniPCMultistepScheduler
    from diffusers.utils import export_to_video
    model_id = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
    vae = AutoencoderKLWan.from_pretrained(model_id, subfolder="vae", torch_dtype=torch.float32)
    pipe = WanPipeline.from_pretrained(model_id, vae=vae, torch_dtype=torch.float16)
    pipe.scheduler = UniPCMultistepScheduler.from_config(pipe.scheduler.config, flow_shift=3.0)
    pipe.enable_model_cpu_offload()
    for method in ("enable_slicing", "enable_tiling"):
        if hasattr(pipe.vae, method):
            getattr(pipe.vae, method)()
    items = []
    for i, prompt in enumerate(PROMPTS, 1):
        started = time.time()
        frames = pipe(prompt=prompt, num_frames=49, height=480, width=832,
            guidance_scale=5.0, generator=generator(torch, i)).frames[0]
        target = OUT / f"wan_2_1_1_3b_{i:03d}.mp4"
        export_to_video(frames, str(target), fps=16)
        items.append({"file": target.name, "prompt": prompt, "seed": 27012026+i,
            "resolution": "832x480", "frames": 49, "fps": 16,
            "seconds": round(time.time()-started, 2)})
        del frames
        cleanup(torch)
    del pipe, vae
    cleanup(torch)
    return model_id, items, "text-to-video"

def cog_job(torch):
    from diffusers import CogVideoXPipeline
    from diffusers.utils import export_to_video
    model_id = "THUDM/CogVideoX-2b"
    pipe = CogVideoXPipeline.from_pretrained(model_id, torch_dtype=torch.float16)
    pipe.enable_sequential_cpu_offload()
    for method in ("enable_slicing", "enable_tiling"):
        if hasattr(pipe.vae, method):
            getattr(pipe.vae, method)()
    items = []
    for i, prompt in enumerate(PROMPTS, 1):
        started = time.time()
        frames = pipe(prompt=prompt, num_videos_per_prompt=1, num_inference_steps=30,
            guidance_scale=6.0, num_frames=49, generator=generator(torch, i)).frames[0]
        target = OUT / f"cogvideox_2b_{i:03d}.mp4"
        export_to_video(frames, str(target), fps=8)
        items.append({"file": target.name, "prompt": prompt, "seed": 27012026+i,
            "resolution": "720x480", "frames": 49, "fps": 8,
            "seconds": round(time.time()-started, 2)})
        del frames
        cleanup(torch)
    del pipe
    cleanup(torch)
    return model_id, items, "text-to-video"

def main():
    import torch
    if not torch.cuda.is_available():
        raise RuntimeError("Kaggle did not provide a CUDA GPU.")
    print("GPU:", torch.cuda.get_device_name(0), flush=True)
    print("VRAM GiB:", round(torch.cuda.get_device_properties(0).total_memory / 1024**3, 2), flush=True)
    install_runtime()
    if MODEL in ("sdxl-turbo", "stable-diffusion-1.5"):
        model_id, items, task = image_job(torch)
    elif MODEL == "wan-2.1-1.3b":
        model_id, items, task = wan_job(torch)
    elif MODEL == "cogvideox-2b":
        model_id, items, task = cog_job(torch)
    else:
        raise ValueError("Unsupported model: " + MODEL)
    (OUT / "manifest.json").write_text(json.dumps({
        "kernel": KERNEL_ID, "engine": MODEL, "model_id": model_id,
        "task": task, "items": items
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    print("GENERATION COMPLETE", flush=True)

if __name__ == "__main__":
    main()
