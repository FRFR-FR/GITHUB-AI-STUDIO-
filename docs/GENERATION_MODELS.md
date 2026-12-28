# Free-tier image and video generation

GITHUB-AI-STUDIO uses GitHub Actions for orchestration and a private Kaggle GPU kernel for actual inference. GitHub's hosted runner does not generate the images or videos itself.

## Models

| Workflow option | Model | Task | Inference defaults |
|---|---|---|---|
| sdxl-turbo | stabilityai/sdxl-turbo | Text-to-image | 512×512, FP16, 4 steps |
| stable-diffusion-1.5 | stable-diffusion-v1-5/stable-diffusion-v1-5 | Text-to-image | 512×512, FP16, 25 steps |
| wan-2.1-1.3b | Wan-AI/Wan2.1-T2V-1.3B-Diffusers | Text-to-video | 16 fps; 480p-class inference |
| cogvideox-2b | THUDM/CogVideoX-2b | Text-to-video | 8 fps; 480p-class inference |

AirLLM remains a separate language-model component. It can assist with prompts and scripts, but it is not an image/video diffusion generator.

## Video controls

Open [Actions → Generate with SD and video models](https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions/workflows/generate-models.yml) and choose a video model. The manual workflow now exposes:

| Setting | Choices | Meaning |
|---|---|---|
| Duration | 2–6, 10, 15, 20, 25 or 30 seconds | Applied to every clip in that run |
| Orientation | Landscape or portrait | 16:9 output or 9:16 output |
| Output resolution | 360p, 480p or 720p HD | Final MP4 dimensions |
| Count | 1–3 | Number of clips generated from the prompt |

The output is encoded as H.264 MP4, cropped to the selected aspect ratio, and scaled with Lanczos resizing. The exact output dimensions are 640×360, 848×480 or 1280×720 for landscape; portrait uses the swapped dimensions.

**Resolution note:** these are output/export resolutions. Wan 2.1 1.3B is officially recommended at 480p; its model card notes that 720p results are less stable than 480p. CogVideoX 2B's Diffusers defaults are 720×480. To keep the free T4-class path more reliable, 720p exports use 480p-class generation followed by upscaling. Upscaling changes pixel dimensions; it does not create new native model detail. The 360p option uses a smaller generation size. See the model references below.

Wan generates at 16 fps and CogVideoX at 8 fps in this workflow. Duration, frame count and FPS are written into each model manifest. Longer clips and larger output sizes take longer and can hit Kaggle's free accelerator limits. Start with one clip when testing.

The orientation, duration and resolution settings apply to the two video models. The still-image models remain square 512×512 and ignore those video-only settings.

## Kaggle credentials

The Kaggle account handle configured in the workflow is \`ausreyner\`. The workflow accepts either repository Actions secret:

- \`KAGGLE_API_TOKEN\`: current Kaggle API token.
- \`KAGGLE_KEY\`: legacy Kaggle API key (used with \`KAGGLE_USERNAME=ausreyner\`).

The GitHub connection cannot inspect repository secret values. Never place secrets in source code or commit history.

Get a token at https://www.kaggle.com/settings/api and save it as the Actions secret \`KAGGLE_API_TOKEN\`, or use the existing \`KAGGLE_KEY\` secret. Manage secrets at https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/settings/secrets/actions.

## Kaggle kernel hand-off fix

Kaggle derives a new kernel URL slug from its title. The title and metadata \`id\` must resolve to the same slug. The previous submitter used a display title that generated a different slug from the ID it then polled, so the upload appeared successful but status checks repeatedly failed with \`Permission 'kernels.get' was denied\`. The submitter now uses a matching title/ID, checks Kaggle's returned URL, and stops immediately on permission or missing-kernel responses instead of polling for five hours.

## Run

1. Open https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions/workflows/generate-models.yml.
2. Select **Run workflow**.
3. Choose the model, prompt and output count. For video models, also choose duration, orientation and output resolution.
4. Start the workflow and download the generated PNG/MP4 files from the Actions run artifact.

The workflow requests Kaggle's \`NvidiaTeslaT4\` machine shape. Free accelerator availability and remaining account quota are controlled by Kaggle. Runs may queue, fail to start or exhaust the free quota.

## Limits

- Wan 2.1 1.3B and CogVideoX-2B are text-to-video in this workflow, not image-to-video.
- Clip duration is selectable up to 30 seconds. Longer clips are generated as independent shots of at most five seconds and joined into one MP4; scene continuity is not guaranteed. Runtime increases with the number of shots.
- Model weights are downloaded in each new Kaggle run; Kaggle working storage is temporary.
- Outputs are downloaded to GitHub Actions artifacts, not committed into this public repository.
- A working workflow cannot guarantee successful generation when GPU quota, hardware, upstream downloads or available memory prevent execution.

## Licences

- Stable Diffusion 1.5: CreativeML Open RAIL-M; comply with its use restrictions.
- SDXL Turbo: Stability AI Non-Commercial Community License; verify terms before commercial use.
- Wan 2.1 T2V 1.3B: Apache 2.0 model card.
- CogVideoX-2B: see the upstream project licence.

Review the relevant model and code licences before redistribution or commercial publishing.

## Official references

- Kaggle kernel metadata rules: https://github.com/Kaggle/kaggle-cli/blob/main/docs/kernels_metadata.md
- Kaggle kernels CLI: https://github.com/Kaggle/kaggle-cli/blob/main/docs/kernels.md
- AirLLM: https://github.com/lyogavin/airllm
- SDXL Turbo: https://huggingface.co/stabilityai/sdxl-turbo
- Stable Diffusion 1.5: https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5
- Wan 2.1 T2V 1.3B: https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B-Diffusers
- CogVideoX: https://huggingface.co/docs/diffusers/api/pipelines/cogvideox
- Kaggle CLI: https://github.com/Kaggle/kaggle-cli

## 30-second clips

Select 30 seconds in the workflow. The worker generates six independent five-second shots using different seeds and joins them into one MP4. This bounds GPU memory, but is not a single continuous 30-second generation. Each shot uses the same prompt. Free Kaggle quota and the workflow timeout may prevent completion, especially with multiple clips. Start with count 1. Actual GPU execution has not been verified by the compile checks.
