# GITHUB-AI-STUDIO

A GitHub-controlled AI creation pipeline with separate generation engines:
- Still images: SDXL Turbo and Stable Diffusion 1.5.
- Text-to-video: Wan 2.1 1.3B and CogVideoX 2B.
- Existing text-to-video and image-to-video: LTX-Video 2B distilled.
- Language-model orchestration: AirLLM (separate from image/video diffusion).

GitHub Actions manages jobs and downloads artifacts. Image and video inference runs in private Kaggle GPU kernels using the Kaggle CLI. No paid inference endpoint or paid GPU is configured. GitHub's standard hosted runner does not itself have a GPU.

## Image and video generation

See [docs/GENERATION_MODELS.md](docs/GENERATION_MODELS.md) for model details, setup, licences, controls and limitations.

Run one of the four models from [Actions → Generate with SD and video models](https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions/workflows/generate-models.yml). Select a model, enter a prompt and choose 1–3 outputs. Video runs also let you choose:
- **Duration:** 2–6, 10, 15, 20, 25 or 30 seconds per clip (longer clips join independent five-second shots).
- **Orientation:** landscape (16:9) or portrait (9:16).
- **Export size:** 360p, 480p or 720p HD.

The 720p setting creates a 720p MP4 export by upscaling from the model's 480p-class inference size. It is an output-resolution choice, not native 720p model detail. The SDXL Turbo and Stable Diffusion 1.5 image modes remain square 512×512.

The output PNG/MP4 files and a ZIP archive are attached to the completed GitHub Actions run as an artifact. The workflow now checks that the Kaggle kernel title and URL slug match and fails promptly if Kaggle rejects the status lookup.

## Kaggle credentials

The workflow uses Kaggle username \`ausreyner\`. Configure either of these GitHub Actions repository secrets:
- \`KAGGLE_API_TOKEN\`: current Kaggle API token.
- \`KAGGLE_KEY\`: legacy Kaggle API key.

The existing LTX workflow also accepts either credential. The credential value is never stored in the repository. The GitHub connector cannot inspect secret values, so generation workflows check for a credential at runtime.

Create a current API token in Kaggle Account settings → API, then add it as \`KAGGLE_API_TOKEN\`, or use the already configured \`KAGGLE_KEY\` secret. Repository secrets: https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/settings/secrets/actions

## Existing LTX pipeline

The repository's LTX pipeline remains available:
- Still images: SDXL-Turbo text-to-image.
- Image + text to video: LTX-Video 2B distilled, conditioned on a reference image and a motion prompt.
- Text to video: LTX-Video 2B distilled, conditioned on a text prompt only.

Run it through the [Generate with Kaggle workflow](https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions/workflows/generate.yml). Add files under \`assets/requests/\` to trigger the request-based push path; editing scripts/workers alone does not launch an expensive generation job.

## Reference frame

\`assets/reference_frame.jpg.b64\` contains the uploaded 3D office-meeting frame, resized to 512×288 for transfer. The LTX image-to-video route uses it by default. Replace this file's Base64 text to animate another reference image. This repository is public, so the reference frame is publicly accessible.

## Models and licensing

- LTX-Video: see the [Lightricks repository](https://github.com/Lightricks/LTX-Video) and its model terms.
- SDXL Turbo: Stability AI Non-Commercial Community License; verify current terms before commercial publication.
- Stable Diffusion 1.5: CreativeML Open RAIL-M; comply with its use restrictions.
- Wan 2.1 T2V 1.3B: Apache 2.0 model card.
- CogVideoX-2B: Apache 2.0 model licence.

Read [docs/GENERATION_MODELS.md](docs/GENERATION_MODELS.md) and the upstream model licences before publishing or redistributing.

## Unified editing application

The browser-based **GITHUB Editor** is included in this public repository. The source is available to anyone, and the live browser build is published through GitHub Pages after Pages is enabled for this repository.

- **Editor URL:** https://frfr-fr.github.io/GITHUB-AI-STUDIO-/
- **Editor source:** [editor/index.html](editor/index.html)
- **Editor guide:** [editor/README.md](editor/README.md)
- **Technical specification and capability boundaries:** [docs/EDITOR_ARCHITECTURE.md](docs/EDITOR_ARCHITECTURE.md)

### One-time Pages setup

In the repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. The \`Publish GITHUB Editor\` workflow then validates the editor and publishes it on pushes to \`main\`. The editor URL above becomes available after the first successful deployment. After choosing GitHub Actions, open **Actions → Publish GITHUB Editor → Run workflow** once to perform the first deployment; later pushes to \`main\` publish automatically. The repository itself is already public; this one-time Pages setting is needed for the hosted browser launch link.

### Current browser-editor capabilities

The browser editor includes a multi-track timeline for local video, image and audio, timeline clip moves/trims/splits/slips/rolls/ripple trimming and deletes, track controls, titles and background layers, clip effects and basic colour controls, transform keyframes with linear/hold/easing interpolation, undo/redo, local autosave, portable project-plus-media ZIP backup, an editable Three.js world stage with cameras/lights/materials and a basic articulated actor, imported GLB/GLTF models and authored shot takes. Script breakdown creates planning notes only; every world and shot is still manually assembled and directed.

Imported audio clips and embedded audio from imported video clips are routed through the browser Web Audio graph for preview and master recording when the browser supports the necessary media APIs. The master render uses real-time Canvas capture and MediaRecorder; MP4 is selected only when the browser reports a compatible recorder format, otherwise the export is WebM.

### Important editor limits

This is a substantial browser editing prototype, not full feature parity with DaVinci Resolve, After Effects, CapCut or Dinoctor. It is not a native deterministic media engine. ProRes/DNx and guaranteed codec selection, proxy/transcode management, sample-accurate audio automation and buses, full node compositing, masks/rotoscoping/tracking, ACES/HDR colour management, advanced scopes and grading, multicam, advanced rigging/IK/mocap retargeting, volumetric rendering, plugin hosting, cloud collaboration and shared cloud project storage are not implemented. Some features depend on browser and device support. Project data and imported media remain in the user's local browser unless the user explicitly exports a package; the Pages site does not upload them.

## General limits

Kaggle free GPU capacity and account quotas are limited; jobs may queue or fail when no free accelerator is available. A working setup does not guarantee a completed generation. Start with one output per run, then increase counts gradually. Model weights are downloaded in each new Kaggle run, because Kaggle working storage is temporary. Outputs are uploaded to temporary GitHub Actions artifacts rather than committed into this public repository.
