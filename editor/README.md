# GITHUB Editor — browser editing MVP

Serve the repository over localhost (do not open the ES-module app directly as a `file://` URL). From the repository root, run `python -m http.server 8000`, then open `http://localhost:8000/editor/` in a current desktop Chrome or Edge browser. No package manager or external runtime installation is required.

## Public browser editor

The source repository is public. After the repository's **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions**, the deployment workflow publishes the editor at:

https://frfr-fr.github.io/GITHUB-AI-STUDIO-/

The workflow runs the HTML/DOM-selector checks and Node unit tests before publishing. It deploys the `editor/` directory as a static site. The root page redirects into the editor. For the first publication, enable GitHub Actions under repository **Settings → Pages**, then use **Actions → Publish GITHUB Editor → Run workflow** once. Later commits to `main` publish automatically.

The editor runs in the visitor's browser. Imported files, autosaves and project data are local to that browser; the public site does not provide shared accounts, server storage or cloud collaboration. Use **Download project + media ZIP** to move a project between devices.


## Working in this version

1. Click **Import** to add local video, image and audio files.
2. Drag an asset from the Media Pool to a video or audio track. Double-click an asset to add it at the playhead.
3. Select a clip to edit its transform, speed, gain, pan, opacity, text settings and supported effects in the Inspector.
4. Drag the body of a clip to move it. Drag its left or right edge to trim it. Cross-track moves are allowed between compatible video or audio tracks.
5. Use **Split**, **Slip**, **Roll**, **Ripple out trim**, **Delete**, **Ripple delete**, **Duplicate**, **Snap**, **Ripple**, **Add V Track** and **Add A Track** in the timeline toolbar.
6. Use **＋ Title** for an editable text layer or **＋ BG** for a generated colour background.
7. Director notes turn script lines into planning briefs only. They do not generate scene objects, images or footage. Use the 3D Scene workspace to build and direct the actual world, then record a shot take.
8. Color controls apply basic preview filters to the selected clip. Composite controls provide a small set of real-time canvas filter nodes.
9. Imported audio clips play through the Web Audio API with clip gain, pan, mute and fade-in/fade-out. Embedded audio from video clips is also routed through Web Audio for preview and master recording on browsers that support MediaElementAudioSourceNode.
10. Save stores the project and imported media in this browser's IndexedDB. Autosave also runs after edits.
11. **Download project + media ZIP** creates a portable, uncompressed ZIP package containing `project.json` and the imported original media. The current safety cap is 1 GB.
12. **Open** can reopen that ZIP package or a project JSON. JSON files without bundled media may require the original files to be re-imported.
13. **Render video master** records the canvas composite in real time via `canvas.captureStream()` and `MediaRecorder`. MP4 is chosen when the browser exposes a supported MP4 recorder; otherwise the export is WebM. Keep the tab open and in the foreground until it finishes.

## Direct 3D scene direction

Open the **3D Scene** workspace. This is an authored scene editor, not text-to-video or generative scene creation.

- Add and manipulate cubes, spheres, cylinders, planes, cameras and lights in a real WebGL 3D world.
- Use the move/rotate/scale gizmo directly in the viewport. Orbit/pan/dolly the editor camera independently of the shot camera.
- Edit transforms, material colour/roughness/metalness, light intensity, camera field of view, world background, ground and grid.
- Create a procedural articulated character with head, arm, forearm and leg joints, and pose those joints.
- Import and export GLB/GLTF scene assets.
- Create shot takes, animate object/camera transforms with keyframes, scrub/preview the take, and use **Add to edit timeline** to insert it as an editable clip.
- The main program preview and WebM render re-evaluate the authored 3D take at the shot clip's local timeline time.

The procedural character creator is a stylized articulated mannequin, not a photoreal character-creation system. Imported GLB/GLTF animation clips can be assigned to shot takes and scrubbed in the 3D viewport. Full retargeting, IK, motion-capture cleanup and advanced rig controls are not yet implemented. Model files imported in this session are retained in browser IndexedDB when available.

## Keyboard shortcuts

- Space: play/pause
- S: split selected clip at the playhead
- Delete / Backspace: delete selected clip (or ripple-delete when Ripple is enabled)
- Ctrl/Cmd+Z: undo
- Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z: redo
- Left/Right: step one sequence frame
- Home/End: move to sequence start/end
- Ctrl/Cmd+S: save in browser storage

## Exact limitations

- Browser output is MP4 only when `MediaRecorder.isTypeSupported()` reports a usable MP4 codec; otherwise it falls back to WebM. This does not provide ProRes or DNx output, deterministic offline rendering, or a guaranteed MP4 codec on every browser.
- Export records in real time, so a 10-minute timeline requires approximately 10 minutes of active rendering. Playback and frame pacing depend on the browser, device and media decoders.
- Export mixes imported audio tracks and routes embedded video audio through Web Audio when supported. Codec, decoder, media-element audio capture and timing behaviour vary by browser; verify the exported file before publishing.
- This is not yet a professional frame-accurate playback/rendering engine. Timeline positions and edit commands are quantized to the sequence frame rate, but browser playback and MediaRecorder are not a deterministic frame renderer.
- Supported browser effects are simple Canvas 2D filters: blur, grayscale, sepia and hue shift, plus basic exposure/contrast/saturation/temperature, opacity, transform and blend mode. This is not equivalent to a GPU node compositor.
- Keyframes support linear/hold interpolation for transform and opacity values. A graph editor, Bézier interpolation and expressions are not implemented.
- Director mode creates editable shot placeholders and prompt metadata. It does not yet generate the finished 3D shot or animate characters.
- There is no native 3D world/scene renderer, virtual-lens/camera rig, 3D tracking, rotoscoping, object masking, multicam, professional scopes, ACES/HDR pipeline, surround mixer, VST/AU/OpenFX host, real-time collaboration or cloud review server.
- The app currently stores project data locally in the browser. It does not upload media to GitHub or cloud services.
- Browser memory and media decoder limits apply, especially for large source files and ZIP packages.
- Clear site data only after exporting a project ZIP backup; browser storage is not a substitute for independent backups.

## Test status

The project includes Node unit tests for timeline timing, movement, trimming, splitting, ripple deletion, track locks, keyframe interpolation, validation and undo/redo. GitHub Actions runs these tests and checks the HTML/module syntax on each editor change.

The larger native engine and roadmap are described in `../docs/EDITOR_ARCHITECTURE.md`.
