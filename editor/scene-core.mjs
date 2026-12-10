const now = () => new Date().toISOString();
const id = prefix => prefix + "-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));

export function createWorld(name = "World 01") {
  const world = {
    id: id("world"),
    name,
    background: "#101820",
    environment: {
      ground: true,
      groundSize: 200,
      grid: true,
      fog: false,
      fogColor: "#101820",
      fogNear: 20,
      fogFar: 180,
      ambient: 0.55,
      shadows: true
    },
    objects: [],
    activeCameraId: null,
    createdAt: now(),
    updatedAt: now()
  };
  return world;
}

export function createDirectorState() {
  const world = createWorld();
  return {
    version: 1,
    worlds: [world],
    activeWorldId: world.id,
    shots: [],
    modelAssets: [],
    selectedObjectId: null,
    selectedShotId: null,
    snap: true,
    transformSpace: "world",
    playbackRange: { start: 0, end: 30 }
  };
}

export function createSceneObject(type, options = {}) {
  const defaults = {
    mesh: { geometry: "box", name: "Box" },
    actor: { geometry: "humanoid", name: "Actor" },
    camera: { name: "Camera" },
    light: { name: "Point Light", lightType: "point" },
    model: { name: "Imported Model" },
    group: { name: "Group" }
  };
  const base = defaults[type] || defaults.mesh;
  const object = {
    id: id("object"),
    type,
    name: options.name || base.name,
    geometry: options.geometry || base.geometry || null,
    lightType: options.lightType || base.lightType || null,
    parentId: options.parentId || null,
    position: [...(options.position || [0, 0, 0])],
    rotation: [...(options.rotation || [0, 0, 0])],
    scale: [...(options.scale || [1, 1, 1])],
    visible: options.visible !== false,
    castShadow: options.castShadow !== false,
    receiveShadow: options.receiveShadow !== false,
    material: {
      color: options.material?.color || (type === "actor" ? "#c78254" : "#d4dce6"),
      roughness: options.material?.roughness ?? 0.62,
      metalness: options.material?.metalness ?? 0.04,
      emissive: options.material?.emissive || "#000000",
      emissiveIntensity: options.material?.emissiveIntensity ?? 0,
      opacity: options.material?.opacity ?? 1,
      transparent: options.material?.transparent ?? false
    },
    properties: {
      ...(type === "camera" ? { fov: 42, near: 0.1, far: 1000, focusDistance: 10, aperture: 2.8 } : {}),
      ...(type === "light" ? { intensity: 3, distance: 18, angle: 0.65, penumbra: 0.35, color: "#ffffff", castShadow: true } : {}),
      ...(type === "actor" ? { height: 1.8, rigVersion: 1 } : {}),
      ...(type === "model" ? { assetId: options.assetId || null, fileName: options.fileName || null } : {})
    },
    rig: type === "actor" ? {
      head: [0, 0, 0], neck: [0, 0, 0], chest: [0, 0, 0], pelvis: [0, 0, 0],
      leftShoulder: [0, 0, 0], leftElbow: [0, 0, 0], leftWrist: [0, 0, 0],
      rightShoulder: [0, 0, 0], rightElbow: [0, 0, 0], rightWrist: [0, 0, 0],
      leftHip: [0, 0, 0], leftKnee: [0, 0, 0], leftAnkle: [0, 0, 0],
      rightHip: [0, 0, 0], rightKnee: [0, 0, 0], rightAnkle: [0, 0, 0]
    } : undefined,
    keyframes: [],
    metadata: { source: type === "model" ? "imported" : "authored" }
  };
  return object;
}

export function ensureDirector(project) {
  if (!project.director || project.director.version !== 1) project.director = createDirectorState();
  if (!Array.isArray(project.director.worlds) || !project.director.worlds.length) {
    const world = createWorld();
    project.director.worlds = [world];
    project.director.activeWorldId = world.id;
  }
  if (!Array.isArray(project.director.shots)) project.director.shots = [];
  if (!Array.isArray(project.director.modelAssets)) project.director.modelAssets = [];
  return project.director;
}

export function addWorld(project, name) {
  const director = ensureDirector(project);
  const world = createWorld(name || "World " + String(director.worlds.length + 1).padStart(2, "0"));
  director.worlds.push(world);
  director.activeWorldId = world.id;
  director.selectedObjectId = null;
  return world;
}

export function duplicateWorld(project, worldId) {
  const director = ensureDirector(project);
  const source = director.worlds.find(w => w.id === worldId);
  if (!source) throw new Error("World not found");
  const copy = JSON.parse(JSON.stringify(source));
  const idMap = new Map();
  for (const object of copy.objects) {
    const old = object.id;
    object.id = id("object");
    idMap.set(old, object.id);
  }
  for (const object of copy.objects) if (object.parentId) object.parentId = idMap.get(object.parentId) || null;
  copy.id = id("world");
  copy.name = source.name + " copy";
  copy.activeCameraId = idMap.get(source.activeCameraId) || null;
  copy.createdAt = now();
  copy.updatedAt = now();
  director.worlds.push(copy);
  director.activeWorldId = copy.id;
  return copy;
}

export function removeWorld(project, worldId) {
  const director = ensureDirector(project);
  if (director.worlds.length <= 1) throw new Error("A project must keep at least one world");
  const index = director.worlds.findIndex(w => w.id === worldId);
  if (index < 0) return false;
  director.worlds.splice(index, 1);
  director.shots = director.shots.filter(shot => shot.worldId !== worldId);
  if (director.activeWorldId === worldId) director.activeWorldId = director.worlds[0].id;
  director.selectedObjectId = null;
  return true;
}

export function activeWorld(project) {
  const director = ensureDirector(project);
  return director.worlds.find(w => w.id === director.activeWorldId) || director.worlds[0];
}

export function addSceneObject(project, type, options = {}) {
  const world = activeWorld(project);
  const object = createSceneObject(type, options);
  world.objects.push(object);
  if (type === "camera" && !world.activeCameraId) world.activeCameraId = object.id;
  world.updatedAt = now();
  project.director.selectedObjectId = object.id;
  return object;
}

export function removeSceneObject(project, objectId) {
  const world = activeWorld(project);
  const target = world.objects.find(object => object.id === objectId);
  if (!target) return false;
  const removeIds = new Set([objectId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const object of world.objects) {
      if (object.parentId && removeIds.has(object.parentId) && !removeIds.has(object.id)) {
        removeIds.add(object.id);
        changed = true;
      }
    }
  }
  world.objects = world.objects.filter(object => !removeIds.has(object.id));
  if (world.activeCameraId && removeIds.has(world.activeCameraId)) {
    world.activeCameraId = world.objects.find(object => object.type === "camera")?.id || null;
  }
  project.director.selectedObjectId = null;
  world.updatedAt = now();
  return true;
}

export function updateSceneObject(project, objectId, patch) {
  const world = activeWorld(project);
  const object = world.objects.find(item => item.id === objectId);
  if (!object) throw new Error("Scene object not found");
  for (const field of ["name", "position", "rotation", "scale", "visible", "castShadow", "receiveShadow", "material", "properties", "rig", "keyframes"]) {
    if (patch[field] !== undefined) object[field] = Array.isArray(patch[field]) ? [...patch[field]] : patch[field];
  }
  world.updatedAt = now();
  return object;
}

export function addSceneShot(project, options = {}) {
  const director = ensureDirector(project);
  const world = activeWorld(project);
  const cameraId = options.cameraId || world.activeCameraId || world.objects.find(object => object.type === "camera")?.id || null;
  const shot = {
    id: id("shot"),
    name: options.name || "Shot " + String(director.shots.length + 1).padStart(2, "0"),
    worldId: world.id,
    cameraId,
    start: Math.max(0, Number(options.start || 0)),
    duration: Math.max(1 / (project.settings?.fps || 24), Number(options.duration || 5)),
    notes: options.notes || "",
    lens: { fov: options.fov || 42, focusDistance: options.focusDistance || 10, aperture: options.aperture || 2.8 },
    transition: options.transition || "cut"
  };
  director.shots.push(shot);
  director.selectedShotId = shot.id;
  const track = project.tracks.find(item => item.id === "V2" && !item.locked) ||
    project.tracks.find(item => item.kind === "video" && !item.locked);
  if (track) {
    project.clips.push({
      id: id("clip"), name: shot.name, trackId: track.id, kind: "scene",
      sceneShotId: shot.id, start: shot.start, duration: shot.duration, sourceIn: 0,
      speed: 1, opacity: 100, scale: 100, rotation: 0, x: 0, y: 0,
      keyframes: [], effects: [], blendMode: "source-over"
    });
  }
  return shot;
}

export function removeSceneShot(project, shotId) {
  const director = ensureDirector(project);
  director.shots = director.shots.filter(shot => shot.id !== shotId);
  project.clips = project.clips.filter(clip => clip.sceneShotId !== shotId);
  if (director.selectedShotId === shotId) director.selectedShotId = null;
}

export function updateSceneShot(project, shotId, patch) {
  const director = ensureDirector(project);
  const shot = director.shots.find(item => item.id === shotId);
  if (!shot) throw new Error("Shot not found");
  Object.assign(shot, patch);
  const clip = project.clips.find(item => item.sceneShotId === shotId);
  if (clip) {
    if (patch.name !== undefined) clip.name = patch.name;
    if (patch.start !== undefined) clip.start = Math.max(0, Number(patch.start));
    if (patch.duration !== undefined) clip.duration = Math.max(1 / (project.settings.fps || 24), Number(patch.duration));
  }
  return shot;
}

export function addObjectKeyframe(project, objectId, time) {
  const world = activeWorld(project);
  const object = world.objects.find(item => item.id === objectId);
  if (!object) throw new Error("Select an object in the world first");
  const keyframe = {
    id: id("key"),
    time: Math.max(0, Number(time)),
    position: [...object.position],
    rotation: [...object.rotation],
    scale: [...object.scale],
    rig: object.rig ? JSON.parse(JSON.stringify(object.rig)) : undefined,
    interpolation: "linear"
  };
  object.keyframes ||= [];
  const existing = object.keyframes.findIndex(frame => Math.abs(frame.time - keyframe.time) < 1e-6);
  if (existing >= 0) object.keyframes[existing] = keyframe;
  else object.keyframes.push(keyframe);
  object.keyframes.sort((a, b) => a.time - b.time);
  return keyframe;
}

function interpolateArray(a, b, t) {
  return a.map((value, index) => Number(value) + (Number(b[index]) - Number(value)) * t);
}

export function evaluateObjectTransform(object, time) {
  const frames = (object.keyframes || []).slice().sort((a, b) => a.time - b.time);
  if (!frames.length) return { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale], rig: object.rig };
  const make = frame => ({ position: [...(frame.position || object.position)], rotation: [...(frame.rotation || object.rotation)], scale: [...(frame.scale || object.scale)], rig: frame.rig || object.rig });
  if (time <= frames[0].time) return make(frames[0]);
  if (time >= frames[frames.length - 1].time) return make(frames[frames.length - 1]);
  for (let index = 0; index < frames.length - 1; index++) {
    const a = frames[index], b = frames[index + 1];
    if (time < a.time || time > b.time) continue;
    if (a.interpolation === "hold") return make(a);
    let t = (time - a.time) / (b.time - a.time);
    if (a.interpolation === "smooth") t = t * t * (3 - 2 * t);
    const result = {
      position: interpolateArray(a.position || object.position, b.position || object.position, t),
      rotation: interpolateArray(a.rotation || object.rotation, b.rotation || object.rotation, t),
      scale: interpolateArray(a.scale || object.scale, b.scale || object.scale, t),
      rig: t < 0.5 ? (a.rig || object.rig) : (b.rig || object.rig)
    };
    return result;
  }
  return make(frames[0]);
}

export function validateDirector(project) {
  const director = project?.director;
  if (!director) return [];
  const errors = [];
  const worldIds = new Set();
  const shotIds = new Set();
  for (const world of director.worlds || []) {
    if (!world.id || worldIds.has(world.id)) errors.push("World IDs must be present and unique");
    worldIds.add(world.id);
    const objectIds = new Set();
    for (const object of world.objects || []) {
      if (!object.id || objectIds.has(object.id)) errors.push("Object IDs must be present and unique in a world");
      objectIds.add(object.id);
      for (const vectorName of ["position", "rotation", "scale"]) {
        const vector = object[vectorName];
        if (!Array.isArray(vector) || vector.length !== 3 || vector.some(value => !Number.isFinite(value))) {
          errors.push("Invalid " + vectorName + " on object " + object.id);
        }
      }
    }
    for (const object of world.objects || []) {
      if (object.parentId && !objectIds.has(object.parentId)) errors.push("Object has a missing parent: " + object.id);
    }
    if (world.activeCameraId && !objectIds.has(world.activeCameraId)) errors.push("World active camera is missing");
  }
  for (const shot of director.shots || []) {
    if (!shot.id || shotIds.has(shot.id)) errors.push("Shot IDs must be present and unique");
    shotIds.add(shot.id);
    if (!worldIds.has(shot.worldId)) errors.push("Shot references a missing world: " + shot.id);
    if (!Number.isFinite(shot.start) || shot.start < 0 || !Number.isFinite(shot.duration) || shot.duration <= 0) errors.push("Invalid shot timing: " + shot.id);
  }
  return errors;
}
