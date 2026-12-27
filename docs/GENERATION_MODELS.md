# Free-tier image and video generation

This adds four model choices to GITHUB-AI-STUDIO. GitHub Actions controls jobs; actual neural-network inference runs inside a private Kaggle GPU kernel. GitHub's ordinary hosted runner does not generate the images or videos.

## Models

| Workflow option | Model | Task | Defaults |
|---|---|---|---|
| sdxl-turbo | stabilityai/sdxl-turbo | Text-to-image | 512×512, FP16, 4 steps |
| stable-diffusion-1.5 | stable-diffusion-v1-5/stable-diffusion-v1-5 | Text-to-image | 512×512, FP16, 25 steps |
| wan-2.1-1.3b | Wan-AI/Wan2.1-T2V-1.3B-Diffusers | Text-to-video | 832×480, 49 frames, 16 fps |
| cogvideox-2b | THUDM/CogVideoX-2b | Text-to-video | 720×480, 49 frames, 8 fps, 30 steps |

AirLLM remains a separate language-model component; it can assist with scripts and prompts but does not execute image/video diffusion.

## Kaggle credentials

The account handle used by the existing project is \`ausreyner\`. The new workflow accepts either repository Actions secret:

- \`KAGGLE_API_TOKEN\`: current Kaggle API token.
- \`KAGGLE_KEY\`: legacy Kaggle API key (used with \`KAGGLE_USERNAME=ausreyner\`).

The GitHub connection cannot inspect repository secret values. When a workflow is manually started, it checks that at least one credential exists. Never place secrets in source code, commit history, prompts or chat.

Get a token at https://www.kaggle.com/settings/api and save it as the Actions secret \`KAGGLE_API_TOKEN\`, or use the existing \`KAGGLE_KEY\` secret if already configured.

## Run

1. Open https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions/workflows/generate-models.yml
2. Select **Run workflow**.
3. Select one model, enter a prompt, choose 1–3 outputs, then start.
4. Download generated PNG or MP4 files from the Actions run artifact.

The workflow requests Kaggle's \`NvidiaTeslaT4\` machine shape. Free accelerator availability and remaining account quota are controlled by Kaggle. Runs may queue, fail to start or exhaust the free quota. Video generation on T4-class hardware can be slow.

## Limits

- Wan 2.1 1.3B configured here is text-to-video, not image-to-video.
- CogVideoX-2B configured here is text-to-video, not image-to-video.
- Settings are conservative for free T4-class hardware. They generate short clips, not complete long-form films.
- Model weights are downloaded in each new Kaggle run; Kaggle working storage is temporary.
- Outputs are downloaded to GitHub Actions artifacts, not committed into the public repository.
- A working workflow cannot guarantee successful generation when GPU quota, hardware, upstream downloads or available memory prevent execution.

## Licences

- Stable Diffusion 1.5: CreativeML Open RAIL-M; comply with its use restrictions.
- SDXL Turbo: Stability AI Non-Commercial Community License; check current terms before commercial use. This is not unrestricted commercial permission.
- Wan 2.1 T2V 1.3B: Apache 2.0 model card.
- CogVideoX-2B: Apache 2.0 model according to its project licence section.

Review the relevant model and code licences before redistribution or commercial publishing.

## Official references

- AirLLM: https://github.com/lyogavin/airllm
- SDXL Turbo: https://huggingface.co/stabilityai/sdxl-turbo
- Stable Diffusion 1.5: https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5
- Wan 2.1: https://github.com/Wan-Video/Wan2.1
- Wan 2.1 T2V 1.3B Diffusers: https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B-Diffusers
- CogVideoX: https://github.com/zai-org/CogVideo
- Kaggle CLI: https://github.com/Kaggle/kaggle-cli
