import { activeClips, interpolateKeyframes, projectDuration } from "./core.mjs";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dbToGain = db => Math.pow(10, db / 20);

export class MediaEngine {
  constructor(canvas, onStatus = () => {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.onStatus = onStatus;
    this.assets = new Map();
    this.audioContext = null;
    this.audioNodes = [];
    this.videoAudioGraphs = new Map();
    this.playing = false;
    this.lastTime = -1;
    this.sceneCanvas = null;
  }

  setSceneCanvas(canvas) { this.sceneCanvas = canvas; }

  addFile(id, file) {
    const type = file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : "image";
    const url = URL.createObjectURL(file);
    const item = { id, name: file.name, type, blob: file, url, duration: 0, element: null, buffer: null, loadPromise: null };
    if (type === "video") {
      const element = document.createElement("video");
      element.src = url; element.preload = "auto"; element.muted = true; element.playsInline = true;
      item.element = element;
      item.loadPromise = new Promise(resolve => {
        element.addEventListener("loadedmetadata", () => { item.duration = Number.isFinite(element.duration) ? element.duration : 0; resolve(item); }, { once: true });
        element.addEventListener("error", () => resolve(item), { once: true });
      });
      element.addEventListener("seeked", () => { if (!this.playing && this.lastProject) this.render(this.lastProject, this.lastTime, false); });
      element.addEventListener("loadeddata", () => { if (!this.playing && this.lastProject) this.render(this.lastProject, this.lastTime, false); });
      element.load();
    } else if (type === "image") {
      const image = new Image();
      item.element = image;
      item.loadPromise = new Promise(resolve => {
        image.onload = () => { item.duration = 0; resolve(item); };
        image.onerror = () => resolve(item);
      });
      image.src = url;
    } else {
      const audio = document.createElement("audio");
      audio.preload = "metadata";
      audio.src = url;
      item.element = audio;
      item.loadPromise = new Promise(resolve => {
        audio.addEventListener("loadedmetadata", () => { item.duration = Number.isFinite(audio.duration) ? audio.duration : 0; resolve(item); }, { once: true });
        audio.addEventListener("error", () => resolve(item), { once: true });
      });
      audio.load();
    }
    this.assets.set(id, item);
    return item;
  }

  restoreAsset(id, row) {
    if (!row || !row.blob) return null;
    const file = row.blob instanceof File ? row.blob : new File([row.blob], row.name || "restored-media", { type: row.blob.type || row.mimeType || "" });
    return this.addFile(id, file);
  }

  getAsset(id) { return this.assets.get(id) || null; }

  registerCanvasAsset(id, canvas) {
    if (!canvas) throw new Error("Cannot register an empty scene canvas");
    this.assets.set(id, { id, name: "Authored 3D world", type: "image", element: canvas, duration: 0, url: null, blob: null });
  }

  setSceneDirector(director) { this.sceneDirector = director; }

  async ensureAudioContext() {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) throw new Error("Web Audio is not supported in this browser");
    if (!this.audioContext || this.audioContext.state === "closed") this.audioContext = new AudioContextCtor();
    if (this.audioContext.state !== "running") await this.audioContext.resume();
    return this.audioContext;
  }

  async decodeAudio(asset) {
    if (asset.buffer) return asset.buffer;
    if (asset.decodePromise) return asset.decodePromise;
    const ctx = await this.ensureAudioContext();
    asset.decodePromise = asset.blob.arrayBuffer().then(data => ctx.decodeAudioData(data.slice(0))).then(buffer => {
      asset.buffer = buffer;
      if (!asset.duration) asset.duration = buffer.duration;
      return buffer;
    }).catch(error => {
      asset.decodePromise = null;
      throw new Error("Could not decode audio from " + asset.name + ": " + error.message);
    });
    return asset.decodePromise;
  }

  _clipValue(clip, property, localTime) {
    return interpolateKeyframes(clip, property, localTime);
  }

  _drawMedia(ctx, image, width, height, fit = "cover") {
    const iw = image.videoWidth || image.naturalWidth || image.width;
    const ih = image.videoHeight || image.naturalHeight || image.height;
    if (!iw || !ih) return;
    const scale = fit === "contain" ? Math.min(width / iw, height / ih) : Math.max(width / iw, height / ih);
    const dw = iw * scale, dh = ih * scale;
    ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
  }

  _filterFor(clip) {
    const filters = [];
    const grade = clip.grade || {};
    const exposure = Number(grade.exposure || 0);
    const contrast = Number(grade.contrast || 100);
    const saturation = Number(grade.saturation || 100);
    const temperature = Number(grade.temperature || 0);
    filters.push("brightness(" + Math.pow(2, exposure) + ")");
    filters.push("contrast(" + contrast + "%)");
    filters.push("saturate(" + saturation + "%)");
    if (temperature) filters.push("sepia(" + Math.abs(temperature) / 250 + ")");
    for (const fx of clip.effects || []) {
      if (fx.enabled === false) continue;
      if (fx.type === "blur") filters.push("blur(" + clamp(Number(fx.amount || 4), 0, 40) + "px)");
      if (fx.type === "grayscale") filters.push("grayscale(" + clamp(Number(fx.amount || 100), 0, 100) + "%)");
      if (fx.type === "sepia") filters.push("sepia(" + clamp(Number(fx.amount || 100), 0, 100) + "%)");
      if (fx.type === "hue") filters.push("hue-rotate(" + Number(fx.amount || 0) + "deg)");
    }
    return filters.join(" ");
  }

  _drawText(ctx, clip, width, height) {
    const text = String(clip.text || clip.name || "Title");
    const size = clamp(Number(clip.fontSize || 64), 10, 240);
    const font = clip.fontFamily || "Arial";
    ctx.font = (clip.fontWeight || "700") + " " + size + "px " + JSON.stringify(font);
    ctx.textAlign = clip.textAlign || "center";
    ctx.textBaseline = "middle";
    const maxWidth = width * 0.84;
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    }
    if (line) lines.push(line);
    const lineHeight = size * 1.2;
    const x = clip.textAlign === "left" ? -maxWidth / 2 : clip.textAlign === "right" ? maxWidth / 2 : 0;
    const y = -((lines.length - 1) * lineHeight) / 2;
    if (clip.backgroundColor && clip.backgroundColor !== "transparent") {
      ctx.fillStyle = clip.backgroundColor;
      ctx.fillRect(-maxWidth / 2 - 20, y - lineHeight / 2 - 12, maxWidth + 40, lines.length * lineHeight + 24);
    }
    ctx.lineWidth = Math.max(1, size / 18);
    ctx.strokeStyle = clip.strokeColor || "rgba(0,0,0,.5)";
    ctx.fillStyle = clip.color || "#ffffff";
    lines.forEach((part, i) => {
      ctx.strokeText(part, x, y + i * lineHeight, maxWidth);
      ctx.fillText(part, x, y + i * lineHeight, maxWidth);
    });
  }

  async prepareVideoAudio(project, exportDestination = null) {
    const ctx = await this.ensureAudioContext();
    const videoIds = new Set((project.clips || [])
      .filter(clip => clip.kind === "video" && clip.assetId)
      .map(clip => clip.assetId));

    for (const id of videoIds) {
      const asset = this.assets.get(id);
      if (!asset?.element || asset.type !== "video") continue;
      try {
        let graph = this.videoAudioGraphs.get(id);
        if (!graph) {
          const source = ctx.createMediaElementSource(asset.element);
          const gain = ctx.createGain();
          const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          gain.gain.value = 0;
          source.connect(gain);
          let output = gain;
          if (pan) {
            gain.connect(pan);
            output = pan;
          }
          output.connect(ctx.destination);
          asset.element.muted = false;
          graph = { source, gain, pan, output, exportDestinations: new Set() };
          this.videoAudioGraphs.set(id, graph);
        }
        if (exportDestination && !graph.exportDestinations.has(exportDestination)) {
          graph.output.connect(exportDestination);
          graph.exportDestinations.add(exportDestination);
        }
      } catch (error) {
        this.onStatus("Embedded audio is unavailable for " + asset.name + ": " + error.message);
      }
    }
  }

  _syncVideoAudio(project, time, playing) {
    const ctx = this.audioContext;
    if (!ctx || ctx.state === "closed") return;
    const now = ctx.currentTime;
    for (const graph of this.videoAudioGraphs.values()) {
      graph.gain.gain.setTargetAtTime(0, now, 0.015);
    }
    if (!playing) return;

    for (const clip of activeClips(project, time, ["video"])) {
      const track = project.tracks.find(item => item.id === clip.trackId);
      if (clip.mute || track?.muted || track?.hidden) continue;
      const graph = this.videoAudioGraphs.get(clip.assetId);
      if (!graph) continue;

      const local = Math.max(0, time - clip.start);
      let level = dbToGain(Number(clip.gain || 0));
      if (clip.fadeIn) level *= clamp(local / Math.max(0.001, Number(clip.fadeIn)), 0, 1);
      if (clip.fadeOut) level *= clamp((clip.duration - local) / Math.max(0.001, Number(clip.fadeOut)), 0, 1);
      graph.gain.gain.setTargetAtTime(level, now, 0.015);
      if (graph.pan) graph.pan.pan.setTargetAtTime(clamp(Number(clip.pan || 0) / 100, -1, 1), now, 0.015);
    }
  }

  render(project, time, playing = false) {
    this.lastProject = project;
    this.lastTime = time;
    this.playing = playing;
    const ctx = this.ctx;
    const width = this.canvas.width, height = this.canvas.height;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    ctx.fillStyle = project.settings.background || "#090d13";
    ctx.fillRect(0, 0, width, height);

    const videoClips = activeClips(project, time, ["video", "image", "text", "generator", "shape", "scene"]).sort((a, b) => {
      const rank = id => id === "V1" ? 0 : id === "V2" ? 1 : id.startsWith("T") ? 4 : 2;
      return rank(a.trackId) - rank(b.trackId);
    });
    const activeVideoIds = new Set();
    for (const clip of videoClips) {
      const track = project.tracks.find(t => t.id === clip.trackId);
      const local = time - clip.start;
      const sourceTime = (clip.sourceIn || 0) + local * (clip.speed || 1);
      const asset = this.assets.get(clip.assetId);
      if (clip.sceneTakeId && this.sceneDirector) this.sceneDirector.renderTake(clip.sceneTakeId, local);
      if (clip.kind === "video" && asset?.element) {
        const video = asset.element;
        activeVideoIds.add(asset.id);
        if (playing) {
          if (Math.abs(video.currentTime - sourceTime) > 0.8 && !video.seeking) {
            try { video.currentTime = clamp(sourceTime, 0, Math.max(0, video.duration - 0.04)); } catch {}
          }
          video.playbackRate = clamp(Number(clip.speed || 1), 0.25, 4);
          if (video.paused) video.play().catch(() => {});
        } else {
          video.pause();
          if (!video.seeking && Math.abs(video.currentTime - sourceTime) > 0.04 && Number.isFinite(video.duration)) {
            try { video.currentTime = clamp(sourceTime, 0, Math.max(0, video.duration - 0.04)); } catch {}
          }
        }
      }
      if (!clip.assetId && clip.kind === "video") continue;
      let opacity = clamp(Number(this._clipValue(clip, "opacity", local) ?? 100), 0, 100) / 100;
      if (clip.fadeIn) opacity *= clamp(local / clip.fadeIn, 0, 1);
      if (clip.fadeOut) opacity *= clamp((clip.duration - local) / clip.fadeOut, 0, 1);
      const scale = clamp(Number(this._clipValue(clip, "scale", local) ?? 100), 1, 1000) / 100;
      const rotation = Number(this._clipValue(clip, "rotation", local) ?? 0) * Math.PI / 180;
      const x = Number(this._clipValue(clip, "x", local) ?? 0);
      const y = Number(this._clipValue(clip, "y", local) ?? 0);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.globalCompositeOperation = clip.blendMode || "source-over";
      ctx.filter = this._filterFor(clip);
      ctx.translate(width / 2 + x, height / 2 + y);
      ctx.rotate(rotation);
      ctx.scale(scale, scale);
      if (clip.kind === "scene") {
        if (this.sceneCanvas && this.sceneCanvas.width && this.sceneCanvas.height) this._drawMedia(ctx, this.sceneCanvas, width, height, "contain");
        else this._drawMissing(ctx, width, height, "3D scene preview unavailable");
      } else if (clip.kind === "text") {
        this._drawText(ctx, clip, width, height);
      } else if (clip.kind === "generator" || clip.kind === "shape") {
        const gradient = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
        gradient.addColorStop(0, clip.colorA || "#26384c");
        gradient.addColorStop(1, clip.colorB || "#bd7950");
        ctx.fillStyle = gradient;
        ctx.fillRect(-width / 2, -height / 2, width, height);
        if (clip.text) this._drawText(ctx, clip, width, height);
      } else if (asset?.element && (asset.type === "image" || asset.type === "video")) {
        const el = asset.element;
        const ready = asset.type === "image" ? el.complete && el.naturalWidth : el.readyState >= 2;
        if (ready) this._drawMedia(ctx, el, width, height, clip.fit || "cover");
        else this._drawMissing(ctx, width, height, "Decoding " + asset.name);
      } else {
        this._drawMissing(ctx, width, height, clip.name || "Missing media");
      }
      ctx.restore();
      if (track?.hidden) continue;
    }
    for (const [id, asset] of this.assets) {
      if (asset.type === "video" && !activeVideoIds.has(id) && !asset.element.paused) asset.element.pause();
    }
    if (!videoClips.length) this._drawEmpty(ctx, width, height);
    ctx.restore();
    this._syncVideoAudio(project, time, playing);
    this.lastTime = time;
  }

  _drawMissing(ctx, width, height, label) {
    ctx.fillStyle = "#192331";
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.fillStyle = "#e9edf4";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "28px Arial";
    ctx.fillText(label, 0, 0, width * 0.8);
  }

  _drawEmpty(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = "#111b28";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#e8edf5";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 34px Arial";
    ctx.fillText("GITHUB EDITOR", width / 2, height / 2 - 24);
    ctx.font = "18px Arial";
    ctx.fillStyle = "#aab7c8";
    ctx.fillText("Import footage or add a title to begin", width / 2, height / 2 + 24);
    ctx.restore();
  }

  async startPlayback(project, fromTime = 0) {
    this.playing = true;
    const ctx = await this.ensureAudioContext();
    await this.prepareVideoAudio(project);
    await this._scheduleAudio(project, fromTime, ctx.destination, ctx.currentTime + 0.06);
  }

  async _scheduleAudio(project, fromTime, destination, requestedBaseTime) {
    this.stopAudioNodes();
    const ctx = await this.ensureAudioContext();
    const jobs = project.clips.filter(clip => clip.kind === "audio" && clip.assetId &&
      !clip.mute && !project.tracks.find(track => track.id === clip.trackId)?.muted);
    const prepared = [];
    for (const clip of jobs) {
      const asset = this.assets.get(clip.assetId);
      if (!asset) continue;
      try {
        const buffer = await this.decodeAudio(asset);
        const elapsed = Math.max(0, fromTime - clip.start);
        if (elapsed >= clip.duration) continue;
        const speed = clamp(Number(clip.speed || 1), 0.25, 4);
        const offset = Math.max(0, (clip.sourceIn || 0) + elapsed * speed);
        const remaining = Math.min(clip.duration - elapsed, (buffer.duration - offset) / speed);
        if (remaining > 0) prepared.push({ clip, buffer, elapsed, offset, remaining, speed });
      } catch (error) {
        this.onStatus("Audio preview skipped: " + error.message);
      }
    }
    const baseTime = Math.max(requestedBaseTime, ctx.currentTime + 0.04);
    for (const item of prepared) {
      const { clip, buffer, elapsed, offset, remaining, speed } = item;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const when = baseTime + Math.max(0, clip.start - fromTime);
      const targetGain = dbToGain(Number(clip.gain || 0));
      const fadeIn = Math.max(0, Number(clip.fadeIn || 0));
      const fadeOut = Math.max(0, Number(clip.fadeOut || 0));
      source.buffer = buffer;
      source.playbackRate.value = speed;
      if (fadeIn > elapsed) {
        gain.gain.setValueAtTime(0, when);
        gain.gain.linearRampToValueAtTime(targetGain, when + Math.min(fadeIn - elapsed, remaining));
      } else {
        gain.gain.setValueAtTime(targetGain, when);
      }
      if (fadeOut > 0) {
        const fadeStart = Math.max(0, remaining - fadeOut);
        gain.gain.setValueAtTime(targetGain, when + fadeStart);
        gain.gain.linearRampToValueAtTime(0, when + remaining);
      }
      source.connect(gain);
      if (pan) {
        pan.pan.value = clamp(Number(clip.pan || 0) / 100, -1, 1);
        gain.connect(pan); pan.connect(destination);
      } else gain.connect(destination);
      source.start(when, offset, remaining);
      this.audioNodes.push(source);
    }
  }

  stopAudioNodes() {
    for (const node of this.audioNodes) {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    }
    this.audioNodes = [];
  }

  async exportMaster(project, onProgress = () => {}) {
    if (!("MediaRecorder" in window) || !this.canvas.captureStream) {
      throw new Error("This browser cannot record a canvas stream. Try a recent desktop Chrome or Edge.");
    }
    const duration = projectDuration(project);
    const fps = project.settings.fps || 24;
    const stream = this.canvas.captureStream(fps);
    const ctx = await this.ensureAudioContext();
    const audioDestination = ctx.createMediaStreamDestination();
    await this.prepareVideoAudio(project, audioDestination);
    const audioClips = project.clips.filter(clip => clip.kind === "audio" && clip.assetId &&
      !clip.mute && !project.tracks.find(track => track.id === clip.trackId)?.muted);
    const prepared = [];
    for (const clip of audioClips) {
      const asset = this.assets.get(clip.assetId);
      if (!asset) continue;
      try {
        const buffer = await this.decodeAudio(asset);
        const offset = Math.max(0, Number(clip.sourceIn || 0));
        const speed = clamp(Number(clip.speed || 1), 0.25, 4);
        const playable = Math.min(clip.duration, (buffer.duration - offset) / speed);
        if (playable > 0) prepared.push({ clip, buffer, offset, speed, playable, asset });
      } catch (error) {
        this.onStatus("Could not include " + asset.name + " in export: " + error.message);
      }
    }
    for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
    const mimeType = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("No supported MP4 or WebM MediaRecorder codec was found");

    const base = ctx.currentTime + 0.05;
    const sources = [];
    for (const item of prepared) {
      const { clip, buffer, offset, speed, playable } = item;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const when = base + clip.start;
      const targetGain = dbToGain(Number(clip.gain || 0));
      const fadeIn = Math.max(0, Number(clip.fadeIn || 0));
      const fadeOut = Math.max(0, Number(clip.fadeOut || 0));
      source.buffer = buffer;
      source.playbackRate.value = speed;
      gain.gain.setValueAtTime(fadeIn ? 0 : targetGain, when);
      if (fadeIn) gain.gain.linearRampToValueAtTime(targetGain, when + Math.min(fadeIn, playable));
      if (fadeOut > 0) {
        const fadeStart = Math.max(0, playable - fadeOut);
        gain.gain.setValueAtTime(targetGain, when + fadeStart);
        gain.gain.linearRampToValueAtTime(0, when + playable);
      }
      source.connect(gain);
      if (pan) {
        pan.pan.value = clamp(Number(clip.pan || 0) / 100, -1, 1);
        gain.connect(pan); pan.connect(audioDestination);
      } else gain.connect(audioDestination);
      sources.push(source);
    }
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
    const chunks = [];
    const stopped = new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
      recorder.onerror = event => reject(event.error || new Error("Media recording failed"));
      recorder.onstop = resolve;
    });
    this.playing = true;
    recorder.start(1000);
    for (let i = 0; i < prepared.length; i++) {
      const { clip, buffer, offset, speed, playable } = prepared[i];
      try { sources[i].start(base + clip.start, offset, playable); }
      catch (error) { this.onStatus("Audio segment not scheduled: " + error.message); }
    }
    try {
      const startedAt = performance.now();
      await new Promise(resolve => {
        const frame = () => {
          const t = (performance.now() - startedAt) / 1000;
          const current = Math.min(duration, t);
          this.render(project, current, true);
          onProgress(current / duration);
          if (current >= duration) resolve();
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    } finally {
      this.render(project, duration, false);
      this.playing = false;
      if (recorder.state !== "inactive") recorder.stop();
      await stopped;
      for (const source of sources) {
        try { source.stop(); } catch {}
        try { source.disconnect(); } catch {}
      }
      for (const graph of this.videoAudioGraphs.values()) {
        if (graph.exportDestinations.has(audioDestination)) {
          try { graph.output.disconnect(audioDestination); } catch {}
          graph.exportDestinations.delete(audioDestination);
        }
      }
      for (const track of stream.getTracks()) track.stop();
    }
    return new Blob(chunks, { type: mimeType });
  }

  stop() {
    this.playing = false;
    this.stopAudioNodes();
    if (this.audioContext && this.audioContext.state !== "closed") {
      for (const graph of this.videoAudioGraphs.values()) graph.gain.gain.setTargetAtTime(0, this.audioContext.currentTime, 0.01);
    }
    for (const asset of this.assets.values()) if (asset.type === "video" && asset.element) asset.element.pause();
  }

  dispose() {
    this.stop();
    for (const asset of this.assets.values()) if (asset.url) URL.revokeObjectURL(asset.url);
    this.assets.clear();
    for (const graph of this.videoAudioGraphs.values()) {
      try { graph.source.disconnect(); } catch {}
      try { graph.gain.disconnect(); } catch {}
      try { graph.pan?.disconnect(); } catch {}
    }
    this.videoAudioGraphs.clear();
    if (this.audioContext && this.audioContext.state !== "closed") this.audioContext.close().catch(() => {});
  }
}
