# Kaggle script kernel: SDXL-Turbo still-image generation.
import json, subprocess, sys, time
from pathlib import Path

PROMPTS = __PROMPTS_JSON__
KERNEL_ID = "__KERNEL_ID__"
OUT = Path("/kaggle/working/results")
OUT.mkdir(parents=True, exist_ok=True)

subprocess.check_call([sys.executable, "-m", "pip", "install", "-q",
    "diffusers>=0.32.0", "transformers>=4.45.0", "accelerate>=1.0.0",
    "safetensors", "Pillow"])
import torch
from diffusers import AutoPipelineForText2Image

if not torch.cuda.is_available():
    raise RuntimeError("Kaggle did not provide a CUDA GPU.")
model_id = "stabilityai/sdxl-turbo"
pipe = AutoPipelineForText2Image.from_pretrained(
    model_id, torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.to("cuda")
items = []
for i, prompt in enumerate(PROMPTS, start=1):
    seed = 10000 + i
    start = time.time()
    image = pipe(prompt=prompt, num_inference_steps=4, guidance_scale=0.0,
        width=512, height=512,
        generator=torch.Generator(device="cuda").manual_seed(seed)).images[0]
    path = OUT / f"image_{i:03d}.jpg"
    image.save(path, quality=94, optimize=True)
    items.append({"file": path.name, "prompt": prompt, "seed": seed,
        "width": 512, "height": 512, "seconds": round(time.time()-start, 2)})
(OUT / "manifest.json").write_text(json.dumps({
    "engine": model_id, "kernel": KERNEL_ID, "items": items}, indent=2))
print("IMAGE BATCH COMPLETE", flush=True)
