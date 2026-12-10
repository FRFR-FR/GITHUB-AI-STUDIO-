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

The browser-based **GITHUB Editor** is included in this public repository. The source is available to anyone, and the live browser build is published through GitHub Pages after Pages is enabled for this repository.

- **Editor URL:** https://frfr-fr.github.io/GITHUB-AI-STUDIO-/
- **Editor source:** [editor/index.html](editor/index.html)
- **Editor guide:** [editor/README.md](editor/README.md)
- **Technical specification and capability boundaries:** [docs/EDITOR_ARCHITECTURE.md](docs/EDITOR_ARCHITECTURE.md)

### One-time Pages setup

In the repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. The `Publish GITHUB Editor` workflow then validates the editor and publishes it on pushes to `main`. The editor URL above becomes available after the first successful deployment. After choosing GitHub Actions, open **Actions → Publish GITHUB Editor → Run workflow** once to perform the first deployment; later pushes to `main` publish automatically. The repository itself is already public; this one-time Pages setting is needed for the hosted browser launch link.

### Current browser-editor capabilities

The browser editor includes a multi-track timeline for local video, image and audio, timeline clip moves/trims/splits/slips/rolls/ripple trimming and deletes, track controls, titles and background layers, clip effects and basic colour controls, transform keyframes with linear/hold/easing interpolation, undo/redo, local autosave, portable project-plus-media ZIP backup, an editable Three.js world stage with cameras/lights/materials and a basic articulated actor, imported GLB/GLTF models and authored shot takes. Script breakdown creates planning notes only; every world and shot is still manually assembled and directed.

Imported audio clips and embedded audio from imported video clips are routed through the browser Web Audio graph for preview and master recording when the browser supports the necessary media APIs. The master render uses real-time Canvas capture and MediaRecorder; MP4 is selected only when the browser reports a compatible recorder format, otherwise the export is WebM.

### Important limits

This is a substantial browser editing prototype, not full feature parity with DaVinci Resolve, After Effects, CapCut or Dinoctor. It is not a native deterministic media engine. ProRes/DNx and guaranteed codec selection, proxy/transcode management, sample-accurate audio automation and buses, full node compositing, masks/rotoscoping/tracking, ACES/HDR colour management, advanced scopes and grading, multicam, advanced rigging/IK/mocap retargeting, volumetric rendering, plugin hosting, cloud collaboration and shared cloud project storage are not implemented. Some features depend on browser and device support. Project data and imported media remain in the user's local browser unless the user explicitly exports a package; the Pages site does not upload them.

## Limits
Kaggle free GPU capacity and account quotas are limited; jobs may queue or fail when no free accelerator is available. A working setup does not guarantee a completed generation. Start with one video, then increase batch sizes gradually. A 100-asset batch will likely need repeated sessions and depends on free quota availability.

Review each model's licence before publishing generated assets.
