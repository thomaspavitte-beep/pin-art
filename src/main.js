import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Board } from './board.js';
import { Sampler } from './sampler.js';
import { initUI } from './ui.js';

// 4:5 portrait board: width = COLS, height = (ROWS - 1) * sqrt(3)/2
const COLS = 96;
const ROWS = 140;

// --- renderer / scene / camera ---------------------------------------------

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x121316);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 1, 1000);
camera.position.set(38, 18, 222);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 60;
controls.maxDistance = 340;
controls.minAzimuthAngle = -1.15;
controls.maxAzimuthAngle = 1.15;
controls.minPolarAngle = 0.6;
controls.maxPolarAngle = 2.3;

// --- lights -----------------------------------------------------------------

// Low raking key light: this is what makes the pin relief read
const key = new THREE.DirectionalLight(0xffffff, 3.0);
key.position.set(-90, 70, 120);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -95;
key.shadow.camera.right = 95;
key.shadow.camera.top = 95;
key.shadow.camera.bottom = -95;
key.shadow.camera.near = 20;
key.shadow.camera.far = 400;
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.8;
scene.add(key);
scene.add(key.target);

scene.add(new THREE.HemisphereLight(0x9aa3ad, 0x2a2a2e, 0.35));

// --- board + toy frame -------------------------------------------------------

const board = new Board(scene, COLS, ROWS);
const W = board.width;
const H = board.height;

const plateMat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.95 });
const frameMat = new THREE.MeshStandardMaterial({ color: 0x232326, roughness: 0.85 });

// face plate the pins emerge from (front face just behind resting pin heads)
const plate = new THREE.Mesh(new THREE.BoxGeometry(W + 2, H + 2, 1.5), plateMat);
plate.position.z = -0.77;
plate.receiveShadow = true;
scene.add(plate);

// border frame
const FT = 6; // frame thickness
const FD = 16; // frame depth
const FZ = -5; // frame centre z (front edge slightly proud of the plate)
const frames = [
  [W + 2 + FT * 2, FT, 0, H / 2 + 1 + FT / 2],
  [W + 2 + FT * 2, FT, 0, -(H / 2 + 1 + FT / 2)],
  [FT, H + 2, -(W / 2 + 1 + FT / 2), 0],
  [FT, H + 2, W / 2 + 1 + FT / 2, 0],
];
for (const [fw, fh, x, y] of frames) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, FD), frameMat);
  box.position.set(x, y, FZ);
  box.castShadow = true;
  box.receiveShadow = true;
  scene.add(box);
}

// --- sampling + sources -------------------------------------------------------

const sampler = new Sampler(COLS, ROWS);
const state = { invert: false, gamma: 1.0 };

let live = null; // { video, kind: 'video'|'webcam', stream?, url? }

function stopLive() {
  if (!live) return;
  live.video.pause();
  if (live.stream) for (const t of live.stream.getTracks()) t.stop();
  if (live.url) URL.revokeObjectURL(live.url);
  live = null;
  ui.setLiveMode(null);
}

function makeVideoEl() {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  return v;
}

function loadSource(src, { wave = true } = {}) {
  stopLive();
  sampler.setSource(src);
  const depths = sampler.sample(state);
  if (depths) board.setBase(depths, { wave });
}

const ui = initUI({
  loadSource,
  startVideo(file) {
    stopLive();
    const v = makeVideoEl();
    const url = URL.createObjectURL(file);
    v.src = url;
    v.loop = true;
    v.play();
    live = { video: v, kind: 'video', url };
    sampler.setSource(v);
    ui.setLiveMode('video');
  },
  async startWebcam() {
    stopLive();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      const v = makeVideoEl();
      v.srcObject = stream;
      v.play();
      live = { video: v, kind: 'webcam', stream };
      sampler.setSource(v);
      ui.setLiveMode('webcam');
      return true;
    } catch {
      return false;
    }
  },
  stopLive,
  toggleVideoPlayback() {
    if (!live) return false;
    if (live.video.paused) {
      live.video.play();
      return true;
    }
    live.video.pause();
    return false;
  },
  setInvert(on) {
    state.invert = on;
    if (live) return; // live loop picks it up next frame
    const depths = sampler.sample(state);
    if (depths) board.setBase(depths, { wave: false });
  },
  setDepth(v) {
    board.setDepthScale(v);
  },
  flatten() {
    stopLive();
    board.flatten();
  },
  exportPNG() {
    renderer.render(scene, camera);
    renderer.domElement.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'pin-art.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  },
});
loadSource(ui.firstDemo);

// --- pointer press + click ripple ---------------------------------------------

const raycaster = new THREE.Raycaster();
const boardPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();

function boardPoint(e) {
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(boardPlane, hit)) return null;
  if (Math.abs(hit.x) > W / 2 + 1 || Math.abs(hit.y) > H / 2 + 1) return null;
  return hit;
}

const el = renderer.domElement;
el.addEventListener('pointermove', (e) => {
  if (e.buttons) {
    board.clearPress(); // orbiting, not pressing
    return;
  }
  const p = boardPoint(e);
  if (p) board.setPress(p.x, p.y);
  else board.clearPress();
});
el.addEventListener('pointerleave', () => board.clearPress());

let down = null;
el.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
});
el.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const held = performance.now() - down.t;
  down = null;
  if (moved < 5 && held < 300) {
    const p = boardPoint(e);
    if (p) board.addRipple(p.x, p.y);
  }
});

// --- loop ---------------------------------------------------------------------

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__pin = { board, sampler, state, renderer, scene, camera };

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);

  if (live && live.video.readyState >= 2 && !live.video.paused) {
    const depths = sampler.sample({ ...state, mirror: live.kind === 'webcam' });
    if (depths) board.setBase(depths, { wave: false });
  }

  board.update(dt);
  controls.update();
  renderer.render(scene, camera);
});
