const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.182.0/build/three.module.js";
const ORBIT_URL = "https://cdn.jsdelivr.net/npm/three@0.182.0/examples/jsm/controls/OrbitControls.js";
const GIZMO_URL = "https://cdn.jsdelivr.net/npm/three@0.182.0/examples/jsm/controls/TransformControls.js";
const LOADER_URL = "https://cdn.jsdelivr.net/npm/three@0.182.0/examples/jsm/loaders/GLTFLoader.js";
const EXPORTER_URL = "https://cdn.jsdelivr.net/npm/three@0.182.0/examples/jsm/exporters/GLTFExporter.js";
const uid = p => p + "-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const clone = x => JSON.parse(JSON.stringify(x));
const vector = v => ({x:Number(v?.x||0),y:Number(v?.y||0),z:Number(v?.z||0)});
const scaleVector = v => ({x:Number(v?.x??1),y:Number(v?.y??1),z:Number(v?.z??1)});
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

export function createWorld() {
  const cameraId=uid("camera");
  return {
    id:uid("world"),name:"World 01",background:"#202936",ground:true,grid:true,
    ambientIntensity:.65,activeCameraId:cameraId,assets:[],
    objects:[
      {id:cameraId,name:"Main Camera",type:"camera",position:{x:7,y:5,z:9},rotation:{x:-.35,y:.66,z:.22},scale:{x:1,y:1,z:1},fov:50,near:.1,far:3000},
      {id:uid("light"),name:"Key Light",type:"directional",position:{x:4,y:8,z:5},rotation:{x:-.8,y:.6,z:0},intensity:2.3,color:"#ffffff",castShadow:true},
      {id:uid("light"),name:"Fill Light",type:"point",position:{x:-4,y:3,z:3},rotation:{x:0,y:0,z:0},intensity:30,color:"#a8c8ff",distance:30}
    ]
  };
}

export function createSceneTake(name,duration,cameraId,fps) {
  return {id:uid("take"),name:name||"Shot",duration:Math.max(1/Math.max(1,fps||24),Number(duration)||5),fps:Math.max(1,Number(fps)||24),cameraId:cameraId||null,keyframes:[],createdAt:new Date().toISOString()};
}

function sample(keys,id,property,time,base) {
  const list=keys.filter(k=>k.objectId===id&&k.property===property).sort((a,b)=>a.time-b.time);
  if(!list.length)return base;
  if(time<=list[0].time)return list[0].value;
  if(time>=list[list.length-1].time)return list[list.length-1].value;
  for(let i=0;i<list.length-1;i++){
    const a=list[i],b=list[i+1];
    if(time>=a.time&&time<=b.time){
      if(a.interpolation==="hold")return a.value;
      let t=(time-a.time)/Math.max(.000001,b.time-a.time);
      if(a.interpolation==="ease-in")t=t*t;
      else if(a.interpolation==="ease-out")t=1-(1-t)*(1-t);
      else if(a.interpolation==="ease-in-out"||a.interpolation==="smoothstep"||a.interpolation==="bezier")t=t*t*(3-2*t);
      return Number(a.value)+(Number(b.value)-Number(a.value))*t;
    }
  }
  return base;
}

export function evaluateObject(object,take,time) {
  const pose={position:vector(object.position),rotation:vector(object.rotation),scale:scaleVector(object.scale),visible:object.visible!==false,joints:{}};
  for(const axis of ["x","y","z"]){
    pose.position[axis]=sample(take.keyframes,object.id,"position."+axis,time,pose.position[axis]);
    pose.rotation[axis]=sample(take.keyframes,object.id,"rotation."+axis,time,pose.rotation[axis]);
    pose.scale[axis]=sample(take.keyframes,object.id,"scale."+axis,time,pose.scale[axis]);
  }
  pose.visible=Boolean(sample(take.keyframes,object.id,"visible",time,pose.visible?1:0));
  for(const joint of Object.keys(object.pose||{})) {
    pose.joints[joint]={};
    for(const axis of ["x","y","z"]) pose.joints[joint][axis]=sample(take.keyframes,object.id,"joint."+joint+"."+axis,time,Number(object.pose[joint]?.[axis]||0));
  }
  return pose;
}

const css = ".wd-root{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;min-height:560px;color:#e9eef5}.wd-main,.wd-side{display:flex;flex-direction:column;gap:8px;min-width:0}.wd-bar,.wd-panel,.wd-time{background:#151c25;border:1px solid #2a3543;border-radius:10px;padding:9px}.wd-bar{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.wd-root button{background:#263445;color:#eef3f8;border:1px solid #405268;padding:7px 9px;border-radius:6px;font-size:12px}.wd-root button.active,.wd-root button.primary{background:#b65a32;border-color:#df8759}.wd-view{position:relative;background:#080d14;border:1px solid #354153;border-radius:10px;overflow:hidden;min-height:400px}.wd-view canvas{width:100%;height:auto;display:block;aspect-ratio:16/9;touch-action:none}.wd-status{position:absolute;left:10px;bottom:10px;padding:6px 9px;background:#090e16dd;border:1px solid #394556;border-radius:6px;font-size:11px;color:#c2d0df;pointer-events:none;max-width:85%}.wd-panel h3{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#a8b7c9;margin:0 0 9px}.wd-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:6px 0}.wd-row.three{grid-template-columns:repeat(3,minmax(0,1fr))}.wd-field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#9cacc0;min-width:0}.wd-field input,.wd-field select{min-width:0;width:100%;background:#0e151e;color:#e9eef5;border:1px solid #334253;border-radius:5px;padding:6px;font-size:12px}.wd-list{display:flex;flex-direction:column;gap:4px;max-height:165px;overflow:auto}.wd-item{display:flex;align-items:center;gap:7px;padding:7px;border:1px solid #2d3b4b;background:#101720;border-radius:6px;font-size:11px}.wd-item.selected{border-color:#d57849;background:#312319}.wd-item span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wd-item button{padding:3px 6px}.wd-muted{font-size:10px;color:#8ea0b5}.wd-shots{display:flex;gap:6px;overflow:auto;min-height:32px}.wd-shots button{min-width:130px;text-align:left}.wd-lane{height:42px;position:relative;background:repeating-linear-gradient(90deg,#141e29 0,#141e29 49px,#1d2b3a 50px);border:1px solid #364252;border-radius:6px;margin-top:7px;overflow:hidden}.wd-key{position:absolute;top:12px;width:10px;height:14px;background:#f3a45a;transform:rotate(45deg);border-radius:2px}.wd-head{position:absolute;top:0;bottom:0;width:1px;background:#fb6b57}.wd-sep{height:1px;background:#2d3948;margin:8px 0}@media(max-width:980px){.wd-root{grid-template-columns:1fr}.wd-side{display:grid;grid-template-columns:1fr 1fr}}@media(max-width:600px){.wd-side{grid-template-columns:1fr}.wd-view{min-height:260px}}";

export class SceneDirector {
  constructor(mediaEngine,onChange=()=>{},onShot=()=>{}) {
    this.mediaEngine=mediaEngine;this.onChange=onChange;this.onShot=onShot;this.project=null;
    this.THREE=null;this.scene=null;this.renderer=null;this.canvas=null;this.camera=null;this.editorCamera=null;
    this.orbit=null;this.gizmo=null;this.objects=new Map();this.mixers=new Map();this.animationClips=new Map();this.selectedId=null;this.currentTakeId=null;this.mode="translate";
    this.takeId=null;this.time=0;this.duration=5;this.fps=24;this.root=null;this.status=null;
    this.animation=0;this.resizeObserver=null;this.raycaster=null;this.pointer=null;this.grid=null;this.floor=null;this.assetCache=new Map();this.onAssetImport=null;this.onAssetResolve=null;
    this.keyHandler=e=>this.keyDown(e);
  }

  async mount(container,projectProvider,onShot=this.onShot) {
    if(!container)throw new Error("Scene director viewport container missing");
    this.root=container;this.projectProvider=projectProvider;this.project=projectProvider();this.onShot=onShot;
    this.project.world ||= createWorld();this.project.sceneTakes ||= [];
    this.fps=this.project.settings?.fps||24;
    this.shell();
    try {
      const loaded=await Promise.all([import(THREE_URL),import(ORBIT_URL),import(GIZMO_URL),import(LOADER_URL),import(EXPORTER_URL)]);
      this.THREE=loaded[0];this.OrbitControls=loaded[1].OrbitControls;this.TransformControls=loaded[2].TransformControls;
      this.GLTFLoader=loaded[3].GLTFLoader;this.GLTFExporter=loaded[4].GLTFExporter;
      this.initialize();await this.rebuild();this.bind();this.resize();this.draw();
      this.say("World ready · move objects, direct the camera, keyframe and add takes to the edit timeline");
      return true;
    } catch(error) { this.say("3D runtime unavailable: "+error.message+". Check network access and reload.");throw error; }
  }

  shell() {
    this.root.innerHTML="";
    if(!document.getElementById("world-director-style")){const s=document.createElement("style");s.id="world-director-style";s.textContent=css;document.head.append(s);}
    const e=document.createElement("div");e.className="wd-root";
    e.innerHTML=[
      '<div class="wd-main">',
      '<div class="wd-bar"><button data-add="box">＋ Cube</button><button data-add="sphere">＋ Sphere</button><button data-add="cylinder">＋ Cylinder</button><button data-add="cone">＋ Cone</button><button data-add="torus">＋ Torus</button><button data-add="plane">＋ Plane</button><button data-add="character">＋ Character rig</button><button data-add="camera">＋ Camera</button><button data-add="directional">＋ Sun</button><button data-add="point">＋ Point light</button><button data-add="spot">＋ Spot light</button><button data-mode="translate" class="active">Move W</button><button data-mode="rotate">Rotate E</button><button data-mode="scale">Scale R</button><button id="wdImport">Import GLB</button><button id="wdExport">Export GLB</button><input type="file" id="wdFile" accept=".glb,.gltf" hidden></div>',
      '<div class="wd-view" id="wdView"><canvas id="wdCanvas" width="1280" height="720"></canvas><div class="wd-status" id="wdStatus">Loading the 3D world runtime…</div></div>',
      '<div class="wd-time"><div class="wd-bar" style="padding:0;border:0;background:transparent"><button id="wdNewTake" class="primary">＋ New shot</button><button id="wdKey">◆ Add keyframe</button><button id="wdBack">◀ Frame</button><button id="wdPlay">▶ Preview shot</button><button id="wdForward">Frame ▶</button><label class="wd-field" style="width:85px">Duration<input id="wdDuration" type="number" min=".1" max="600" step=".1" value="5"></label><label class="wd-field" style="width:105px">Curve<select id="wdCurve"><option value="linear">Linear</option><option value="hold">Hold</option><option value="ease-in">Ease In</option><option value="ease-out">Ease Out</option><option value="ease-in-out">Ease In / Out</option><option value="smoothstep">Smooth</option></select></label><span class="wd-muted" id="wdTime">00:00:00</span><button id="wdAddClip" class="primary">Add to edit timeline</button></div>',
      '<div class="wd-shots" id="wdShots"></div><input type="range" id="wdScrub" min="0" max="5" step=".0416667" value="0" style="width:100%"><div class="wd-lane" id="wdLane"><div class="wd-head" id="wdHead"></div></div><div class="wd-muted">This is manual scene direction: every shot is rendered from the actual 3D world, camera, lights and animated object transforms.</div></div>',
      '</div>',
      '<div class="wd-side">',
      '<div class="wd-panel"><h3>World settings</h3><label class="wd-field">World name<input id="wdWorldName"></label><div class="wd-row"><label class="wd-field">Background<input type="color" id="wdBackground" value="#202936"></label><label class="wd-field">Ambient<input type="number" id="wdAmbient" min="0" max="5" step=".05"></label></div><div class="wd-row"><button id="wdGround">Ground: On</button><button id="wdGrid">Grid: On</button></div></div>',
      '<div class="wd-panel"><h3>Scene hierarchy</h3><div id="wdObjects" class="wd-list"></div><div class="wd-row"><button id="wdDelete">Delete</button><button id="wdDuplicate">Duplicate</button></div></div>',
      '<div class="wd-panel"><h3>Object transform</h3><div id="wdSelected" class="wd-muted">Nothing selected</div><div class="wd-row three"><label class="wd-field">X<input id="wdX" type="number" step=".1"></label><label class="wd-field">Y<input id="wdY" type="number" step=".1"></label><label class="wd-field">Z<input id="wdZ" type="number" step=".1"></label></div><div class="wd-row three"><label class="wd-field">Rot X°<input id="wdRX" type="number"></label><label class="wd-field">Rot Y°<input id="wdRY" type="number"></label><label class="wd-field">Rot Z°<input id="wdRZ" type="number"></label></div><div class="wd-row three"><label class="wd-field">Scale X<input id="wdSX" type="number" min=".01" step=".1"></label><label class="wd-field">Scale Y<input id="wdSY" type="number" min=".01" step=".1"></label><label class="wd-field">Scale Z<input id="wdSZ" type="number" min=".01" step=".1"></label></div><div class="wd-row"><label class="wd-field">Material<input id="wdColor" type="color" value="#c47a4e"></label><label class="wd-field">Roughness<input id="wdRough" type="number" min="0" max="1" step=".05"></label></div><div class="wd-row"><label class="wd-field">Metalness<input id="wdMetal" type="number" min="0" max="1" step=".05"></label><label class="wd-field">Intensity / FOV<input id="wdSpecial" type="number" step=".1"></label></div><button id="wdSetCamera">Set selected camera as shot camera</button><button id="wdFocus">Frame selected object</button></div>',
      '<div class="wd-panel"><h3>Character articulation</h3><label class="wd-field">Joint<select id="wdJoint"><option value="head">Head</option><option value="leftArm">Left arm</option><option value="rightArm">Right arm</option><option value="leftForearm">Left forearm</option><option value="rightForearm">Right forearm</option><option value="leftLeg">Left leg</option><option value="rightLeg">Right leg</option></select></label><div class="wd-row three"><label class="wd-field">X°<input id="wdJX" type="number" value="0"></label><label class="wd-field">Y°<input id="wdJY" type="number" value="0"></label><label class="wd-field">Z°<input id="wdJZ" type="number" value="0"></label></div><button id="wdApplyPose">Apply pose</button><label class="wd-field">Imported rig animation<select id="wdAnimation"><option value="">No animation selected</option></select></label><div class="wd-row"><label class="wd-field">Playback speed<input id="wdAnimationSpeed" type="number" min=".1" max="4" step=".1" value="1"></label><button id="wdAddAnimation">Add to shot take</button></div><div class="wd-muted">Procedural rig has articulated head, upper/lower arms and legs. Imported GLB/GLTF skeleton animations can be assigned to shot takes.</div></div>',
      '</div>'
    ].join("");
    this.root.append(e);this.ui=e;this.canvas=e.querySelector("#wdCanvas");this.status=e.querySelector("#wdStatus");
  }

  initialize() {
    const T=this.THREE;
    this.scene=new T.Scene();this.scene.background=new T.Color(this.project.world.background||"#202936");
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:"high-performance"});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));this.renderer.setSize(1280,720,false);
    this.renderer.shadowMap.enabled=this.project.world.shadows!==false;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.scene.add(new T.HemisphereLight(0xeaf1ff,0x3d4652,Number(this.project.world.ambientIntensity??.65)));
    this.floor=new T.Mesh(new T.PlaneGeometry(1000,1000),new T.MeshStandardMaterial({color:0x343e49,roughness:.95}));
    this.floor.rotation.x=-Math.PI/2;this.floor.position.y=-.025;this.floor.receiveShadow=true;this.scene.add(this.floor);
    this.grid=new T.GridHelper(200,200,0x8792a0,0x46525f);this.grid.position.y=.001;this.scene.add(this.grid);
    this.editorCamera=new T.PerspectiveCamera(50,16/9,.1,5000);this.editorCamera.position.set(7,5,9);this.editorCamera.lookAt(0,1,0);
    this.orbit=new this.OrbitControls(this.editorCamera,this.canvas);this.orbit.enableDamping=false;this.orbit.target.set(0,1,0);this.orbit.addEventListener("change",()=>this.draw());
    this.gizmo=new this.TransformControls(this.editorCamera,this.canvas);
    this.gizmo.addEventListener("dragging-changed",e=>this.orbit.enabled=!e.value);
    this.gizmo.addEventListener("objectChange",()=>this.syncSelected());
    this.scene.add(this.gizmo.getHelper());
    this.raycaster=new T.Raycaster();this.pointer=new T.Vector2();
    this.canvas.addEventListener("pointerdown",e=>this.pick(e));
    window.addEventListener("keydown",this.keyHandler);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(this.root);
  }

  async loadProject(project) {
    this.project=project;
    this.project.world ||= createWorld();
    this.project.sceneTakes ||= [];
    this.selectedId=null;
    this.takeId=null;
    if(this.scene) await this.rebuild();
  }

  async rebuild() {
    this.gizmo.detach();
    for(const object of this.objects.values()){this.scene.remove(object);this.disposeTree(object);}
    this.objects.clear();this.mixers.clear();this.animationClips.clear();this.currentTakeId=null;
    for(const data of this.project.world.objects)this.createObject(data);
    for(const data of this.project.world.objects.filter(o=>o.type==="gltf"&&o.assetId)) await this.restoreImportedModel(data);
    this.scene.background.set(this.project.world.background||"#202936");
    this.floor.visible=this.project.world.ground!==false;this.grid.visible=this.project.world.grid!==false;
    const ambient=this.scene.children.find(o=>o.isHemisphereLight);if(ambient)ambient.intensity=Number(this.project.world.ambientIntensity??.65);
    this.select(this.selectedId);this.listObjects();this.listTakes();this.draw();
  }

  material(data) {
    return new this.THREE.MeshStandardMaterial({color:data.material?.color||data.color||"#c47a4e",roughness:Number(data.material?.roughness??.55),metalness:Number(data.material?.metalness??.05)});
  }

  makeRig(data) {
    const T=this.THREE,root=new T.Group(),clothes=new T.MeshStandardMaterial({color:data.clothingColor||"#29435e"}),skin=new T.MeshStandardMaterial({color:data.skinColor||"#c88d69"});
    const torso=new T.Mesh(new T.CapsuleGeometry(.32,.7,5,12),clothes);torso.position.y=1.08;root.add(torso);
    const headJoint=new T.Group();headJoint.name="head";headJoint.position.y=1.68;root.add(headJoint);
    headJoint.add(new T.Mesh(new T.SphereGeometry(.24,20,16),skin));
    const jointMap={head:headJoint};
    for(const side of ["left","right"]){
      const s=side==="left"?-1:1;
      const arm=new T.Group();arm.name=side+"Arm";arm.position.set(s*.47,1.38,0);root.add(arm);
      const upper=new T.Mesh(new T.CapsuleGeometry(.10,.42,4,10),clothes);upper.position.y=-.24;arm.add(upper);
      const forearm=new T.Group();forearm.name=side+"Forearm";forearm.position.y=-.49;arm.add(forearm);
      const lower=new T.Mesh(new T.CapsuleGeometry(.08,.38,4,10),clothes);lower.position.y=-.2;forearm.add(lower);
      const hand=new T.Mesh(new T.SphereGeometry(.085,12,10),skin);hand.position.y=-.43;forearm.add(hand);
      jointMap[side+"Arm"]=arm;jointMap[side+"Forearm"]=forearm;
      const leg=new T.Group();leg.name=side+"Leg";leg.position.set(s*.16,.54,0);root.add(leg);
      const thigh=new T.Mesh(new T.CapsuleGeometry(.12,.48,4,10),clothes);thigh.position.y=-.27;leg.add(thigh);
      const shoe=new T.Mesh(new T.BoxGeometry(.22,.12,.35),this.material(data));shoe.position.set(0,-.59,.07);leg.add(shoe);
      jointMap[side+"Leg"]=leg;
    }
    root.userData.joints=jointMap;
    root.traverse(c=>{c.userData.editorId=data.id;if(c.isMesh){c.castShadow=true;c.receiveShadow=true;}});
    for(const [key,pose] of Object.entries(data.pose||{}))jointMap[key]?.rotation.set(pose.x||0,pose.y||0,pose.z||0);
    return root;
  }

  createObject(data) {
    const T=this.THREE;let object;
    if(data.type==="camera"){
      object=new T.PerspectiveCamera(Number(data.fov||50),16/9,Number(data.near||.1),Number(data.far||3000));
      const helper=new T.CameraHelper(object);this.scene.add(helper);object.userData.helper=helper;
    } else if(["directional","point","spot","hemisphere"].includes(data.type)){
      if(data.type==="directional")object=new T.DirectionalLight(data.color||"#ffffff",Number(data.intensity??2));
      if(data.type==="point")object=new T.PointLight(data.color||"#ffffff",Number(data.intensity??30),Number(data.distance??30));
      if(data.type==="spot")object=new T.SpotLight(data.color||"#ffffff",Number(data.intensity??70),Number(data.distance??60),Math.PI/6,.3,1);
      if(data.type==="hemisphere")object=new T.HemisphereLight(data.color||"#ffffff",data.groundColor||"#333333",Number(data.intensity??1));
      object.castShadow=data.castShadow!==false&&data.type!=="hemisphere";if(object.castShadow){object.shadow.mapSize.set(2048,2048);object.shadow.bias=-.00015;}
      if(data.type==="directional"||data.type==="spot"){object.target.position.set(0,0,-1);this.scene.add(object.target);}
      if(data.type==="directional"){object.userData.helper=new T.DirectionalLightHelper(object,.5);this.scene.add(object.userData.helper);}
      if(data.type==="point"){object.userData.helper=new T.PointLightHelper(object,.25);this.scene.add(object.userData.helper);}
      if(data.type==="spot"){object.userData.helper=new T.SpotLightHelper(object);this.scene.add(object.userData.helper);}
    } else if(data.type==="character")object=this.makeRig(data);
    else if(data.type==="gltf")object=this.makeGltfPlaceholder(data);
    else{
      let geometry;
      if(data.type==="sphere")geometry=new T.SphereGeometry(.65,40,28);
      else if(data.type==="cylinder")geometry=new T.CylinderGeometry(.5,.5,1.2,32);
      else if(data.type==="cone")geometry=new T.ConeGeometry(.65,1.2,32);
      else if(data.type==="torus")geometry=new T.TorusGeometry(.6,.18,16,48);
      else if(data.type==="plane")geometry=new T.PlaneGeometry(2.5,2.5);
      else geometry=new T.BoxGeometry(1.2,1.2,1.2);
      object=new T.Mesh(geometry,this.material(data));object.castShadow=true;object.receiveShadow=true;
      if(data.type==="plane")object.rotation.x=-Math.PI/2;
    }
    object.name=data.name||data.type;object.userData.editorId=data.id;
    const p=vector(data.position),r=vector(data.rotation),s=scaleVector(data.scale);
    object.position.set(p.x,p.y,p.z);object.rotation.set(r.x,r.y,r.z);object.scale.set(s.x,s.y,s.z);object.visible=data.visible!==false;
    object.traverse?.(c=>c.userData.editorId=data.id);
    this.scene.add(object);this.objects.set(data.id,object);
    if(data.id===this.project.world.activeCameraId&&object.isCamera)this.camera=object;
    return object;
  }

  makeGltfPlaceholder(data){const group=new this.THREE.Group();group.userData.missingAsset=data.assetName||"Missing GLB asset";group.add(new this.THREE.Mesh(new this.THREE.BoxGeometry(1,1,1),this.material(data)));return group;}

  async restoreImportedModel(data) {
    try {
      const file=this.assetCache.get(data.assetId)||(this.onAssetResolve?await this.onAssetResolve(data.assetId):null);
      if(!file) { this.say("Imported model "+(data.assetName||data.name)+" is offline; relink its GLB file."); return; }
      const loader=new this.GLTFLoader(),buffer=await file.arrayBuffer();
      const gltf=await new Promise((resolve,reject)=>loader.parse(buffer,"",resolve,reject));
      const old=this.objects.get(data.id);if(old){this.scene.remove(old);this.disposeTree(old);}
      const object=gltf.scene;object.name=data.name;object.userData.editorId=data.id;
      object.position.set(data.position?.x||0,data.position?.y||0,data.position?.z||0);
      object.rotation.set(data.rotation?.x||0,data.rotation?.y||0,data.rotation?.z||0);
      object.scale.set(data.scale?.x??1,data.scale?.y??1,data.scale?.z??1);
      object.traverse(child=>{child.userData.editorId=data.id;if(child.isMesh){child.castShadow=true;child.receiveShadow=true;}});
      this.scene.add(object);this.objects.set(data.id,object);
      this.animationClips.set(data.id,gltf.animations||[]);
      if(gltf.animations?.length)this.mixers.set(data.id,new this.THREE.AnimationMixer(object));
    } catch(error) { this.say("Could not restore "+data.name+": "+error.message); }
  }
  disposeTree(object){
    if(object.userData?.helper){this.scene.remove(object.userData.helper);object.userData.helper.dispose?.();}
    if(object.target)this.scene.remove(object.target);
    object.traverse?.(c=>{c.geometry?.dispose?.();if(Array.isArray(c.material))c.material.forEach(m=>m.dispose?.());else c.material?.dispose?.();});
  }
  data(id=this.selectedId){return this.project.world.objects.find(o=>o.id===id)||null;}
  add(type){
    const n=this.project.world.objects.length+1,data={id:uid(type),name:type==="character"?"Character "+n:type[0].toUpperCase()+type.slice(1)+" "+n,type,
      position:{x:0,y:type==="plane"?0:.7,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1},material:{color:"#c47a4e",roughness:.55,metalness:.05},visible:true};
    if(type==="camera"){data.name="Camera "+(this.project.world.objects.filter(o=>o.type==="camera").length+1);data.position={x:6,y:3.5,z:7};data.fov=50;data.near=.1;data.far=3000;}
    if(["directional","point","spot","hemisphere"].includes(type)){data.name="Light "+n;data.intensity=type==="directional"?2.3:type==="hemisphere"?1:35;data.color="#ffffff";data.castShadow=true;data.distance=40;}
    this.project.world.objects.push(data);this.createObject(data);this.select(data.id);this.listObjects();this.changed();
  }

  select(id){
    this.selectedId=id||null;const object=this.objects.get(this.selectedId);this.gizmo?.detach();if(object)this.gizmo.attach(object);
    this.listObjects();this.inspector();this.draw();
  }

  pick(e){
    if(this.gizmo?.dragging)return;
    const rect=this.canvas.getBoundingClientRect();this.pointer.x=((e.clientX-rect.left)/rect.width)*2-1;this.pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
    this.raycaster.setFromCamera(this.pointer,this.editorCamera);
    const meshes=[];this.objects.forEach(root=>root.traverse(c=>{if(c.isMesh)meshes.push(c);}));
    const hits=this.raycaster.intersectObjects(meshes,false);
    this.select(hits.length?hits[0].object.userData.editorId:null);
  }

  syncSelected(){
    const d=this.data(),o=this.objects.get(this.selectedId);if(!d||!o)return;
    d.position=vector(o.position);d.rotation=vector(o.rotation);d.scale=scaleVector(o.scale);this.inspector();this.changed(false);this.draw();
  }

  listObjects(){
    const list=this.ui?.querySelector("#wdObjects");if(!list)return;list.innerHTML="";
    for(const d of this.project.world.objects){
      const row=document.createElement("div");row.className="wd-item"+(d.id===this.selectedId?" selected":"");
      const label=document.createElement("span");label.textContent=(d.type==="camera"?"◉ ":["directional","point","spot","hemisphere"].includes(d.type)?"☼ ":d.type==="character"?"♙ ":"▧ ")+d.name;
      const toggle=document.createElement("button");toggle.textContent=d.visible===false?"○":"●";toggle.title="Visibility";
      toggle.onclick=e=>{e.stopPropagation();d.visible=d.visible===false;const o=this.objects.get(d.id);if(o)o.visible=d.visible;this.changed(false);this.listObjects();};
      row.append(label,toggle);row.onclick=()=>this.select(d.id);list.append(row);
    }
  }

  inspector(){
    const d=this.data(),o=this.objects.get(this.selectedId);this.ui.querySelector("#wdSelected").textContent=d?d.name+" · "+d.type:"Nothing selected";
    this.refreshAnimationChoices();
    if(!d||!o)return;
    const r=o.rotation,p=o.position,s=o.scale;
    const fields={wdX:p.x,wdY:p.y,wdZ:p.z,wdRX:r.x*180/Math.PI,wdRY:r.y*180/Math.PI,wdRZ:r.z*180/Math.PI,wdSX:s.x,wdSY:s.y,wdSZ:s.z};
    for(const [id,v] of Object.entries(fields)){const el=this.ui.querySelector("#"+id);if(document.activeElement!==el)el.value=Number(v).toFixed(3);}
    const m=o.isMesh?o.material:o.children?.find(c=>c.isMesh)?.material;
    if(m?.color)this.ui.querySelector("#wdColor").value="#"+m.color.getHexString();
    else if(o.isLight)this.ui.querySelector("#wdColor").value="#"+o.color.getHexString();
    if(m)this.ui.querySelector("#wdRough").value=m.roughness??.55;
    if(m)this.ui.querySelector("#wdMetal").value=m.metalness??.05;
    const special=this.ui.querySelector("#wdSpecial");
    special.disabled=!(o.isCamera||o.isLight);special.value=o.isCamera?o.fov:o.intensity??"";
  }

  editTransform(property){
    const d=this.data(),o=this.objects.get(this.selectedId);if(!d||!o)return;
    const fields=property==="position"?["wdX","wdY","wdZ"]:property==="rotation"?["wdRX","wdRY","wdRZ"]:["wdSX","wdSY","wdSZ"];
    const values=fields.map(id=>Number(this.ui.querySelector("#"+id).value));
    if(property==="rotation"){o.rotation.set(...values.map(v=>v*Math.PI/180));d.rotation=vector(o.rotation);}
    else if(property==="position"){o.position.set(...values);d.position=vector(o.position);}
    else{o.scale.set(...values.map(v=>Math.max(.001,v)));d.scale=scaleVector(o.scale);}
    this.gizmo.updateMatrixWorld();this.changed();this.draw();
  }

  editMaterial(property,value){
    const d=this.data(),o=this.objects.get(this.selectedId);if(!d||!o)return;
    d.material||={color:"#c47a4e",roughness:.55,metalness:.05};d.material[property]=property==="color"?value:Number(value);
    if(o.isLight&&property==="color")o.color.set(value);
    else o.traverse(c=>{if(!c.isMesh)return;if(property==="color")c.material.color?.set(value);else c.material[property]=Number(value);c.material.needsUpdate=true;});
    this.changed();this.draw();
  }

  editSpecial(value){
    const d=this.data(),o=this.objects.get(this.selectedId);if(!d||!o)return;
    if(o.isCamera){d.fov=Number(value);o.fov=Number(value);o.updateProjectionMatrix();}
    else if(o.isLight){d.intensity=Number(value);o.intensity=Number(value);}
    this.changed();this.draw();
  }

  applyPose(){
    const d=this.data(),o=this.objects.get(this.selectedId);if(!d||!o?.userData?.joints){this.say("Select a procedural character rig first.");return;}
    const joint=this.ui.querySelector("#wdJoint").value,pose={x:Number(this.ui.querySelector("#wdJX").value)*Math.PI/180,y:Number(this.ui.querySelector("#wdJY").value)*Math.PI/180,z:Number(this.ui.querySelector("#wdJZ").value)*Math.PI/180};
    o.userData.joints[joint]?.rotation.set(pose.x,pose.y,pose.z);d.pose||={};d.pose[joint]=pose;this.changed();this.draw();
  }

  newTake(name=null){
    const duration=clamp(Number(this.ui.querySelector("#wdDuration").value)||5,.1,600);
    const take=createSceneTake(name||("Shot "+String(this.project.sceneTakes.length+1).padStart(2,"0")),duration,this.project.world.activeCameraId,this.fps);
    this.project.sceneTakes.push(take);this.takeId=take.id;this.time=0;this.listTakes();this.updateLane();this.changed();this.say("Shot take created. Animate camera and objects by moving them and recording keyframes.");
  }

  take(){return this.project.sceneTakes.find(t=>t.id===this.takeId)||null;}

  addKey(){
    const take=this.take(),d=this.data(),o=this.objects.get(this.selectedId);if(!take||!d||!o){this.say("Create a shot and select a scene object or camera first.");return;}
    const t=Math.round(this.time*take.fps)/take.fps;
    const interpolation=this.ui.querySelector("#wdCurve").value;
    const props={position:vector(o.position),rotation:vector(o.rotation),scale:scaleVector(o.scale)};
    for(const prop of ["position","rotation","scale"])for(const axis of ["x","y","z"]){
      const value=props[prop][axis],name=prop+"."+axis;
      const old=take.keyframes.find(k=>k.objectId===d.id&&k.property===name&&Math.abs(k.time-t)<1e-5);
      if(old)old.value=value;else take.keyframes.push({id:uid("key"),objectId:d.id,property:name,time:t,value,interpolation});
    }
    take.keyframes.sort((a,b)=>a.time-b.time);this.updateLane();this.changed();this.say("Recorded "+d.name+" transform at "+t.toFixed(3)+" seconds.");
  }

  refreshAnimationChoices(){
    const select=this.ui?.querySelector("#wdAnimation");if(!select)return;
    const clips=this.animationClips.get(this.selectedId)||[];
    const current=select.value;select.innerHTML='<option value="">No animation selected</option>';
    clips.forEach((clip,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=clip.name||("Animation "+(index+1));select.append(option);});
    if([...select.options].some(option=>option.value===current))select.value=current;
  }

  addAnimationToTake(){
    const take=this.take(),clips=this.animationClips.get(this.selectedId)||[],index=Number(this.ui.querySelector("#wdAnimation").value);
    if(!take){this.say("Create or select a shot take first.");return;}
    if(!Number.isInteger(index)||!clips[index]){this.say("Select an imported GLB animation first.");return;}
    const speed=clamp(Number(this.ui.querySelector("#wdAnimationSpeed").value)||1,.1,4);
    take.animations ||= [];
    take.animations=take.animations.filter(item=>item.objectId!==this.selectedId);
    take.animations.push({objectId:this.selectedId,clipIndex:index,start:this.time,speed});
    this.changed();this.say("Animation added to "+take.name+" at "+this.time.toFixed(2)+"s.");
  }

  resetTakeAnimations(take){
    if(this.currentTakeId===take.id)return;
    for(const mixer of this.mixers.values())mixer.stopAllAction();
    for(const entry of take.animations||[]){
      const mixer=this.mixers.get(entry.objectId),clip=this.animationClips.get(entry.objectId)?.[entry.clipIndex];
      if(!mixer||!clip)continue;
      mixer.clipAction(clip).reset().play();
    }
    this.currentTakeId=take.id;
  }

  applyTake(take,time){
    this.resetTakeAnimations(take);
    for(const d of this.project.world.objects){
      const o=this.objects.get(d.id);if(!o)continue;
      const pose=evaluateObject(d,take,time);
      o.position.set(pose.position.x,pose.position.y,pose.position.z);o.rotation.set(pose.rotation.x,pose.rotation.y,pose.rotation.z);o.scale.set(pose.scale.x,pose.scale.y,pose.scale.z);o.visible=pose.visible;
      for(const [joint,rotation] of Object.entries(pose.joints||{}))o.userData.joints?.[joint]?.rotation.set(rotation.x,rotation.y,rotation.z);
    }
  }

  renderTake(takeId,time){
    const take=this.project?.sceneTakes?.find(t=>t.id===takeId);if(!take||!this.renderer)return;
    this.applyTake(take,clamp(time,0,take.duration));
    const cameraObj=this.objects.get(take.cameraId||this.project.world.activeCameraId);
    const camera=cameraObj?.isCamera?cameraObj:this.editorCamera;
    camera.aspect=16/9;camera.updateProjectionMatrix();this.camera=camera;
    this.renderer.render(this.scene,camera);
  }

  renderTake(takeId,localTime) {
    const take=this.project?.sceneTakes?.find(item=>item.id===takeId);
    if(!take||!this.renderer||!this.scene)return;
    this.applyTake(take,clamp(localTime,0,take.duration));
    const cameraObject=this.objects.get(take.cameraId||this.project.world.activeCameraId);
    const camera=cameraObject?.isCamera?cameraObject:this.editorCamera;
    camera.aspect=16/9;
    camera.updateProjectionMatrix();
    for(const object of this.objects.values())object.userData?.helper?.update?.();
    this.renderer.render(this.scene,camera);
  }

  listTakes(){
    const box=this.ui?.querySelector("#wdShots");if(!box)return;box.innerHTML="";
    for(const take of this.project.sceneTakes){
      const btn=document.createElement("button");btn.textContent=take.name+" · "+take.duration.toFixed(1)+"s";btn.className=this.takeId===take.id?"primary":"";
      btn.onclick=()=>{this.takeId=take.id;this.time=0;this.ui.querySelector("#wdDuration").value=take.duration;this.listTakes();this.updateLane();this.previewTake();};
      box.append(btn);
    }
  }

  updateLane(){
    const take=this.take(),lane=this.ui.querySelector("#wdLane");if(!take)return;
    this.duration=take.duration;this.fps=take.fps;
    const scrub=this.ui.querySelector("#wdScrub");scrub.max=take.duration;scrub.step=1/take.fps;scrub.value=this.time;
    lane.querySelectorAll(".wd-key").forEach(n=>n.remove());
    for(const key of take.keyframes.filter(k=>k.property==="position.x")){
      const mark=document.createElement("i");mark.className="wd-key";mark.style.left=(key.time/take.duration*100)+"%";mark.title=key.time.toFixed(2)+"s";lane.append(mark);
    }
    this.ui.querySelector("#wdHead").style.left=(this.time/take.duration*100)+"%";
    const f=Math.round(this.time*take.fps);
    this.ui.querySelector("#wdTime").textContent=String(Math.floor(f/(take.fps*60))).padStart(2,"0")+":"+String(Math.floor(f/take.fps)%60).padStart(2,"0")+":"+String(f%take.fps).padStart(2,"0");
  }

  previewTake(){const take=this.take();if(take)this.renderTake(take.id,this.time);else this.draw();this.updateLane();}
  playTake(){
    const take=this.take();if(!take)return;const from=this.time,start=performance.now();cancelAnimationFrame(this.animation);
    const frame=now=>{this.time=Math.min(take.duration,from+(now-start)/1000);this.previewTake();if(this.time<take.duration)this.animation=requestAnimationFrame(frame);};
    this.animation=requestAnimationFrame(frame);
  }

  async importModel(file){
    const loader=new this.GLTFLoader(),buffer=await file.arrayBuffer();
    const gltf=await new Promise((resolve,reject)=>loader.parse(buffer,"",resolve,reject));
    const id=uid("gltf"),assetId=this.onAssetImport?await this.onAssetImport(file):uid("worldasset");
    this.assetCache.set(assetId,file);
    const data={id,assetId,name:file.name.replace(/\.[^.]+$/,""),type:"gltf",assetName:file.name,position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1},visible:true,hasSkeleton:!!gltf.scene.getObjectByProperty("isSkinnedMesh",true)};
    this.project.world.objects.push(data);this.project.world.assets||=[];this.project.world.assets.push({id:assetId,name:file.name,type:"gltf",mimeType:file.type});const object=gltf.scene;object.name=data.name;object.userData.editorId=id;
    object.traverse(c=>{c.userData.editorId=id;if(c.isMesh){c.castShadow=true;c.receiveShadow=true;}});
    this.scene.add(object);this.objects.set(id,object);this.animationClips.set(id,gltf.animations||[]);if(gltf.animations?.length)this.mixers.set(id,new this.THREE.AnimationMixer(object));this.select(id);this.listObjects();this.changed();
    this.say("GLB/GLTF imported into the editable world. Skeleton hierarchy preserved where the source contains a rig.");
  }

  exportWorld(){
    const exportScene=new this.THREE.Scene();
    exportScene.background=this.scene.background?.clone?.()||new this.THREE.Color("#202936");
    exportScene.add(new this.THREE.HemisphereLight(0xeaf1ff,0x3d4652,Number(this.project.world.ambientIntensity??.65)));
    for(const data of this.project.world.objects){
      const source=this.objects.get(data.id);if(!source)continue;
      const copy=source.clone(true);copy.userData={...source.userData,editorId:data.id};
      exportScene.add(copy);
    }
    const exporter=new this.GLTFExporter();
    exporter.parse(exportScene,result=>{
      const blob=result instanceof ArrayBuffer?new Blob([result],{type:"model/gltf-binary"}):new Blob([JSON.stringify(result)],{type:"model/gltf+json"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=(this.project.world.name||"world").replace(/[^a-z0-9_-]+/gi,"_")+".glb";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      this.say("Authored world exported to GLB (editor grid, floor and transform gizmo excluded).");
    },error=>this.say("GLB export failed: "+error.message),{binary:true,onlyVisible:true});
  }

  removeSelected(){
    if(!this.selectedId)return;const id=this.selectedId;this.gizmo.detach();
    const data=this.data(id);if(data?.type==="camera"&&this.project.world.activeCameraId===id)this.project.world.activeCameraId=this.project.world.objects.find(o=>o.type==="camera"&&o.id!==id)?.id||null;
    this.project.world.objects=this.project.world.objects.filter(o=>o.id!==id);
    const object=this.objects.get(id);if(object){this.scene.remove(object);this.disposeTree(object);}this.objects.delete(id);
    this.selectedId=null;this.listObjects();this.inspector();this.changed();this.draw();
  }

  duplicate(){
    const d=this.data();if(!d)return;const copy=clone(d);copy.id=uid(d.type);copy.name+=" copy";copy.position.x+=1;
    this.project.world.objects.push(copy);this.createObject(copy);this.select(copy.id);this.changed();
  }

  focusSelected(){
    const object=this.objects.get(this.selectedId);
    if(!object){this.say("Select an object to frame.");return;}
    const target=new this.THREE.Vector3();object.getWorldPosition(target);
    this.orbit.target.copy(target);
    const direction=this.editorCamera.position.clone().sub(this.orbit.target).normalize();
    this.editorCamera.position.copy(target.clone().add(direction.multiplyScalar(Math.max(3,object.getWorldScale(new this.THREE.Vector3()).length()*3))));
    this.orbit.update();this.draw();this.say("Viewport framed on "+object.name+".");
  }

  activeCamera(){
    const d=this.data();if(d?.type!=="camera"){this.say("Select a camera first.");return;}
    this.project.world.activeCameraId=d.id;
    const activeTake=this.take();if(activeTake)activeTake.cameraId=d.id;
    this.changed();this.say(d.name+" is the active camera for new shots"+(activeTake?" and the selected shot take":"")+".");
  }

  keyDown(e){
    if(!this.root?.matches(":hover")||["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;
    const k=e.key.toLowerCase();
    if(k==="w"){this.mode="translate";this.gizmo?.setMode("translate");this.modeButtons();}
    if(k==="e"){this.mode="rotate";this.gizmo?.setMode("rotate");this.modeButtons();}
    if(k==="r"){this.mode="scale";this.gizmo?.setMode("scale");this.modeButtons();}
    if(k==="delete"||k==="backspace"){e.preventDefault();this.removeSelected();}
  }

  modeButtons(){this.ui.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mode===this.mode));}
  changed(){this.project.updatedAt=new Date().toISOString();this.onChange(this.project);}
  say(message){if(this.status)this.status.textContent=message;}

  bind(){
    this.ui.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>this.add(b.dataset.add));
    this.ui.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{this.mode=b.dataset.mode;this.gizmo.setMode(this.mode);this.modeButtons();});
    this.ui.querySelector("#wdImport").onclick=()=>this.ui.querySelector("#wdFile").click();
    this.ui.querySelector("#wdFile").onchange=async e=>{const f=e.target.files[0];if(f)try{await this.importModel(f);}catch(err){this.say("Import failed: "+err.message);}e.target.value="";};
    this.ui.querySelector("#wdExport").onclick=()=>this.exportWorld();
    this.ui.querySelector("#wdDelete").onclick=()=>this.removeSelected();this.ui.querySelector("#wdDuplicate").onclick=()=>this.duplicate();
    this.ui.querySelector("#wdNewTake").onclick=()=>this.newTake();this.ui.querySelector("#wdKey").onclick=()=>this.addKey();
    this.ui.querySelector("#wdAddClip").onclick=()=>{const t=this.take();if(t)this.onShot(clone(t));else this.say("Create a shot take first.");};
    this.ui.querySelector("#wdBack").onclick=()=>{this.time=Math.max(0,this.time-1/this.fps);this.previewTake();};
    this.ui.querySelector("#wdForward").onclick=()=>{this.time=Math.min(this.duration,this.time+1/this.fps);this.previewTake();};
    this.ui.querySelector("#wdPlay").onclick=()=>this.playTake();
    this.ui.querySelector("#wdScrub").oninput=e=>{this.time=Number(e.target.value);this.previewTake();};
    this.ui.querySelector("#wdWorldName").value=this.project.world.name||"World";
    this.ui.querySelector("#wdWorldName").onchange=e=>{this.project.world.name=e.target.value;this.changed();};
    this.ui.querySelector("#wdBackground").value=this.project.world.background||"#202936";
    this.ui.querySelector("#wdBackground").oninput=e=>{this.project.world.background=e.target.value;this.scene.background.set(e.target.value);this.changed();this.draw();};
    this.ui.querySelector("#wdAmbient").value=this.project.world.ambientIntensity??.65;
    this.ui.querySelector("#wdAmbient").onchange=e=>{this.project.world.ambientIntensity=Number(e.target.value);const l=this.scene.children.find(x=>x.isHemisphereLight);if(l)l.intensity=Number(e.target.value);this.changed();this.draw();};
    this.ui.querySelector("#wdGround").textContent="Ground: "+(this.project.world.ground===false?"Off":"On");
    this.ui.querySelector("#wdGround").onclick=()=>{this.project.world.ground=!this.project.world.ground;this.floor.visible=this.project.world.ground;this.ui.querySelector("#wdGround").textContent="Ground: "+(this.project.world.ground?"On":"Off");this.changed();};
    this.ui.querySelector("#wdGrid").textContent="Grid: "+(this.project.world.grid===false?"Off":"On");
    this.ui.querySelector("#wdGrid").onclick=()=>{this.project.world.grid=!this.project.world.grid;this.grid.visible=this.project.world.grid;this.ui.querySelector("#wdGrid").textContent="Grid: "+(this.project.world.grid?"On":"Off");this.changed();};
    for(const [id,prop] of [["wdX","position"],["wdY","position"],["wdZ","position"],["wdRX","rotation"],["wdRY","rotation"],["wdRZ","rotation"],["wdSX","scale"],["wdSY","scale"],["wdSZ","scale"]]){
      const el=this.ui.querySelector("#"+id);el.onchange=()=>this.editTransform(prop);
    }
    this.ui.querySelector("#wdColor").oninput=e=>this.editMaterial("color",e.target.value);
    this.ui.querySelector("#wdRough").onchange=e=>this.editMaterial("roughness",e.target.value);
    this.ui.querySelector("#wdMetal").onchange=e=>this.editMaterial("metalness",e.target.value);
    this.ui.querySelector("#wdSpecial").onchange=e=>this.editSpecial(e.target.value);
    this.ui.querySelector("#wdApplyPose").onclick=()=>this.applyPose();
    this.ui.querySelector("#wdSetCamera").onclick=()=>this.activeCamera();
    this.ui.querySelector("#wdFocus").onclick=()=>this.focusSelected();
    this.ui.querySelector("#wdAddAnimation").onclick=()=>this.addAnimationToTake();
    this.listTakes();
  }

  resize(){
    if(!this.renderer||!this.root)return;const rect=this.root.querySelector("#wdView").getBoundingClientRect();
    const width=Math.max(320,Math.floor(rect.width)),height=Math.max(180,Math.round(width*9/16));
    this.renderer.setSize(width,height,false);this.editorCamera.aspect=width/height;this.editorCamera.updateProjectionMatrix();this.draw();
  }

  draw(){
    if(!this.renderer||!this.scene)return;
    for(const object of this.objects.values())object.userData?.helper?.update?.();const cam=this.editorCamera;
    this.renderer.render(this.scene,cam);
  }

  dispose(){
    cancelAnimationFrame(this.animation);window.removeEventListener("keydown",this.keyHandler);
    this.resizeObserver?.disconnect();this.gizmo?.dispose?.();this.orbit?.dispose?.();this.renderer?.dispose();
    this.objects.clear();this.mixers.clear();this.animationClips.clear();
  }
}
