import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { runLobby } from './lobby.js';
import { createGame, MAX_STEP_UP } from './game.js';
import { buildHouse, createBatch, HOUSE } from './house.js';
import { buildScenery, carveRiver, riverGravel, riverNorthBankZ, SCENERY } from './scenery.js';
import { createFx } from './fx.js';
import { bindMuteButton } from './audio.js';
import { createDebugHud } from './debug.js';

// ---------- 카카오톡 인앱 브라우저 감지 ----------
const kakaoBanner = document.getElementById('kakao-banner');
const kakaoClose = document.getElementById('kakao-close');
if (kakaoBanner && /KAKAOTALK/i.test(navigator.userAgent)) {
  kakaoBanner.hidden = false;
}
if (kakaoClose && kakaoBanner) {
  kakaoClose.addEventListener('click', () => { kakaoBanner.hidden = true; });
}

// ---------- 기본 설정 ----------
const isMobile = window.matchMedia('(hover: none), (pointer: coarse)').matches;
let maxPixelRatio = isMobile ? 2.25 : 2; // 육안 선명도는 유지하면서 모바일 발열·전력 소모를 대폭 줄이는 상한

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#182c52', 0.011);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);

// 공용 이펙트 풀(입자·링·예비 조명)과 음소거 버튼, 디버그 표시(?debug=1)
const fx = createFx(scene);
const syncFxViewport = () => fx.setViewport(renderer.domElement.height, camera.fov);
syncFxViewport();
bindMuteButton(document.getElementById('mute-btn'));
const debugHud = createDebugHud(renderer);

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261116);
const rr = (a, b) => a + rand() * (b - a);

// ---------- 공간 구역 좌표 (강 전망 리조트형 배치: 북쪽 대예배당 · 중앙 화로/LP부스 · 동쪽 2층 저택 · 남동쪽 4배 리조트 수영장) ----------
const HILL_TOP = 6;
const CHAPEL_Z = -12.8;
const CHAPEL_SIZE = { w: 6.8, d: 9.0, h: 3.9, rise: 2.45 };
const BENCH = { x: 0, z: 1.4, radius: 3.1 };
const LP_BOOTH = { x: 4.35, z: -0.35, ry: -0.72 }; // 화로 벤치 동북쪽 입구 바로 옆 야외 LP 턴테이블 부스
const PATH = { z0: CHAPEL_Z + CHAPEL_SIZE.d / 2 + 1.0, z1: BENCH.z - BENCH.radius + 0.15 };

// 남동쪽 강 전망 대형 리조트 수영장 (수조 12.0m × 8.8m = 기존 면적의 4배 + 북쪽 티크 우드 선데크)
const POOL = {
  x: 14.0,
  z: 9.6,
  w: 12.0,
  d: 8.8,
  minX: 8.0,
  maxX: 20.0,
  minZ: 5.2,
  maxZ: 14.0,
  sundeckMinZ: 1.9,          // 집 남쪽 포치에서 이어지는 우드 선데크 시작점
  rimW: 0.95,                // 트래버틴 대리석 테두리 폭
  deckY: HILL_TOP + 0.08,    // 6.08m (선데크·트래버틴 코핑 상단 높이)
  waterY: HILL_TOP - 0.20,   // 5.80m (수면 높이)
  floorY: HILL_TOP - 1.95,   // 4.05m (수조 바닥 깊이, 수심 1.75m)
};

// 확장된 동쪽 2층 미국 가정집 부지 (발코니·포치 포함)
const HOUSE_LOT = { minX: HOUSE.BALCONY.minX - 0.4, maxX: HOUSE.X1 + 0.5, minZ: HOUSE.Z0 - 0.5, maxZ: HOUSE.PORCH_Z + 0.6 };

function isClearZone(x, z, margin = 0) {
  // 1) 확장된 나무 예배당 & 현관 계단
  if (Math.abs(x) < CHAPEL_SIZE.w / 2 + 0.55 + margin && z > CHAPEL_Z - CHAPEL_SIZE.d / 2 - 0.5 - margin && z < CHAPEL_Z + CHAPEL_SIZE.d / 2 + 1.5 + margin) return true;
  // 2) 디딤돌 산책로 (예배당 ↔ 화로 벤치, 화로 ↔ 집 서쪽 정원문)
  if (Math.abs(x) < 0.75 + margin && z > PATH.z0 - margin && z < PATH.z1 + margin) return true;
  if (x > 3.2 - margin && x < HOUSE.X0 + 0.2 + margin && Math.abs(z - HOUSE.WEST_DOOR.z + (HOUSE.X0 - x) * 0.42) < 0.72 + margin) return true;
  // 3) 원형 벤치 & 숯불 그릴 & 옆 LP 턴테이블 부스
  const rb = Math.hypot(x - BENCH.x, z - BENCH.z);
  if (rb < 0.9 + margin || (rb > BENCH.radius - 0.55 - margin && rb < BENCH.radius + 0.62 + margin)) return true;
  if (Math.hypot(x - LP_BOOTH.x, z - LP_BOOTH.z) < 1.35 + margin) return true;
  // 4) 남동쪽 리조트 수영장 & 트래버틴 테두리 & 우드 선데크
  if (x > POOL.minX - POOL.rimW - 0.25 - margin && x < POOL.maxX + POOL.rimW + 0.25 + margin && z > POOL.sundeckMinZ - 0.25 - margin && z < POOL.maxZ + POOL.rimW + 0.25 + margin) return true;
  // 5) 확장된 동쪽 2층 가정집 부지
  if (x > HOUSE_LOT.minX - margin && x < HOUSE_LOT.maxX + margin && z > HOUSE_LOT.minZ - margin && z < HOUSE_LOT.maxZ + margin) return true;
  return false;
}

// ---------- 지형 ----------
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function groundHeight(x, z) {
  const r = Math.hypot(x, z);
  // 언덕 꼭대기 평탄 구역을 반경 29m로 넓혀 예배당·2층 집·리조트 수영장 전체가 수평 대지 위에 놓이게 한다
  const d = Math.max(0, r - 29);
  const hill = HILL_TOP * Math.exp(-(d * d) / (2 * 20 * 20));
  const roll =
    Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038 - 0.4) * 2.2 +
    Math.sin(x * 0.11 - z * 0.09) * 0.7 +
    Math.sin(x * 0.31 + 2.0) * Math.sin(z * 0.27) * 0.18;
  let h = hill + roll * smoothstep(30, 56, r);

  // 수영장 굴착: 테두리 바깥 땅이 꺼져 파란 틈이 생기지 않도록 오직 수조 안쪽 영역만 수조 바닥 아래로 판다
  if (x > POOL.minX + 0.15 && x < POOL.maxX - 0.15 && z > POOL.minZ + 0.15 && z < POOL.maxZ - 0.15) {
    const inDist = Math.min(x - POOL.minX, POOL.maxX - x, z - POOL.minZ, POOL.maxZ - z);
    const dig = smoothstep(0.15, 1.4, inDist);
    h = THREE.MathUtils.lerp(h, POOL.floorY - 0.28, dig);
  }
  // 남쪽 큰 강: 강 자리를 깎고 강둑을 만든다 (중심에서 52m 안은 바뀌지 않는다)
  return carveRiver(x, z, h);
}

{
  const geo = new THREE.PlaneGeometry(500, 500, 240, 240);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const gravelColor = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundHeight(x, z));
    const n = 0.5 + 0.5 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
    c.setRGB(0.045 + n * 0.02, 0.11 + n * 0.05, 0.05 + n * 0.015);
    const gravel = riverGravel(x, z); // 강가는 자갈빛
    if (gravel > 0) c.lerp(gravelColor.setRGB(0.2 + n * 0.05, 0.19 + n * 0.04, 0.16 + n * 0.03), gravel);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);
}

// ---------- 하늘 (KST 시간대 그라데이션) ----------
const skyUniforms = {
  uHorizon: { value: new THREE.Color('#182c52') },
  uZenith: { value: new THREE.Color('#050a1c') },
};
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(450, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uHorizon; uniform vec3 uZenith;
        varying vec3 vDir;
        void main() {
          float t = pow(clamp(vDir.y, 0.0, 1.0), 0.45);
          gl_FragColor = vec4(mix(uHorizon, uZenith, t), 1.0);
        }`,
    })
  );
  scene.add(sky);
}

// ---------- 밤하늘 별빛 · 은하수 · 유성우 ----------
const starUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: renderer.getPixelRatio() },
  uOpacity: { value: 1 },
};
let stars;
{
  const BG_COUNT = 2600, BAND_COUNT = 2200, RADIUS = 400;
  const total = BG_COUNT + BAND_COUNT;
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const phases = new Float32Array(total);
  const bandPole = new THREE.Vector3(0.45, 0.55, -0.7).normalize();
  const basisU = new THREE.Vector3(0, 1, 0).cross(bandPole).normalize();
  const basisV = new THREE.Vector3().crossVectors(bandPole, basisU);
  const palette = [new THREE.Color('#ffffff'), new THREE.Color('#cfdcff'), new THREE.Color('#ffe9c9'), new THREE.Color('#a9c4ff')];
  const v = new THREE.Vector3();

  for (let i = 0; i < total; i++) {
    const inBand = i >= BG_COUNT;
    if (inBand) {
      const a = rand() * Math.PI * 2;
      const spread = (rand() + rand() + rand() - 1.5) * 0.25;
      v.copy(basisU).multiplyScalar(Math.cos(a)).addScaledVector(basisV, Math.sin(a)).addScaledVector(bandPole, spread).normalize();
      if (v.y < 0.05) v.y = Math.abs(v.y) + 0.05;
      v.normalize();
    } else {
      do { v.set(rr(-1, 1), rr(0.03, 1), rr(-1, 1)); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
    }
    positions.set([v.x * RADIUS, v.y * RADIUS, v.z * RADIUS], i * 3);
    const col = palette[Math.floor(rand() * palette.length)];
    const dim = inBand ? rr(0.32, 0.72) : rr(0.5, 1.0);
    colors.set([col.r * dim, col.g * dim, col.b * dim], i * 3);
    const big = rand();
    sizes[i] = inBand ? rr(0.8, 1.65) : big > 0.985 ? rr(2.6, 3.6) : big > 0.9 ? rr(1.6, 2.4) : rr(0.9, 1.6);
    phases[i] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize; attribute float aPhase;
      uniform float uTime; uniform float uPixelRatio; uniform float uOpacity;
      varying vec3 vColor; varying float vFade;
      void main() {
        vColor = color;
        float twinkle = 0.78 + 0.22 * sin(uTime * (0.7 + fract(aPhase) * 1.4) + aPhase);
        vFade = uOpacity * twinkle * smoothstep(0.01, 0.14, normalize(position).y);
        gl_PointSize = aSize * uPixelRatio * (0.9 + 0.1 * twinkle);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vFade;
      void main() {
        if (vFade <= 0.005) discard;
        float d = length(gl_PointCoord - 0.5);
        float core = smoothstep(0.5, 0.04, d);
        float halo = exp(-d * 6.5) * 0.45;
        gl_FragColor = vec4(vColor * vFade, clamp(core + halo, 0.0, 1.0));
      }`,
  }));
  stars.frustumCulled = false;
  scene.add(stars);
}

// ---------- 원경 배경: 북쪽 설산 산맥과 남쪽 큰 강 (scenery.js). 별도의 난수를 써서 풀·꽃·나무 배치(rand)에 영향을 주지 않는다 ----------
const scenery = buildScenery({ scene, groundHeight, skyUniforms, pixelRatio: renderer.getPixelRatio() });

// 주기적으로 밤하늘을 가로지르는 유성우 (별똥별)
const shootingStars = [];
{
  // 앞의 2개는 밤마다 저절로 지나가는 유성, 나머지는 '별똥별 소원' 스킬이 쏘아 올리는 예비분
  for (let i = 0; i < 10; i++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#fff6dc',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    scene.add(line);
    shootingStars.push({
      line, geo, mat,
      cooldown: 4 + i * 9,
      skill: i >= 2,   // 스킬 전용
      forced: false,   // 스킬로 쏜 유성은 낮에도 보인다
      active: false,
      age: 0,
      duration: 1.1,
      start: new THREE.Vector3(),
      vel: new THREE.Vector3(),
    });
  }
}

// 스킬용: (x, y, z) 머리 위 하늘을 가로지르는 유성 하나를 쏜다. 쏜 유성의 궤적 정보를 돌려준다.
function launchMeteor(x, y, z) {
  const s = shootingStars.find((m) => m.skill && !m.active);
  if (!s) return null;
  s.active = true;
  s.forced = true;
  s.age = 0;
  s.duration = 0.9 + Math.random() * 0.5;
  const from = Math.random() * Math.PI * 2, dist = 45 + Math.random() * 55;
  s.start.set(x + Math.cos(from) * dist, y + 70 + Math.random() * 45, z + Math.sin(from) * dist);
  const toward = from + Math.PI + (Math.random() - 0.5) * 1.1; // 머리 위를 지나 반대편으로
  const speed = 105 + Math.random() * 60;
  s.vel.set(Math.cos(toward) * speed, -(26 + Math.random() * 28), Math.sin(toward) * speed);
  return { start: s.start, vel: s.vel, duration: s.duration };
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = makeGlowTexture();
function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, opacity, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  s.scale.setScalar(size);
  return s;
}

// ---------- 해와 고정 보름달 (KST 24시간 대칭 궤도) ----------
const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(12, 28, 16),
  new THREE.MeshBasicMaterial({ color: '#fff4d2', fog: false })
);
const sunHalo = glowSprite('#ffcf78', 150, 0.72);
scene.add(sunMesh, sunHalo);

const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(10.2, 32, 20),
  new THREE.MeshBasicMaterial({ color: '#f6f3e8', fog: false })
);
const moonInnerHalo = glowSprite('#ffe8b5', 76, 0.45);
const moonOuterHalo = glowSprite('#8aa8f5', 145, 0.42);
scene.add(moonMesh, moonInnerHalo, moonOuterHalo);

// ---------- 조명 (단일 주광원 그림자 통합) ----------
const hemiLight = new THREE.HemisphereLight('#7f97dc', '#0c1a10', 1.7);
scene.add(hemiLight);

const celestialLight = new THREE.DirectionalLight('#c4d4ff', 2.5);
celestialLight.target.position.set(7, HILL_TOP, -1);
celestialLight.castShadow = true;
celestialLight.shadow.mapSize.set(2048, 2048); // 그림자 해상도: 모바일도 데스크톱과 같게
Object.assign(celestialLight.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 210 });
celestialLight.shadow.bias = -0.0006;
celestialLight.shadow.normalBias = 0.04;
scene.add(celestialLight, celestialLight.target);

// ---------- 나무 & 석재 질감 ----------
function makeWoodTexture(base, dark, plankPx) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${rand() > 0.5 ? '255,220,170' : '30,15,5'},${rr(0.03, 0.1)})`;
    g.fillRect(rr(0, 256), rr(0, 256), rr(1, 2.5), rr(20, 90));
  }
  g.fillStyle = dark;
  for (let x = 0; x < 256; x += plankPx) g.fillRect(x, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const wallTex = makeWoodTexture('#7a5536', '#2c1b0e', 32);
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
const roofTex = makeWoodTexture('#6a4a36', '#22140b', 64);
roofTex.rotation = Math.PI / 2;
const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
const trimMat = new THREE.MeshStandardMaterial({ color: '#57391f', roughness: 0.9 });
const benchTex = makeWoodTexture('#8a6542', '#3a2616', 256);
benchTex.repeat.set(0.6, 0.6);
const benchMat = new THREE.MeshStandardMaterial({ map: benchTex, roughness: 0.85 });
const stoneMat = new THREE.MeshStandardMaterial({ color: '#6c7078', roughness: 1 });
const windowMat = new THREE.MeshBasicMaterial({ color: '#ffc46b' });

function makeStainedGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#1a0f08';
  g.fillRect(0, 0, 96, 200);
  g.save();
  g.beginPath();
  g.moveTo(6, 196); g.lineTo(6, 62);
  g.quadraticCurveTo(8, 22, 48, 5);
  g.quadraticCurveTo(88, 22, 90, 62);
  g.lineTo(90, 196); g.closePath();
  g.clip();
  const panes = ['#f2b23a', '#e98a2b', '#c9302c', '#f6d57a', '#3b6fb5', '#2f8f6a', '#f0a445', '#9c3a6a', '#f8e2a0'];
  const ROWS = 9, COLS = 4, pw = 96 / COLS, ph = 200 / ROWS;
  for (let r = 0; r < ROWS; r++) {
    for (let k = 0; k < COLS; k++) {
      g.fillStyle = panes[Math.floor(rand() * panes.length)];
      const off = r % 2 ? pw / 2 : 0;
      g.fillRect(k * pw - off, r * ph, pw, ph);
      if (r % 2 && k === COLS - 1) g.fillRect((k + 1) * pw - off, r * ph, pw, ph);
    }
  }
  g.strokeStyle = '#1a0f08'; g.lineWidth = 2.5;
  for (let r = 0; r <= ROWS; r++) { g.beginPath(); g.moveTo(0, r * ph); g.lineTo(96, r * ph); g.stroke(); }
  for (let r = 0; r < ROWS; r++) {
    const off = r % 2 ? pw / 2 : 0;
    for (let k = 0; k <= COLS + 1; k++) { g.beginPath(); g.moveTo(k * pw - off, r * ph); g.lineTo(k * pw - off, (r + 1) * ph); g.stroke(); }
  }
  g.fillStyle = '#1a0f08';
  g.fillRect(39, 44, 18, 112); g.fillRect(22, 72, 52, 18);
  g.fillStyle = '#ffe9a8';
  g.fillRect(42, 47, 12, 106); g.fillRect(25, 75, 46, 12);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glassTex = makeStainedGlassTexture();
const glassMat = new THREE.MeshBasicMaterial({ map: glassTex });
const glassInnerMat = new THREE.MeshBasicMaterial({ map: glassTex, color: '#b9a48c' });

function shadowed(mesh, receive = true) {
  mesh.castShadow = true;
  mesh.receiveShadow = receive;
  return mesh;
}
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z);
  return m;
}
function woodenCross(height, mat) {
  const g = new THREE.Group();
  const t = height * 0.11;
  g.add(box(t, height, t, mat, 0, height / 2, 0));
  g.add(box(height * 0.58, t, t, mat, 0, height * 0.68, 0));
  return g;
}

// ---------- 바닥 판정 ----------
const flickerLights = [];
const exteriorGlows = []; // 예배당 창밖으로 번지는 빛 (실내에 들어가면 숨긴다)
const colliders = [];
const floors = [];
const trees = [];
// 실내 구역(예배당, 집 1층, 집 2층): 카메라가 벽·천장·위층 바닥을 뚫지 않게 하는 데 쓴다.
//   { minX, maxX, minZ, maxZ, minY, maxY(카메라가 보는 높이 기준), ceilAt(x, z), floorAt(x, z) | null, glows }
const interiors = [];
// 앉을 수 있는 자리와 누울 수 있는 침대 (/앉기, /눕기 가 반경 안의 가장 가까운 것을 고른다)
//   seat: { x, y(좌판 윗면), z, r(앉았을 때 바라보는 방향), exitX, exitZ(일어설 때 설 자리) }
//   bed:  { x, y(매트리스 윗면), z, r(머리 반대쪽을 향하는 방향), exitX, exitZ }
const seats = [];
const beds = [];
const interactables = []; // 마우스 클릭으로 열 수 있는 악기·턴테이블 목록
// 낮밤 상태처럼 게임 쪽에서 읽어 가는 환경 값
const env = { nightVis: 1 };

function inAngleRange(a, a0, a1) {
  const TWO_PI = Math.PI * 2;
  let ang = a % TWO_PI;
  if (ang < 0) ang += TWO_PI;
  const span = a1 - a0;
  let rel = (ang - a0) % TWO_PI;
  if (rel < 0) rel += TWO_PI;
  return rel <= span;
}

// 바닥 하나가 (x, z)에서 갖는 높이. 그 바닥 위가 아니면 null.
//   기본: 사각형 { minX, maxX, minZ, maxZ, y } · 호: { type: 'arc', ... } · 경사로(계단): { type: 'ramp', ..., zLow, yLow, zHigh, yHigh }
function floorHeightAt(f, x, z) {
  if (f.type === 'arc') {
    const dx = x - f.cx, dz = z - f.cz;
    const r = Math.hypot(dx, dz);
    return r >= f.rInner && r <= f.rOuter && inAngleRange(Math.atan2(-dz, dx), f.a0, f.a1) ? f.y : null;
  }
  if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) return null;
  if (f.type === 'ramp') {
    const t = Math.min(1, Math.max(0, (z - f.zLow) / (f.zHigh - f.zLow)));
    return f.yLow + (f.yHigh - f.yLow) * t;
  }
  return f.y;
}

// 그 자리에서 딛고 설 바닥의 높이.
// footY(현재 발 높이)를 주면 "발 높이 + MAX_STEP_UP 이하인 바닥 중 가장 높은 것"을 고른다.
// 그래야 1층에 들어서는 순간 2층 바닥으로 끌려 올라가지 않는다. footY 를 생략하면 가장 높은 바닥이다.
function walkHeight(x, z, footY = Infinity) {
  let y = groundHeight(x, z);
  const limit = footY + MAX_STEP_UP;
  for (const f of floors) {
    const h = floorHeightAt(f, x, z);
    if (h !== null && h > y && h <= limit) y = h;
  }
  return y;
}

// 머리 위를 막고 있는 바닥(2층 바닥, 발코니, 올라설 수 없는 턱)의 높이. 없으면 Infinity.
function ceilingAbove(x, z, footY) {
  let c = Infinity;
  const limit = footY + MAX_STEP_UP;
  for (const f of floors) {
    const h = floorHeightAt(f, x, z);
    if (h !== null && h > limit && h < c) c = h;
  }
  return c;
}

let lanternGlowSprite = null;
let lanternFlickerEntry = null;
let lampGlassMat = null;

// ---------- 확장된 나무 예배당 (체감 면적 약 2.75배, 장의자 2열, 좌측 단상 파이프 오르간, 재질별 병합) ----------
let chapelPortals = null;
{
  const { w: W, h: H, d: D, rise: RISE } = CHAPEL_SIZE;
  const chapel = new THREE.Group();
  const gy = groundHeight(0, CHAPEL_Z);
  chapel.position.set(0, gy, CHAPEL_Z);
  const cb = createBatch();

  cb.box(stoneMat, W + 0.5, 0.36, D + 0.5, 0, 0.06, 0);
  const T = 0.16, DOOR_W = 1.68, DOOR_H = 2.62;
  const front = D / 2, backZ = -D / 2 + T, wallTop = 0.24 + H;
  for (const sx of [-1, 1]) cb.box(wallMat, T, H, D, sx * (W / 2 - T / 2), 0.24 + H / 2, 0);
  cb.box(wallMat, W - 0.02, H, T, 0, 0.24 + H / 2, -D / 2 + T / 2 + 0.005);
  const panelW = (W - 2 * T - DOOR_W) / 2;
  for (const sx of [-1, 1]) cb.box(wallMat, panelW, H, T, sx * (DOOR_W + panelW) / 2, 0.24 + H / 2, front - T / 2);
  cb.box(wallMat, DOOR_W, H - DOOR_H, T, 0, 0.24 + DOOR_H + (H - DOOR_H) / 2, front - T / 2);

  const tri = new THREE.Shape();
  tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo(0, RISE); tri.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(tri, { depth: T, bevelEnabled: false });
  for (const gz of [front - T, -D / 2]) cb.geo(wallMat, gableGeo, 0, wallTop, gz);
  gableGeo.dispose();

  const angle = Math.atan2(RISE, W / 2), slope = Math.hypot(RISE, W / 2);
  const slabLen = slope + 0.68, thick = 0.14;
  for (const side of [-1, 1]) {
    const mid = slabLen / 2 - 0.08;
    cb.box(roofMat, slabLen, thick, D + 0.9,
      side * (Math.cos(angle) * mid + Math.sin(angle) * thick / 2),
      wallTop + RISE - Math.sin(angle) * mid + Math.cos(angle) * thick / 2,
      0, 0, 0, -side * angle);
  }
  cb.box(trimMat, 0.18, 0.18, D + 0.95, 0, wallTop + RISE + 0.09, 0);

  const ridge = wallTop + RISE, towerZ = D / 2 - 1.15;
  cb.box(wallMat, 1.35, 1.85, 1.35, 0, ridge + 0.45, towerZ);
  for (const sx of [-1, 1]) cb.box(windowMat, 0.02, 0.68, 0.38, sx * 0.685, ridge + 0.72, towerZ);
  cb.box(windowMat, 0.38, 0.68, 0.02, 0, ridge + 0.72, towerZ + 0.685);
  const spireGeo = new THREE.ConeGeometry(1.18, 2.1, 4);
  cb.geo(roofMat, spireGeo, 0, ridge + 1.38 + 1.05, towerZ, 0, Math.PI / 4, 0);
  spireGeo.dispose();
  cb.box(trimMat, 0.13, 1.25, 0.13, 0, ridge + 3.45 + 0.62, towerZ);
  cb.box(trimMat, 0.74, 0.13, 0.13, 0, ridge + 3.45 + 0.86, towerZ);

  for (const sx of [-1, 1]) cb.box(trimMat, 0.12, DOOR_H + 0.12, 0.16, sx * (DOOR_W / 2 + 0.06), 0.24 + (DOOR_H + 0.12) / 2, front + 0.01);
  cb.box(trimMat, DOOR_W + 0.28, 0.12, 0.16, 0, 0.24 + DOOR_H + 0.06, front + 0.01);
  const doorTex = makeWoodTexture('#5a3b22', '#1f1208', 43);
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.85 });
  const doorLeafW = 1.08, doorSwing = 1.95;
  const hx = -DOOR_W / 2, hz = front + 0.08;
  cb.box(doorMat, doorLeafW, DOOR_H, 0.06, hx + Math.cos(doorSwing) * doorLeafW / 2, 0.24 + DOOR_H / 2, hz + Math.sin(doorSwing) * doorLeafW / 2, 0, -doorSwing, 0);
  cb.box(stoneMat, 2.4, 0.15, 0.58, 0, 0.075, front + 0.44);
  cb.box(stoneMat, 2.8, 0.11, 0.58, 0, -0.01, front + 0.98);

  const roseGeo = new THREE.CircleGeometry(0.52, 24);
  cb.geo(windowMat, roseGeo, 0, wallTop + 0.72, front + 0.014);
  roseGeo.dispose();
  const roseRingGeo = new THREE.TorusGeometry(0.55, 0.055, 8, 28);
  cb.geo(trimMat, roseRingGeo, 0, wallTop + 0.72, front + 0.018);
  roseRingGeo.dispose();

  const winPlane = new THREE.PlaneGeometry(0.76, 1.62);
  for (const sx of [-1, 1]) {
    for (const wz of [-2.7, 0, 2.7]) {
      const x = sx * (W / 2 + 0.018);
      cb.geo(glassMat, winPlane, x, 0.24 + 2.05, wz, 0, sx * Math.PI / 2, 0);
      cb.box(trimMat, 0.06, 1.78, 0.92, x - sx * 0.02, 0.24 + 2.05, wz);
      const xin = sx * (W / 2 - T - 0.008);
      cb.geo(glassInnerMat, winPlane, xin, 0.24 + 2.05, wz, 0, -sx * Math.PI / 2, 0);
      for (const fz of [-0.42, 0.42]) cb.box(trimMat, 0.05, 1.74, 0.07, xin, 0.24 + 2.05, wz + fz);
      for (const fy of [-0.84, 0.84]) cb.box(trimMat, 0.05, 0.07, 0.9, xin, 0.24 + 2.05 + fy, wz);
      const spill = glowSprite('#ffb45e', 3.2, 0.22);
      spill.position.set(x + sx * 0.3, 0.24 + 2.05, wz);
      chapel.add(spill);
      exteriorGlows.push(spill);
    }
  }
  winPlane.dispose();

  const lantern = new THREE.Group();
  lantern.position.set(0, 3.25, front + 0.34);
  cb.box(trimMat, 0.06, 0.06, 0.34, 0, 3.41, front + 0.19);
  cb.box(trimMat, 0.22, 0.045, 0.22, 0, 3.38, front + 0.34);
  cb.box(trimMat, 0.22, 0.045, 0.22, 0, 3.12, front + 0.34);
  lampGlassMat = new THREE.MeshBasicMaterial({ color: '#ffd28a' });
  lantern.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.15), lampGlassMat));
  lanternGlowSprite = glowSprite('#ffb866', 1.8, 0.8);
  lantern.add(lanternGlowSprite);
  const lampLight = new THREE.PointLight('#ffb866', 14, 18, 2);
  lampLight.position.set(0, 0, 0.25);
  lantern.add(lampLight);
  lanternFlickerEntry = { light: lampLight, base: 14, amount: 0.06, speed: 2.1, phase: 1.7 };
  flickerLights.push(lanternFlickerEntry);
  chapel.add(lantern);

  // ---------- 예배당 내부 (장의자 2열 쾌적 간격 + 좌측 단상 파이프 오르간) ----------
  const FY = 0.27, innerW = W - 2 * T;
  const floorTex = makeWoodTexture('#9c7148', '#4a2f18', 32);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.75 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d9b25c', metalness: 0.85, roughness: 0.3 });
  const carpetMat = new THREE.MeshStandardMaterial({ color: '#7d1622', roughness: 1 });
  const clothMat = new THREE.MeshStandardMaterial({ color: '#f3ecdd', roughness: 0.9 });
  const waxMat = new THREE.MeshStandardMaterial({ color: '#f4ead2', roughness: 0.6, emissive: '#ff9a3c', emissiveIntensity: 0.3 });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffe6a8' });
  const darkKeyMat = new THREE.MeshStandardMaterial({ color: '#1e1915', roughness: 0.5 });
  const candle = (x, y, z, h) => {
    cb.cyl(waxMat, 0.022, 0.025, h, x, y + h / 2, z, 8);
    cb.box(flameMat, 0.026, 0.065, 0.026, x, y + h + 0.04, z);
    const halo = glowSprite('#ffa24a', 0.38, 0.85);
    halo.position.set(x, y + h + 0.045, z);
    chapel.add(halo);
  };

  cb.box(floorMat, innerW, 0.06, D - 2 * T, 0, 0.24, 0);
  const PLAT_D = 1.95, PY = FY + 0.16, platZ = backZ + PLAT_D / 2;
  cb.box(floorMat, innerW, 0.16, PLAT_D, 0, FY + 0.08, platZ);
  cb.box(trimMat, innerW, 0.04, 0.06, 0, PY - 0.01, backZ + PLAT_D + 0.01);

  const aisleLen = front - T - (backZ + PLAT_D), aisleZ = backZ + PLAT_D + aisleLen / 2;
  cb.box(carpetMat, 1.28, 0.014, aisleLen, 0, FY + 0.007, aisleZ);
  for (const sx of [-1, 1]) cb.box(goldMat, 0.04, 0.016, aisleLen, sx * 0.6, FY + 0.008, aisleZ);
  cb.box(carpetMat, 1.28, 0.014, 0.85, 0, PY + 0.007, backZ + PLAT_D - 0.42);

  // 제단과 십자가
  const altarZ = backZ + 0.58;
  cb.box(benchMat, 1.65, 0.88, 0.56, 0, PY + 0.44, altarZ);
  cb.box(clothMat, 1.78, 0.035, 0.64, 0, PY + 0.895, altarZ);
  cb.box(carpetMat, 0.56, 0.58, 0.014, 0, PY + 0.6, altarZ + 0.33);
  cb.box(goldMat, 0.04, 0.3, 0.008, 0, PY + 0.62, altarZ + 0.34);
  cb.box(goldMat, 0.18, 0.04, 0.008, 0, PY + 0.68, altarZ + 0.34);
  for (const sx of [-1, 1]) {
    cb.cyl(goldMat, 0.028, 0.055, 0.18, sx * 0.64, PY + 1.0, altarZ, 10);
    candle(sx * 0.64, PY + 1.09, altarZ, 0.26);
  }
  const altarLight = new THREE.PointLight('#ffb060', 3.2, 6, 2);
  altarLight.position.set(0, PY + 1.45, altarZ + 0.45);
  chapel.add(altarLight);
  flickerLights.push({ light: altarLight, base: 3.2, amount: 0.12, speed: 6.1, phase: 4.2 });

  cb.box(trimMat, 0.18, 1.85, 0.14, 0, PY + 1.25 + 0.92, backZ + 0.08);
  cb.box(trimMat, 1.08, 0.18, 0.14, 0, PY + 1.25 + 1.28, backZ + 0.08);
  const aura = glowSprite('#ffd9a0', 3.2, 0.32);
  aura.position.set(0, PY + 2.45, backZ + 0.04);
  chapel.add(aura);

  // 우측 강대상
  {
    const lx = 1.95, lz = backZ + 1.28;
    const lec = cb.place(lx, PY, lz, -0.35);
    lec.box(trimMat, 0.48, 0.05, 0.42, 0, 0.025, 0);
    lec.box(benchMat, 0.16, 1.0, 0.16, 0, 0.52, 0);
    lec.box(benchMat, 0.56, 0.045, 0.42, 0, 1.06, 0, -0.4);
    lec.box(clothMat, 0.34, 0.024, 0.25, 0, 1.09, 0, -0.4);
  }

  // 좌측 단상 성당 파이프 오르간 (클릭·착석 시 성당 리버브와 함께 오르간 연주 창이 열린다)
  const organSpot = cb.place(-2.05, PY, backZ + 0.92, 0.28);
  {
    organSpot.box(trimMat, 1.56, 1.22, 0.62, 0, 0.61, -0.14);       // 하단 풍압 상자
    organSpot.box(benchMat, 1.64, 0.95, 0.42, 0, 1.68, -0.22);      // 상단 파이프 케이스
    organSpot.box(trimMat, 1.72, 0.1, 0.5, 0, 2.2, -0.22);          // 크라운 몰딩
    for (let i = -5; i <= 5; i++) {
      const ph = 1.38 - Math.abs(i) * 0.11;
      organSpot.cyl(goldMat, 0.036, 0.036, ph, i * 0.125, 1.25 + ph / 2, -0.02, 10); // 황금 파이프 11관
    }
    // 2단 매뉴얼 건반대
    organSpot.box(trimMat, 1.28, 0.12, 0.38, 0, 0.84, 0.22);
    organSpot.box(clothMat, 1.12, 0.028, 0.15, 0, 0.91, 0.28);
    organSpot.box(clothMat, 1.12, 0.028, 0.14, 0, 0.97, 0.15);
    organSpot.box(darkKeyMat, 1.02, 0.018, 0.07, 0, 0.93, 0.24);
    organSpot.box(darkKeyMat, 1.02, 0.018, 0.07, 0, 0.99, 0.12);
    // 오르간 벤치
    organSpot.box(benchMat, 0.88, 0.055, 0.36, 0, 0.48, 0.78);
    for (const sx of [-0.38, 0.38]) organSpot.box(trimMat, 0.055, 0.46, 0.34, sx, 0.23, 0.78);
  }

  // 장의자: 촘촘하던 4줄(8개)을 2줄(4개)로 줄이고 앞뒤 간격을 2.15m로 넓혀 탁 트인 동선 확보
  const PEW_W = 2.05;
  const PEW_ROWS = [2.35, 0.2];
  for (const pz of PEW_ROWS) {
    for (const sx of [-1, 1]) {
      const cx = sx * (0.76 + PEW_W / 2);
      cb.box(benchMat, PEW_W, 0.055, 0.44, cx, FY + 0.43, pz);
      cb.box(benchMat, PEW_W, 0.56, 0.05, cx, FY + 0.69, pz + 0.23, 0.1, 0, 0);
      cb.box(trimMat, PEW_W, 0.055, 0.11, cx, FY + 0.98, pz + 0.26);
      for (const ex of [-1, 1]) cb.box(trimMat, 0.06, 0.95, 0.52, cx + ex * PEW_W / 2, FY + 0.47, pz + 0.03);
    }
  }

  // 지붕 서까래 트러스 & 샹들리에
  for (const tz of [-2.2, 0.4, 2.8]) {
    cb.box(trimMat, innerW, 0.15, 0.15, 0, wallTop - 0.06, tz);
    cb.box(trimMat, 0.12, RISE - 0.12, 0.12, 0, wallTop + (RISE - 0.12) / 2, tz);
    for (const sx of [-1, 1]) cb.box(trimMat, 0.09, 1.55, 0.09, sx * 0.72, wallTop + 0.68, tz, 0, 0, sx * 0.78);
  }
  {
    const RING_Y = 3.55, lampZ = 0.2;
    const chainLen = wallTop + RISE - 0.12 - RING_Y;
    cb.cyl(trimMat, 0.014, 0.014, chainLen, 0, RING_Y + chainLen / 2, lampZ, 6);
    const ringGeo = new THREE.TorusGeometry(0.52, 0.026, 8, 32);
    ringGeo.rotateX(Math.PI / 2);
    cb.geo(goldMat, ringGeo, 0, RING_Y, lampZ);
    ringGeo.dispose();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      candle(Math.cos(a) * 0.52, RING_Y + 0.02, lampZ + Math.sin(a) * 0.52, 0.12);
    }
    const warm = glowSprite('#ffb866', 2.0, 0.45);
    warm.position.set(0, RING_Y + 0.12, lampZ);
    chapel.add(warm);
    const chandelier = new THREE.PointLight('#ffc27a', 15, 16, 2);
    chandelier.position.set(0, RING_Y - 0.35, lampZ);
    chapel.add(chandelier);
    flickerLights.push({ light: chandelier, base: 15, amount: 0.05, speed: 2.6, phase: 2.9 });
  }

  cb.build(chapel, { noShadow: new Set([windowMat, glassMat, glassInnerMat, flameMat]) });

  // 충돌·바닥·좌석·포털 등록
  {
    const oz = CHAPEL_Z, EXT = W / 2 + 0.22;
    const block = (minX, maxX, minZ, maxZ, wall = false) => colliders.push({ type: 'box', minX, maxX, minZ: minZ + oz, maxZ: maxZ + oz, wall });
    block(-EXT, -(W / 2 - T), -D / 2 - 0.2, front, true);
    block(W / 2 - T, EXT, -D / 2 - 0.2, front, true);
    block(-EXT, EXT, -D / 2 - 0.2, backZ, true);
    block(-EXT, -DOOR_W / 2, front - T, front + 0.2, true);
    block(DOOR_W / 2, EXT, front - T, front + 0.2, true);
    colliders.push({
      type: 'capsule', r: 0.06,
      ax: hx, az: hz + oz,
      bx: hx + Math.cos(doorSwing) * doorLeafW, bz: hz + Math.sin(doorSwing) * doorLeafW + oz,
    });
    for (const pz of PEW_ROWS) {
      for (const sx of [-1, 1]) {
        const cx = sx * (0.76 + PEW_W / 2);
        block(cx - PEW_W / 2 - 0.04, cx + PEW_W / 2 + 0.04, pz - 0.24, pz + 0.31);
        for (const offset of [-0.52, 0.52]) {
          seats.push({
            x: cx + offset, y: gy + FY + 0.46, z: pz + oz - 0.02, r: Math.PI,
            exitX: sx * 0.35, exitZ: pz + oz - 0.65, label: '예배당 장의자',
          });
        }
      }
    }
    block(-0.9, 0.9, altarZ - 0.32, altarZ + 0.34);
    colliders.push({ type: 'circle', x: 1.95, z: backZ + 1.28 + oz, r: 0.32 });

    // 파이프 오르간 충돌 및 연주 좌석
    const orgCenter = organSpot.world(0, -0.05);
    const orgBench = organSpot.world(0, 0.78);
    const orgExit = organSpot.world(0, 1.45);
    colliders.push({ type: 'circle', x: orgCenter.x, z: orgCenter.z + oz, r: 0.75 });
    colliders.push({ type: 'circle', x: orgBench.x, z: orgBench.z + oz, r: 0.22 });
    const organSeat = {
      x: orgBench.x, y: gy + PY + 0.51, z: orgBench.z + oz, r: organSpot.ry + Math.PI,
      exitX: orgExit.x, exitZ: orgExit.z + oz, label: '파이프 오르간 의자', instrument: 'organ',
    };
    seats.push(organSeat);
    interactables.push({
      id: 'organ', kind: 'organ', label: '🎼 성당 파이프 오르간 연주',
      x: orgCenter.x, y: gy + PY + 1.2, z: orgCenter.z + oz, radius: 1.15, seat: organSeat,
    });

    const addFloor = (minX, maxX, minZ, maxZ, y) => floors.push({ minX, maxX, minZ: minZ + oz, maxZ: maxZ + oz, y: gy + y });
    addFloor(-W / 2, W / 2, -D / 2, front, FY);
    addFloor(-W / 2, W / 2, backZ, backZ + PLAT_D, PY);
    addFloor(-1.2, 1.2, front, front + 0.72, 0.15);
    addFloor(-1.4, 1.4, front + 0.72, front + 1.28, 0.04);

    chapelPortals = {
      bounds: { minX: -(W / 2 - T), maxX: W / 2 - T, minZ: backZ + oz, maxZ: front - T + oz },
      out: { x: 0, z: front + oz + 1.35 },
      in: { x: 0, z: front + oz - 0.95 },
    };
    interiors.push({
      name: 'chapel',
      minX: -(W / 2 - T), maxX: W / 2 - T, minZ: backZ + oz, maxZ: front - T + oz,
      minY: -Infinity, maxY: Infinity,
      ceilAt: () => gy + 0.24 + H, floorAt: null,
      glows: exteriorGlows,
      camDistance: 2.9,
    });
  }

  scene.add(chapel);
}

// ---------- 남동쪽 강 전망 4배 리조트 수영장 (수조 12.0m × 8.8m + 북쪽 우드 선데크·썬베드·파라솔·수중 벤치) ----------
const waterUniforms = {
  uTime: { value: 0 },
  uNightVis: { value: 1 },
};
let poolUnderLight = null;
{
  const poolGroup = new THREE.Group();
  const pb = createBatch();

  // 모자이크 에메랄드 타일 질감
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileCanvas.height = 128;
  const tg = tileCanvas.getContext('2d');
  tg.fillStyle = '#156e86';
  tg.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const l = 34 + ((x * 5 + y * 3) % 5) * 3;
      tg.fillStyle = `hsl(192, 68%, ${l}%)`;
      tg.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    }
  }
  const tileTex = new THREE.CanvasTexture(tileCanvas);
  tileTex.colorSpace = THREE.SRGBColorSpace;
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(1 / 0.85, 1 / 0.85);
  const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.36 });
  tileMat.userData.tiled = true;

  const travertineMat = new THREE.MeshStandardMaterial({ color: '#dfd6c5', roughness: 0.78 }); // 트래버틴 아이보리 석재
  const stepMat = new THREE.MeshStandardMaterial({ color: '#3997ad', roughness: 0.42 });
  const teakTex = makeWoodTexture('#8f643e', '#462c16', 28);
  teakTex.repeat.set(1 / 1.4, 1 / 1.4);
  const teakMat = new THREE.MeshStandardMaterial({ map: teakTex, roughness: 0.84 });
  teakMat.userData.tiled = true;
  const cushionPoolMat = new THREE.MeshStandardMaterial({ color: '#f7f3ea', roughness: 0.92 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#2b6f86', roughness: 0.9 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.22, metalness: 0.92 });

  const RIM_W = POOL.rimW;
  // 바깥 잔디 밑으로 땅이 비어 보이지 않게 코핑 기초 스커트를 땅속(y = 3.85m)까지 통째로 내린다
  const SKIRT_BOTTOM = POOL.floorY - 0.2;
  const SKIRT_H = POOL.deckY - SKIRT_BOTTOM;
  const skirtCenterY = SKIRT_BOTTOM + SKIRT_H / 2;
  const outerW = POOL.w + RIM_W * 2;

  // 4면 트래버틴 대리석 테두리(Coping) + 안쪽 0.05m 오버행 립 (타일 벽 상단과 높이를 분리해 Z-파이팅 원천 차단!)
  const LIP = 0.05, LIP_H = 0.14, lipY = POOL.deckY - LIP_H / 2;
  pb.box(travertineMat, outerW, SKIRT_H, RIM_W, POOL.x, skirtCenterY, POOL.minZ - RIM_W / 2);
  pb.box(travertineMat, outerW, SKIRT_H, RIM_W, POOL.x, skirtCenterY, POOL.maxZ + RIM_W / 2);
  pb.box(travertineMat, RIM_W, SKIRT_H, POOL.d, POOL.minX - RIM_W / 2, skirtCenterY, POOL.z);
  pb.box(travertineMat, RIM_W, SKIRT_H, POOL.d, POOL.maxX + RIM_W / 2, skirtCenterY, POOL.z);
  pb.box(travertineMat, POOL.w + LIP * 2, LIP_H, LIP, POOL.x, lipY, POOL.minZ + LIP / 2);
  pb.box(travertineMat, POOL.w + LIP * 2, LIP_H, LIP, POOL.x, lipY, POOL.maxZ - LIP / 2);
  pb.box(travertineMat, LIP, LIP_H, POOL.d, POOL.minX + LIP / 2, lipY, POOL.z);
  pb.box(travertineMat, LIP, LIP_H, POOL.d, POOL.maxX - LIP / 2, lipY, POOL.z);

  // 북쪽 티크 우드 선데크 (집 남쪽 포치에서 수영장으로 자연스럽게 이어지는 라운지 데크)
  const sdMinX = POOL.minX - RIM_W, sdMaxX = POOL.maxX + RIM_W;
  const sdMinZ = POOL.sundeckMinZ, sdMaxZ = POOL.minZ - RIM_W;
  const sdH = POOL.deckY - (HILL_TOP - 0.35);
  pb.box(teakMat, sdMaxX - sdMinX, sdH, sdMaxZ - sdMinZ, (sdMinX + sdMaxX) / 2, POOL.deckY - sdH / 2, (sdMinZ + sdMaxZ) / 2);
  // 잔디에서 선데크로 부드럽게 올라서는 낮은 트래버틴 계단 턱
  pb.box(travertineMat, 3.2, 0.08, 0.44, 14.8, HILL_TOP + 0.02, sdMinZ - 0.2);
  pb.box(travertineMat, 0.44, 0.08, 2.8, sdMinX - 0.2, HILL_TOP + 0.02, 3.5);

  floors.push({ minX: sdMinX, maxX: sdMaxX, minZ: sdMinZ, maxZ: POOL.minZ, y: POOL.deckY });
  floors.push({ minX: sdMinX, maxX: sdMaxX, minZ: POOL.maxZ, maxZ: POOL.maxZ + RIM_W, y: POOL.deckY });
  floors.push({ minX: sdMinX, maxX: POOL.minX, minZ: POOL.minZ, maxZ: POOL.maxZ, y: POOL.deckY });
  floors.push({ minX: POOL.maxX, maxX: sdMaxX, minZ: POOL.minZ, maxZ: POOL.maxZ, y: POOL.deckY });

  // 수조 내벽 4면 (상단이 deckY - LIP_H + 0.02 에서 끝나므로 트래버틴 윗면과 절대 겹치지 않는다)
  const tileTopY = POOL.deckY - LIP_H + 0.02;
  const wallH = tileTopY - POOL.floorY;
  const wallCenterY = POOL.floorY + wallH / 2;
  pb.box(tileMat, POOL.w + 0.16, wallH, 0.14, POOL.x, wallCenterY, POOL.minZ - 0.05);
  pb.box(tileMat, POOL.w + 0.16, wallH, 0.14, POOL.x, wallCenterY, POOL.maxZ + 0.05);
  pb.box(tileMat, 0.14, wallH, POOL.d + 0.16, POOL.minX - 0.05, wallCenterY, POOL.z);
  pb.box(tileMat, 0.14, wallH, POOL.d + 0.16, POOL.maxX + 0.05, wallCenterY, POOL.z);
  pb.box(tileMat, POOL.w + 0.24, 0.18, POOL.d + 0.24, POOL.x, POOL.floorY - 0.09, POOL.z);
  floors.push({ minX: POOL.minX, maxX: POOL.maxX, minZ: POOL.minZ, maxZ: POOL.maxZ, y: POOL.floorY });

  // 북서쪽 와이드 로마식 수중 출입 계단 5단 (폭 3.0m, 걸어서 자연스럽게 입수·출수)
  const STEP_X0 = POOL.minX, STEP_X1 = POOL.minX + 3.0, STEP_D = 0.48;
  const stepHeights = [5.72, 5.38, 5.04, 4.70, 4.36];
  stepHeights.forEach((sy, idx) => {
    const sz0 = POOL.minZ + idx * STEP_D, sz1 = sz0 + STEP_D;
    const h = sy - POOL.floorY;
    pb.box(stepMat, STEP_X1 - STEP_X0, h, STEP_D, (STEP_X0 + STEP_X1) / 2, POOL.floorY + h / 2, (sz0 + sz1) / 2);
    floors.push({ minX: STEP_X0, maxX: STEP_X1, minZ: sz0, maxZ: sz1, y: sy });
  });

  // 남쪽 강 전망 수중 벤치 (물에 반쯤 잠겨 앉아 남쪽 큰 강과 노을을 감상할 수 있는 3인석)
  const benchLedgeY = 5.32, benchLedgeH = benchLedgeY - POOL.floorY;
  pb.box(stepMat, 5.4, benchLedgeH, 0.62, POOL.x, POOL.floorY + benchLedgeH / 2, POOL.maxZ - 0.31);
  floors.push({ minX: POOL.x - 2.7, maxX: POOL.x + 2.7, minZ: POOL.maxZ - 0.62, maxZ: POOL.maxZ, y: benchLedgeY });
  for (const bx of [POOL.x - 1.7, POOL.x, POOL.x + 1.7]) {
    seats.push({
      x: bx, y: benchLedgeY + 0.02, z: POOL.maxZ - 0.32, r: Math.PI, // 수영장 안쪽·설산 또는 회전해 강 조망
      exitX: bx, exitZ: POOL.maxZ - 1.05, label: '리조트 수중 벤치',
    });
  }

  // 동쪽 스테인리스 풀 사다리 손잡이
  for (const lz of [POOL.z - 0.32, POOL.z + 0.32]) {
    pb.cyl(chromeMat, 0.022, 0.022, 1.45, POOL.maxX - 0.08, POOL.deckY - 0.15, lz, 8);
    pb.cyl(chromeMat, 0.022, 0.022, 0.42, POOL.maxX + 0.13, POOL.deckY + 0.56, lz, 8, 0, 0, Math.PI / 2);
    pb.cyl(chromeMat, 0.022, 0.022, 0.58, POOL.maxX + 0.34, POOL.deckY + 0.28, lz, 8);
  }
  for (const ry of [5.45, 5.05, 4.65]) pb.box(chromeMat, 0.05, 0.03, 0.64, POOL.maxX - 0.08, ry, POOL.z);

  // 선데크 리조트 썬베드 라운저 2개(누워서 일광욕 가능, 앞쪽 1.3m 이상 통로 확보) + 대형 파라솔 + 사이드 테이블
  const loungerXs = [9.8, 12.1];
  for (const [idx, lx] of loungerXs.entries()) {
    const lz = 2.92;
    pb.box(teakMat, 0.92, 0.12, 1.96, lx, POOL.deckY + 0.22, lz);
    for (const sx of [-0.38, 0.38]) for (const sz of [-0.82, 0.82]) pb.box(teakMat, 0.06, 0.2, 0.06, lx + sx, POOL.deckY + 0.1, lz + sz);
    pb.box(cushionPoolMat, 0.84, 0.09, 1.3, lx, POOL.deckY + 0.32, lz + 0.28);
    pb.box(cushionPoolMat, 0.84, 0.09, 0.62, lx, POOL.deckY + 0.46, lz - 0.64, 0.38, 0, 0); // 살짝 세운 등받이
    pb.box(stripeMat, 0.72, 0.06, 0.32, lx, POOL.deckY + 0.58, lz - 0.78, 0.38, 0, 0);      // 베개
    colliders.push({ type: 'box', minX: lx - 0.46, maxX: lx + 0.46, minZ: lz - 0.98, maxZ: lz + 0.98, maxH: 0.48 });
    beds.push({
      x: lx, y: POOL.deckY + 0.38, z: lz + 0.06, r: 0,
      exitX: lx, exitZ: lz + 1.45, label: `수영장 썬베드 (${idx === 0 ? '왼쪽' : '오른쪽'})`,
    });
  }
  // 썬베드 사이 티크 테이블 & 대형 리조트 파라솔
  const paraX = 10.95, paraZ = 2.7;
  pb.cyl(teakMat, 0.28, 0.28, 0.04, paraX, POOL.deckY + 0.46, paraZ + 0.42, 14);
  pb.cyl(teakMat, 0.05, 0.14, 0.45, paraX, POOL.deckY + 0.225, paraZ + 0.42, 10);
  pb.cyl(teakMat, 0.042, 0.048, 2.55, paraX, POOL.deckY + 1.28, paraZ, 10);
  const umbrellaGeo = new THREE.ConeGeometry(1.95, 0.52, 8);
  pb.geo(cushionPoolMat, umbrellaGeo, paraX, POOL.deckY + 2.58, paraZ);
  umbrellaGeo.dispose();
  colliders.push({ type: 'circle', x: paraX, z: paraZ + 0.2, r: 0.32, maxH: 0.52 });

  // 수조 내부 벽 충돌체: 데크 위(y = 6.08m)를 걷는 사람은 절대 막지 않도록 발 높이가 데크 아래(maxY)일 때만 작동하게 한다!
  const basinRange = { minY: POOL.floorY - 1.0, maxY: POOL.deckY - 0.14 };
  colliders.push({ type: 'box', minX: STEP_X1, maxX: POOL.maxX + 0.4, minZ: POOL.minZ - 0.38, maxZ: POOL.minZ, ...basinRange });
  colliders.push({ type: 'box', minX: POOL.minX - 0.4, maxX: POOL.maxX + 0.4, minZ: POOL.maxZ, maxZ: POOL.maxZ + 0.38, ...basinRange });
  colliders.push({ type: 'box', minX: POOL.minX - 0.38, maxX: POOL.minX, minZ: POOL.minZ - 0.4, maxZ: POOL.maxZ + 0.4, ...basinRange });
  colliders.push({ type: 'box', minX: POOL.maxX, maxX: POOL.maxX + 0.38, minZ: POOL.minZ - 0.4, maxZ: POOL.maxZ + 0.4, ...basinRange });

  pb.build(poolGroup);

  // 프레넬 반사와 물빛 코어스틱(Caustics)이 살아 있는 리조트 수면 셰이더
  const waterGeo = new THREE.PlaneGeometry(POOL.w, POOL.d, 36, 26);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 1.9 + uTime * 2.0) * 0.018 + cos(p.z * 2.3 - uTime * 1.6) * 0.015;
        p.y += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uNightVis;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vec2 p = vUv * vec2(15.0, 11.0);
        float c1 = sin(p.x * 2.1 + uTime * 1.45 + cos(p.y * 1.9 - uTime * 1.1));
        float c2 = cos(p.y * 2.5 - uTime * 1.35 + sin(p.x * 1.8 + uTime * 1.25));
        float caustic = pow(clamp((c1 + c2) * 0.5 + 0.5, 0.0, 1.0), 4.0) * 0.34;
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - abs(viewDir.y), 3.0) * 0.28;
        vec3 dayWater = vec3(0.09, 0.66, 0.84);
        vec3 nightWater = vec3(0.06, 0.52, 0.64);
        vec3 col = mix(dayWater, nightWater, uNightVis)
                 + vec3(0.58, 0.96, 1.0) * caustic
                 + mix(vec3(0.75, 0.92, 1.0), vec3(0.18, 0.78, 0.72), uNightVis) * fresnel;
        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float foam = (1.0 - smoothstep(0.0, 0.03, edge)) * 0.24;
        gl_FragColor = vec4(col + foam, 0.62);
      }`,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(POOL.x, POOL.waterY, POOL.z);
  poolGroup.add(waterMesh);

  // 야간 리조트 수중 에메랄드 조명 + 수중 발광 글로우
  poolUnderLight = new THREE.PointLight('#2ee6c2', 14, 18, 2);
  poolUnderLight.position.set(POOL.x, POOL.floorY + 0.7, POOL.z);
  poolGroup.add(poolUnderLight);
  for (const lx of [POOL.x - 3.4, POOL.x + 3.4]) {
    const g = glowSprite('#3ff5d4', 2.4, 0.42);
    g.position.set(lx, POOL.floorY + 0.55, POOL.z);
    poolGroup.add(g);
  }

  scene.add(poolGroup);
}

// ---------- 확장된 2층 미국 가정집 (house.js) ----------
const house = buildHouse({
  scene, groundY: HILL_TOP, colliders, floors, seats, beds, interactables, interiors, flickerLights,
  kit: { makeWoodTexture, glowSprite, stoneMat },
});

// ---------- 원형 나무 벤치 & 숯불 바베큐 그릴 (재질별 병합) + 벤치 옆 야외 LP 턴테이블 부스 ----------
const coalMaterials = [];
const sparks = [];
let coalGlow, sparkPoints, vinylDiscMesh = null;
{
  const group = new THREE.Group();
  const benchBaseY = groundHeight(BENCH.x, BENCH.z);
  group.position.set(BENCH.x, benchBaseY, BENCH.z);
  const bb = createBatch();

  function arcGeometry(rInner, rOuter, a0, a1, height) {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOuter, a0, a1, false);
    s.absarc(0, 0, rInner, a1, a0, true);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 18 });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  const SEGMENTS = 5, OPENING = THREE.MathUtils.degToRad(64), GAP = THREE.MathUtils.degToRad(5);
  const start = Math.PI / 2 + OPENING / 2;
  const span = (Math.PI * 2 - OPENING - GAP * (SEGMENTS - 1)) / SEGMENTS;
  const SEAT_Y = 0.44, R = BENCH.radius;

  for (let i = 0; i < SEGMENTS; i++) {
    const a0 = start + i * (span + GAP), a1 = a0 + span;
    floors.push({ type: 'arc', cx: BENCH.x, cz: BENCH.z, rInner: R - 0.3, rOuter: R + 0.25, a0, a1, y: benchBaseY + SEAT_Y + 0.07 });
    for (const t of [0.2, 0.5, 0.8]) {
      const a = a0 + span * t;
      const cx = Math.cos(a), cz = -Math.sin(a);
      seats.push({
        x: BENCH.x + cx * (R - 0.02), y: benchBaseY + SEAT_Y + 0.07, z: BENCH.z + cz * (R - 0.02),
        r: Math.atan2(-cx, -cz),
        exitX: BENCH.x + cx * (R - 0.88), exitZ: BENCH.z + cz * (R - 0.88), label: '모닥불 원형 벤치',
      });
    }
    for (let k = 0; k < 6; k++) {
      const p = a0 + (span * k) / 6, q = a0 + (span * (k + 1)) / 6;
      colliders.push({
        type: 'capsule', r: 0.08, maxH: 1.15,
        ax: BENCH.x + Math.cos(p) * (R + 0.3), az: BENCH.z - Math.sin(p) * (R + 0.3),
        bx: BENCH.x + Math.cos(q) * (R + 0.3), bz: BENCH.z - Math.sin(q) * (R + 0.3),
      });
    }
    for (const [ri, ro] of [[R - 0.3, R - 0.13], [R - 0.11, R + 0.06], [R + 0.08, R + 0.25]]) {
      const g = arcGeometry(ri, ro, a0, a1, 0.07);
      bb.geo(benchMat, g, 0, SEAT_Y, 0);
      g.dispose();
    }
    for (const y of [SEAT_Y + 0.32, SEAT_Y + 0.56]) {
      const g = arcGeometry(R + 0.27, R + 0.33, a0, a1, 0.16);
      bb.geo(benchMat, g, 0, y, 0);
      g.dispose();
    }
    for (const t of [0.06, 0.5, 0.94]) {
      const a = a0 + span * t, cx = Math.cos(a), cz = -Math.sin(a);
      bb.box(trimMat, 0.62, 0.08, 0.09, cx * (R - 0.02), SEAT_Y - 0.04, cz * (R - 0.02), 0, a, 0);
      for (const rLeg of [R - 0.24, R + 0.2]) bb.box(trimMat, 0.09, SEAT_Y + 0.15, 0.09, cx * rLeg, (SEAT_Y + 0.15) / 2 - 0.15, cz * rLeg, 0, a, 0);
      bb.box(trimMat, 0.07, 0.9, 0.09, cx * (R + 0.3), SEAT_Y + 0.3, cz * (R + 0.3), 0, a, 0);
    }
  }

  colliders.push({ type: 'circle', x: BENCH.x, z: BENCH.z, r: 0.62, maxH: 0.85 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.55, metalness: 0.7, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#8d9299', roughness: 0.35, metalness: 0.9 });
  const RIM_Y = 0.78, BOWL_R = 0.52;

  const bowlGeo = new THREE.SphereGeometry(BOWL_R, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  bb.geo(ironMat, bowlGeo, 0, RIM_Y, 0, 0, 0, 0, 1, 0.62, 1);
  bowlGeo.dispose();
  const rimGeo = new THREE.TorusGeometry(BOWL_R, 0.022, 8, 32);
  rimGeo.rotateX(Math.PI / 2);
  bb.geo(ironMat, rimGeo, 0, RIM_Y, 0);
  rimGeo.dispose();

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    bb.cyl(ironMat, 0.02, 0.024, 0.65, Math.cos(a) * 0.4, (RIM_Y - 0.29) / 2, Math.sin(a) * 0.4, 7, Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
  }
  const COAL_Y = RIM_Y - 0.15;
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff4a12' });
  const emberGeo = new THREE.CircleGeometry(0.42, 20);
  emberGeo.rotateX(-Math.PI / 2);
  bb.geo(emberMat, emberGeo, 0, COAL_Y - 0.03, 0);
  emberGeo.dispose();

  const coalGeo = new THREE.DodecahedronGeometry(0.06, 0);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: '#1a1412', roughness: 1, emissive: '#ff3b0a', emissiveIntensity: 1.2, flatShading: true });
    coalMaterials.push({ mat, phase: i * 2.1, speed: 0.9 + i * 0.35 });
  }
  for (let i = 0; i < 46; i++) {
    const r = 0.4 * Math.sqrt(rand()), a = rand() * Math.PI * 2;
    bb.geo(coalMaterials[i % 3].mat, coalGeo, Math.cos(a) * r, COAL_Y + rr(-0.02, 0.03), Math.sin(a) * r,
      rand() * 3, rand() * 3, rand() * 3, rr(0.7, 1.3), rr(0.5, 0.9), rr(0.7, 1.3));
  }
  coalGeo.dispose();

  for (let i = -6; i <= 6; i++) {
    const x = i * 0.075, len = 2 * Math.sqrt(BOWL_R * BOWL_R - x * x) - 0.02;
    bb.cyl(steelMat, 0.007, 0.007, len, x, RIM_Y + 0.02, 0, 5, Math.PI / 2, 0, 0);
  }
  for (const z of [-0.25, 0.25]) {
    bb.cyl(steelMat, 0.009, 0.009, 2 * Math.sqrt(BOWL_R * BOWL_R - z * z), 0, RIM_Y + 0.012, z, 5, 0, 0, Math.PI / 2);
  }

  const GRATE_TOP = RIM_Y + 0.027;
  const meatMat = new THREE.MeshBasicMaterial({ color: '#8f441e' });
  const fatMat = new THREE.MeshBasicMaterial({ color: '#dbb279' });
  const searMat = new THREE.MeshBasicMaterial({ color: '#2b140b' });
  [-0.33, -0.22, -0.11].forEach((x, s) => {
    const zBase = 0.06 - s * 0.02;
    bb.cyl(steelMat, 0.004, 0.004, 0.68, x, GRATE_TOP + 0.024, zBase, 5, Math.PI / 2, 0, 0);
    bb.cyl(trimMat, 0.011, 0.011, 0.12, x, GRATE_TOP + 0.024, zBase + 0.38, 6, Math.PI / 2, 0, 0);
    for (let i = 0; i < 7; i++) {
      const fat = i % 3 === 1;
      bb.box(fat ? fatMat : meatMat, rr(0.042, 0.052), rr(0.034, 0.042), fat ? 0.03 : 0.05,
        x, GRATE_TOP + 0.024, zBase - 0.27 + i * 0.058, rr(-0.15, 0.15), rr(-0.15, 0.15), rr(-0.4, 0.4));
    }
  });
  bb.box(fatMat, 0.26, 0.024, 0.36, 0.21, GRATE_TOP + 0.02, -0.02, 0, 0.35, 0);
  bb.box(meatMat, 0.23, 0.028, 0.33, 0.21, GRATE_TOP + 0.024, -0.02, 0, 0.35, 0);
  for (const sz of [-0.08, 0, 0.08]) bb.box(searMat, 0.2, 0.004, 0.012, 0.21, GRATE_TOP + 0.04, -0.02 + sz, 0, 0.8, 0);

  bb.build(group, { noShadow: new Set([emberMat, meatMat, fatMat, searMat]) });

  coalGlow = glowSprite('#ff6a1e', 1.9, 0.75);
  coalGlow.position.y = RIM_Y + 0.05;
  group.add(coalGlow);
  const fireLight = new THREE.PointLight('#ff7a2e', 24, 18, 2);
  fireLight.position.set(0, RIM_Y + 0.35, 0);
  group.add(fireLight);
  flickerLights.push({ light: fireLight, base: 24, amount: 0.12, speed: 3.2, phase: 0 });

  const SPARKS = 36;
  for (let i = 0; i < SPARKS; i++) {
    sparks.push({ x: rr(-0.3, 0.3), z: rr(-0.3, 0.3), phase: rand(), speed: rr(0.18, 0.4), sway: rr(0.05, 0.22), rise: rr(1.2, 2.6) });
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
  sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    map: glowTex, color: '#ffa040', size: 0.09, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  sparkPoints.frustumCulled = false;
  sparkPoints.userData.baseY = COAL_Y;
  group.add(sparkPoints);
  scene.add(group);
}

// ---------- 화로 벤치 옆 빈티지 야외 LP 턴테이블 & 진공관 오디오 부스 ----------
{
  const lpGroup = new THREE.Group();
  const ly = groundHeight(LP_BOOTH.x, LP_BOOTH.z);
  lpGroup.position.set(LP_BOOTH.x, ly, LP_BOOTH.z);
  lpGroup.rotation.y = LP_BOOTH.ry;

  const lb = createBatch();
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#4a2e1a', roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d8b263', roughness: 0.3, metalness: 0.85 });
  const tubeMat = new THREE.MeshBasicMaterial({ color: '#ffaa48' });
  const deckDarkMat = new THREE.MeshStandardMaterial({ color: '#1b1918', roughness: 0.4, metalness: 0.4 });

  // 원목 오디오 콘솔 테이블 + 바이닐 레코드 수납칸
  lb.box(stoneMat, 1.48, 0.08, 0.88, 0, 0.02, 0);
  lb.box(walnutMat, 1.32, 0.06, 0.68, 0, 0.82, 0);   // 상판
  lb.box(walnutMat, 1.24, 0.36, 0.62, 0, 0.56, 0);   // 수납 선반통
  for (const sx of [-0.56, 0.56]) for (const sz of [-0.26, 0.26]) lb.cyl(walnutMat, 0.035, 0.026, 0.42, sx, 0.2, sz, 8);
  // 꽂혀 있는 LP 재킷들
  for (let i = -4; i <= 4; i++) {
    const colMat = i % 2 === 0 ? brassMat : trimMat;
    lb.box(colMat, 0.022, 0.28, 0.3, -0.25 + i * 0.055, 0.56, 0.04, 0, 0, (i % 3 - 1) * 0.05);
  }
  // 턴테이블 베이스 & 황동 톤암 + 진공관 앰프
  lb.box(deckDarkMat, 0.52, 0.06, 0.42, -0.22, 0.88, 0.02);
  lb.cyl(brassMat, 0.012, 0.012, 0.24, 0.0, 0.935, -0.02, 6, Math.PI / 2 + 0.1, 0.38, 0); // 톤암
  lb.box(deckDarkMat, 0.42, 0.08, 0.32, 0.34, 0.89, -0.02);                               // 진공관 앰프
  for (const tx of [0.22, 0.32, 0.42, 0.5]) lb.cyl(tubeMat, 0.018, 0.018, 0.075, tx - 0.02, 0.96, -0.05, 8);
  // 좌우 빈티지 우드 혼 스피커
  for (const sx of [-0.54, 0.58]) {
    lb.box(walnutMat, 0.18, 0.28, 0.2, sx, 0.99, -0.16, 0, sx < 0 ? 0.2 : -0.2, 0);
    lb.cyl(brassMat, 0.075, 0.025, 0.1, sx, 1.04, -0.05, 12, Math.PI / 2, 0, 0);
  }
  lb.build(lpGroup, { noShadow: new Set([tubeMat]) });

  // 음악 재생 중 실제로 회전하는 흑색 12인치 바이닐 LP 판
  vinylDiscMesh = new THREE.Group();
  vinylDiscMesh.position.set(-0.24, 0.916, 0.03);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165, 0.165, 0.008, 28),
    new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.25, metalness: 0.5 }),
  );
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.01, 20),
    new THREE.MeshBasicMaterial({ color: '#e9a84f' }),
  );
  const grooveMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.011, 0.012),
    new THREE.MeshBasicMaterial({ color: '#2a1708' }),
  );
  grooveMark.position.x = 0.02;
  vinylDiscMesh.add(disc, label, grooveMark);
  lpGroup.add(vinylDiscMesh);

  const tubeGlow = glowSprite('#ffb258', 1.45, 0.65);
  tubeGlow.position.set(0.34, 1.02, -0.02);
  lpGroup.add(tubeGlow);
  scene.add(lpGroup);

  colliders.push({ type: 'circle', x: LP_BOOTH.x, z: LP_BOOTH.z, r: 0.72 });
  const frontX = LP_BOOTH.x + Math.sin(LP_BOOTH.ry) * 1.15;
  const frontZ = LP_BOOTH.z + Math.cos(LP_BOOTH.ry) * 1.15;
  interactables.push({
    id: 'turntable', kind: 'turntable', label: '💿 모닥불 옆 LP 턴테이블 열기',
    x: LP_BOOTH.x, y: ly + 0.95, z: LP_BOOTH.z, radius: 1.15,
    standX: frontX, standZ: frontZ, standR: LP_BOOTH.ry + Math.PI,
  });
}

// 디딤돌 산책로 (예배당 ↔ 화로 벤치, 화로 벤치 ↔ 2층 집 서쪽 정원문을 잇고 1개 메쉬로 병합)
{
  const sb = createBatch();
  for (let z = PATH.z0 + 0.4, i = 0; z < PATH.z1; z += 1.1, i++) {
    const x = (i % 2 ? 0.18 : -0.18) + rr(-0.06, 0.06);
    sb.cyl(stoneMat, rr(0.32, 0.44), rr(0.36, 0.46), 0.08, x, groundHeight(x, z) + 0.02, z, 9, 0, rand() * Math.PI, 0);
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const x = THREE.MathUtils.lerp(3.5, HOUSE.X0 - 0.9, t);
    const z = THREE.MathUtils.lerp(-1.2, HOUSE.WEST_DOOR.z, t) + (i % 2 ? 0.14 : -0.14);
    sb.cyl(stoneMat, rr(0.3, 0.4), rr(0.34, 0.42), 0.08, x, groundHeight(x, z) + 0.02, z, 9, 0, rand() * Math.PI, 0);
  }
  sb.build(scene, { receiveOnly: new Set([stoneMat]) });
}

// ---------- 제안 A: 입체 잔디 포기(Tuft) + 야생화 초원 믹스 ----------
const grassUniforms = { uTime: { value: 0 } };
{
  const TUFT_COUNT = isMobile ? 10000 : 18000;
  const FLOWER_COUNT = isMobile ? 900 : 1600;
  const RADIUS = 50;

  // 1) 6가닥 잎이 묶인 입체 잔디 포기 지오메트리 생성
  const blades = [];
  for (let b = 0; b < 6; b++) {
    const g = new THREE.PlaneGeometry(0.06, 0.46, 1, 2);
    g.translate(0, 0.23, 0);
    const p = g.attributes.position;
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / 0.46;
      p.setX(i, p.getX(i) * (1 - t * 0.9));
      p.setZ(i, t * t * 0.08);
      const shade = 0.36 + 0.64 * t;
      cols.set([shade, shade, shade], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    for (let i = 0; i < p.count; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);

    const ang = (b / 6) * Math.PI * 2 + rr(-0.2, 0.2);
    const dist = rr(0.02, 0.11);
    g.rotateX(rr(0.12, 0.32));
    g.rotateY(ang);
    g.translate(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    blades.push(g);
  }
  const tuftGeo = mergeGeometries(blades, false);
  for (const b of blades) b.dispose();

  const swayMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  swayMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec2 wp = instanceMatrix[3].xz;
         float gust = sin(uTime * 0.95 + wp.x * 0.22 + wp.y * 0.17) + 0.45 * sin(uTime * 2.2 + wp.x * 0.85 - wp.y * 0.6);
         float bend = position.y * position.y * 3.8;
         transformed.x += gust * 0.085 * bend;
         transformed.z += gust * 0.048 * bend;
       #endif`
    );
  };

  const grassMesh = new THREE.InstancedMesh(tuftGeo, swayMat, TUFT_COUNT);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let n = 0;
  let guard = 0;
  while (n < TUFT_COUNT && guard < TUFT_COUNT * 4) {
    guard++;
    const r = RADIUS * Math.pow(rand(), 0.58), a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isClearZone(x, z, 0)) continue;
    const rb = Math.hypot(x - BENCH.x, z - BENCH.z);
    const trodden = rb < BENCH.radius ? 0.55 : 1;
    dummy.position.set(x, groundHeight(x, z) - 0.02, z);
    dummy.rotation.set(rr(-0.14, 0.14), rand() * Math.PI * 2, rr(-0.14, 0.14));
    dummy.scale.set(rr(0.85, 1.35), rr(0.55, 1.15) * trodden, rr(0.85, 1.35));
    dummy.updateMatrix();
    grassMesh.setMatrixAt(n, dummy.matrix);
    color.setRGB(rr(0.11, 0.19), rr(0.28, 0.44), rr(0.08, 0.15));
    grassMesh.setColorAt(n, color);
    n++;
  }
  grassMesh.count = n;
  grassMesh.receiveShadow = true;
  grassMesh.computeBoundingSphere(); // 실내나 반대 방향을 볼 때는 자동으로 컬링되도록 바운딩 스피어를 계산한다
  scene.add(grassMesh);

  // 2) 야생화 (토끼풀 · 민들레 · 제비꽃) 군락 인스턴싱 (동일 non-indexed 포맷으로 통일 후 병합)
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.012, 0.28, 5).toNonIndexed();
  stemGeo.translate(0, 0.14, 0);
  const stemCols = new Float32Array(stemGeo.attributes.position.count * 3);
  for (let i = 0; i < stemCols.length; i += 3) {
    stemCols[i] = 0.25; stemCols[i + 1] = 0.52; stemCols[i + 2] = 0.22;
  }
  stemGeo.setAttribute('color', new THREE.BufferAttribute(stemCols, 3));

  const headGeo = new THREE.DodecahedronGeometry(0.048, 0);
  headGeo.scale(1.15, 0.55, 1.15);
  headGeo.translate(0, 0.28, 0);
  const headCols = new Float32Array(headGeo.attributes.position.count * 3).fill(1);
  headGeo.setAttribute('color', new THREE.BufferAttribute(headCols, 3));

  const flowerGeo = mergeGeometries([stemGeo, headGeo], false);
  stemGeo.dispose();
  headGeo.dispose();

  const flowerMesh = new THREE.InstancedMesh(flowerGeo, swayMat, FLOWER_COUNT);
  const flowerPalette = [
    new THREE.Color('#fff9e6'), // 흰 토끼풀
    new THREE.Color('#ffd95a'), // 노란 민들레
    new THREE.Color('#cbb6ff'), // 연보라 제비꽃
    new THREE.Color('#ffc9dc'), // 분홍 들꽃
  ];

  let fn = 0;
  guard = 0;
  while (fn < FLOWER_COUNT && guard < FLOWER_COUNT * 8) {
    guard++;
    const r = rr(3.5, 45), a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isClearZone(x, z, 0.15)) continue;
    // 자연스러운 꽃밭 군락 분포
    const patch = Math.sin(x * 0.28 + 0.5) * Math.cos(z * 0.26 - 0.3);
    if (patch < -0.1) continue;

    dummy.position.set(x, groundHeight(x, z) - 0.01, z);
    dummy.rotation.set(rr(-0.2, 0.2), rand() * Math.PI * 2, rr(-0.2, 0.2));
    dummy.scale.setScalar(rr(0.75, 1.35));
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(fn, dummy.matrix);
    flowerMesh.setColorAt(fn, flowerPalette[Math.floor(rand() * flowerPalette.length)]);
    fn++;
  }
  flowerMesh.count = fn;
  flowerMesh.computeBoundingSphere();
  scene.add(flowerMesh);
}

// ---------- 멀리 선 침엽수 (34그루 × 5부재 = 170 드로우콜이던 것을 InstancedMesh 2개로 압축) ----------
{
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#2a1c12' });
  const leafMat = new THREE.MeshLambertMaterial({ color: '#0f2a1c' });
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6);
  trunkGeo.translate(0, 0.7, 0);
  const coneList = [];
  for (let k = 0; k < 4; k++) {
    const cg = new THREE.ConeGeometry(1.5 - k * 0.3, 2.0, 7);
    cg.translate(0, 1.8 + k * 1.05, 0);
    coneList.push(cg);
  }
  const leavesGeo = mergeGeometries(coneList, false);
  for (const cg of coneList) cg.dispose();

  const MAX_TREES = 38;
  const trunkInst = shadowed(new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES));
  const leafInst = shadowed(new THREE.InstancedMesh(leavesGeo, leafMat, MAX_TREES));
  const dummy = new THREE.Object3D();
  let tn = 0;

  for (let i = 0; i < MAX_TREES; i++) {
    const r = rr(35, 84), a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isClearZone(x, z, 2.6)) continue;
    // 남쪽 리조트 수영장 → 큰 강 파노라마 시야(x: 6~22, z > 15)를 가리는 나무는 옆으로 살짝 비켜 심는다
    const tx = (x > 6 && x < 22 && z > 15 && z < 56) ? x + (x < 14 ? -9.5 : 9.5) : x;
    const tz = z;
    const s = rr(0.85, 1.65);
    dummy.position.set(tx, groundHeight(tx, tz) - 0.1, tz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tn, dummy.matrix);
    leafInst.setMatrixAt(tn, dummy.matrix);
    tn++;
    trees.push({ x, z });
    colliders.push({ type: 'circle', x: tx, z: tz, r: 0.3 * s });
  }
  trunkInst.count = leafInst.count = tn;
  trunkInst.computeBoundingSphere();
  leafInst.computeBoundingSphere();
  scene.add(trunkInst, leafInst);
}

// ---------- 반딧불이 ----------
const fireflies = [];
let fireflyPoints;
{
  const COUNT = 64;
  const positions = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const r = rr(3, 22), a = rand() * Math.PI * 2;
    fireflies.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: rr(0.4, 2.4), phase: rand() * 20, speed: rr(0.25, 0.6), reach: rr(0.6, 1.8) });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  fireflyPoints = new THREE.Points(geo, new THREE.PointsMaterial({
    map: glowTex, color: '#d9ff7a', size: 0.32, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  }));
  fireflyPoints.frustumCulled = false;
  scene.add(fireflyPoints);
}

// ---------- KST 실시간 낮/밤 주기 + 정반대편 보름달 동기화 ----------
const kstClockEl = document.getElementById('kst-clock');
const timeOverrideParam = new URLSearchParams(window.location.search).get('time');
const parsedTimeOverride = timeOverrideParam !== null ? parseFloat(timeOverrideParam) : NaN;

const PALETTE = {
  nightHorizon: new THREE.Color('#182c52'),
  nightZenith: new THREE.Color('#050a1c'),
  twilightHorizon: new THREE.Color('#c86d51'),
  twilightZenith: new THREE.Color('#1b2b59'),
  dayHorizon: new THREE.Color('#a4d4ff'),
  dayZenith: new THREE.Color('#2868c7'),
  nightHemiSky: new THREE.Color('#7f97dc'),
  nightHemiGround: new THREE.Color('#0c1a10'),
  dayHemiSky: new THREE.Color('#d8ecff'),
  dayHemiGround: new THREE.Color('#2d4a26'),
  moonColor: new THREE.Color('#d4e2ff'),
  sunDawnColor: new THREE.Color('#ff9d52'),
  sunNoonColor: new THREE.Color('#fff5e0'),
  windowNight: new THREE.Color('#ffc46b'),
  windowDay: new THREE.Color('#a88558'),
  lampNight: new THREE.Color('#ffd28a'),
  lampDay: new THREE.Color('#9e8868'),
};
const sunDir = new THREE.Vector3();
const moonDir = new THREE.Vector3();
const LIGHT_ANCHOR = new THREE.Vector3(2, HILL_TOP, 0); // 주광원이 비추는 중심
const skyFog = { color: new THREE.Color('#182c52'), density: 0.011 }; // 물 밖에서 쓰는 안개 값
const DAY_NIGHT_INTERVAL = 1.0; // 초: 해·달·하늘빛은 천천히 변하므로 1초에 한 번만 다시 계산한다
let dayNightTimer = Infinity;
let coalGlowBase = 0.6;
const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();
let lastClockLabel = '';
let currentHeat = 0;
let currentNightVis = 1;

function getKstHours() {
  if (Number.isFinite(parsedTimeOverride)) {
    return ((parsedTimeOverride % 24) + 24) % 24;
  }
  const kstMs = Date.now() + 9 * 3600 * 1000;
  const dayMs = ((kstMs % 86400000) + 86400000) % 86400000;
  return dayMs / 3600000;
}

function updateDayNightCycle() {
  const h = getKstHours();

  if (kstClockEl) {
    const hh = String(Math.floor(h)).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
    const label = `${hh}:${mm} KST`;
    if (label !== lastClockLabel) {
      lastClockLabel = label;
      kstClockEl.textContent = label;
    }
  }

  // 06:00 일출(+X), 12:00 정오(+Y/+Z), 18:00 일몰(-X), 00:00 자정
  const sunAngle = ((h - 6) / 24) * Math.PI * 2;
  const sunElev = Math.sin(sunAngle);
  sunDir.set(Math.cos(sunAngle), sunElev * 0.88, Math.abs(sunElev) * 0.36).normalize();

  // 보름달은 태양의 정반대편 궤도
  const moonAngle = sunAngle - Math.PI;
  const moonElev = Math.sin(moonAngle);
  moonDir.set(Math.cos(moonAngle), moonElev * 0.88, Math.abs(moonElev) * 0.36).normalize();

  sunMesh.position.copy(sunDir).multiplyScalar(380);
  sunHalo.position.copy(sunMesh.position);
  sunMesh.visible = sunHalo.visible = sunElev > -0.15;

  moonMesh.position.copy(moonDir).multiplyScalar(380);
  moonInnerHalo.position.copy(moonMesh.position);
  moonOuterHalo.position.copy(moonMesh.position);
  moonMesh.visible = moonInnerHalo.visible = moonOuterHalo.visible = moonElev > -0.15;

  const dayFactor = smoothstep(-0.08, 0.22, sunElev);
  const twilightFactor = Math.max(0, 1 - Math.abs(sunElev - 0.03) / 0.22);

  tmpColorA.copy(PALETTE.nightHorizon).lerp(PALETTE.dayHorizon, dayFactor);
  tmpColorA.lerp(PALETTE.twilightHorizon, twilightFactor * 0.78);
  tmpColorB.copy(PALETTE.nightZenith).lerp(PALETTE.dayZenith, dayFactor);
  tmpColorB.lerp(PALETTE.twilightZenith, twilightFactor * 0.45);

  skyUniforms.uHorizon.value.copy(tmpColorA);
  skyUniforms.uZenith.value.copy(tmpColorB);

  // 하늘 안개 값은 기억만 해 두고, 실제 적용은 매 프레임 applySkyFog 가 한다 (물속에서는 건드리지 않는다)
  skyFog.color.copy(tmpColorA);
  skyFog.density = THREE.MathUtils.lerp(0.011, 0.0045, dayFactor);

  hemiLight.color.copy(PALETTE.nightHemiSky).lerp(PALETTE.dayHemiSky, dayFactor);
  hemiLight.groundColor.copy(PALETTE.nightHemiGround).lerp(PALETTE.dayHemiGround, dayFactor);
  hemiLight.intensity = THREE.MathUtils.lerp(1.7, 2.1, dayFactor);

  if (sunElev > -0.02) {
    const sunStrength = smoothstep(-0.02, 0.16, sunElev);
    celestialLight.position.copy(sunDir).multiplyScalar(90).add(LIGHT_ANCHOR);
    celestialLight.color.copy(PALETTE.sunDawnColor).lerp(PALETTE.sunNoonColor, smoothstep(0.0, 0.45, sunElev));
    celestialLight.intensity = THREE.MathUtils.lerp(0.5, 3.1, sunStrength);
  } else {
    const moonStrength = smoothstep(-0.02, 0.16, moonElev);
    celestialLight.position.copy(moonDir).multiplyScalar(90).add(LIGHT_ANCHOR);
    celestialLight.color.copy(PALETTE.moonColor);
    celestialLight.intensity = THREE.MathUtils.lerp(0.65, 2.45, moonStrength);
  }

  renderer.toneMappingExposure = THREE.MathUtils.lerp(1.5, 1.06, dayFactor);

  const nightVis = 1 - smoothstep(-0.12, 0.1, sunElev);
  currentNightVis = nightVis;
  env.nightVis = nightVis;
  scenery.setLight({ sunDir, moonDir, sunElev, moonElev, dayFactor, twilightFactor, nightVis });
  waterUniforms.uNightVis.value = nightVis;
  starUniforms.uOpacity.value = nightVis;
  stars.visible = nightVis > 0.01;
  moonInnerHalo.material.opacity = 0.18 + 0.35 * nightVis;
  moonOuterHalo.material.opacity = 0.12 + 0.38 * nightVis;

  fireflyPoints.material.opacity = 0.9 * nightVis;
  fireflyPoints.visible = nightVis > 0.05;

  windowMat.color.copy(PALETTE.windowDay).lerp(PALETTE.windowNight, nightVis);
  for (const glow of exteriorGlows) glow.material.opacity = 0.02 + 0.2 * nightVis;
  if (lampGlassMat) lampGlassMat.color.copy(PALETTE.lampDay).lerp(PALETTE.lampNight, nightVis);
  if (lanternGlowSprite) lanternGlowSprite.material.opacity = 0.08 + 0.72 * nightVis;
  if (lanternFlickerEntry) lanternFlickerEntry.base = 2 + 12 * nightVis;
  coalGlowBase = 0.25 + 0.35 * nightVis;
  if (poolUnderLight) poolUnderLight.intensity = 2.0 + 11.0 * nightVis;
  house.setNight(nightVis);
}


// 매 프레임 해야 하는 가벼운 부분: 물 밖 안개 적용, 숯불 빛의 일렁임
function applySkyFog() {
  if (document.body.classList.contains('underwater')) return;
  scene.fog.color.copy(skyFog.color);
  scene.fog.density = skyFog.density;
}

const clock = new THREE.Clock();

// ---------- 카메라 조작 ----------
const controls = new OrbitControls(camera, canvas);
controls.target.set(5, HILL_TOP + 2.4, -2);
camera.position.set(14.5, HILL_TOP + 5.2, 23.0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 6;
controls.maxDistance = 48;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.65;
controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 0.22;
controls.update();

let game = null;
runLobby().then(async (profile) => {
  const created = await createGame({
    scene, camera, canvas, fx, env, groundHeight, walkHeight, ceilingAbove,
    colliders, trees, seats, beds, interactables, interiors, house, chapelPortals, pool: POOL,
    vinylDiscMesh,
    launchMeteor,
    river: { bankZ: riverNorthBankZ, waterY: SCENERY.WATER_Y, volume: SCENERY.RIVER_SOUND_VOLUME, near: SCENERY.RIVER_SOUND_NEAR, far: SCENERY.RIVER_SOUND_FAR },
    inPool: (x, z) => x > POOL.minX - 0.8 && x < POOL.maxX + 0.8 && z > POOL.minZ - 0.8 && z < POOL.maxZ + 0.8,
  }, profile);
  controls.enabled = false;
  controls.dispose();
  // OrbitControls.dispose() 가 캔버스에 인라인 touch-action: auto 를 써넣어 CSS 의 none 을 덮어쓴다.
  // 그대로 두면 모바일에서 한 손가락 드래그·핀치를 브라우저가 가져가므로 다시 none 으로 되돌린다.
  canvas.style.touchAction = 'none';
  document.body.classList.add('playing');
  game = created;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  starUniforms.uPixelRatio.value = renderer.getPixelRatio();
  syncFxViewport();
  scenery.setPixelRatio(renderer.getPixelRatio());
});

// ---------- 애니메이션 ----------
let worldTime = 0;
// 한 프레임만큼 세계를 진행하고 그린다
function advance(dt) {
  worldTime += dt;
  const t = worldTime;
  starUniforms.uTime.value = t;
  grassUniforms.uTime.value = t;
  waterUniforms.uTime.value = t;

  let heat = 0;
  for (const c of coalMaterials) {
    const w = 0.5 + 0.5 * Math.sin(t * c.speed + c.phase);
    c.mat.emissiveIntensity = 0.7 + w * 1.5;
    heat += w / coalMaterials.length;
  }
  currentHeat = heat;

  dayNightTimer += dt;
  if (dayNightTimer >= DAY_NIGHT_INTERVAL) {
    dayNightTimer = 0;
    updateDayNightCycle();
  }
  applySkyFog();
  if (coalGlow) coalGlow.material.opacity = coalGlowBase + currentHeat * 0.25;

  // 유성우 갱신
  for (const s of shootingStars) {
    if (!s.active) {
      if (s.skill || currentNightVis < 0.35) continue;
      s.cooldown -= dt;
      if (s.cooldown <= 0) {
        s.active = true;
        s.age = 0;
        s.duration = rr(0.85, 1.35);
        const a = rand() * Math.PI * 2;
        const r = rr(140, 260);
        s.start.set(Math.cos(a) * r, rr(170, 280), Math.sin(a) * r);
        s.vel.set(rr(-140, 140), rr(-95, -55), rr(-140, 140));
      }
      continue;
    }
    s.age += dt;
    if (s.age >= s.duration || (!s.forced && currentNightVis < 0.2)) {
      s.active = false;
      s.forced = false;
      s.mat.opacity = 0;
      s.cooldown = rr(10, 22);
      continue;
    }
    const prog = s.age / s.duration;
    const headT = s.age;
    const tailT = Math.max(0, s.age - 0.16);
    const arr = s.geo.attributes.position.array;
    arr[0] = s.start.x + s.vel.x * tailT;
    arr[1] = s.start.y + s.vel.y * tailT;
    arr[2] = s.start.z + s.vel.z * tailT;
    arr[3] = s.start.x + s.vel.x * headT;
    arr[4] = s.start.y + s.vel.y * headT;
    arr[5] = s.start.z + s.vel.z * headT;
    s.geo.attributes.position.needsUpdate = true;
    s.mat.opacity = Math.sin(prog * Math.PI) * 0.85 * (s.forced ? Math.max(currentNightVis, 0.6) : currentNightVis);
  }

  for (const f of flickerLights) {
    const n = Math.sin(t * f.speed + f.phase) * 0.5 + Math.sin(t * f.speed * 2.7 + f.phase * 3.1) * 0.3 + Math.sin(t * f.speed * 5.3) * 0.2;
    f.light.intensity = f.base * (1 + n * f.amount);
  }
  const sp = sparkPoints.geometry.attributes.position;
  sparks.forEach((k, i) => {
    const life = (t * k.speed + k.phase) % 1;
    sp.setXYZ(i,
      k.x * (1 - life * 0.5) + Math.sin(t * 2.1 + i) * k.sway * life,
      sparkPoints.userData.baseY + life * k.rise,
      k.z * (1 - life * 0.5) + Math.cos(t * 1.7 + i * 1.3) * k.sway * life);
  });
  sp.needsUpdate = true;

  // 낮 시간(fireflyPoints.visible === false)에는 반딧불이 지형 높이 연산과 GPU 업로드를 생략한다
  if (fireflyPoints.visible) {
    const fp = fireflyPoints.geometry.attributes.position;
    fireflies.forEach((f, i) => {
      const s = t * f.speed + f.phase;
      const x = f.x + Math.sin(s) * f.reach, z = f.z + Math.cos(s * 0.8) * f.reach;
      fp.setXYZ(i, x, groundHeight(x, z) + f.h + Math.sin(s * 1.7) * 0.35, z);
    });
    fp.needsUpdate = true;
  }

  house.update(t);
  scenery.update(t, document.body.classList.contains('underwater'));
  if (game) game.update(dt);
  else controls.update();
  fx.update(dt);
  renderer.render(scene, camera);
  if (debugHud) debugHud.update(`입자 ${fx.particleCount}`);
}

let lobbySkip = 0;
let fpsAcc = 0, fpsFrames = 0;
function frame() {
  requestAnimationFrame(frame);
  const rawDt = Math.min(clock.getDelta(), 0.05);
  // 로비 선택 화면이 떠 있는 동안에는 뒤쪽 흐린 배경을 약 20fps로만 갱신해 입장 전 발열을 막는다
  if (!game && document.body.classList.contains('in-lobby')) {
    lobbySkip = (lobbySkip + 1) % 3;
    if (lobbySkip !== 0) return;
  } else if (isMobile && rawDt > 0) {
    // 모바일 오토 리미터: 프레임이 떨어질 때만 해상도 배율을 살짝 낮추고 여유가 생기면 복구한다
    fpsAcc += rawDt;
    fpsFrames++;
    if (fpsAcc >= 2.5) {
      const avgFps = fpsFrames / fpsAcc;
      fpsAcc = 0;
      fpsFrames = 0;
      const targetMax = avgFps < 46 ? 1.65 : avgFps > 57 ? 2.25 : maxPixelRatio;
      if (targetMax !== maxPixelRatio) {
        maxPixelRatio = targetMax;
        const nextPr = Math.min(window.devicePixelRatio, maxPixelRatio);
        renderer.setPixelRatio(nextPr);
        starUniforms.uPixelRatio.value = nextPr;
        scenery.setPixelRatio(nextPr);
        syncFxViewport();
      }
    }
  }
  advance(rawDt);
}
frame();

// ?debug=1 일 때만: 자동 검증용으로 내부 상태를 창에 걸어 둔다
if (debugHud) {
  window.__cw = {
    renderer, scene, camera, fx, colliders, floors, trees, groundHeight,
    get game() { return game; },
    // 화면이 가려져 있어 브라우저가 프레임을 멈춘 상태에서도 n프레임을 직접 진행한다
    step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) advance(dt); },
  };
}
