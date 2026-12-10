# GITHUB Editor — product and engineering specification

## 1. Product definition

GITHUB Editor is an original, modular video-editing and motion-design application informed by the workflows of Dinoctor, Adobe After Effects, CapCut and DaVinci Resolve. It aims to combine professional editorial, motion graphics, compositing, colour, audio, AI-assisted creation and directed scene planning in one project environment.

This is not a clone of any vendor's source code, interface artwork, logos, templates or proprietary assets. It is an independent implementation of comparable user workflows, with its own interaction design and project format.

The existing GITHUB-AI-STUDIO image and image/text-to-video generation workflow remains intact. The editor is being added as a separate module.

## 2. Delivery truth: current state

- Current delivered state: a functional browser MVP, with exact shipped scope and limits recorded in Section 17 and `editor/README.md`.
- The MVP includes local media import, browser Canvas preview, multi-track editing operations, simple effects and colour filters, transform keyframes, separate audio-track mixing, IndexedDB project/media persistence, portable ZIP save/restore and browser WebM export.
- Not implemented: a native deterministic media engine, guaranteed cross-browser MP4 / ProRes / DNx encoding, full node compositing, 3D world rendering, managed professional colour/HDR, advanced multicam, rotoscoping/tracking, native plugin hosting, cloud collaboration, or AI shot generation. These remain planned.
- The research dossier used to seed this brief contained 147 numbered sections, not the requested 1,000. Vendor-specific/version-specific claims must be validated against primary sources before being treated as requirements.

Every feature in product documentation and the app must carry one of these states: SHIPPED, EXPERIMENTAL, PLANNED, PROVIDER-DEPENDENT, PLUGIN-DEPENDENT or UNSUPPORTED.

## 3. Product principles

1. Non-destructive editing: source files are immutable; edits are stored as project decisions.
2. Progressive complexity: Director mode for guided scene creation; expert workspaces for precise editing, compositing, grading and audio.
3. One shared project model: sequences, compositions, node graphs and directed scenes refer to the same asset and time model.
4. Local-first by default: lightweight UI and editing must work offline. Heavy inference/rendering can be delegated to a configured worker.
5. Honest capability labels: no placeholder is described as a completed engine feature.
6. Portability: project format is versioned and documented; interchange adapters report unsupported/lossy constructs.
7. Privacy and licensing: private footage never goes into a public GitHub repository; cloud AI is opt-in; provider and model licences are checked.
8. Reliability and accessibility are product requirements, not optional polish.

## 4. Proposed technology architecture

### Application shell
- Desktop target: Tauri 2 with a React + TypeScript user interface.
- Native services: Rust for filesystem, project management, job orchestration, permissions and native inter-process communication.
- Browser preview: a web build for lightweight review and rough-cut tasks.
- Workspaces: Home, Media, Cut, Edit, Director, Composite, Motion, Color, Audio, Review and Deliver.
- Dockable panels, saved workspaces, multi-monitor viewers, command search, context-sensitive inspector and editable keyboard maps.
- Tablet/mobile companion: review, shot notes, rough ordering and proxy playback first; not a promise of full desktop parity.

### Native media core
- Evaluate FFmpeg libraries and GStreamer for demux/decode/encode and graph orchestration. Verify library and codec licence obligations before distribution.
- Hardware decode/encode adapters: VideoToolbox, NVDEC/NVENC, VA-API and platform APIs where available.
- GPU abstraction: Metal, Vulkan and Direct3D 12 strategy via wgpu or a dedicated renderer; report device capabilities and provide CPU fallback.
- Audio: a real-time, sample-rate-aware engine with a common clock, buses, channel routing, automation, metering, latency reporting and effect hosting.
- Background jobs: thumbnails, waveforms, proxies, optimized media, analysis, AI tasks and final renders.
- Cache identity must include source identity, time, decode parameters, effect graph version, colour pipeline, transforms and output settings.

### Project model and timeline
- Project > Sequences > Tracks > Clips / Generators / Transitions.
- Tracks have type, order, enabled/locked/mute/solo state, compositing role, channel layout and automation lanes.
- Clips reference immutable source assets and hold source in/out, timeline position, rational timebase, playback speed, transforms, keyframes, markers, effects and link groups.
- Store authoritative edit positions as rational frame/time values, not floating-point seconds. Keep source frame rate, sequence frame rate and audio sample rate distinct.
- Support insert, overwrite, append, ripple delete, ripple trim, roll, slip, slide, lift, extract, snapping, linked selection, grouping, nesting, compound clips and multicam switching.
- Provide clip thumbnails, audio waveforms, markers, subtitles, automation lanes, transitions and effect overlays.
- Virtualize off-screen timeline objects so long sequences do not create a UI element per frame.
- Editing actions are transactions with undo/redo and a recoverable journal.

### Media ingest and management
- Import common camera, phone, screen-recording, still, audio, image-sequence, vector and 3D formats according to verified decoder support.
- Media bins, smart bins, metadata, keywords, scene detection, face/object tagging (opt-in), proxies, relinking and checksum-verified card copy.
- Keep original, proxy, optimized media and cache identities linked.
- Support variable-frame-rate inputs through explicit conform policies and record the policy in project metadata.
- Report missing media, unsupported codecs, variable frame rate, colour metadata ambiguity and offline assets clearly.

## 5. Compositing, animation and 3D

### Dual editing model
- Layer view for direct manipulation and approachable editing.
- Node graph for complex visual effects and reusable processing.
- Both views represent the same composition graph; they must never silently fork into two incompatible sources of truth.
- Timeline clips can open a nested composition or node group while retaining the same source timing.

### Core node types
- Footage, still, text, shape, transform, blend, mask, keyer, blur, glow, colour, tracking, particle, 3D render, merge, audio-reactive and output.
- Node groups can expose user-facing controls as reusable presets or motion templates.
- Graphs require cycle detection, dependency tracking, bypass, caching, versioning and clear error states.

### Motion graphics
- Keyframes for all supported animatable properties.
- Linear, hold and Bézier interpolation; graph/spline editor; easing presets; motion paths; parenting; constraints; expressions and expression diagnostics.
- Shape and vector layers with paths, strokes, fills, gradients and repeaters.
- Rich text: Unicode shaping, RTL, variable fonts, paragraphs, text-on-path, per-character animators, captions and reusable templates.
- Puppet/mesh deformation and path animation are advanced capabilities.

### 2D/3D scene system
- 2D compositing coordinate spaces and 3D world/scene graph.
- Virtual cameras with focal length, sensor size, aperture, focus distance, DOF, zoom, pan, orbit, dolly, tracking and camera constraints.
- Lights, shadows, environment maps, volumetrics, particles, materials, meshes and imported geometry.
- 3D tracking/camera solve can reconstruct camera motion from footage where source quality supports it.
- Track the distinction between true 3D geometry, 2.5D cards, layered parallax and camera-mapped imagery.
- Import formats such as glTF/GLB, OBJ, FBX and Alembic only when the native reader is implemented and tested.
- Dinoctor-inspired Director mode records shot briefs and style/camera/lighting intentions only. It does not generate 3D worlds, scene objects or footage. Actual world construction, object staging, camera placement, lighting and character posing happen through direct 3D editing tools.

### Masks, roto and tracking
- Bézier and geometric masks with feather, expansion, inversion, combine modes and keyframes.
- Point, planar and 3D camera tracking.
- Tracker data can drive transforms, masks, text, 3D objects, lights and audio panning.
- Rotoscoping and AI object matte are separate workflows with manual refinement, confidence indicators, cached propagation and model/version disclosure.
- Chroma/luma keyers, despill, matte cleanup and edge refinement.

## 6. Colour management

- Explicit input, working/timeline and output colour spaces.
- OpenColorIO integration and ACES workflows subject to version and pipeline validation.
- Bit depth and precision are graph-aware; support integer and floating-point processing when the source, GPU and output path allow.
- Primary controls: lift/gamma/gain or equivalent wheels, offset, contrast, pivot, temperature, tint, saturation and HDR zones.
- Secondary controls: curves, hue-vs-hue/saturation/luma, qualifiers, power windows, tracked masks, key mixing and shot matching.
- Scopes: waveform, parade, vectorscope, histogram and HDR-aware monitoring.
- LUT management with metadata and explicit input/output transform handling.
- Colour settings must be reproducible and preserved in project, render and interchange metadata.

## 7. Audio and sound post

- Multitrack editing for dialogue, narration, ADR, music, ambience and effects.
- Clip gain, fades, pan, channel mapping, waveform editing, automation, buses, routing and group controls.
- EQ, compression, limiting, de-essing, reverb, delay, denoise, hum removal and loudness metering.
- Sample-accurate edits and sync with video using a shared clock model.
- Surround and immersive channel layouts added with clear speaker-format validation.
- VST3/AU hosting only where licensing, host SDK, platform APIs and sandbox model allow. Plugin compatibility is not assumed.
- Speech-to-text and TTS are optional providers; retain user-supplied narration and allow generated speech assets to be replaced.

## 8. Director mode and AI

- Parse script into beats, scenes and candidate shots.
- Suggested shot fields: narration span, duration, framing, camera move, scene style, lighting, set/props, character direction, visual prompt and sound cue.
- Every suggestion is editable and requires user acceptance; AI must not silently replace the edit.
- Style packs describe palettes, environments, characters, props, asset rules, transition language and render profile.
- AI tools may include transcript/captions, translation, silence/scene detection, rough-cut proposals, reframing, background removal, object masks, tracking assists, TTS, denoise, image/video generation and shot matching.
- Provider adapters declare model/version, input/output schema, region, data retention/privacy, licence, cost and quota.
- Cloud tasks are opt-in; secrets remain in GitHub Actions or worker secret stores. Never embed tokens in front-end code or project files.
- Free Kaggle capacity and GitHub Actions capacity are quota-limited; there is no guarantee that any free GPU job will start or finish.

## 9. Collaboration, review and versioning

- Autosave, named snapshots, revision graph, undo/redo transactions and crash recovery.
- Timecoded comments, annotations, approvals, comparison and proxy review links.
- Real-time editing requires an operation log, conflict resolution, leases/locks and offline merge semantics; cloud file sync alone is not collaboration.
- Local files and NAS remain first-class alongside optional cloud projects.
- Permissions distinguish owner, editor, reviewer and read-only viewer.
- Project restore must be testable after app crash, worker failure and interrupted sync.

## 10. Interchange and delivery

- Native project format: documented, versioned JSON or SQLite-backed package with asset manifest, stable IDs and migrations.
- OpenTimelineIO adapter for supported editorial structures.
- FCP XML, EDL, AAF and subtitle import/export in priority order; each adapter emits explicit warnings for unrepresentable effects.
- Subtitle formats include SRT and WebVTT; additional broadcast caption packages are a later delivery feature.
- Outputs: H.264, H.265, AV1 and high-quality mezzanine/image-sequence formats subject to validated encoder availability and licensing.
- Audio stems, still-frame exports, proxies, review files and final masters.
- Each render stores a settings snapshot and manifest containing app version, effect/plugin versions, fonts, media checksums, colour settings, warnings and output checksums.
- Batch render queue supports pause/resume/cancel/retry, progress, logs and failure recovery.

## 11. Workspace design

| Workspace | Main purpose | Key components |
|---|---|---|
| Home | Projects/templates | New/open/recover, recent projects, sample projects |
| Media | Ingest/organize | Bins, metadata, proxy controls, relink, clone/checksum |
| Cut | Fast assembly | Source viewer, dual timeline, append/insert/overwrite, sync/multicam |
| Edit | Precision NLE | Multitrack timeline, trim tools, nesting, transitions, markers |
| Director | Guided animation | Script-to-shot list, style packs, camera/light/prop direction |
| Composite | VFX | Layer stack, node graph, masks, keyers, tracking, roto, 3D |
| Motion | Graphics | Text/shape layers, graph editor, expressions, templates |
| Color | Grading | Nodes, scopes, curves, qualifiers, windows, HDR |
| Audio | Sound post | Mixer, buses, automation, ADR, effects, loudness |
| Review | Collaboration | Timecoded comments, compare, approvals, versions |
| Deliver | Render/export | Codec settings, presets, render queue, stems, captions |

Panel behaviours: resizable/dockable layouts; detachable viewers; saved workspace layouts; keyboard-driven command search; context inspector; clear empty/error/progress states; high-DPI scaling; large controls option; screen-reader labels and logical focus order.

## 12. Development phases

### Phase 0 — Evidence and requirements validation
- Build a feature-to-source traceability table.
- Record product name, version, edition, platform, source date and proof type.
- Separate native, paid-tier, cloud-only, plugin, add-on and third-party claims.
- Verify codec, model, font, plugin and stock-asset licences.
- Convert each verified capability into a user story and acceptance test.

### Phase 1 — Editing shell
- Complete project browser, asset bins, timeline UI, track controls, inspector and command/shortcut framework.
- Add transactional undo/redo, autosave, project schema, relinking and sample fixtures.
- Replace prototype-only mock data with a testable state store.
- Add timeline math tests before any rendering-engine integration.

### Phase 2 — Media engine
- Native ingest, frame-accurate decode, audio/video clock sync and thumbnails.
- Proxy/optimized media generation, waveform extraction and cache invalidation.
- Deterministic render queue with cancellation, logs, retry and output manifest.
- FFmpeg-backed delivery profiles after codec and licence audit.

### Phase 3 — Professional editorial
- Ripple, roll, slip, slide, insert, overwrite, multicam, nesting, sync, trim viewer, markers and interchange.
- Validate 4K, mixed frame rates, VFR media, long sequences and crash recovery.

### Phase 4 — Motion design and compositing
- Keyframes, graph editor, expressions, masks, chroma key, tracking, roto and node graph.
- Shape/text systems and reusable motion templates.
- 3D scene graph, cameras, lights, materials and geometry.
- Plugin API and isolation model.

### Phase 5 — Colour and audio post
- OpenColorIO/ACES, HDR, scopes, primary/secondary grading and tracked windows.
- Audio buses, automation, ADR, loudness, surround and effects hosting.
- End-to-end sync and render conformance tests.

### Phase 6 — AI and Director
- Script parsing, shot planning, captioning, TTS, reframing, tracking assistance and optional generation.
- Provider adapters, user consent, model/version tracking, quota/cost visibility and privacy controls.

### Phase 7 — Collaboration and release quality
- Project server, revision graph, review comments, proxy playback and offline merge.
- Plugin SDK, scripting API, accessibility audit, localization and hardware certification.
- Public capability matrix, compatibility list and release notes.

## 13. Initial acceptance criteria

1. Timeline positions are stored as exact rational time/frame values.
2. Insert shifts unlocked downstream clips on the target track by the inserted duration.
3. Ripple delete closes the gap without moving locked tracks.
4. Roll trim changes the shared edit point and preserves sequence duration.
5. Slip changes source in/out while preserving timeline start and duration.
6. Slide moves a clip while adjusting adjacent edits and preserving total sequence duration.
7. Undo restores the exact previous project graph and asset references.
8. Relinking a moved source preserves all edit decisions and metadata.
9. Proxy and original resolve to the same source identity and time.
10. Render duration equals sequence duration within one output frame.
11. Audio/video sync stays within a documented tolerance after VFR conform.
12. Colour transforms and LUT metadata survive save/reopen and supported interchange.
13. AI-created items record provider, model/version, prompt, timestamp and source asset references.
14. Declining an AI suggestion leaves the project unchanged.
15. Crash recovery restores the last committed edit transaction.
16. Interchange adapters warn when target formats cannot represent an effect or track construct.
17. Third-party plugins are sandboxed and denied broad filesystem access by default.
18. Keyboard-only users can operate core timeline and inspector functions.
19. Screen readers announce clip name, track, start, duration and selection state.
20. Background proxy, waveform and thumbnail generation does not freeze the UI.

## 14. Risk register

- Codec patent and redistribution obligations vary by format and jurisdiction; technical support is not a licence grant.
- OpenFX/VST compatibility requires ABI, host, platform and licensing work; it cannot be guaranteed by simply adding a menu.
- A browser UI alone cannot provide Resolve-class real-time decode, grading, audio DSP and 3D compositing across all devices.
- GitHub Actions and Kaggle free compute are quota-limited and may queue or fail.
- Generative video/TTS providers have changing terms, privacy conditions, costs, safety restrictions and rate limits.
- Interchange loses fidelity when applications use different effects, colour models, timing, fonts or graph semantics.
- Real-time collaboration requires conflict-free project operations, not just cloud drive synchronisation.
- “All features” changes as source applications evolve. Each release must publish its verified support matrix.

## 15. Capability status vocabulary

- SHIPPED: implemented and covered by tests or a reproducible manual procedure.
- EXPERIMENTAL: usable but unstable, incomplete or limited in compatibility.
- PLANNED: specified but not implemented.
- PROVIDER-DEPENDENT: requires an external model/account/service.
- PLUGIN-DEPENDENT: requires a separate plugin or licensed extension.
- UNSUPPORTED: not implemented or not supported on a target platform.

## 16. Source links for ongoing verification

- Dinoctor FAQ: https://dinoctor.com/faq
- Dinoctor Shot List Maker: https://dinoctor.com/tools/shot-list-maker
- Adobe After Effects Help: https://helpx.adobe.com/after-effects/desktop.html
- Adobe After Effects What's New: https://helpx.adobe.com/after-effects/desktop/what-s-new/whats-new.html
- CapCut official site: https://www.capcut.com/
- CapCut multi-track editing guide: https://www.capcut.com/resource/how-to-edit-multiple-video-and-audio-tracks-in-capcut
- DaVinci Resolve product page: https://www.blackmagicdesign.com/products/davinciresolve
- FFmpeg documentation: https://ffmpeg.org/documentation.html
- OpenTimelineIO documentation: https://opentimelineio.readthedocs.io/
- OpenColorIO documentation: https://opencolorio.readthedocs.io/


## 17. Browser MVP implementation status (2026-12-08)

This section supersedes the earlier "initial browser shell only" status notes above. It describes code present on the development branch and must not be read as a claim of complete Resolve/After Effects/CapCut/Dinoctor parity.

### Implemented in the current editor branch

| Capability | Current status | Exact scope |
|---|---|---|
| Browser application shell | SHIPPED | Responsive workspace tabs, media pool, program canvas, timeline and Inspector |
| File ingest | SHIPPED | Local video, image and audio file import; browser metadata loading |
| Multi-track timeline | SHIPPED | Video/title/audio tracks; add more video/audio tracks |
| Clip move/trim | SHIPPED | Pointer-based move, left/right trim, compatible cross-track move, slip and roll one-frame operations, ripple out-trim |
| Frame quantization | SHIPPED | Edit positions quantized to the configured sequence fps; not a deterministic render clock |
| Split/delete | SHIPPED | Split at the playhead, normal delete and same-track ripple delete |
| Duplicate and snap | SHIPPED | Duplicate at next edit point; snap to clip edges, markers and sequence start |
| Track controls | SHIPPED | Lock video/audio tracks, hide video tracks, mute audio tracks |
| Text and generators | SHIPPED | Text clips and gradient background generator |
| Preview | SHIPPED | Canvas compositing of imported image/video frames and generated text/background layers |
| Transforms | SHIPPED | Position, scale, rotation, opacity, playback speed |
| Keyframes | EXPERIMENTAL | Linear/hold interpolation for transform and opacity properties; no graph editor or expressions |
| Effects | EXPERIMENTAL | Canvas blur, grayscale, sepia, hue shift, simple blend modes |
| Primary colour | EXPERIMENTAL | Browser filter approximations for exposure, contrast, saturation and temperature; no managed grading pipeline |
| Audio preview | SHIPPED | Audio-track BufferSource playback/mix with gain, pan, mute and clip fade controls |
| Local project save | SHIPPED | IndexedDB project + imported media storage; localStorage manifest fallback |
| Portable project backup | SHIPPED | ZIP package with JSON manifest and original imported files; uncompressed, 1 GB cap |
| Browser render | EXPERIMENTAL | Real-time canvas capture to WebM through MediaRecorder; browser codec and performance dependent |
| Director shot planner | SHIPPED | Script-to-shot placeholder clips plus editable text and style/camera/lighting metadata |
| Automated tests | SHIPPED | Node unit tests cover project timing/edit operations; GitHub Actions validates modules and HTML |

### Important implementation boundaries

- Source video audio is currently not decoded/mixed. Only separately imported audio-track clips enter the audio mix.
- Browser WebM rendering draws the current project composite in real time. It is not a deterministic offline render farm and cannot guarantee exact frame pacing on every device.
- The browser renderer uses Canvas 2D filters. It is not an OpenFX/Fusion/After Effects GPU compositor.
- The Director planner records scene direction; it does not build/animate a real 3D world, character rig, camera lens or lighting simulation.
- The ZIP package is deliberately uncompressed and limited to 1 GB to keep the initial implementation simple. It is a GITHUB Editor package, not an interchange standard.
- Imported media is stored locally in the browser. There is no server-side cloud project service.
- The project is not yet deployed as a hosted site. The current development changes are on `feature/unified-video-editor` and in pull request #1.

### Still planned before professional-editor claims are justified

1. Native desktop packaging and filesystem/media permission model.
2. Native media demux/decode, frame scheduler, proxies, optimized media, cache and deterministic renderer.
3. MP4/H.264, H.265, AV1, ProRes and DNx render paths subject to encoder and licence checks.
4. Sample-accurate audio timeline, buses, automation, EQ/dynamics, loudness and surround. Embedded source-video audio is now routed through the browser Web Audio graph for preview and master capture where supported.
5. Ripple insert/overwrite, roll/slip/slide, multicam sync, compound timelines, nested sequences and interchange adapters.
6. Full node compositor, masks, rotoscoping, chroma key, planar/3D tracking, particles, motion graph editor and expressions.
7. 3D scene graph, geometry, materials, imported models, lights, world environments, virtual cameras, camera/lens controls and DOF.
8. Managed colour pipeline, OpenColorIO/ACES, HDR, scopes, secondary grading and tracked windows.
9. Caption, transcription, TTS, smart-edit and generative-media provider adapters with privacy, cost and model provenance.
10. Plugin SDK, sandboxing, OpenFX/VST/AU hosts, collaboration service, revision graph and review links.
11. Cross-platform performance, accessibility, large-project and crash-recovery test matrix.

### Browser and resource caveats

- Preferred initial browser target is current desktop Chrome or Edge because Canvas CaptureStream, MediaRecorder and Web Audio codec/API support vary by browser and device.
- Large video decoding, audio decoding and ZIP package creation can consume substantial memory. The 1 GB ZIP cap is a protective limit, not a guarantee that all 1 GB packages fit on every device.
- This branch must remain explicitly labelled an MVP until each native/advanced capability above has an implementation, reproducible test and capability-matrix entry.


### Direct scene-direction implementation update (2026-12-08)

A browser WebGL scene-authoring workspace is now included in the development branch. It allows direct manipulation of scene objects through viewport transform gizmos, camera orbit controls, object/material/light/camera properties, basic procedural character articulation, imported GLB animation clip playback, GLB/GLTF import/export, keyframed shot takes and insertion of those takes as clips in the main timeline. The existing Canvas renderer invokes the authored scene take at the active timeline time, so a take can be composited into a browser WebM render without generated video frames.

This remains an experimental browser scene engine. It is not a replacement for a native GPU renderer, full character-rigging suite, inverse kinematics, mocap retargeting/cleanup, volumetric/advanced lighting, physically based camera/lens simulation, deterministic offline frame rendering or a professional interchange pipeline. Imported model persistence depends on browser IndexedDB. The scene engine currently loads Three.js modules from a pinned CDN release and therefore requires network access the first time it is opened.


### Browser editor completion pass (2026-12-10)

The browser delivery now restores the script-breakdown controls as an explicitly non-generative shot-notes tool, exposes linear/hold/ease-in/ease-out/ease-in-out/smoothstep interpolation in the clip inspector, and validates every static app-level DOM selector plus all shipped ES-module syntax. Embedded audio from video assets is mixed via a Web Audio media-element source into preview and the master recording stream on compatible browsers. The project remains local-first.

A GitHub Pages deployment workflow publishes only the `editor/` static application, with a root redirect to the editor. The repository must have Pages set to **GitHub Actions** once in Settings before the public site is live. This deployment does not add user accounts, server-side project storage or collaboration.

These additions improve the browser MVP but do not remove the native-engine and advanced-compositing limits in the still-planned list above. No commercial-editor parity claim is made.
