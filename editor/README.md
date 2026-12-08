# GITHUB Editor prototype

Open `index.html` in a modern desktop browser. No package manager or external runtime is required for this UI prototype.

## Demonstrated interactions
- Select clips in the sample multi-track timeline.
- Drag a clip to move it; drag its left/right handles to trim.
- Use Split, Delete, Title and Audio actions.
- Import local video, image and audio files into the media pool and drag them onto tracks.
- Paste a script in Director to generate editable shot placeholders.
- Adjust transform/timing values in the Inspector.
- Try the simple preview colour looks.
- Download a project manifest as JSON.

## Prototype limitations
This is not yet a production video editor. It does not render final video files, decode and mix arbitrary media on a frame-accurate timeline, or implement professional-grade compositing, colour, audio DSP, 3D, plugins, multicam, collaboration or AI generation. Those features are tracked in `../docs/EDITOR_ARCHITECTURE.md`.

The prototype stores imported file references only in the current browser session. The downloaded JSON manifest does not embed the media files.
