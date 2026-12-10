import {
  createProject, deepClone, projectDuration, activeClips, moveClip, trimClip,
  splitClip, deleteClip, duplicateClip, addTrack, slipClip, rollTrim, rippleTrimClip, createHistory, validateProject
} from "./core.mjs";
import { MediaEngine } from "./media-engine.mjs";
import { SceneDirector, createWorld } from "./scene-director.mjs";

const $ = selector => document.querySelector(selector);
const state = {
  project: createProject(),
  history: createHistory(120),
  selected: null,
  playhead: 0,
  playing: false,
  ripple: false,
  snap: true,
  zoom: 1,
  raf: 0,
  playStartTime: 0,
  playStartPosition: 0,
  assets: new Map(),
  db: null,
  autosaveTimer: 0,
  renderBusy: false,
  assetSequence: 1
};
const canvas = $("#previewCanvas");
const engine = new MediaEngine(canvas, message => setStatus(message));
let sceneDirector = null;
const frameDuration = () => 1 / (state.project.settings.fps || 24);

function setStatus(message, error = false) {
  const node = $("#status");
  if (!node) return;
  node.textContent = message;
  node.style.color = error ? "#ff9d9d" : "";
}

function uid(prefix = "id") {
  const suffix = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  return prefix + "-" + suffix;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) { resolve(null); return; }
    const request = indexedDB.open("github-editor-local", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "id" });
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function dbRequest(store, mode, operation) {
  if (!state.db) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const tx = state.db.transaction(store, mode);
    const request = operation(tx.objectStore(store));
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error || new Error("Local project database transaction aborted"));
  });
}

function snapshot() { return deepClone(state.project); }

function transact(mutator, message = "Edit applied") {
  state.history.push(snapshot());
  try {
    mutator(state.project);
    const validationErrors = validateProject(state.project);
    if (validationErrors.length) throw new Error(validationErrors.join("; "));
    state.project.updatedAt = new Date().toISOString();
    renderTimeline();
    renderInspector();
    drawPreview();
    scheduleAutosave();
    setStatus("● " + message);
  } catch (error) {
    const restored = state.history.undo(state.project);
    if (restored) state.project = restored;
    setStatus(error.message, true);
  }
}

function scheduleAutosave() {
  clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(() => saveToBrowser(true).catch(error => setStatus("Autosave failed: " + error.message, true)), 700);
}

async function saveToBrowser(silent = false) {
  state.project.updatedAt = new Date().toISOString();
  if (state.db) {
    const row = { ...snapshot(), id: "latest", projectId: state.project.id, storageKey: "latest" };
    await dbRequest("projects", "readwrite", store => store.put(row));
    if (!silent) setStatus("● Project saved in this browser");
  } else {
    localStorage.setItem("github-editor-project", JSON.stringify(snapshot()));
    if (!silent) setStatus("● Project settings saved (browser storage)");
  }
}

function renderTimecode(time) {
  const fps = state.project.settings.fps || 24;
  const frames = Math.round(time * fps);
  const hh = Math.floor(frames / (fps * 3600));
  const mm = Math.floor(frames / (fps * 60)) % 60;
  const ss = Math.floor(frames / fps) % 60;
  const ff = frames % fps;
  return [hh, mm, ss, ff].map(value => String(value).padStart(2, "0")).join(":");
}

function updatePlayheadUI() {
  $("#tc").textContent = renderTimecode(state.playhead);
  $("#head").style.left = (90 + state.playhead * pixelsPerSecond()) + "px";
  $("#head").style.height = Math.max($("#tracks").scrollHeight, 200) + "px";
}

function pixelsPerSecond() { return 11 * state.zoom; }

function ensureTimelineDuration() {
  const minimum = 30;
  state.project.settings.duration = Math.max(minimum, projectDuration(state.project) + 2);
}

function renderTimeline() {
  ensureTimelineDuration();
  const project = state.project;
  const scale = pixelsPerSecond();
  const duration = Math.max(30, project.settings.duration);
  const width = Math.max(900, duration * scale);
  const ruler = $("#ruler");
  const tracks = $("#tracks");
  ruler.style.width = (width + 90) + "px";
  ruler.innerHTML = "";
  for (let t = 0; t <= duration; t += (duration > 180 ? 15 : 5)) {
    const tick = document.createElement("span");
    tick.className = "tick";
    tick.style.left = (90 + t * scale) + "px";
    tick.textContent = t % 60 === 0 ? String(t / 60).padStart(2, "0") + ":00" : t + "s";
    ruler.append(tick);
  }
  tracks.style.width = (width + 90) + "px";
  tracks.innerHTML = "";
  for (const track of project.tracks) {
    const row = document.createElement("div");
    row.className = "track";
    row.dataset.trackid = track.id;
    const name = document.createElement("div");
    name.className = "trackname";
    name.title = "Click to toggle track visibility. Shift-click to lock/unlock.";
    const label = document.createElement("span");
    label.textContent = track.id + " · " + track.name;
    const controls = document.createElement("span");
    controls.style.marginLeft = "auto";
    controls.style.cursor = "pointer";
    controls.style.color = track.locked ? "#ff9d9d" : track.hidden || track.muted ? "#788494" : "#e6edf5";
    controls.textContent = track.locked ? "🔒" : track.kind === "audio" ? (track.muted ? "M" : "♪") : (track.hidden ? "◉" : "◉");
    controls.title = track.locked ? "Locked (shift-click to unlock)" : track.kind === "audio" ? "Mute track" : "Hide track";
    name.append(label, controls);
    name.addEventListener("click", event => {
      if (event.shiftKey) track.locked = !track.locked;
      else if (track.kind === "audio") track.muted = !track.muted;
      else track.hidden = !track.hidden;
      renderTimeline(); drawPreview(); scheduleAutosave();
    });
    const lane = document.createElement("div");
    lane.className = "lane";
    lane.style.width = width + "px";
    lane.dataset.trackid = track.id;
    lane.addEventListener("dragover", event => {
      if (!track.locked) event.preventDefault();
    });
    lane.addEventListener("drop", event => {
      event.preventDefault();
      if (track.locked) return;
      const assetId = event.dataTransfer.getData("text/plain");
      const asset = state.assets.get(assetId);
      if (!asset) return;
      const at = Math.max(0, (event.clientX - lane.getBoundingClientRect().left) / scale);
      const type = asset.type;
      let targetTrack = track;
      if ((type === "audio") !== (track.kind === "audio")) {
        targetTrack = project.tracks.find(t => t.kind === (type === "audio" ? "audio" : "video") && !t.locked) || track;
      }
      const kind = type === "audio" ? "audio" : type === "image" ? "image" : "video";
      addClipFromAsset(asset, targetTrack.id, at, kind);
    });
    for (const clip of project.clips.filter(item => item.trackId === track.id)) {
      lane.append(createClipElement(clip, scale));
    }
    row.append(name, lane);
    tracks.append(row);
  }
  updatePlayheadUI();
}

function createClipElement(clip, scale) {
  const element = document.createElement("div");
  element.className = "clip " + (clip.kind === "audio" ? "audio" : clip.kind === "text" || clip.kind === "generator" ? "text" : clip.kind === "effect" ? "effect" : "") + (clip.id === state.selected ? " selected" : "");
  element.dataset.clipid = clip.id;
  element.tabIndex = 0;
  element.setAttribute("role", "button");
  element.setAttribute("aria-label", clip.name + ", " + clip.start.toFixed(2) + " seconds, duration " + clip.duration.toFixed(2) + " seconds");
  element.style.left = (clip.start * scale) + "px";
  element.style.width = Math.max(25, clip.duration * scale) + "px";
  element.textContent = clip.name;
  element.title = clip.name + " · " + clip.start.toFixed(2) + "s · " + clip.duration.toFixed(2) + "s";
  const left = document.createElement("i");
  left.className = "handle left";
  const right = document.createElement("i");
  right.className = "handle right";
  element.append(left, right);
  element.addEventListener("click", event => {
    event.stopPropagation();
    selectClip(clip.id);
  });
  element.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectClip(clip.id); }
  });
  element.addEventListener("pointerdown", event => startClipDrag(event, clip, element));
  return element;
}

function startClipDrag(event, clip, element) {
  if (event.button !== 0) return;
  const track = state.project.tracks.find(t => t.id === clip.trackId);
  if (track?.locked) return;
  event.preventDefault();
  element.setPointerCapture(event.pointerId);
  const originalStart = clip.start;
  const originalDuration = clip.duration;
  const pointerX = event.clientX;
  const handle = event.target.classList.contains("handle") ? event.target : null;
  const mode = handle ? (handle.classList.contains("left") ? "left" : "right") : "move";
  const before = snapshot();
  const move = moveEvent => {
    const delta = (moveEvent.clientX - pointerX) / pixelsPerSecond();
    if (mode === "move") {
      clip.start = Math.max(0, originalStart + delta);
    } else if (mode === "left") {
      const end = originalStart + originalDuration;
      const fps = state.project.settings.fps || 24;
      const nextStart = Math.max(0, Math.min(end - frameDuration(), Math.round((originalStart + delta) * fps) / fps));
      clip.sourceIn = Math.max(0, (clip.sourceIn || 0) + (nextStart - clip.start) * (clip.speed || 1));
      clip.start = nextStart;
      clip.duration = end - nextStart;
    } else {
      const fps = state.project.settings.fps || 24;
      const quantizedEnd = Math.round((originalStart + originalDuration + delta) * fps) / fps;
      clip.duration = Math.max(frameDuration(), quantizedEnd - originalStart);
    }
    element.style.left = (clip.start * pixelsPerSecond()) + "px";
    element.style.width = Math.max(25, clip.duration * pixelsPerSecond()) + "px";
  };
  const finish = finishEvent => {
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", finish);
    element.removeEventListener("pointercancel", finish);
    if (mode === "move") {
      const under = document.elementFromPoint(finishEvent.clientX, finishEvent.clientY);
      const lane = under?.closest(".lane");
      const targetId = lane?.dataset.trackid || clip.trackId;
      const targetTrack = state.project.tracks.find(t => t.id === targetId);
      if (targetTrack && !targetTrack.locked && (targetTrack.kind === "audio") === (clip.kind === "audio")) {
        clip.trackId = targetId;
      }
      const moved = moveClip(state.project, clip.id, clip.start, clip.trackId, { snap: state.snap });
      clip.start = moved.start;
    }
    state.history.push(before);
    renderTimeline();
    renderInspector();
    drawPreview();
    scheduleAutosave();
  };
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", finish);
  element.addEventListener("pointercancel", finish);
}

function selectClip(id) {
  state.selected = id;
  renderTimeline();
  renderInspector();
  drawPreview();
}

function renderInspector() {
  const clip = state.project.clips.find(item => item.id === state.selected);
  $("#selectedName").textContent = clip ? clip.name : "No selection";
  const controls = ["x", "y", "scaleVal", "rotation", "opacity", "clipStart", "clipDur", "speed", "gain", "pan", "mute", "clipText", "fontSize", "fontFamily", "fontColor", "keyframe", "keyframeInterpolation"];
  for (const id of controls) {
    const el = $("#" + id);
    if (el) el.disabled = !clip;
  }
  if (!clip) return;
  $("#x").value = clip.x || 0;
  $("#y").value = clip.y || 0;
  $("#scaleVal").value = clip.scale || 100;
  $("#rotation").value = clip.rotation || 0;
  $("#opacity").value = clip.opacity ?? 100;
  $("#clipStart").value = clip.start.toFixed(3);
  $("#clipDur").value = clip.duration.toFixed(3);
  $("#speed").value = clip.speed || 1;
  $("#gain").value = clip.gain || 0;
  $("#pan").value = clip.pan || 0;
  $("#mute").checked = !!clip.mute;
  $("#clipText").value = clip.text || "";
  $("#fontSize").value = clip.fontSize || 64;
  $("#fontFamily").value = clip.fontFamily || "Arial";
  $("#fontColor").value = clip.color || "#ffffff";
  const grade = clip.grade || {};
  $("#exposure").value = grade.exposure ?? 0;
  $("#contrast").value = grade.contrast ?? 100;
  $("#saturation").value = grade.saturation ?? 100;
  $("#temperature").value = grade.temperature ?? 0;
  $("#blendMode").value = clip.blendMode || "source-over";
  $("#fxList").innerHTML = "";
  for (const [index, effect] of (clip.effects || []).entries()) {
    const item = document.createElement("div");
    item.className = "effect-row";
    const name = document.createElement("span");
    name.textContent = effect.type + (effect.amount !== undefined ? " · " + effect.amount : "");
    const toggle = document.createElement("button");
    toggle.textContent = effect.enabled === false ? "Off" : "On";
    toggle.onclick = () => transact(() => { effect.enabled = effect.enabled === false; }, "Effect updated");
    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.onclick = () => transact(() => clip.effects.splice(index, 1), "Effect removed");
    item.append(name, toggle, remove);
    $("#fxList").append(item);
  }
  if (!(clip.effects || []).length) $("#fxList").textContent = "No effects added.";
  $("#layers").textContent = "Media source → Transform → " + ((clip.effects || []).map(fx => fx.type).join(" → ") || "Output");
}

function drawPreview() {
  engine.render(state.project, state.playhead, state.playing);
  updatePlayheadUI();
}

function addClipFromAsset(asset, trackId, start, kind) {
  if (state.project.tracks.find(t => t.id === trackId)?.locked) {
    setStatus("That track is locked", true); return;
  }
  const assetDuration = asset.duration || (kind === "image" ? 5 : 8);
  const fps = state.project.settings.fps || 24;
  start = Math.max(0, Math.round(start * fps) / fps);
  transact(project => {
    const clip = {
      id: uid("clip"), assetId: asset.id, name: asset.name, trackId, kind,
      start, duration: Math.max(frameDuration(), Math.round(Math.min(assetDuration || 8, 600) * fps) / fps),
      sourceIn: 0, speed: 1, opacity: 100, scale: 100, rotation: 0, x: 0, y: 0,
      gain: 0, pan: 0, mute: false, keyframes: [], effects: [], blendMode: "source-over",
      fit: "cover"
    };
    if (kind === "image") clip.duration = 5;
    project.clips.push(clip);
    state.selected = clip.id;
  }, "Media added to timeline");
}

function addSceneShotToTimeline(take) {
  if (!sceneDirector) { setStatus("The 3D scene director is not available", true); return; }
  const assetId = "github-scene-render";
  engine.registerCanvasAsset(assetId, sceneDirector.canvas);
  const track = state.project.tracks.find(item => item.id === "V1" && !item.locked) ||
    state.project.tracks.find(item => item.kind === "video" && !item.locked);
  if (!track) { setStatus("No editable video track is available", true); return; }
  transact(project => {
    project.sceneTakes ||= [];
    if (!project.sceneTakes.some(item => item.id === take.id)) project.sceneTakes.push(deepClone(take));
    const clip = {
      id: uid("sceneclip"), assetId, sceneTakeId: take.id,
      name: "3D TAKE · " + take.name, kind: "image", trackId: track.id,
      start: Math.round(state.playhead * (project.settings.fps || 24)) / (project.settings.fps || 24),
      duration: take.duration, sourceIn: 0, speed: 1, opacity: 100, scale: 100,
      rotation: 0, x: 0, y: 0, gain: 0, pan: 0, mute: false,
      keyframes: [], effects: [], blendMode: "source-over", fit: "cover"
    };
    project.clips.push(clip);
    state.selected = clip.id;
  }, "Authored 3D shot added to the edit timeline");
  nav("edit");
}

function addTitle() {
  transact(project => {
    const clip = {
      id: uid("clip"), name: "Title", trackId: project.tracks.find(t => t.id === "T1")?.id || project.tracks.find(t => t.kind === "video").id,
      kind: "text", text: "Your title here", start: state.playhead, duration: 5, sourceIn: 0,
      fontSize: 72, fontFamily: "Arial", fontWeight: "700", color: "#ffffff",
      strokeColor: "rgba(0,0,0,.6)", textAlign: "center", backgroundColor: "transparent",
      opacity: 100, scale: 100, rotation: 0, x: 0, y: 0, speed: 1,
      keyframes: [], effects: [], blendMode: "source-over"
    };
    project.clips.push(clip); state.selected = clip.id;
  }, "Title added");
}

function addTextGenerator() {
  transact(project => {
    const clip = {
      id: uid("clip"), name: "Colour background", trackId: project.tracks.find(t => t.kind === "video").id,
      kind: "generator", text: "Scene background", start: state.playhead, duration: 5,
      colorA: "#243a50", colorB: "#b36d46", fontSize: 62, color: "#ffffff",
      opacity: 100, scale: 100, rotation: 0, x: 0, y: 0, speed: 1, keyframes: [], effects: []
    };
    project.clips.push(clip); state.selected = clip.id;
  }, "Background generator added");
}

function addMarker() {
  state.project.markers.push({ id: uid("marker"), time: state.playhead, name: "Marker " + (state.project.markers.length + 1) });
  scheduleAutosave();
  renderMarkers();
  setStatus("Marker added at " + state.playhead.toFixed(2) + "s");
}

function renderMarkers() {
  $("#markerCount").textContent = String(state.project.markers.length);
}

function addEffect(type) {
  const clip = state.project.clips.find(item => item.id === state.selected);
  if (!clip) { setStatus("Select a clip first", true); return; }
  const defaults = { blur: 6, grayscale: 100, sepia: 100, hue: 45 };
  transact(() => {
    clip.effects ||= [];
    clip.effects.push({ id: uid("fx"), type, amount: defaults[type] || 0, enabled: true });
  }, type + " effect added");
}

function setInspectorValue(property, value, numeric = true) {
  const clip = state.project.clips.find(item => item.id === state.selected);
  if (!clip) return;
  transact(() => { clip[property] = numeric ? Number(value) : value; }, "Clip updated");
}

function setGrade(property, value) {
  const clip = state.project.clips.find(item => item.id === state.selected);
  if (!clip) return;
  clip.grade ||= { exposure: 0, contrast: 100, saturation: 100, temperature: 0 };
  clip.grade[property] = Number(value);
  drawPreview();
  scheduleAutosave();
}

async function importFiles(files) {
  for (const file of files) {
    if (!file.type.startsWith("video/") && !file.type.startsWith("audio/") && !file.type.startsWith("image/")) {
      setStatus("Skipped unsupported file: " + file.name, true); continue;
    }
    const assetId = uid("asset");
    const media = engine.addFile(assetId, file);
    state.assets.set(assetId, media);
    await media.loadPromise;
    const row = { id: assetId, name: file.name, type: media.type, duration: media.duration || 0, blob: file };
    if (state.db) await dbRequest("assets", "readwrite", store => store.put(row));
    state.project.assets.push({ id: assetId, name: file.name, type: media.type, duration: media.duration || 0 });
    addAssetCard(media);
    setStatus("Imported " + file.name);
  }
  scheduleAutosave();
}

function addAssetCard(asset) {
  $("#emptyAssets")?.remove();
  const card = document.createElement("div");
  card.className = "asset";
  card.draggable = true;
  card.dataset.assetid = asset.id;
  card.dataset.name = asset.name.toLowerCase();
  const thumb = document.createElement("div");
  thumb.className = "thumb " + (asset.type === "audio" ? "audio" : asset.type === "image" ? "image" : "");
  thumb.textContent = asset.type === "audio" ? "♫" : asset.type === "image" ? "▧" : "▶";
  const label = document.createElement("div");
  label.className = "assetlabel";
  label.textContent = asset.name;
  card.append(thumb, label);
  card.addEventListener("dragstart", event => event.dataTransfer.setData("text/plain", asset.id));
  card.addEventListener("dblclick", () => {
    const track = state.project.tracks.find(t => t.kind === (asset.type === "audio" ? "audio" : "video") && !t.locked);
    if (track) addClipFromAsset(asset, track.id, state.playhead, asset.type);
  });
  $("#assets").append(card);
}

async function restoreSavedProject() {
  if (state.db) {
    const project = await dbRequest("projects", "readonly", store => store.get("latest"));
    if (project) {
      state.project = project;
      state.project.id = project.projectId || uid("project");
      delete state.project.projectId;
      for (const assetMeta of project.assets || []) {
        const row = await dbRequest("assets", "readonly", store => store.get(assetMeta.id));
        if (row?.blob) {
          const asset = engine.restoreAsset(row.id, row);
          if (asset) {
            await asset.loadPromise;
            state.assets.set(asset.id, asset);
            addAssetCard(asset);
          }
        }
      }
      setStatus("● Restored local project and media");
      return;
    }
  } else {
    const data = localStorage.getItem("github-editor-project");
    if (data) {
      try {
        const parsed = JSON.parse(data);
        if (!validateProject(parsed).length) state.project = parsed;
        setStatus("● Restored project manifest; media needs relinking");
      } catch { setStatus("Could not restore saved project", true); }
    }
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function crc32(data) {
  let crc = -1;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

function zipStored(files) {
  const encoder = new TextEncoder();
  const localParts = [], centralParts = [];
  let offset = 0;
  const date = new Date();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  for (const file of files) {
    const name = encoder.encode(file.name);
    const bytes = file.bytes;
    const crc = crc32(bytes);
    const local = new Uint8Array(30 + name.length + bytes.length);
    const ld = new DataView(local.buffer);
    ld.setUint32(0, 0x04034b50, true); ld.setUint16(4, 20, true); ld.setUint16(6, 0x0800, true);
    ld.setUint16(8, 0, true); ld.setUint16(10, dosTime, true); ld.setUint16(12, dosDate, true);
    ld.setUint32(14, crc, true); ld.setUint32(18, bytes.length, true); ld.setUint32(22, bytes.length, true);
    ld.setUint16(26, name.length, true); ld.setUint16(28, 0, true);
    local.set(name, 30); local.set(bytes, 30 + name.length); localParts.push(local);
    const central = new Uint8Array(46 + name.length);
    const cd = new DataView(central.buffer);
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true); cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true); cd.setUint32(16, crc, true); cd.setUint32(20, bytes.length, true);
    cd.setUint32(24, bytes.length, true); cd.setUint16(28, name.length, true); cd.setUint16(30, 0, true);
    cd.setUint16(32, 0, true); cd.setUint16(34, 0, true); cd.setUint16(36, 0, true);
    cd.setUint32(38, 0, true); cd.setUint32(42, offset, true); central.set(name, 46);
    centralParts.push(central); offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22), ed = new DataView(end.buffer);
  ed.setUint32(0, 0x06054b50, true); ed.setUint16(4, 0, true); ed.setUint16(6, 0, true);
  ed.setUint16(8, files.length, true); ed.setUint16(10, files.length, true);
  ed.setUint32(12, centralSize, true); ed.setUint32(16, offset, true); ed.setUint16(20, 0, true);
  return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
}

async function downloadProjectPackage() {
  const manifest = snapshot();
  manifest.assets = (manifest.assets || []).map(asset => ({ ...asset, mimeType: state.assets.get(asset.id)?.blob?.type || "", packagePath: "media/" + asset.id + "_" + asset.name.replace(/[^a-z0-9._-]+/gi, "_") }));
  manifest.world ||= {};
  manifest.world.assets = (manifest.world.assets || []).map(asset => ({
    ...asset,
    packagePath: "world/" + asset.id + "_" + String(asset.name || "model.glb").replace(/[^a-z0-9._-]+/gi, "_")
  }));
  const files = [{ name: "project.json", bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) }];
  let total = files[0].bytes.length;
  const maxPackageSize = 1024 * 1024 * 1024;
  for (const asset of manifest.assets) {
    const row = state.assets.get(asset.id);
    if (!row?.blob) continue;
    if (total + row.blob.size > maxPackageSize) throw new Error("ZIP media package exceeds the current 1 GB safety limit. Export fewer/lower-resolution media files.");
    const bytes = new Uint8Array(await row.blob.arrayBuffer());
    files.push({ name: asset.packagePath, bytes });
    total += bytes.length;
  }
  if (total > 0xffffffff) throw new Error("This ZIP package would exceed the non-ZIP64 size limit.");
  downloadBlob(zipStored(files), (manifest.name || "github-editor-project").replace(/[^a-z0-9_-]+/gi, "_") + ".zip");
  setStatus("● Project package exported with " + (files.length - 1) + " media file(s)");
}


async function readStoredZip(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  let endOffset = -1;
  for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i++) {
    if (view.getUint32(i, true) === 0x06054b50) endOffset = i;
  }
  if (endOffset < 0) throw new Error("Invalid ZIP: end directory not found");
  const entryCount = view.getUint16(endOffset + 10, true);
  let offset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map();
  for (let i = 0; i < entryCount; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("Invalid ZIP central directory");
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (method !== 0) throw new Error("This prototype imports only uncompressed ZIP packages it created.");
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("Invalid ZIP local file header");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    entries.set(name, bytes.slice(dataStart, dataStart + compressedSize));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function importProjectManifest(file) {
  let parsed;
  const bundledMedia = new Map();
  if (file.name.toLowerCase().endsWith(".zip")) {
    const entries = await readStoredZip(file);
    const projectEntry = entries.get("project.json");
    if (!projectEntry) throw new Error("ZIP package has no project.json");
    parsed = JSON.parse(new TextDecoder().decode(projectEntry));
    for (const asset of parsed.world?.assets || []) {
      const bytes = asset.packagePath ? entries.get(asset.packagePath) : null;
      if (!bytes) continue;
      bundledMedia.set(asset.id, new File([bytes], asset.name || "world-model.glb", { type: asset.mimeType || "model/gltf-binary" }));
    }
    for (const asset of parsed.assets || []) {
      const bytes = asset.packagePath ? entries.get(asset.packagePath) : null;
      if (!bytes) continue;
      const blob = new Blob([bytes], { type: asset.mimeType || "" });
      bundledMedia.set(asset.id, new File([blob], asset.name || "media", { type: blob.type }));
    }
  } else {
    parsed = JSON.parse(await file.text());
  }
  const errors = validateProject(parsed);
  if (errors.length) throw new Error(errors.join("; "));
  engine.stop();
  engine.dispose();
  state.assets.clear();
  $("#assets").querySelectorAll("[data-assetid]").forEach(node => node.remove());
  if (state.db) {
    for (const asset of parsed.world?.assets || []) {
      const file = bundledMedia.get(asset.id);
      if (file) await dbRequest("assets", "readwrite", store => store.put({ id: asset.id, name: file.name, type: "gltf", mimeType: file.type, blob: file }));
    }
  }
  if (sceneDirector) {
    for (const asset of parsed.world?.assets || []) {
      const file = bundledMedia.get(asset.id);
      if (file) sceneDirector.assetCache.set(asset.id, file);
    }
  }
  state.project = parsed;
  state.history = createHistory(120);
  state.selected = null;
  state.playhead = 0;
  for (const assetMeta of state.project.assets || []) {
    const bundled = bundledMedia.get(assetMeta.id);
    let media = null;
    if (bundled) {
      media = engine.addFile(assetMeta.id, bundled);
      await media.loadPromise;
      if (state.db) await dbRequest("assets", "readwrite", store => store.put({ id: assetMeta.id, name: bundled.name, type: media.type, duration: media.duration, blob: bundled }));
    } else if (state.db) {
      const row = await dbRequest("assets", "readonly", store => store.get(assetMeta.id));
      if (row?.blob) {
        media = engine.restoreAsset(assetMeta.id, row);
        await media.loadPromise;
      }
    }
    if (media) {
      state.assets.set(assetMeta.id, media);
      addAssetCard(media);
    }
  }
  if (sceneDirector) {
    await sceneDirector.loadProject(state.project);
    engine.setSceneDirector(sceneDirector);
    engine.registerCanvasAsset("github-scene-render", sceneDirector.canvas);
  }
  const missing = (state.project.assets || []).filter(asset => !state.assets.has(asset.id)).length;
  setStatus(missing ? "Project opened · " + missing + " media file(s) need relinking" : "● Project and media package opened");
  renderTimeline(); renderInspector(); drawPreview(); scheduleAutosave();
}

async function togglePlayback() {
  if (state.playing) {
    state.playing = false;
    cancelAnimationFrame(state.raf);
    engine.stop();
    $("#play").textContent = "▶";
    drawPreview();
    return;
  }
  const duration = projectDuration(state.project);
  state.playhead = Math.min(state.playhead, duration);
  state.playing = true;
  $("#play").textContent = "Ⅱ";
  try { await engine.startPlayback(state.project, state.playhead); }
  catch (error) { setStatus("Audio playback unavailable: " + error.message, true); }
  state.playStartPosition = state.playhead;
  state.playStartTime = performance.now();
  const frame = now => {
    if (!state.playing) return;
    state.playhead = state.playStartPosition + (now - state.playStartTime) / 1000;
    if (state.playhead >= duration) {
      state.playhead = 0;
      state.playStartPosition = 0;
      state.playStartTime = now;
      engine.stop();
      engine.startPlayback(state.project, 0).catch(error => setStatus(error.message, true));
    }
    drawPreview();
    state.raf = requestAnimationFrame(frame);
  };
  state.raf = requestAnimationFrame(frame);
}

function seek(time) {
  state.playhead = Math.max(0, Math.min(projectDuration(state.project), time));
  if (state.playing) {
    state.playing = false;
    cancelAnimationFrame(state.raf);
    engine.stop();
    togglePlayback().catch(error => setStatus(error.message, true));
  } else drawPreview();
}

function rollSelected(delta) {
  const clip=state.project.clips.find(item=>item.id===state.selected);
  if(!clip){setStatus("Select a clip first",true);return;}
  const sameTrack=state.project.clips.filter(item=>item.trackId===clip.trackId&&item.id!==clip.id).sort((a,b)=>a.start-b.start);
  const frame=frameDuration();
  let left=null,right=null;
  if(delta>0) {
    left=clip;
    right=sameTrack.find(item=>Math.abs(item.start-(clip.start+clip.duration))<=frame+1e-6)||null;
  } else {
    right=clip;
    left=[...sameTrack].reverse().find(item=>Math.abs((item.start+item.duration)-clip.start)<=frame+1e-6)||null;
  }
  if(!left||!right){setStatus("Roll trim needs an adjacent clip on the same track",true);return;}
  transact(()=>rollTrim(state.project,left.id,right.id,delta), "Shared edit point rolled by one frame");
}

function splitSelected() {
  if (!state.selected) return;
  transact(() => {
    const second = splitClip(state.project, state.selected, state.playhead);
    state.selected = second.id;
  }, "Clip split at playhead");
}

function deleteSelected(ripple = state.ripple) {
  if (!state.selected) return;
  transact(() => {
    deleteClip(state.project, state.selected, { ripple });
    state.selected = null;
  }, ripple ? "Ripple delete" : "Clip deleted");
}

function undo() {
  const previous = state.history.undo(state.project);
  if (!previous) return;
  state.project = previous;
  state.selected = state.project.clips[0]?.id || null;
  renderTimeline(); renderInspector(); drawPreview(); scheduleAutosave();
  setStatus("↶ Undo");
}

function redo() {
  const next = state.history.redo(state.project);
  if (!next) return;
  state.project = next;
  state.selected = state.project.clips[0]?.id || null;
  renderTimeline(); renderInspector(); drawPreview(); scheduleAutosave();
  setStatus("↷ Redo");
}

function addShotList() {
  const lines = $("#script").value.split(/\n+|(?<=[.!?])\s{2,}/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) { setStatus("Paste a script to create shot notes", true); return; }
  const fps = state.project.settings.fps || 24;
  state.project.shotNotes ||= [];
  for (const [index, line] of lines.entries()) {
    const duration = Math.round(Math.max(3, Math.min(10, line.split(/\s+/).length / 2.5)) * fps) / fps;
    state.project.shotNotes.push({
      id: uid("shotnote"),
      name: "SHOT " + String(state.project.shotNotes.length + 1).padStart(2, "0"),
      brief: line,
      duration,
      style: $("#style").value,
      camera: $("#camera").value,
      lighting: $("#light").value,
      status: "UNDIRECTED"
    });
  }
  scheduleAutosave();
  renderShotList();
  setStatus(lines.length + " shot notes created. These are planning notes only; they do not generate footage or scene objects.");
}

function renderShotList() {
  const list = $("#shotList");
  if (!list) return;
  list.innerHTML = "";
  const notes = state.project.shotNotes || [];
  if (!notes.length) {
    list.textContent = "No shot notes yet. Create notes from the script, then direct each one manually in the 3D Scene workspace.";
    return;
  }
  for (const note of notes) {
    const item = document.createElement("div");
    item.className = "shot-item";
    const title = document.createElement("b");
    title.textContent = note.name + " · " + note.status;
    const details = document.createElement("span");
    details.textContent = note.brief + " · " + note.duration.toFixed(1) + "s · " + note.camera + " · " + note.lighting;
    const direct = document.createElement("button");
    direct.textContent = "Direct in 3D";
    direct.onclick = () => {
      nav("scene");
      requestAnimationFrame(() => {
        const duration = $("#wdDuration");
        if (duration) duration.value = note.duration;
        if (sceneDirector) {
          sceneDirector.newTake(note.name);
          const take = sceneDirector.take();
          if (take) take.name = note.name + " · " + note.brief.slice(0, 34);
          sceneDirector.listTakes();
          sceneDirector.changed();
          note.status = "IN PRODUCTION";
          scheduleAutosave();
          renderShotList();
        }
      });
    };
    item.append(title, details, direct);
    list.append(item);
  }
}

async function exportMaster() {
  if (state.renderBusy) return;
  state.renderBusy = true;
  $("#renderProgress").hidden = false;
  $("#renderProgress").value = 0;
  $("#renderLabel").textContent = "Preparing browser render…";
  if (state.playing) { state.playing = false; cancelAnimationFrame(state.raf); engine.stop(); }
  try {
    const blob = await engine.exportMaster(state.project, progress => {
      $("#renderProgress").value = progress;
      $("#renderLabel").textContent = "Recording in real time · " + Math.round(progress * 100) + "%";
    });
    const extension = blob.type.includes("mp4") ? ".mp4" : ".webm";
    const filename = (state.project.name || "github-editor") + extension;
    downloadBlob(blob, filename.replace(/[^a-z0-9._-]+/gi, "_"));
    $("#renderLabel").textContent = "Finished · " + (blob.size / (1024 * 1024)).toFixed(1) + " MB · " + extension.toUpperCase().slice(1);
    setStatus("● WebM render complete");
  } catch (error) {
    $("#renderLabel").textContent = error.message;
    setStatus("Render failed: " + error.message, true);
  } finally {
    state.renderBusy = false;
    drawPreview();
  }
}

function setupEvents() {
  $("#import").onclick = () => $("#files").click();
  $("#files").addEventListener("change", event => {
    importFiles(event.target.files).catch(error => setStatus(error.message, true));
    event.target.value = "";
  });
  $("#audioFileInput").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      await importFiles([file]);
      const asset = [...state.assets.values()].find(item => item.name === file.name && item.type === "audio");
      const track = state.project.tracks.find(item => item.kind === "audio" && !item.locked);
      if (asset && track) addClipFromAsset(asset, track.id, state.playhead, "audio");
    } catch (error) { setStatus(error.message, true); }
    event.target.value = "";
  });
  $("#save").onclick = () => saveToBrowser(false).catch(error => setStatus(error.message, true));
  $("#undo").onclick = undo;
  $("#redo").onclick = redo;
  $("#save2").onclick = () => downloadProjectPackage().catch(error => setStatus(error.message, true));
  $("#openProject").onclick = () => $("#projectFile").click();
  $("#projectFile").onchange = event => {
    const file = event.target.files[0];
    if (file) importProjectManifest(file).catch(error => setStatus("Cannot open project: " + error.message, true));
    event.target.value = "";
  };
  $("#export").onclick = () => nav("deliver");
  $("#renderWebm").onclick = exportMaster;
  $("#renderFps").value = String(state.project.settings.fps || 24);
  $("#renderFps").onchange = event => { state.project.settings.fps = Number(event.target.value); renderTimeline(); drawPreview(); scheduleAutosave(); };
  $("#play").onclick = togglePlayback;
  $("#start").onclick = () => seek(0);
  $("#end").onclick = () => seek(projectDuration(state.project));
  $("#back").onclick = () => seek(state.playhead - frameDuration());
  $("#forward").onclick = () => seek(state.playhead + frameDuration());
  $("#split").onclick = splitSelected;
  $("#slipLeft").onclick = () => {
    if (!state.selected) return;
    transact(() => slipClip(state.project, state.selected, -frameDuration()), "Clip slipped back one frame");
  };
  $("#slipRight").onclick = () => {
    if (!state.selected) return;
    transact(() => slipClip(state.project, state.selected, frameDuration()), "Clip slipped forward one frame");
  };
  $("#rollLeft").onclick = () => rollSelected(-frameDuration());
  $("#rollRight").onclick = () => rollSelected(frameDuration());
  $("#delete").onclick = () => deleteSelected(false);
  $("#rippleDelete").onclick = () => deleteSelected(true);
  $("#rippleTrim").onclick = () => { if (!state.selected) return; transact(() => rippleTrimClip(state.project, state.selected, "right", state.playhead), "Ripple out-trim applied"); };
  $("#duplicate").onclick = () => {
    if (!state.selected) return;
    transact(project => { state.selected = duplicateClip(project, state.selected).id; }, "Clip duplicated");
  };
  $("#title").onclick = addTitle;
  $("#audio").onclick = () => $("#audioFileInput").click();
  $("#generator").onclick = addTextGenerator;
  $("#marker").onclick = addMarker;
  $("#addTrack").onclick = () => transact(project => addTrack(project, "video"), "Video track added");
  $("#addAudioTrack").onclick = () => transact(project => addTrack(project, "audio"), "Audio track added");
  $("#ripple").onclick = () => {
    state.ripple = !state.ripple;
    $("#ripple").classList.toggle("primary", state.ripple);
    $("#ripple").textContent = "Ripple " + (state.ripple ? "On" : "Off");
  };
  $("#snap").onclick = () => {
    state.snap = !state.snap;
    $("#snap").classList.toggle("primary", state.snap);
    $("#snap").textContent = "Snap " + (state.snap ? "On" : "Off");
  };
  $("#plus").onclick = () => { state.zoom = Math.min(5, state.zoom * 1.25); renderTimeline(); };
  $("#minus").onclick = () => { state.zoom = Math.max(.25, state.zoom / 1.25); renderTimeline(); };
  $("#fit").onclick = () => { state.zoom = 1; renderTimeline(); };
  $("#scroll").addEventListener("click", event => {
    if (event.target.closest(".clip") || event.target.closest(".trackname")) return;
    const lane = event.target.closest(".lane");
    if (!lane) return;
    seek((event.clientX - lane.getBoundingClientRect().left) / pixelsPerSecond());
  });
  $("#makeShots").onclick = addShotList;
  $("#addFx").onclick = () => addEffect("blur");
  $("#addFx2").onclick = () => addEffect("blur");
  document.querySelectorAll("#effectType, #effectTypeInspector").forEach(select => select.addEventListener("change", event => addEffect(event.target.value)));
  $("#effectType").onchange = event => addEffect(event.target.value);
  $("#keyframe").onclick = () => {
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (!clip) return;
    transact(() => {
      clip.keyframes ||= [];
      clip.keyframes.push({ time: state.playhead - clip.start, x: clip.x || 0, y: clip.y || 0, scale: clip.scale || 100, opacity: clip.opacity ?? 100, rotation: clip.rotation || 0, interpolation: $("#keyframeInterpolation").value || "linear" });
      clip.keyframes.sort((a, b) => a.time - b.time);
    }, "Animation keyframe added");
  };
  $("#reset").onclick = () => {
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (!clip) return;
    transact(() => Object.assign(clip, { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100 }), "Transform reset");
  };
  const numeric = { x: "x", y: "y", scaleVal: "scale", rotation: "rotation", opacity: "opacity", clipStart: "start", clipDur: "duration", speed: "speed", gain: "gain", pan: "pan", fontSize: "fontSize" };
  for (const [id, property] of Object.entries(numeric)) {
    $("#" + id).addEventListener("change", event => setInspectorValue(property, event.target.value));
  }
  $("#clipText").addEventListener("change", event => setInspectorValue("text", event.target.value, false));
  $("#fontFamily").addEventListener("change", event => setInspectorValue("fontFamily", event.target.value, false));
  $("#fontColor").addEventListener("input", event => {
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (clip) { clip.color = event.target.value; drawPreview(); scheduleAutosave(); }
  });
  $("#blendMode").addEventListener("change", event => setInspectorValue("blendMode", event.target.value, false));
  $("#mute").addEventListener("change", event => setInspectorValue("mute", event.target.checked, false));
  for (const [id, prop] of [["exposure", "exposure"], ["contrast", "contrast"], ["saturation", "saturation"], ["temperature", "temperature"]]) {
    $("#" + id).addEventListener("input", event => setGrade(prop, event.target.value));
  }
  document.querySelectorAll("[data-look]").forEach(button => button.onclick = () => {
    const presets = {
      neutral: { exposure: 0, contrast: 100, saturation: 100, temperature: 0 },
      cinema: { exposure: -0.1, contrast: 118, saturation: 88, temperature: -4 },
      warm: { exposure: 0.1, contrast: 105, saturation: 112, temperature: 18 },
      mono: { exposure: 0, contrast: 112, saturation: 0, temperature: 0 }
    };
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (!clip) { setStatus("Select a clip to apply a look", true); return; }
    transact(() => { clip.grade = presets[button.dataset.look] || presets.neutral; }, button.dataset.look + " look applied");
  });
  $("#fadeIn").onclick = () => {
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (clip) transact(() => { clip.fadeIn = Math.min(2, clip.duration / 2); }, "Fade-in transition set");
    else setStatus("Select a clip first", true);
  };
  $("#fadeOut").onclick = () => {
    const clip = state.project.clips.find(item => item.id === state.selected);
    if (clip) transact(() => { clip.fadeOut = Math.min(2, clip.duration / 2); }, "Fade-out transition set");
    else setStatus("Select a clip first", true);
  };
  document.querySelectorAll(".nav button").forEach(button => button.addEventListener("click", () => nav(button.dataset.page)));
  $("#search").addEventListener("input", event => {
    const query = event.target.value.toLowerCase();
    document.querySelectorAll(".asset").forEach(card => card.style.display = (card.dataset.name || card.textContent.toLowerCase()).includes(query) ? "" : "none");
  });
  document.addEventListener("keydown", event => {
    const target = event.target;
    if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    if (event.code === "Space") { event.preventDefault(); togglePlayback(); }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) { event.preventDefault(); undo(); }
    else if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) { event.preventDefault(); redo(); }
    else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); deleteSelected(); }
    else if (event.key.toLowerCase() === "s") splitSelected();
    else if (event.key === "ArrowLeft") seek(state.playhead - frameDuration());
    else if (event.key === "ArrowRight") seek(state.playhead + frameDuration());
    else if (event.key === "Home") seek(0);
    else if (event.key === "End") seek(projectDuration(state.project));
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); saveToBrowser(false).catch(error => setStatus(error.message, true)); }
  });
}

function nav(name) {
  document.querySelectorAll(".nav button").forEach(button => button.classList.toggle("active", button.dataset.page === name));
  document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === (name === "audio" ? "audioPage" : name)));
  $(".side").style.display = name === "edit" ? "" : "none";
  $(".inspector").style.display = name === "edit" ? "" : "none";
  if (name !== "edit") $("#previewCanvas").classList.add("compact");
  else $("#previewCanvas").classList.remove("compact");
  if (name === "scene") requestAnimationFrame(() => sceneDirector?.resize());
}

async function init() {
  try { state.db = await openDatabase(); } catch (error) { setStatus("Persistent media storage unavailable: " + error.message, true); }
  setupEvents();
  await restoreSavedProject();
  state.project.world ||= createWorld();
  state.project.sceneTakes ||= [];
  sceneDirector = new SceneDirector(engine, () => scheduleAutosave(), take => addSceneShotToTimeline(take));
  sceneDirector.onAssetImport = async file => {
    const id = uid("worldasset");
    if (state.db) await dbRequest("assets", "readwrite", store => store.put({ id, name: file.name, type: "gltf", mimeType: file.type, blob: file }));
    return id;
  };
  sceneDirector.onAssetResolve = async id => {
    if (state.db) {
      const row = await dbRequest("assets", "readonly", store => store.get(id));
      if (row?.blob) return row.blob instanceof File ? row.blob : new File([row.blob], row.name || "world-model.glb", { type: row.mimeType || "model/gltf-binary" });
    }
    return null;
  };
  try {
    await sceneDirector.mount($("#sceneDirector"), () => state.project, take => addSceneShotToTimeline(take));
    engine.setSceneDirector(sceneDirector);
    engine.registerCanvasAsset("github-scene-render", sceneDirector.canvas);
  } catch (error) {
    setStatus("3D scene tools are unavailable: " + error.message, true);
  }
  renderTimeline();
  renderInspector();
  renderMarkers();
  renderShotList();
  drawPreview();
  setStatus(state.db ? "● Ready · local media storage enabled" : "● Ready · browser storage fallback");
}

init().catch(error => setStatus("Startup error: " + error.message, true));
