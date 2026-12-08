import { createDirectorState } from "./scene-core.mjs";

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createProject(overrides = {}) {
  const project = {
    id: "project-" + Math.random().toString(36).slice(2, 10),
    name: "Untitled project",
    schemaVersion: 2,
    settings: { width: 1280, height: 720, fps: 24, sampleRate: 48000 },
    tracks: [
      { id: "V2", name: "Video 2 · Overlay", kind: "video", hidden: false, locked: false, muted: false },
      { id: "V1", name: "Video 1 · Main", kind: "video", hidden: false, locked: false, muted: false },
      { id: "T1", name: "Titles", kind: "video", hidden: false, locked: false, muted: false },
      { id: "A1", name: "Dialogue", kind: "audio", hidden: false, locked: false, muted: false },
      { id: "A2", name: "Music / SFX", kind: "audio", hidden: false, locked: false, muted: false }
    ],
    clips: [],
    markers: [],
    assets: [],
    director: createDirectorState(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  return { ...project, ...overrides, settings: { ...project.settings, ...(overrides.settings || {}) } };
}

export function projectDuration(project) {
  return Math.max(1, ...(project.clips || []).map(c => Number(c.start || 0) + Number(c.duration || 0)));
}

export function activeClips(project, time, kinds = null) {
  const trackMap = new Map((project.tracks || []).map(t => [t.id, t]));
  return (project.clips || [])
    .filter(c => time >= c.start && time < c.start + c.duration)
    .filter(c => !kinds || kinds.includes(c.kind))
    .filter(c => {
      const track = trackMap.get(c.trackId);
      return track && !track.hidden && (c.kind !== "audio" || !track.muted);
    })
    .sort((a, b) => (trackMap.get(a.trackId)?.order ?? project.tracks.findIndex(t => t.id === a.trackId)) -
                    (trackMap.get(b.trackId)?.order ?? project.tracks.findIndex(t => t.id === b.trackId)));
}

export function snapPosition(project, clipId, candidate, threshold = 0.18) {
  const clip = project.clips.find(c => c.id === clipId);
  if (!clip) return Math.max(0, candidate);
  const duration = clip.duration;
  const targets = [0, ...(project.markers || []).map(m => m.time)];
  for (const other of project.clips) {
    if (other.id === clipId || other.trackId !== clip.trackId) continue;
    targets.push(other.start, other.start + other.duration);
  }
  let best = Math.max(0, candidate);
  let distance = threshold;
  for (const target of targets) {
    const d = Math.abs(target - candidate);
    const endD = Math.abs(target - (candidate + duration));
    if (d < distance) { distance = d; best = target; }
    if (endD < distance) { distance = endD; best = target - duration; }
  }
  return Math.max(0, best);
}

export function moveClip(project, clipId, start, trackId = null, options = {}) {
  const clip = project.clips.find(c => c.id === clipId);
  if (!clip) throw new Error("Clip not found");
  const targetTrack = project.tracks.find(t => t.id === (trackId || clip.trackId));
  if (!targetTrack) throw new Error("Target track not found");
  if (targetTrack.locked) throw new Error("Target track is locked");
  clip.trackId = targetTrack.id;
  const fps = project.settings.fps || 24;
  const snapped = options.snap === false ? Math.max(0, start) : snapPosition(project, clipId, start, options.threshold);
  clip.start = Math.max(0, Math.round(snapped * fps) / fps);
  project.updatedAt = new Date().toISOString();
  return clip;
}

export function trimClip(project, clipId, edge, time) {
  const clip = project.clips.find(c => c.id === clipId);
  if (!clip) throw new Error("Clip not found");
  const track = project.tracks.find(t => t.id === clip.trackId);
  if (track?.locked) throw new Error("Track is locked");
  const minDuration = 1 / Math.max(1, project.settings.fps || 24);
  if (edge === "left") {
    const end = clip.start + clip.duration;
    const quantized = Math.round(time * project.settings.fps) / project.settings.fps;
    const nextStart = Math.max(0, Math.min(end - minDuration, quantized));
    const delta = nextStart - clip.start;
    clip.sourceIn = Math.max(0, (clip.sourceIn || 0) + delta * (clip.speed || 1));
    clip.start = nextStart;
    clip.duration = end - nextStart;
  } else if (edge === "right") {
    const quantizedEnd = Math.round(time * project.settings.fps) / project.settings.fps;
    clip.duration = Math.max(minDuration, quantizedEnd - clip.start);
  } else {
    throw new Error("Trim edge must be left or right");
  }
  project.updatedAt = new Date().toISOString();
  return clip;
}

export function rippleTrimClip(project,clipId,edge,time) {
  const clip=project.clips.find(item=>item.id===clipId);
  if(!clip)throw new Error("Clip not found");
  const track=project.tracks.find(item=>item.id===clip.trackId);
  if(track?.locked)throw new Error("Track is locked");
  const fps=project.settings.fps||24,frame=1/fps;
  const oldEnd=clip.start+clip.duration;
  if(edge!=="right")throw new Error("Ripple trim currently supports the out edge");
  const newEnd=Math.round(Number(time)*fps)/fps;
  if(newEnd<clip.start+frame)throw new Error("Ripple trim would remove the entire clip");
  const delta=newEnd-oldEnd;
  clip.duration=newEnd-clip.start;
  for(const next of project.clips) {
    if(next.id===clip.id||next.trackId!==clip.trackId||next.start<oldEnd-1e-7)continue;
    next.start=Math.max(0,Math.round((next.start+delta)*fps)/fps);
  }
  project.updatedAt=new Date().toISOString();
  return {clip,delta};
}

export function slipClip(project, clipId, sourceDelta) {
  const clip=project.clips.find(item=>item.id===clipId);
  if(!clip)throw new Error("Clip not found");
  const track=project.tracks.find(item=>item.id===clip.trackId);
  if(track?.locked)throw new Error("Track is locked");
  const fps=project.settings.fps||24;
  const quantized=Math.round(Number(sourceDelta)*fps)/fps;
  clip.sourceIn=Math.max(0,(clip.sourceIn||0)+quantized*(clip.speed||1));
  project.updatedAt=new Date().toISOString();
  return clip;
}

export function rollTrim(project,leftClipId,rightClipId,delta) {
  const left=project.clips.find(item=>item.id===leftClipId);
  const right=project.clips.find(item=>item.id===rightClipId);
  if(!left||!right)throw new Error("Both clips must exist for a roll trim");
  if(left.trackId!==right.trackId)throw new Error("Roll trim requires clips on the same track");
  const track=project.tracks.find(item=>item.id===left.trackId);
  if(track?.locked)throw new Error("Track is locked");
  const fps=project.settings.fps||24;
  const frame=1/fps;
  const amount=Math.round(Number(delta)*fps)/fps;
  if(Math.abs((left.start+left.duration)-right.start)>frame+1e-6)throw new Error("Roll trim requires adjacent clips with a shared edit point");
  const min=frame;
  const leftDuration=left.duration+amount;
  const rightDuration=right.duration-amount;
  if(leftDuration<min||rightDuration<min)throw new Error("Roll trim would remove an entire clip");
  const sourceIn=(right.sourceIn||0)+amount*(right.speed||1);
  if(sourceIn<0)throw new Error("Roll trim would move the right source before its in point");
  left.duration=leftDuration;
  right.start=left.start+left.duration;
  right.duration=rightDuration;
  right.sourceIn=sourceIn;
  project.updatedAt=new Date().toISOString();
  return {left,right};
}

export function splitClip(project, clipId, time) {
  const index = project.clips.findIndex(c => c.id === clipId);
  if (index < 0) throw new Error("Clip not found");
  const clip = project.clips[index];
  const track = project.tracks.find(t => t.id === clip.trackId);
  if (track?.locked) throw new Error("Track is locked");
  const fps = project.settings.fps || 24;
  const cut = Math.round(time * fps) / fps;
  if (cut <= clip.start || cut >= clip.start + clip.duration) throw new Error("Playhead must be inside the clip");
  const firstDuration = cut - clip.start;
  const second = deepClone(clip);
  second.id = "clip-" + Math.random().toString(36).slice(2, 10);
  second.name = clip.name + " (split)";
  second.start = cut;
  second.duration = clip.duration - firstDuration;
  second.sourceIn = (clip.sourceIn || 0) + firstDuration * (clip.speed || 1);
  clip.duration = firstDuration;
  project.clips.splice(index + 1, 0, second);
  project.updatedAt = new Date().toISOString();
  return second;
}

export function deleteClip(project, clipId, { ripple = false } = {}) {
  const index = project.clips.findIndex(c => c.id === clipId);
  if (index < 0) return null;
  const [clip] = project.clips.splice(index, 1);
  const track = project.tracks.find(t => t.id === clip.trackId);
  if (track?.locked) {
    project.clips.splice(index, 0, clip);
    throw new Error("Track is locked");
  }
  if (ripple) {
    const end = clip.start + clip.duration;
    for (const other of project.clips) {
      if (other.trackId === clip.trackId && other.start >= end - 1e-7) other.start = Math.max(0, other.start - clip.duration);
    }
  }
  project.updatedAt = new Date().toISOString();
  return clip;
}

export function duplicateClip(project, clipId) {
  const source = project.clips.find(c => c.id === clipId);
  if (!source) throw new Error("Clip not found");
  const duplicate = deepClone(source);
  duplicate.id = "clip-" + Math.random().toString(36).slice(2, 10);
  duplicate.start += duplicate.duration;
  duplicate.name += " copy";
  project.clips.push(duplicate);
  project.updatedAt = new Date().toISOString();
  return duplicate;
}

export function addTrack(project, kind = "video") {
  const prefix = kind === "audio" ? "A" : "V";
  let index = 1;
  while (project.tracks.some(track => track.id === prefix + index)) index += 1;
  const track = { id: prefix + index, name: (kind === "audio" ? "Audio " : "Video ") + index, kind, hidden: false, locked: false, muted: false };
  project.tracks.unshift(track);
  project.updatedAt = new Date().toISOString();
  return track;
}

export function interpolateKeyframes(clip, property, localTime) {
  const frames = (clip.keyframes || []).filter(k => Number.isFinite(k.time) && Number.isFinite(k[property])).sort((a, b) => a.time - b.time);
  if (!frames.length) return clip[property];
  if (localTime <= frames[0].time) return frames[0][property];
  if (localTime >= frames[frames.length - 1].time) return frames[frames.length - 1][property];
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i], b = frames[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      if (a.interpolation === "hold") return a[property];
      let t = (localTime - a.time) / (b.time - a.time);
      if (a.interpolation === "ease-in") t = t * t;
      else if (a.interpolation === "ease-out") t = 1 - (1 - t) * (1 - t);
      else if (a.interpolation === "ease-in-out" || a.interpolation === "smoothstep" || a.interpolation === "bezier") t = t * t * (3 - 2 * t);
      return a[property] + (b[property] - a[property]) * t;
    }
  }
  return clip[property];
}

export function validateProject(project) {
  const errors = [];
  if (!project || project.schemaVersion !== 2) errors.push("Unsupported project schema version");
  if (!project.settings || !Number.isFinite(project.settings.fps) || project.settings.fps <= 0) errors.push("Invalid frame rate");
  const trackIds = new Set((project.tracks || []).map(t => t.id));
  const clipIds = new Set();
  for (const clip of project.clips || []) {
    if (!clip.id || clipIds.has(clip.id)) errors.push("Clip IDs must be present and unique");
    clipIds.add(clip.id);
    if (!trackIds.has(clip.trackId)) errors.push("Clip references a missing track: " + clip.id);
    if (!Number.isFinite(clip.start) || clip.start < 0) errors.push("Clip start must be non-negative");
    if (!Number.isFinite(clip.duration) || clip.duration <= 0) errors.push("Clip duration must be positive");
  }
  return errors;
}

export function createHistory(limit = 100) {
  const undoStack = [], redoStack = [];
  return {
    push(snapshot) {
      undoStack.push(deepClone(snapshot));
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
    },
    undo(current) {
      if (!undoStack.length) return null;
      redoStack.push(deepClone(current));
      return undoStack.pop();
    },
    redo(current) {
      if (!redoStack.length) return null;
      undoStack.push(deepClone(current));
      return redoStack.pop();
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0
  };
}
