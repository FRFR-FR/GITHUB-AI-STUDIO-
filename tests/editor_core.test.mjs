import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, createSceneTake, evaluateObject } from "../editor/scene-director.mjs";
import {
  createProject, projectDuration, activeClips, moveClip, trimClip, splitClip,
  deleteClip, duplicateClip, addTrack, slipClip, rollTrim, rippleTrimClip, interpolateKeyframes, validateProject, createHistory
} from "../editor/core.mjs";

function fixture() {
  const project = createProject({ settings: { width: 1280, height: 720, fps: 24, sampleRate: 48000 } });
  project.clips.push(
    { id: "one", name: "One", trackId: "V1", kind: "video", start: 0, duration: 10, sourceIn: 0, speed: 1, scale: 100, opacity: 100, x: 0, y: 0, rotation: 0 },
    { id: "two", name: "Two", trackId: "V1", kind: "video", start: 12, duration: 5, sourceIn: 0, speed: 1, scale: 100, opacity: 100, x: 0, y: 0, rotation: 0 },
    { id: "sound", name: "Sound", trackId: "A1", kind: "audio", start: 0, duration: 7, sourceIn: 0, speed: 1, gain: 0, pan: 0 }
  );
  return project;
}

test("project duration uses the latest clip end", () => {
  assert.equal(projectDuration(fixture()), 17);
});

test("moveClip moves clips and keeps positions frame-aligned", () => {
  const p = fixture();
  const c = moveClip(p, "one", 3.141, "V2", { snap: false });
  assert.equal(c.trackId, "V2");
  assert.equal(c.start, Math.round(3.141 * 24) / 24);
});

test("moveClip rejects locked target tracks", () => {
  const p = fixture();
  p.tracks.find(t => t.id === "V2").locked = true;
  assert.throws(() => moveClip(p, "one", 3, "V2"), /locked/);
});

test("left trim preserves the original end and advances source in", () => {
  const p = fixture();
  trimClip(p, "one", "left", 2);
  const c = p.clips.find(x => x.id === "one");
  assert.equal(c.start, 2);
  assert.equal(c.duration, 8);
  assert.equal(c.sourceIn, 2);
});

test("right trim changes duration but not start", () => {
  const p = fixture();
  trimClip(p, "one", "right", 6);
  const c = p.clips.find(x => x.id === "one");
  assert.equal(c.start, 0);
  assert.equal(c.duration, 6);
});

test("split creates two adjacent clips with continuous source time", () => {
  const p = fixture();
  const second = splitClip(p, "one", 4);
  const first = p.clips.find(x => x.id === "one");
  assert.equal(first.duration, 4);
  assert.equal(second.start, 4);
  assert.equal(second.duration, 6);
  assert.equal(second.sourceIn, 4);
  assert.notEqual(first.id, second.id);
});

test("split rejects playheads outside the selected clip", () => {
  const p = fixture();
  assert.throws(() => splitClip(p, "one", 12), /inside the clip/);
});

test("normal delete leaves downstream clips in place", () => {
  const p = fixture();
  deleteClip(p, "one");
  assert.equal(p.clips.find(x => x.id === "two").start, 12);
});

test("ripple delete shifts downstream clips on the same track only", () => {
  const p = fixture();
  deleteClip(p, "one", { ripple: true });
  assert.equal(p.clips.find(x => x.id === "two").start, 2);
  assert.equal(p.clips.find(x => x.id === "sound").start, 0);
});

test("ripple delete rejects locked source track", () => {
  const p = fixture();
  p.tracks.find(t => t.id === "V1").locked = true;
  assert.throws(() => deleteClip(p, "one", { ripple: true }), /locked/);
  assert.ok(p.clips.some(x => x.id === "one"));
});

test("duplicate creates independent clip at the next edit point", () => {
  const p = fixture();
  const copy = duplicateClip(p, "one");
  assert.equal(copy.start, 10);
  assert.equal(copy.duration, 10);
  assert.notEqual(copy.id, "one");
});

test("addTrack creates a unique video track", () => {
  const p = fixture();
  const t = addTrack(p, "video");
  assert.equal(t.kind, "video");
  assert.ok(p.tracks.some(x => x.id === t.id));
});

test("activeClips ignores hidden tracks and includes active clips only", () => {
  const p = fixture();
  p.tracks.find(t => t.id === "V1").hidden = true;
  const active = activeClips(p, 2);
  assert.ok(!active.some(c => c.id === "one"));
  assert.ok(active.some(c => c.id === "sound"));
});

test("activeClips excludes audio on muted tracks", () => {
  const p = fixture();
  p.tracks.find(t => t.id === "A1").muted = true;
  const active = activeClips(p, 2);
  assert.ok(!active.some(c => c.id === "sound"));
});

test("keyframe interpolation returns linear values between points", () => {
  const c = { opacity: 100, keyframes: [{ time: 0, opacity: 0 }, { time: 2, opacity: 100 }] };
  assert.equal(interpolateKeyframes(c, "opacity", 1), 50);
});

test("hold keyframes keep the first value until the next keyframe", () => {
  const c = { keyframes: [{ time: 0, x: 10, interpolation: "hold" }, { time: 2, x: 30 }] };
  assert.equal(interpolateKeyframes(c, "x", 1), 10);
});

test("project validation detects duplicate IDs and missing tracks", () => {
  const p = fixture();
  p.clips.push({ ...p.clips[0], trackId: "missing" });
  assert.ok(validateProject(p).some(error => error.includes("unique")));
  assert.ok(validateProject(p).some(error => error.includes("missing track")));
});

test("history supports undo and redo snapshots", () => {
  const history = createHistory();
  const before = { value: 1 };
  const after = { value: 2 };
  history.push(before);
  assert.deepEqual(history.undo(after), before);
  assert.deepEqual(history.redo(before), after);
});


test("addTrack assigns the next free audio and video track IDs", () => {
  const p = fixture();
  assert.equal(addTrack(p, "video").id, "V3");
  assert.equal(addTrack(p, "audio").id, "A3");
  assert.equal(addTrack(p, "audio").id, "A4");
});


test("world factory creates a camera and independent light objects", () => {
  const world = createWorld();
  assert.ok(world.objects.some(object => object.type === "camera" && object.id === world.activeCameraId));
  assert.ok(world.objects.some(object => object.type === "directional"));
  assert.ok(world.objects.some(object => object.type === "point"));
});

test("scene take factory clamps duration and captures fps/camera reference", () => {
  const take = createSceneTake("Dialogue close-up", 4.5, "camera-1", 30);
  assert.equal(take.name, "Dialogue close-up");
  assert.equal(take.duration, 4.5);
  assert.equal(take.fps, 30);
  assert.equal(take.cameraId, "camera-1");
  assert.deepEqual(take.keyframes, []);
});

test("scene transform evaluation interpolates authored object position and rotation", () => {
  const object = { id: "actor-1", position: {x:0,y:0,z:0}, rotation: {x:0,y:0,z:0}, scale: {x:1,y:1,z:1} };
  const take = { keyframes: [
    {objectId:"actor-1",property:"position.x",time:0,value:0},
    {objectId:"actor-1",property:"position.x",time:2,value:10},
    {objectId:"actor-1",property:"rotation.y",time:0,value:0},
    {objectId:"actor-1",property:"rotation.y",time:2,value:1.2}
  ]};
  const pose = evaluateObject(object,take,1);
  assert.equal(pose.position.x,5);
  assert.equal(pose.rotation.y,.6);
  assert.equal(pose.scale.x,1);
});


test("scene character joint evaluation interpolates articulated pose", () => {
  const character = { id:"actor-2", position:{x:0,y:0,z:0}, rotation:{x:0,y:0,z:0}, scale:{x:1,y:1,z:1}, pose:{leftArm:{x:0,y:0,z:0}} };
  const take = { keyframes:[
    {objectId:"actor-2",property:"joint.leftArm.z",time:0,value:0},
    {objectId:"actor-2",property:"joint.leftArm.z",time:1,value:1.4}
  ]};
  const pose = evaluateObject(character,take,.5);
  assert.equal(pose.joints.leftArm.z,.7);
});


test("keyframe easing curves shape the interpolation between keys", () => {
  const easeIn = { keyframes:[{time:0,x:0,interpolation:"ease-in"},{time:1,x:100}] };
  const easeOut = { keyframes:[{time:0,x:0,interpolation:"ease-out"},{time:1,x:100}] };
  assert.equal(interpolateKeyframes(easeIn,"x",.5),25);
  assert.equal(interpolateKeyframes(easeOut,"x",.5),75);
});

test("all exposed keyframe interpolation modes evaluate deterministically", () => {
  const values = {
    linear: 25,
    hold: 0,
    "ease-in": 6.25,
    "ease-out": 43.75,
    "ease-in-out": 15.625,
    smoothstep: 15.625
  };
  for (const [interpolation, expected] of Object.entries(values)) {
    const clip = { keyframes:[
      {time:0,x:0,interpolation},
      {time:1,x:100}
    ]};
    assert.equal(interpolateKeyframes(clip,"x",.25), expected, interpolation);
  }
});


test("slip edit changes source in without moving the timeline clip", () => {
  const p=fixture();
  slipClip(p,"one",1/24);
  const clip=p.clips.find(item=>item.id==="one");
  assert.equal(clip.start,0);
  assert.ok(Math.abs(clip.sourceIn-1/24)<1e-10);
});

test("roll trim moves an adjacent edit point and preserves the combined duration", () => {
  const p=fixture();
  p.clips.find(item=>item.id==="two").start=10;
  const pair=rollTrim(p,"one","two",1);
  assert.equal(pair.left.duration,11);
  assert.equal(pair.right.start,11);
  assert.equal(pair.right.duration,4);
  assert.equal(pair.right.sourceIn,1);
  assert.equal(pair.left.duration+pair.right.duration,15);
});

test("roll trim rejects clips on different tracks", () => {
  const p=fixture();
  assert.throws(()=>rollTrim(p,"one","sound",1),/same track/);
});

test("roll trim rejects non-adjacent clips on the same track", () => {
  const p=fixture();
  assert.throws(()=>rollTrim(p,"one","two",1),/adjacent clips/);
});

test("slip edit rejects a locked track", () => {
  const p=fixture();
  p.tracks.find(item=>item.id==="V1").locked=true;
  assert.throws(()=>slipClip(p,"one",1),/locked/);
});


test("ripple trim shifts downstream clips on the same track by the duration change", () => {
  const p=fixture();
  const result=rippleTrimClip(p,"one","right",8);
  assert.equal(result.delta,-2);
  assert.equal(p.clips.find(item=>item.id==="one").duration,8);
  assert.equal(p.clips.find(item=>item.id==="two").start,10);
  assert.equal(p.clips.find(item=>item.id==="sound").start,0);
});

test("ripple trim extends a clip and moves downstream clips later", () => {
  const p=fixture();
  const result=rippleTrimClip(p,"one","right",11);
  assert.equal(result.delta,1);
  assert.equal(p.clips.find(item=>item.id==="two").start,13);
});

