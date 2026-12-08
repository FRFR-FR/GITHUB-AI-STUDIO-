import {
  ensureDirector, activeWorld, evaluateObjectTransform, validateDirector
} from "./scene-core.mjs";

const THREE_URL = "three";
const cleanColor = value => value || "#ffffff";
const vector = value => Array.isArray(value) ? value : [0, 0, 0];

export class SceneEngine {
  constructor({ onStatus = () => {}, onSelection = () => {}, onDirty = () => {} } = {}) {
    this.onStatus = onStatus;
    this.onSelection = onSelection;
    this.onDirty = onDirty;
    this.THREE = null;
    this.renderer = null;
    this.programRenderer = null;
    this.programCanvas = null;
    this.scene = null;
    this.editorCamera = null;
    this.orbit = null;
    this.transform = null;
    this.transformHelper = null;
    this.canvas = null;
    this.project = null;
    this.worldRoots = new Map();
    this.objectViews = new Map();
    this.modelFiles = new Map();
    this.helpers = new Map();
    this.selectedObjectId = null;
    this.selectedJointName = null;
    this.selectedShotId = null;
    this.activeCamera = null;
    this.activeWorldId = null;
    this.renderedTime = 0;
    this.viewMode = "free";
    this.transformMode = "translate";
    this.snap = true;
    this.initialized = false;
    this.pendingFrame = false;
    this.resizeObserver = null;
    this.raycaster = null;
    this.pointer = null;
    this._onPointerDown = null;
    this._onTransformChange = null;
    this._onObjectChange = null;
    this._onDraggingChanged = null;
    this._onKeyDown = null;
  }

  async init(canvas) {
    if (this.initialized) return true;
    this.canvas = canvas;
    try {
      const [THREE, orbitModule, transformModule, loaderModule, exporterModule] = await Promise.all([
        import(THREE_URL),
        import("three/addons/controls/OrbitControls.js"),
        import("three/addons/controls/TransformControls.js"),
        import("three/addons/loaders/GLTFLoader.js"),
        import("three/addons/exporters/GLTFExporter.js")
      ]);
      this.THREE = THREE;
      this.OrbitControls = orbitModule.OrbitControls;
      this.TransformControls = transformModule.TransformControls;
      this.GLTFLoader = loaderModule.GLTFLoader;
      this.GLTFExporter = exporterModule.GLTFExporter;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color("#101820");
      this.programCanvas = document.createElement("canvas");
      this.programCanvas.width = 1280;
      this.programCanvas.height = 720;
      this.programRenderer = new THREE.WebGLRenderer({ canvas: this.programCanvas, antialias: true, alpha: false, powerPreference: "high-performance" });
      this.programRenderer.setPixelRatio(1);
      this.programRenderer.setSize(1280, 720, false);
      this.programRenderer.shadowMap.enabled = true;
      this.programRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.programRenderer.outputColorSpace = THREE.SRGBColorSpace;
      this.programRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.editorCamera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 2000);
      this.editorCamera.position.set(8, 6, 10);
      this.editorCamera.lookAt(0, 1, 0);
      this.orbit = new this.OrbitControls(this.editorCamera, canvas);
      this.orbit.enableDamping = true;
      this.orbit.dampingFactor = 0.08;
      this.orbit.target.set(0, 1, 0);
      this.transform = new this.TransformControls(this.editorCamera, canvas);
      this.transformHelper = this.transform.getHelper();
      this.scene.add(this.transformHelper);
      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();
      this._onTransformChange = () => this.render();
      this._onObjectChange = () => this.commitGizmoTransform();
      this._onDraggingChanged = event => { this.orbit.enabled = !event.value; };
      this.transform.addEventListener("change", this._onTransformChange);
      this.transform.addEventListener("objectChange", this._onObjectChange);
      this.transform.addEventListener("dragging-changed", this._onDraggingChanged);
      this._onPointerDown = event => this.pickObject(event);
      canvas.addEventListener("pointerdown", this._onPointerDown);
      this._onKeyDown = event => this.handleShortcut(event);
      window.addEventListener("keydown", this._onKeyDown);
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas.parentElement || canvas);
      this.createEditorHelpers();
      this.resize();
      this.initialized = true;
      this.onStatus("3D stage ready · direct object, camera and light controls enabled");
      this.render();
      return true;
    } catch (error) {
      this.onStatus("3D stage could not initialise: " + error.message);
      return false;
    }
  }

  createEditorHelpers() {
    const T = this.THREE;
    const helperRoot = new T.Group();
    helperRoot.name = "Editor viewport helpers";
    helperRoot.userData.editorOnly = true;
    const grid = new T.GridHelper(200, 200, 0x536273, 0x273442);
    grid.position.y = 0.001;
    grid.userData.editorOnly = true;
    helperRoot.add(grid);
    const axes = new T.AxesHelper(2.2);
    axes.position.set(-3, 0.02, -3);
    axes.userData.editorOnly = true;
    helperRoot.add(axes);
    this.scene.add(helperRoot);
    this.helperRoot = helperRoot;
  }

  resize() {
    if (!this.renderer || !this.canvas) return;
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth || this.canvas.clientWidth || 1280);
    const height = Math.max(1, parent?.clientHeight || this.canvas.clientHeight || 720);
    this.renderer.setSize(width, height, false);
    if (this.editorCamera) {
      this.editorCamera.aspect = width / height;
      this.editorCamera.updateProjectionMatrix();
    }
    for (const view of this.objectViews.values()) {
      if (view.object.isPerspectiveCamera) {
        view.object.aspect = width / height;
        view.object.updateProjectionMatrix();
      }
    }
    this.render();
  }

  setProject(project, { rebuild = false } = {}) {
    this.project = project;
    ensureDirector(project);
    const errors = validateDirector(project);
    if (errors.length) {
      this.onStatus("Scene data warning: " + errors.join("; "));
      return false;
    }
    if (!this.initialized) return false;
    if (rebuild || this.worldRoots.size !== project.director.worlds.length ||
      project.director.worlds.some(world => !this.worldRoots.has(world.id))) {
      this.rebuild(project);
    } else {
      this.syncWorldData(project);
    }
    return true;
  }

  rebuild(project = this.project) {
    if (!this.initialized || !project) return;
    this.detachTransform();
    for (const root of this.worldRoots.values()) this.scene.remove(root);
    this.worldRoots.clear();
    this.objectViews.clear();
    this.helpers.clear();
    for (const world of project.director.worlds) {
      const root = new this.THREE.Group();
      root.name = world.name;
      root.userData.worldId = world.id;
      root.userData.editorWorldRoot = true;
      this.worldRoots.set(world.id, root);
      this.scene.add(root);
      this.buildEnvironment(world, root);
      for (const object of world.objects) this.buildObject(world, object, root);
      this.syncParents(world);
    }
    this.activeWorldId = null;
    this.selectObject(project.director.selectedObjectId || null);
    this.renderAt(project, this.renderedTime);
  }

  buildEnvironment(world, root) {
    const T = this.THREE;
    const environment = world.environment || {};
    const ground = new T.Group();
    ground.name = "Environment";
    ground.userData.editorEnvironment = true;
    if (environment.ground !== false) {
      const size = Math.max(10, Number(environment.groundSize || 200));
      const geometry = new T.PlaneGeometry(size, size);
      const material = new T.MeshStandardMaterial({ color: "#303944", roughness: 0.94, metalness: 0 });
      const floor = new T.Mesh(geometry, material);
      floor.name = "Ground";
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.035;
      floor.receiveShadow = true;
      floor.userData.editorEnvironment = true;
      ground.add(floor);
    }
    const ambient = new T.HemisphereLight(0xdbe8f8, 0x39404a, Number(environment.ambient ?? 0.55));
    ambient.name = "World ambience";
    ambient.userData.editorEnvironment = true;
    ground.add(ambient);
    root.add(ground);
  }

  materialFrom(object) {
    const T = this.THREE;
    const source = object.material || {};
    const material = new T.MeshStandardMaterial({
      color: cleanColor(source.color || "#d4dce6"),
      roughness: Math.min(1, Math.max(0, Number(source.roughness ?? 0.62))),
      metalness: Math.min(1, Math.max(0, Number(source.metalness ?? 0.04))),
      emissive: cleanColor(source.emissive || "#000000"),
      emissiveIntensity: Math.max(0, Number(source.emissiveIntensity || 0)),
      transparent: !!source.transparent || Number(source.opacity ?? 1) < 1,
      opacity: Math.min(1, Math.max(0, Number(source.opacity ?? 1))),
      side: T.DoubleSide
    });
    return material;
  }

  createGeometry(name) {
    const T = this.THREE;
    const args = {
      box: () => new T.BoxGeometry(1, 1, 1),
      sphere: () => new T.SphereGeometry(0.5, 32, 24),
      cylinder: () => new T.CylinderGeometry(0.5, 0.5, 1, 32),
      cone: () => new T.ConeGeometry(0.5, 1, 32),
      torus: () => new T.TorusGeometry(0.5, 0.16, 16, 48),
      torusKnot: () => new T.TorusKnotGeometry(0.45, 0.14, 100, 16),
      plane: () => new T.PlaneGeometry(2, 2),
      capsule: () => new T.CapsuleGeometry(0.22, 0.65, 6, 12)
    };
    return (args[name] || args.box)();
  }

  markSelectable(node, objectId, jointName = null) {
    node.userData.sceneObjectId = objectId;
    if (jointName) node.userData.jointName = jointName;
  }

  buildActor(object) {
    const T = this.THREE;
    const root = new T.Group();
    root.name = object.name;
    root.userData.sceneObjectId = object.id;
    const skin = new T.MeshStandardMaterial({ color: object.material?.color || "#c78254", roughness: 0.72 });
    const clothing = new T.MeshStandardMaterial({ color: "#253c52", roughness: 0.82 });
    const accent = new T.MeshStandardMaterial({ color: "#d9e0e8", roughness: 0.54 });
    const rig = {};
    const joint = (parent, name, position, material, size) => {
      const group = new T.Group();
      group.name = name;
      group.position.set(...position);
      this.markSelectable(group, object.id, name);
      parent.add(group);
      rig[name] = group;
      if (size) {
        const pivot = new T.Mesh(new T.SphereGeometry(size, 16, 12), material);
        pivot.castShadow = true;
        pivot.name = name + " joint";
        group.add(pivot);
        this.markSelectable(pivot, object.id, name);
      }
      return group;
    };
    const part = (parent, name, position, scale, material, geometry = "sphere") => {
      const mesh = new T.Mesh(this.createGeometry(geometry), material);
      mesh.name = name;
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.markSelectable(mesh, object.id, name);
      parent.add(mesh);
      return mesh;
    };
    const pelvis = joint(root, "pelvis", [0, 0.95, 0], clothing, 0.16);
    part(pelvis, "hips", [0, 0, 0], [0.42, 0.28, 0.24], clothing);
    const chest = joint(pelvis, "chest", [0, 0.24, 0], clothing, 0.13);
    part(chest, "torso", [0, 0.13, 0], [0.56, 0.66, 0.30], clothing);
    const neck = joint(chest, "neck", [0, 0.48, 0], skin, 0.075);
    part(neck, "neck", [0, 0.05, 0], [0.12, 0.18, 0.12], skin, "cylinder");
    const head = joint(neck, "head", [0, 0.18, 0], skin, 0.11);
    part(head, "head", [0, 0.08, 0], [0.23, 0.29, 0.22], skin);
    part(head, "left eye", [-0.065, 0.10, 0.095], [0.035, 0.035, 0.018], accent);
    part(head, "right eye", [0.065, 0.10, 0.095], [0.035, 0.035, 0.018], accent);
    const limbs = [
      ["leftShoulder", "leftElbow", "leftWrist", -1],
      ["rightShoulder", "rightElbow", "rightWrist", 1]
    ];
    for (const [shoulderName, elbowName, wristName, side] of limbs) {
      const shoulder = joint(chest, shoulderName, [side * 0.31, 0.34, 0], clothing, 0.09);
      part(shoulder, "upper arm", [0, -0.23, 0], [0.14, 0.29, 0.14], clothing, "capsule");
      const elbow = joint(shoulder, elbowName, [0, -0.44, 0], skin, 0.065);
      part(elbow, "forearm", [0, -0.20, 0], [0.11, 0.26, 0.11], skin, "capsule");
      const wrist = joint(elbow, wristName, [0, -0.39, 0], skin, 0.045);
      part(wrist, "hand", [0, -0.07, 0], [0.09, 0.13, 0.065], skin);
    }
    const legs = [
      ["leftHip", "leftKnee", "leftAnkle", -1],
      ["rightHip", "rightKnee", "rightAnkle", 1]
    ];
    for (const [hipName, kneeName, ankleName, side] of legs) {
      const hip = joint(pelvis, hipName, [side * 0.13, -0.08, 0], clothing, 0.08);
      part(hip, "thigh", [0, -0.25, 0], [0.18, 0.36, 0.18], clothing, "capsule");
      const knee = joint(hip, kneeName, [0, -0.49, 0], clothing, 0.065);
      part(knee, "shin", [0, -0.22, 0], [0.13, 0.30, 0.13], clothing, "capsule");
      const ankle = joint(knee, ankleName, [0, -0.43, 0], clothing, 0.045);
      part(ankle, "foot", [0, -0.04, 0.10], [0.14, 0.08, 0.27], clothing);
    }
    root.userData.rigJoints = rig;
    return root;
  }

  buildObject(world, data, parentRoot) {
    if (this.objectViews.has(data.id)) return this.objectViews.get(data.id);
    const T = this.THREE;
    let object3d;
    let helper = null;
    if (data.type === "actor") {
      object3d = this.buildActor(data);
    } else if (data.type === "camera") {
      object3d = new T.PerspectiveCamera(
        Number(data.properties?.fov || 42),
        this.editorCamera.aspect,
        Number(data.properties?.near || 0.1),
        Number(data.properties?.far || 1000)
      );
      object3d.name = data.name;
      object3d.userData.sceneObjectId = data.id;
      const cameraHelper = new T.CameraHelper(object3d);
      cameraHelper.userData.editorOnly = true;
      helper = cameraHelper;
    } else if (data.type === "light") {
      const color = data.properties?.color || "#ffffff";
      const intensity = Number(data.properties?.intensity || 3);
      const lightType = data.lightType || "point";
      if (lightType === "directional") object3d = new T.DirectionalLight(color, intensity);
      else if (lightType === "spot") {
        object3d = new T.SpotLight(color, intensity, Number(data.properties?.distance || 30), Number(data.properties?.angle || 0.65), Number(data.properties?.penumbra || 0.35));
      } else object3d = new T.PointLight(color, intensity, Number(data.properties?.distance || 18));
      object3d.name = data.name;
      object3d.castShadow = data.properties?.castShadow !== false;
      object3d.userData.sceneObjectId = data.id;
      const lightHelper = lightType === "directional" ? new T.DirectionalLightHelper(object3d, 1) :
        lightType === "spot" ? new T.SpotLightHelper(object3d) : new T.PointLightHelper(object3d, 0.25);
      lightHelper.userData.editorOnly = true;
      helper = lightHelper;
    } else if (data.type === "group") {
      object3d = new T.Group();
      object3d.name = data.name;
      object3d.userData.sceneObjectId = data.id;
    } else if (data.type === "model") {
      object3d = this.modelFiles.get(data.id) || new T.Group();
      object3d.name = data.name;
      object3d.userData.sceneObjectId = data.id;
    } else {
      const geometry = this.createGeometry(data.geometry || "box");
      const mesh = new T.Mesh(geometry, this.materialFrom(data));
      mesh.castShadow = data.castShadow !== false;
      mesh.receiveShadow = data.receiveShadow !== false;
      mesh.name = data.name;
      mesh.userData.sceneObjectId = data.id;
      object3d = mesh;
    }
    object3d.position.fromArray(vector(data.position));
    object3d.rotation.set(...vector(data.rotation));
    object3d.scale.fromArray(vector(data.scale).length === 3 ? data.scale : [1, 1, 1]);
    object3d.visible = data.visible !== false;
    const view = { object: object3d, helper, worldId: world.id, dataId: data.id };
    this.objectViews.set(data.id, view);
    const parent = parentRoot;
    parent.add(object3d);
    if (helper) {
      this.scene.add(helper);
      this.helpers.set(data.id, helper);
    }
    if (data.type === "actor" && data.rig) this.applyRig(view, data.rig);
    return view;
  }

  syncParents(world) {
    const root = this.worldRoots.get(world.id);
    if (!root) return;
    for (const data of world.objects) {
      if (!data.parentId) continue;
      const child = this.objectViews.get(data.id)?.object;
      const parent = this.objectViews.get(data.parentId)?.object;
      if (child && parent && child.parent !== parent) parent.attach(child);
    }
  }

  updateMaterial(view, data) {
    if (!view?.object) return;
    view.object.traverse(child => {
      if (!child.isMesh) return;
      if (data.type === "actor") return;
      const old = child.material;
      child.material = this.materialFrom(data);
      if (old && old.dispose) old.dispose();
      child.castShadow = data.castShadow !== false;
      child.receiveShadow = data.receiveShadow !== false;
    });
  }

  syncWorldData(project) {
    for (const world of project.director.worlds) {
      const existing = new Set(world.objects.map(object => object.id));
      for (const [objectId, view] of this.objectViews) {
        if (view.worldId === world.id && !existing.has(objectId)) {
          if (view.helper) this.scene.remove(view.helper);
          if (view.object.parent) view.object.parent.remove(view.object);
          this.objectViews.delete(objectId);
          this.helpers.delete(objectId);
        }
      }
      for (const data of world.objects) {
        let view = this.objectViews.get(data.id);
        if (!view) view = this.buildObject(world, data, this.worldRoots.get(world.id));
        view.object.name = data.name;
        view.object.position.fromArray(vector(data.position));
        view.object.rotation.set(...vector(data.rotation));
        view.object.scale.fromArray(vector(data.scale));
        view.object.visible = data.visible !== false;
        if (data.type === "camera") {
          view.object.fov = Number(data.properties?.fov || 42);
          view.object.near = Number(data.properties?.near || 0.1);
          view.object.far = Number(data.properties?.far || 1000);
          view.object.updateProjectionMatrix();
          view.helper?.update();
        } else if (data.type === "light") {
          view.object.intensity = Number(data.properties?.intensity || 3);
          view.object.color.set(data.properties?.color || "#ffffff");
          if (view.object.distance !== undefined) view.object.distance = Number(data.properties?.distance || 18);
          view.helper?.update();
        } else this.updateMaterial(view, data);
        if (data.type === "actor" && data.rig) this.applyRig(view, data.rig);
      }
      this.syncParents(world);
    }
  }

  applyRig(view, rigData) {
    const joints = view.object.userData.rigJoints || {};
    for (const [name, rotation] of Object.entries(rigData || {})) {
      const joint = joints[name];
      if (joint && Array.isArray(rotation)) joint.rotation.set(...rotation);
    }
  }

  findShotAt(project, time) {
    const shotClips = project.clips.filter(clip => clip.kind === "scene" && clip.sceneShotId &&
      time >= clip.start && time < clip.start + clip.duration);
    shotClips.sort((a, b) => {
      const trackOrder = id => project.tracks.findIndex(track => track.id === id);
      return trackOrder(b.trackId) - trackOrder(a.trackId);
    });
    if (shotClips.length) return project.director.shots.find(shot => shot.id === shotClips[0].sceneShotId) || null;
    const shots = project.director.shots.filter(shot => time >= shot.start && time < shot.start + shot.duration);
    shots.sort((a, b) => a.start - b.start);
    return shots[shots.length - 1] || null;
  }

  renderAt(project, time = 0) {
    if (!this.initialized || !project) return;
    ensureDirector(project);
    if (!this.project || this.project !== project || this.worldRoots.size !== project.director.worlds.length ||
      (this.objectViews.size === 0 && project.director.worlds.some(world => world.objects.length))) {
      this.setProject(project, { rebuild: true });
    }
    const shot = this.findShotAt(project, time);
    const worldId = shot?.worldId || project.director.activeWorldId || project.director.worlds[0]?.id;
    const world = project.director.worlds.find(item => item.id === worldId) || project.director.worlds[0];
    if (!world) return;
    const localTime = shot ? Math.max(0, time - shot.start) : Math.max(0, time);
    for (const root of this.worldRoots.values()) root.visible = root.userData.worldId === world.id;
    this.activeWorldId = world.id;
    this.scene.background = new this.THREE.Color(world.background || "#101820");
    const fog = world.environment?.fog;
    this.scene.fog = fog ? new this.THREE.Fog(world.environment.fogColor || world.background || "#101820",
      Number(world.environment.fogNear || 20), Number(world.environment.fogFar || 180)) : null;
    for (const data of world.objects) {
      const view = this.objectViews.get(data.id);
      if (!view) continue;
      const animated = evaluateObjectTransform(data, localTime);
      view.object.position.fromArray(animated.position);
      view.object.rotation.set(...animated.rotation);
      view.object.scale.fromArray(animated.scale);
      if (animated.rig && data.type === "actor") this.applyRig(view, animated.rig);
    }
    const selectedCameraId = shot?.cameraId || world.activeCameraId;
    const cameraView = selectedCameraId ? this.objectViews.get(selectedCameraId) : null;
    if (cameraView?.object?.isCamera) {
      this.activeCamera = cameraView.object;
      this.activeCamera.aspect = this.editorCamera.aspect;
      this.activeCamera.updateProjectionMatrix();
    } else this.activeCamera = this.editorCamera;
    this.renderedTime = time;
    this.render();
  }

  render() {
    if (!this.renderer || !this.scene) return;
    if (this.orbit && this.viewMode === "free") this.orbit.update();
    this.renderer.render(this.scene, this.viewMode === "free" ? this.editorCamera : (this.activeCamera || this.editorCamera));
    if (this.programRenderer) this.programRenderer.render(this.scene, this.activeCamera || this.editorCamera);
  }

  selectObject(objectId, jointName = null) {
    this.selectedObjectId = objectId;
    this.selectedJointName = jointName;
    const view = objectId ? this.objectViews.get(objectId) : null;
    const target = jointName ? this.findJoint(objectId, jointName) : view?.object;
    if (target && this.transform) {
      this.transform.attach(target);
      this.transform.setMode(this.transformMode);
      this.transform.setSpace(this.project?.director?.transformSpace || "world");
      this.orbit.enabled = !this.transform.dragging;
    } else this.detachTransform();
    this.onSelection(objectId, jointName);
    this.render();
  }

  findJoint(objectId, jointName) {
    const view = this.objectViews.get(objectId);
    if (!view) return null;
    const root = view.object.userData.rigJoints || {};
    return root[jointName] || null;
  }

  detachTransform() {
    if (this.transform) this.transform.detach();
    this.selectedJointName = null;
  }

  commitGizmoTransform() {
    if (!this.project || !this.selectedObjectId || !this.initialized) return;
    const world = this.project.director.worlds.find(item => item.id === this.activeWorldId) || this.project.director.worlds.find(item => item.id === this.project.director.activeWorldId);
    const data = world?.objects.find(item => item.id === this.selectedObjectId);
    const view = this.objectViews.get(this.selectedObjectId);
    if (!data || !view) return;
    if (this.selectedJointName) {
      const joint = this.findJoint(this.selectedObjectId, this.selectedJointName);
      if (joint) {
        data.rig ||= {};
        data.rig[this.selectedJointName] = [joint.rotation.x, joint.rotation.y, joint.rotation.z];
      }
    } else {
      data.position = view.object.position.toArray();
      data.rotation = [view.object.rotation.x, view.object.rotation.y, view.object.rotation.z];
      data.scale = view.object.scale.toArray();
    }
    world.updatedAt = new Date().toISOString();
    this.onDirty();
  }

  pickObject(event) {
    if (!this.renderer || !this.project || this.transform?.dragging || event.button !== 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    const camera = this.viewMode === "free" ? this.editorCamera : (this.activeCamera || this.editorCamera);
    this.raycaster.setFromCamera(this.pointer, camera);
    const world = this.project.director.worlds.find(item => item.id === this.activeWorldId);
    if (!world) return;
    const root = this.worldRoots.get(world.id);
    const candidates = [];
    root?.traverse(node => {
      if (node.userData.sceneObjectId && !node.userData.editorOnly) candidates.push(node);
    });
    const hits = this.raycaster.intersectObjects(candidates, false);
    if (!hits.length) return;
    const node = hits[0].object;
    this.selectObject(node.userData.sceneObjectId, node.userData.jointName || null);
  }

  handleShortcut(event) {
    const element = event.target;
    if (element && ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.toLowerCase() === "w") this.setTransformMode("translate");
    if (event.key.toLowerCase() === "e") this.setTransformMode("rotate");
    if (event.key.toLowerCase() === "r") this.setTransformMode("scale");
    if (event.key.toLowerCase() === "f") this.focusSelection();
  }

  setTransformMode(mode) {
    if (!["translate", "rotate", "scale"].includes(mode)) return;
    this.transformMode = mode;
    this.transform?.setMode(mode);
    this.render();
  }

  setTransformSpace(space) {
    if (!["world", "local"].includes(space)) return;
    if (this.project?.director) this.project.director.transformSpace = space;
    this.transform?.setSpace(space);
  }

  setSnap(enabled, translation = 0.25, rotationDegrees = 15) {
    this.snap = !!enabled;
    if (!this.transform) return;
    this.transform.setTranslationSnap(this.snap ? translation : null);
    this.transform.setRotationSnap(this.snap ? rotationDegrees * Math.PI / 180 : null);
    this.transform.setScaleSnap(this.snap ? 0.1 : null);
  }

  focusSelection() {
    const view = this.objectViews.get(this.selectedObjectId);
    if (!view || !this.editorCamera) return;
    const box = new this.THREE.Box3().setFromObject(view.object);
    const center = box.isEmpty() ? view.object.position.clone() : box.getCenter(new this.THREE.Vector3());
    const size = box.isEmpty() ? new this.THREE.Vector3(1, 1, 1) : box.getSize(new this.THREE.Vector3());
    const distance = Math.max(size.x, size.y, size.z, 1) * 2.2;
    const direction = this.editorCamera.position.clone().sub(this.orbit.target).normalize();
    this.orbit.target.copy(center);
    this.editorCamera.position.copy(center.clone().add(direction.multiplyScalar(distance)));
    this.editorCamera.updateProjectionMatrix();
    this.orbit.update();
    this.render();
  }

  setView(view) {
    if (!["free", "camera"].includes(view)) return;
    this.viewMode = view;
    this.orbit.enabled = view === "free" && !this.transform?.dragging;
    this.render();
  }

  setWorldEnvironment(project, patch) {
    const world = project.director.worlds.find(item => item.id === project.director.activeWorldId);
    if (!world) return;
    world.environment = { ...world.environment, ...patch };
    if (patch.background) world.background = patch.background;
    this.syncWorldData(project);
    this.renderAt(project, this.renderedTime);
    this.onDirty();
  }

  async importModel(project, file, assetId) {
    if (!this.initialized) throw new Error("3D engine is not ready");
    const data = await file.arrayBuffer();
    const loader = new this.GLTFLoader();
    const gltf = await new Promise((resolve, reject) => loader.parse(data, "", resolve, reject));
    const world = project.director.worlds.find(item => item.id === project.director.activeWorldId);
    if (!world) throw new Error("No active world");
    const objectData = {
      id: assetId,
      type: "model",
      name: file.name.replace(/\.(glb|gltf)$/i, ""),
      geometry: null, parentId: null,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
      visible: true, castShadow: true, receiveShadow: true,
      material: { color: "#ffffff", roughness: 0.7, metalness: 0 },
      properties: { assetId, fileName: file.name },
      keyframes: [], metadata: { source: "imported", format: file.name.toLowerCase().endsWith(".glb") ? "glb" : "gltf" }
    };
    world.objects.push(objectData);
    project.assets ||= [];
    project.assets.push({ id: assetId, name: file.name, type: "model", duration: 0 });
    project.director.modelAssets.push({ id: assetId, fileName: file.name, worldId: world.id });
    const view = this.buildObject(world, objectData, this.worldRoots.get(world.id));
    view.object.add(gltf.scene);
    gltf.scene.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        node.userData.sceneObjectId = assetId;
      }
    });
    this.modelFiles.set(assetId, view.object);
    this.selectObject(assetId);
    this.onDirty();
    return { object: objectData, file };
  }

  getProgramCanvas() { return this.programCanvas; }

  async exportWorld(project, worldId) {
    const world = project.director.worlds.find(item => item.id === worldId);
    const root = this.worldRoots.get(worldId);
    if (!world || !root) throw new Error("World not found");
    const exporter = new this.GLTFExporter();
    const result = await exporter.parseAsync(root, { binary: true, onlyVisible: true, trs: true });
    return new Blob([result], { type: "model/gltf-binary" });
  }

  async restoreModel(project, assetId, file) {
    if (!this.initialized) throw new Error("3D engine is not ready");
    const world = project.director.worlds.find(item => item.objects.some(object => object.id === assetId));
    const objectData = world?.objects.find(object => object.id === assetId);
    if (!world || !objectData) throw new Error("Model entry is not present in the project");
    const data = await file.arrayBuffer();
    const loader = new this.GLTFLoader();
    const gltf = await new Promise((resolve, reject) => loader.parse(data, "", resolve, reject));
    const view = this.objectViews.get(assetId) || this.buildObject(world, objectData, this.worldRoots.get(world.id));
    view.object.clear();
    view.object.add(gltf.scene);
    gltf.scene.traverse(node => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        node.userData.sceneObjectId = assetId;
      }
    });
    this.modelFiles.set(assetId, view.object);
    this.render();
    return objectData;
  }

  exportJSON(project) {
    const json = JSON.stringify(project.director, null, 2);
    return new Blob([json], { type: "application/json" });
  }

  dispose() {
    if (!this.initialized) return;
    this.detachTransform();
    this.resizeObserver?.disconnect();
    this.canvas?.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("keydown", this._onKeyDown);
    this.transform?.removeEventListener("change", this._onTransformChange);
    this.transform?.removeEventListener("objectChange", this._onObjectChange);
    this.transform?.removeEventListener("dragging-changed", this._onDraggingChanged);
    this.orbit?.dispose();
    this.transform?.dispose();
    this.renderer?.dispose();
    this.programRenderer?.dispose();
    this.worldRoots.clear();
    this.objectViews.clear();
    this.initialized = false;
  }
}
