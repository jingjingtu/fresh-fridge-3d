import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gsap } from 'gsap';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const wrap = $('canvas-wrap');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const maxAngle = THREE.MathUtils.degToRad(108);
const state = { main: 0, freezer: 0, flight: 0, hover: 0 };
let scene, camera, renderer, controls, root, mainDoor, freezerDoor, drawer;
let loaded = false, timeline, playing = false, inView = true, manualInput = false;
let foods = [], meshCount = 0, lastFrame = 0, frames = 0, fps = 0;
const baseCamera = new THREE.Vector3(-3.65, 2.75, 5.9);
const baseTarget = new THREE.Vector3(.08, 1.12, .13);
const foodTargets = {
  Food_Tomatoes: [-1.08, 1.43, 1.65],
  Food_Spinach: [-.62, 1.05, 2.05],
  Food_Eggs: [-1.02, .70, 1.45],
  Food_Milk: [.10, 1.93, 1.50],
  Food_Yogurt: [.26, .84, 2.12],
  Food_Carrots: [-.10, .35, 1.65],
  Food_Lemons: [-.68, 2.02, 1.26],
};
const phaseLabels = ['新鲜收好，等待打开', '打开冰箱', '新鲜出场', '让新鲜停留片刻', '食材归位', '轻轻关好'];
const buttons = [...document.querySelectorAll('button')];
for (const b of buttons) b.disabled = true;

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f3ef');
  scene.fog = new THREE.Fog('#f4f3ef', 12, 25);
  camera = new THREE.PerspectiveCamera(34, 1, .05, 60);
  camera.position.copy(baseCamera);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, .035);
  scene.environment = env.texture;
  scene.environmentIntensity = .70;
  room.dispose(); pmrem.dispose();

  controls = new OrbitControls(camera, canvas);
  controls.target.copy(baseTarget);
  controls.enableDamping = true;
  controls.dampingFactor = .075;
  controls.minDistance = 2.4;
  controls.maxDistance = 10;
  controls.maxPolarAngle = Math.PI * .50;
  controls.minPolarAngle = Math.PI * .15;
  controls.enablePan = false;
  controls.autoRotateSpeed = .65;
  controls.addEventListener('start', () => {
    manualInput = true;
    controls.autoRotate = false;
    $('rotate').setAttribute('aria-pressed', 'false');
    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    document.querySelectorAll('[data-view]').forEach(b => b.classList.remove('active'));
  });

  const hemi = new THREE.HemisphereLight('#f3f7ff', '#b8b69e', .9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff2dc', 2.2);
  key.position.set(-3.5, 5.5, 4.5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 4.0, bottom: -2, near: .1, far: 15 });
  key.shadow.bias = -.00025; key.shadow.normalBias = .012;
  key.shadow.radius = 4;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#c9e3f5', .9); fill.position.set(4, 3, 2); scene.add(fill);
  const rim = new THREE.DirectionalLight('#ffefd4', 1.5); rim.position.set(1, 4, -3); scene.add(rim);
  const internal = new THREE.PointLight('#ffe4a8', .7, 1.8, 2); internal.position.set(0, 1.50, .03); scene.add(internal);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: .85, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = .02; floor.receiveShadow = true; scene.add(floor);
  // Analytic ambient contact shadow, not an image of the model.
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 256; shadowCanvas.height = 256;
  const ctx = shadowCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 5, 128, 128, 125);
  grad.addColorStop(0, 'rgba(49,55,40,.27)'); grad.addColorStop(.4, 'rgba(49,55,40,.13)'); grad.addColorStop(1, 'rgba(49,55,40,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = .023; scene.add(contact);

  new ResizeObserver(resize).observe(wrap);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }, { threshold: 0 }).observe(canvas);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (timeline) timeline.pause();
    $('scene-status').textContent = '图形上下文已暂停，请刷新页面';
  });
  loadModel();
  renderer.setAnimationLoop(render);
}

function resize() {
  const { width, height } = wrap.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setSize(width, height, false); camera.aspect = width / height;
  camera.fov = width < 480 ? 36 : width < 650 ? 39 : 34;
  camera.updateProjectionMatrix();
}

async function loadModel() {
  try {
    const modelFile = typeof __VIEWER_MODEL_FILE__ !== 'undefined' ? __VIEWER_MODEL_FILE__ : 'fresh-fridge.glb';
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/${modelFile}`, e => {
      if (e.total) $('load-progress').style.width = `${Math.min(100,Math.round(e.loaded / e.total * 100))}%`;
    });
    root = gltf.scene; scene.add(root);
    mainDoor = root.getObjectByName('Door_Main_Pivot');
    freezerDoor = root.getObjectByName('Door_Freezer_Pivot');
    drawer = root.getObjectByName('Drawer_Crisper_Pivot');
    if (drawer) drawer.userData.restZ = drawer.position.z;
    if (!mainDoor || !freezerDoor) throw new Error('缺少固定铰链节点');
    root.traverse(o => {
      if (o.isMesh) {
        meshCount++; o.castShadow = !o.material.transparent; o.receiveShadow = true;
        if (o.material.transparent) { o.material.depthWrite = false; o.renderOrder = 2; }
      }
      if (foodTargets[o.name]) {
        foods.push({ node: o, rest: o.position.clone(), quaternion: o.quaternion.clone(), target: new THREE.Vector3(...foodTargets[o.name]) });
      }
    });
    batchRigidBranches();
    if (foods.length !== 7) throw new Error(`食材节点不完整：${foods.length}/7`);
    loaded = true;
    for (const b of buttons) b.disabled = false;
    $('load-progress').style.width = '100%';
    $('loading').classList.add('loaded'); document.body.classList.add('scene-ready');
    updateUI();
  } catch (err) {
    $('loading-text').textContent = `模型加载失败：${err.message}`;
    $('scene-status').textContent = '请检查本地模型文件后刷新';
    console.error(err);
  }
}

// Batch only within rigid branches. The hinge and ingredient transforms remain fully independent.
function batchRigidBranches() {
  const modelRoot = root.getObjectByName('FreshFridge_Root');
  modelRoot.updateWorldMatrix(true, true);
  for (const branch of [...modelRoot.children]) {
    if (!branch.isObject3D || branch.isMesh) continue;
    const buckets = new Map();
    const inverse = branch.matrixWorld.clone().invert();
    branch.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      const key = o.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { material: o.material, geometries: [], originals: [] });
      const bucket = buckets.get(key);
      const geometry = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
      for (const key of Object.keys(geometry.attributes)) if (!['position', 'normal', 'color'].includes(key)) geometry.deleteAttribute(key);
      bucket.geometries.push(geometry); bucket.originals.push(o);
    });
    for (const {material, geometries, originals} of buckets.values()) {
      // alpha glass is sufficient at this model scale; avoid a full second scene render for refraction.
      if (material.transmission) material.transmission = 0;
      const merged = mergeGeometries(geometries, false);
      if (!merged) throw new Error(`几何合批失败：${material.name}`);
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `Batched_${branch.name}_${material.name}`;
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true;
      if (material.transparent) { material.depthWrite = false; mesh.renderOrder = 2; }
      for (const original of originals) original.removeFromParent();
      branch.add(mesh);
      for (const geometry of geometries) geometry.dispose();
    }
  }
}

function stopTimeline() {
  if (timeline) { timeline.kill(); timeline = null; }
  playing = false; state.hover = 0;
  $('play-label').textContent = '完整动画播放';
}
function startTimeline(label) {
  stopTimeline();
  if (innerWidth < 768 && wrap.getBoundingClientRect().top < -100) {
    document.querySelector('.viewer').scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});
  }
  $('timeline-label').textContent = label;
  const tl = gsap.timeline({
    onUpdate() { updateUI(); $('timeline-fill').style.width = `${tl.progress() * 100}%`; },
    onComplete() { playing = false; $('play-label').textContent = '完整动画播放'; updateUI(); },
  });
  timeline = tl; return tl;
}
const time = (s) => reduceMotion ? Math.min(.35, s) : s;
function returnFirst(tl) {
  if (state.flight > .0001) tl.to(state, { flight: 0, duration: time(2.8 * state.flight), ease: 'power1.inOut' });
  return tl;
}
function openDoors(which = 'both') {
  const tl = startTimeline('轻轻打开，看看里面');
  const target = which === 'both' ? { main: maxAngle, freezer: maxAngle } : { [which]: maxAngle };
  tl.to(state, { ...target, duration: time(1.55), ease: 'power2.inOut' });
}
function closeDoors(which = 'both') {
  const tl = startTimeline('归位之后，轻轻关好'); returnFirst(tl);
  const target = which === 'both' ? { main: 0, freezer: 0 } : { [which]: 0 };
  tl.to(state, { ...target, duration: time(1.55), ease: 'power2.inOut' });
}
function flyOut() {
  const tl = startTimeline('打开冰箱，让新鲜出场');
  tl.to(state, { main: maxAngle, freezer: maxAngle, duration: time(1.5), ease: 'power2.inOut' })
    .to(state, { flight: 1, duration: time(3.6 * (1 - state.flight)), ease: 'none' });
}
function flyBack() {
  const tl = startTimeline('让每一份新鲜，回到自己的位置');
  returnFirst(tl);
}
function playAll() {
  const tl = startTimeline('打开冰箱'); playing = true;
  $('play-label').textContent = '停止播放';
  returnFirst(tl);
  tl.to(state, { main: 0, freezer: 0, duration: time(.7), ease: 'power2.inOut' })
    .to(state, { main: maxAngle, freezer: maxAngle, duration: time(1.8), ease: 'power2.inOut', onStart: () => $('timeline-label').textContent = phaseLabels[1] })
    .to(state, { flight: 1, duration: time(3.6), ease: 'none', onStart: () => $('timeline-label').textContent = phaseLabels[2] })
    .to(state, { hover: 1, duration: time(4.0), onStart: () => $('timeline-label').textContent = phaseLabels[3] })
    .to(state, { flight: 0, duration: time(3.6), ease: 'none', onStart: () => $('timeline-label').textContent = phaseLabels[4] })
    .to(state, { main: 0, freezer: 0, duration: time(1.8), ease: 'power2.inOut', onStart: () => $('timeline-label').textContent = phaseLabels[5] });
}
function reset() {
  const tl = startTimeline('回到最初的新鲜');
  returnFirst(tl);
  tl.to(state, { main: 0, freezer: 0, duration: time(1.3), ease: 'power2.inOut' });
  setView('classic'); controls.autoRotate = false;
  $('rotate').setAttribute('aria-pressed', 'false');
}

const smooth = t => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const tempQuat = new THREE.Quaternion();
const axisY = new THREE.Vector3(0, 1, 0);
function applyState(t) {
  if (!loaded) return;
  mainDoor.rotation.y = state.main; freezerDoor.rotation.y = state.freezer;
  const f = state.flight;
  const drawerSlide = 1.0 * smooth(clamp(f / .19, 0, 1));
  if (drawer) drawer.position.z = drawer.userData.restZ + drawerSlide;
  foods.forEach(({ node, rest, target, quaternion }, i) => {
    const isCarrot = node.name === 'Food_Carrots';
    node.position.copy(rest);
    if (isCarrot) {
      node.position.z += drawerSlide;
      node.position.y += .28 * smooth(clamp((f - .19) / .15, 0, 1));
      if (f > .34) {
        const p = smooth(clamp((f - .34) / .16, 0, 1));
        node.position.z = THREE.MathUtils.lerp(rest.z + 1.0, 1.65, p);
      }
    } else {
      const p = smooth(clamp((f - .20) / .44, 0, 1));
      node.position.z = THREE.MathUtils.lerp(rest.z, 1.27 + i * .026, p);
    }
    if (f > .64) {
      const p = smooth((f - .64) / .36);
      node.position.lerp(target, p);
    }
    node.quaternion.copy(quaternion);
    const spread = smooth(clamp((f - .64) / .36, 0, 1));
    tempQuat.setFromAxisAngle(axisY, (i % 2 ? -.13 : .13) * spread);
    node.quaternion.premultiply(tempQuat);
    // Flight has a deterministic, reversible path. Gentle float fades in only at its end.
    if (!reduceMotion && f > .96) {
      const amplitude = .014 * smooth((f - .96) / .04);
      node.position.y += Math.sin(t * 1.25 + i * .9) * amplitude;
    }
  });
}

let lastUI = '';
function updateUI() {
  if (!loaded) return;
  const angle = Math.round(THREE.MathUtils.radToDeg(Math.max(state.main, state.freezer)));
  $('angle-value').value = `${angle}°`;
  if (!manualInput) $('door-angle').value = String(angle);
  $('toggle-freezer').setAttribute('aria-pressed', String(state.freezer > maxAngle / 2));
  $('toggle-main').setAttribute('aria-pressed', String(state.main > maxAngle / 2));
  $('food-status').textContent = state.flight > .99 ? '新鲜悬浮中' : state.flight < .001 ? '安静收好' : '正在移动';
  const text = state.flight > .99 ? '新鲜已展开 · 可拖动查看' : state.flight > .001 ? '食材沿原路径移动中' : angle > 0 ? `冰箱已打开 · ${angle}°` : '模型就绪 · 试着打开冰箱';
  if (text !== lastUI) { $('scene-status').textContent = text; lastUI = text; }
}

function setView(view) {
  const pos = view === 'front' ? new THREE.Vector3(0, 1.75, 6.9) : view === 'back' ? new THREE.Vector3(3.0, 2.5, -5.8) : baseCamera;
  gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: time(1.15), ease: 'power2.inOut' });
  gsap.to(controls.target, { x: baseTarget.x, y: baseTarget.y, z: baseTarget.z, duration: time(1.15), ease: 'power2.inOut' });
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
}

$('open').addEventListener('click', () => openDoors());
$('close').addEventListener('click', () => closeDoors());
$('fly').addEventListener('click', flyOut);
$('return').addEventListener('click', flyBack);
$('reset').addEventListener('click', reset);
$('play').addEventListener('click', () => playing ? stopTimeline() : playAll());
$('toggle-main').addEventListener('click', () => state.main > maxAngle / 2 ? closeDoors('main') : openDoors('main'));
$('toggle-freezer').addEventListener('click', () => state.freezer > maxAngle / 2 ? closeDoors('freezer') : openDoors('freezer'));
$('rotate').addEventListener('click', () => { controls.autoRotate = !controls.autoRotate; $('rotate').setAttribute('aria-pressed', String(controls.autoRotate)); });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
$('door-angle').addEventListener('input', e => {
  const angle = THREE.MathUtils.degToRad(Number(e.target.value));
  const tl = startTimeline('自由调节开合角度');
  returnFirst(tl);
  tl.to(state, { main: angle, freezer: angle, duration: time(.32), ease: 'power1.out' });
});
canvas.addEventListener('dblclick', () => { if (loaded) state.main > .2 ? closeDoors() : openDoors(); });
canvas.addEventListener('keydown', e => {
  if (!loaded) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); state.main > .2 ? closeDoors() : openDoors(); }
  if (e.key.toLowerCase() === 'r') reset();
  if (e.key === '+' || e.key === '=') camera.position.lerp(controls.target, .1);
  if (e.key === '-') camera.position.sub(controls.target).multiplyScalar(1.1).add(controls.target);
});

function render(ms) {
  if (document.hidden || !inView) return;
  const t = ms / 1000;
  applyState(t);
  controls.update(); renderer.render(scene, camera);
  frames++;
  if (ms - lastFrame > 1000) { fps = frames * 1000 / (ms - lastFrame); lastFrame = ms; frames = 0; }
  manualInput = false;
}

// Read-only inspection interface used by the QA script; normal controls remain the only mutation path.
window.fridgePreview = {
  inspect() {
    return {
      ready: loaded, state: { main:state.main, freezer:state.freezer, flight:state.flight, hover:state.hover }, mainPivot: mainDoor?.position.toArray(), freezerPivot: freezerDoor?.position.toArray(),
      mainScale: mainDoor?.scale.toArray(), freezerScale: freezerDoor?.scale.toArray(),
      foods: foods.map(({node,rest}) => ({name:node.name,position:node.position.toArray(),rest:rest.toArray(),scale:node.scale.toArray()})),
      camera: camera?.position.toArray(), meshCount, drawCalls:renderer?.info.render.calls, triangles:renderer?.info.render.triangles,
      fps:Math.round(fps), playing, progress:timeline?.progress() ?? 0, renderer: renderer?.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL',
    };
  },
};

try { init(); }
catch (err) { $('loading-text').textContent = '无法启动三维预览，请使用支持 WebGL 的浏览器'; $('scene-status').textContent = err.message; console.error(err); }
