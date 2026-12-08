# GITHUB-AI-STUDIO

A GitHub-controlled AI creation pipeline with three paths:
- Still images: SDXL-Turbo text-to-image.
- Image + text to video: LTX-Video 2B distilled, conditioned on a reference image and a motion prompt.
- Text to video: LTX-Video 2B distilled, conditioned on a text prompt only.

GitHub Actions manages jobs and downloads artifacts. Inference runs in private Kaggle GPU kernels using the Kaggle CLI. No paid inference endpoint or paid GPU is configured.

## Reference frame
`assets/reference_frame.jpg.b64` contains the uploaded glossy 3D office-meeting frame, resized to 512×288 for transfer. Image-to-video uses it by default. Replace this file's Base64 text to animate another reference image. This repository is public, so the reference frame is publicly accessible.

## Models
- Video: [LTX-Video 2B distilled](https://github.com/Lightricks/LTX-Video), using the 0.9.6 distilled checkpoint, FP16 patch, sequential CPU offload, 832×480, 41 source frames, then FFmpeg motion interpolation to 5 seconds at 24 fps.
- Still images: `stabilityai/sdxl-turbo`, 512×512, 4 steps, FP16. Stability AI lists SDXL Turbo under its free Community License for creators and organisations below USD $1M annual revenue; above that threshold, an Enterprise License may be required. See [Stability AI licensing](https://stability.ai/license).

## One required credential
The workflow uses Kaggle username `ausreyner`. Add your Kaggle API key as the GitHub Actions secret `KAGGLE_KEY`:
https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/settings/secrets/actions

Create the key in Kaggle Account settings → API → Create New Token. Save the key value only. Do not commit credentials or paste them into chat.

## Run
1. Open this repository's Actions tab.
2. Select **Generate with Kaggle** → **Run workflow**.
3. Choose `image-to-video`, `text-to-video`, `images`, or `all`.
4. Set a prompt and count, then start the workflow.
5. Download the generated MP4/JPG from the run's Artifacts section.

The default prompt is tailored to the attached 3D office scene: subtle head turns, nods, hand gestures, weight shifts, breathing and a slow camera push-in, while retaining the characters and room composition.

## Unified editing application

The editor is being added as a separate module; the existing AI generation workflow is preserved.

- [Open the editor prototype source](editor/index.html) (run it through a local HTTP server as described in the editor guide).
- [Downloadable editor MVP](https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/actions) (open the latest successful **Editor prototype checks** run and download the `github-editor-mvp` artifact).
- [Editor implementation guide and staged product specification](docs/EDITOR_ARCHITECTURE.md)
- [Editor prototype usage and limitations](editor/README.md)

The current editor is a functional browser MVP, not yet a finished professional NLE. It supports local video/image/audio import, canvas-based video preview, direct WebGL 3D scene authoring, multi-track timeline editing (move, trim, split, delete, ripple-delete and duplicate), frame-quantized edit positions, track controls, text/background generators, basic effects and colour filters, transform keyframes, audio-track playback/mixing, local autosave, project ZIP backup/restore, manual 3D scene direction with camera/light/object/character controls and editable shot takes, Director shot notes (planning only; scenes are manually authored in the 3D Scene workspace) and real-time WebM export through browser MediaRecorder.

It provides MP4 only when the browser reports a compatible MediaRecorder codec, with WebM fallback; it does **not** yet provide ProRes/DNx output or deterministic native rendering, embedded source-video audio mixing, a professional node compositor, native 3D world engine and deterministic virtual-camera rendering, multicam, advanced grading/HDR, rotoscoping, tracking, plugin hosting, cloud collaboration or AI shot generation. The exact shipped scope and limitations are documented in [the editor guide](editor/README.md) and [the technical roadmap](docs/EDITOR_ARCHITECTURE.md).

## Limits
Kaggle free GPU capacity and account quotas are limited; jobs may queue or fail when no free accelerator is available. A working setup does not guarantee a completed generation. Start with one video, then increase batch sizes gradually. A 100-asset batch will likely need repeated sessions and depends on free quota availability.

Review each model's licence before publishing generated assets.
