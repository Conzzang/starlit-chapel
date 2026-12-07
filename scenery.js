// 원경 배경: 북쪽의 알프스풍 설산 산맥과 남쪽의 큰 강. 둘 다 걸어갈 수 없는 배경이다.
//  - 전부 코드로 만든다(텍스처 파일 없음). 조명을 추가하지 않고, 그림자를 드리우지도 받지도 않는다.
//  - 풀·꽃·나무·별은 main.js 의 시드 난수(rand)를 순서대로 써서 배치되므로, 여기서는 반드시 별도의 난수(random)를 쓴다.
//  - 장면 안개(FogExp2)는 300m 밖을 지워 버리므로 배경 재질은 안개를 받지 않고, 셰이더에서 직접
//    "아래쪽·먼 능선일수록 지평선 색에 물드는" 공기 원근감을 낸다.
//  - 드로우콜: 산과 구릉 1 + 강물 1 + 건너편 숲 1 + 갈대 1 + 마을 불빛 1 = 5
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ===== 조정할 수 있는 수치 =====
export const SCENERY = {
  // --- 산 ---
  MAIN_PEAK_HEIGHT: 178,   // 예배당 십자가 뒤 주봉의 높이(m)
  PEAK_HEIGHT_SCALE: 1.0,  // 뒤 능선(만년설) 전체 높이 배율
  BACK_RADIUS: 390,        // 만년설 능선까지의 거리(m)
  MID_RADIUS: 335,         // 회색 암벽 능선
  FRONT_RADIUS: 285,       // 앞 침엽수 구릉 (남쪽으로 가면 SOUTH_RADIUS 로 다가온다)
  SOUTH_RADIUS: 264,       // 강 건너편 구릉 (밑동은 이보다 62m 안쪽에서 시작한다)
  SNOW_LINE: 88,           // 이 높이(m) 위는 눈
  HAZE: [0.1, 0.22, 0.34], // 능선별 기본 안개 물듦 [앞, 가운데, 뒤] (클수록 지평선 색에 묻힌다)
  ALPENGLOW: 0.85,         // 일출·일몰 때 설산이 분홍·주황으로 물드는 세기
  MOON_SNOW: 0.5,          // 밤에 달빛을 받은 눈의 밝기
  // --- 강 ---
  RIVER_Z: 128,            // 강 중심선의 남북 위치(m, +가 남쪽)
  RIVER_HALF_WIDTH: 35,    // 강 폭의 절반(m) → 폭 약 70m
  RIVER_MEANDER: 13,       // 굽이치는 폭(m)
  WATER_Y: -2.2,           // 수면 높이(m). 언덕 꼭대기가 6
  FLOW_SPEED: 1.0,         // 물결이 흐르는 빠르기 배율
  SUN_GLINT: 1.0,          // 햇빛 윤슬 세기
  MOON_GLINT: 0.75,        // 달빛 윤슬 세기
  VILLAGE_LIGHTS: 38,      // 강 건너 마을 불빛 개수
  FAR_TREES: 430,          // 강 건너편 침엽수 그루 수
  REEDS: 280,              // 강둑 갈대 포기 수
  // --- 강물 소리 ---
  RIVER_SOUND_VOLUME: 0.5, // 강물 소리 크기 (0 이면 끔)
  RIVER_SOUND_NEAR: 34,    // 강둑에서 이 거리(m) 안이면 가장 크게
  RIVER_SOUND_FAR: 78,     // 이 거리(m)보다 멀면 들리지 않는다
};

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;

// 배경 전용 난수 (main.js 의 rand 와 완전히 분리)
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 강의 모양 (지형·물·소리가 함께 쓴다) ----------
// 강 중심선의 z. 완만하게 굽이치고, 양 끝(|x| > 150)은 남쪽으로 휘어 구릉 뒤로 사라진다.
export function riverCenterZ(x) {
  const bend = Math.max(0, Math.abs(x) - 150);
  return SCENERY.RIVER_Z + SCENERY.RIVER_MEANDER * Math.sin(x * 0.011 + 0.5) + 5 * Math.sin(x * 0.027 + 2.1) + 0.006 * bend * bend;
}
const riverHalfWidth = (x) => SCENERY.RIVER_HALF_WIDTH + 4 * Math.sin(x * 0.019 + 1.0);
// 강가까지의 거리(m). 음수면 물속.
export function riverDistance(x, z) {
  return Math.abs(z - riverCenterZ(x)) - riverHalfWidth(x);
}
// 그 x 에서 북쪽 강둑(물가)의 z: 강물 소리가 나는 자리
export const riverNorthBankZ = (x) => riverCenterZ(x) - riverHalfWidth(x);

// 지형 수정: 강 자리를 수면 아래로 깎고 완만한 강둑을 만든다.
// 중심에서 52m 안(이동 구역과 그 주변)은 절대 건드리지 않고, 52~74m 에서 서서히 섞인다.
export function carveRiver(x, z, h) {
  if (z < 30) return h;
  const r = Math.hypot(x, z);
  if (r <= 52) return h;
  const d = riverDistance(x, z);
  if (d > 46) return h;
  const far = smoothstep(52, 74, r);
  const target = d < 0
    ? SCENERY.WATER_Y - 0.25 - 1.6 * smoothstep(0, -14, d)     // 강바닥
    : SCENERY.WATER_Y + 0.25 + d * 0.075;                      // 물가에서 완만하게 오르는 강둑
  const weight = (d < 6 ? 1 : 1 - smoothstep(6, 46, d)) * far;
  return lerp(h, target, weight);
}
// 땅 색: 물가는 자갈빛, 강바닥은 어둡게 (0 = 원래 풀색, 1 = 자갈)
export function riverGravel(x, z) {
  if (z < 60) return 0;
  const d = riverDistance(x, z);
  return 1 - smoothstep(1.5, 9, d);
}

// ---------- 산·구릉 재질 ----------
// 정점 색 + 면마다 다른 음영(로우폴리) + 해·달 방향 조명 + 알펜글로우 + 공기 원근감
function makeTerrainMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexColors: true,
    fog: false,
    vertexShader: `
      attribute float aSnow; attribute float aHaze;
      varying vec3 vColor; varying vec3 vNormal; varying float vSnow; varying float vHaze; varying vec3 vWorld;
      void main() {
        vColor = color; vSnow = aSnow;
        vec4 world = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          world = instanceMatrix * world;
          vHaze = 0.12;
          vNormal = normalize(mat3(instanceMatrix) * normal);
        #else
          vHaze = aHaze;
          vNormal = normal;
        #endif
        world = modelMatrix * world;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uMoonDir;
      uniform vec3 uSunColor; uniform float uSun; uniform float uMoon; uniform float uAmbient;
      uniform float uTwilight; uniform float uNight; uniform float uAlpenglow; uniform float uMoonSnow;
      uniform float uSubmerge; uniform vec3 uWaterFog;
      varying vec3 vColor; varying vec3 vNormal; varying float vSnow; varying float vHaze; varying vec3 vWorld;
      void main() {
        vec3 n = normalize(vNormal);
        float sun = max(dot(n, uSunDir), 0.0);
        float moon = max(dot(n, uMoonDir), 0.0);
        vec3 lit = vColor * (uAmbient + uSunColor * sun * uSun);
        // 달빛: 눈은 푸르스름하게 빛나고, 숲과 바위는 실루엣에 가깝게 남는다
        lit += vColor * vec3(0.55, 0.68, 1.0) * (0.25 + 0.75 * moon) * uMoon * mix(0.35, uMoonSnow * 2.0, vSnow);
        // 알펜글로우: 해 뜰 녘·질 녘에 높은 눈이 분홍·주황으로 물든다
        float glowFace = 0.35 + 0.65 * max(dot(n, normalize(uSunDir + vec3(0.0, 0.35, 0.0))), 0.0);
        lit += vSnow * uTwilight * uAlpenglow * vec3(1.0, 0.42, 0.34) * glowFace * smoothstep(40.0, 150.0, vWorld.y);
        // 공기 원근감: 먼 능선일수록, 아래쪽일수록 지평선 색에 물든다
        float haze = clamp(vHaze + 0.38 * (0.35 + vHaze * 1.9) * (1.0 - smoothstep(0.0, 70.0, vWorld.y)), 0.0, 0.92); // 가까운 구릉은 덜 물든다
        vec3 col = mix(lit, uHorizon, haze);
        col = mix(col, uWaterFog, uSubmerge); // 물속 시점에서는 물빛에 잠긴다
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// deps: { scene, groundHeight(강까지 반영된 최종 지형), skyUniforms, pixelRatio }
// withRiver: false 면 산과 구릉만 만든다
export function buildScenery({ scene, groundHeight, skyUniforms, pixelRatio, withRiver = true }) {
  const random = mulberry32(20261117);
  const rr = (a, b) => a + random() * (b - a);
  const group = new THREE.Group();
  group.name = 'scenery';

  // 낮밤에 따라 main.js 가 채워 주는 값 (setLight)
  const shared = {
    uHorizon: skyUniforms.uHorizon, uZenith: skyUniforms.uZenith, // 하늘과 같은 색 객체를 함께 쓴다
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uSunColor: { value: new THREE.Color('#fff2dc') },
    uSun: { value: 1 }, uMoon: { value: 0 }, uAmbient: { value: 0.5 },
    uTwilight: { value: 0 }, uNight: { value: 0 },
    uAlpenglow: { value: SCENERY.ALPENGLOW }, uMoonSnow: { value: SCENERY.MOON_SNOW },
    uSubmerge: { value: 0 }, uWaterFog: { value: new THREE.Color('#0b4f6c') },
    uTime: { value: 0 },
    uSunGlint: { value: 0 }, uMoonGlint: { value: 0 },
    uPixelRatio: { value: pixelRatio },
  };
  const terrainMaterial = makeTerrainMaterial(shared);

  // =====================================================================
  // 1. 산맥: 능선 세 겹 (앞: 침엽수 구릉 · 가운데: 회색 암벽 · 뒤: 만년설)
  //    phi: 정북(-z)을 0 으로, 동쪽(+x)이 +90°, 서쪽이 -90° 인 방위각
  // =====================================================================
  const noiseSet = (count, freq0, freqStep) => Array.from({ length: count }, (_, i) => ({ f: freq0 + i * freqStep + rr(-0.4, 0.4), p: rr(0, Math.PI * 2), a: 1 / (i + 1.4) }));
  const noise = (set, phi) => set.reduce((sum, n) => sum + Math.sin(phi * n.f + n.p) * n.a, 0);
  const tent = (phi, at, width, amp, sharp = 1.6) => amp * Math.pow(Math.max(0, 1 - Math.abs(phi - at) / width), sharp);

  // 뒤 능선: 봉우리마다 높이·폭이 달라 실루엣에 리듬이 생긴다. 정북(예배당 십자가 뒤)에 주봉.
  const backNoise = noiseSet(5, 7, 6.3);
  const backPeaks = [
    { at: 0.0, w: 0.2, a: SCENERY.MAIN_PEAK_HEIGHT - 72, s: 1.35 }, // 주봉
    { at: 0.085, w: 0.1, a: 46, s: 1.8 },                            // 주봉의 어깨
  ];
  for (const side of [-1, 1]) {
    let at = 0.24;
    while (at < 1.45) {
      backPeaks.push({ at: side * (at + rr(-0.03, 0.03)), w: rr(0.07, 0.15), a: rr(28, 86) * (1 - at * 0.28), s: rr(1.3, 2.1) });
      at += rr(0.13, 0.24);
    }
  }
  const tall = (phi) => smoothstep(92 * DEG, 46 * DEG, Math.abs(phi)); // 동·서로 갈수록 낮아져 해·달이 뜨고 지는 쪽을 가리지 않는다
  const backHeight = (phi) => SCENERY.PEAK_HEIGHT_SCALE * tall(phi) * (72 + backPeaks.reduce((s, p) => s + tent(phi, p.at, p.w, p.a, p.s), 0) + noise(backNoise, phi) * 9);

  const midNoise = noiseSet(5, 9, 7.7);
  const midPeaks = [];
  for (let at = -1.5; at < 1.5; at += rr(0.14, 0.26)) midPeaks.push({ at, w: rr(0.06, 0.13), a: rr(12, 44), s: rr(1.2, 1.9) });
  const midHeight = (phi) => smoothstep(104 * DEG, 50 * DEG, Math.abs(phi)) * (40 + midPeaks.reduce((s, p) => s + tent(phi, p.at, p.w, p.a, p.s), 0) + noise(midNoise, phi) * 8) + 4;

  // 앞 구릉은 한 바퀴를 다 두른다: 북쪽은 숲 구릉, 동·서는 낮은 구릉, 남쪽은 강 건너편 구릉
  const frontNoise = noiseSet(6, 11, 9.1);
  const south = (phi) => smoothstep(108 * DEG, 150 * DEG, Math.abs(phi));
  const frontHeight = (phi) => 7 + (noise(frontNoise, phi) + 1) * 3.2
    + smoothstep(104 * DEG, 44 * DEG, Math.abs(phi)) * (17 + (noise(frontNoise, phi * 1.7 + 3) + 1) * 8)
    + south(phi) * (9 + (noise(frontNoise, phi * 1.3 + 7) + 1) * 6);
  const frontRadius = (phi) => lerp(SCENERY.FRONT_RADIUS, SCENERY.SOUTH_RADIUS, south(phi));

  const FOREST = [[0.07, 0.17, 0.11], [0.09, 0.21, 0.13], [0.06, 0.14, 0.1]];
  const ROCK = [[0.36, 0.38, 0.42], [0.43, 0.45, 0.49], [0.3, 0.32, 0.37]];
  const SNOW = [[0.93, 0.95, 0.99], [0.86, 0.9, 0.97]];
  const pick = (list) => list[Math.floor(random() * list.length)];

  const positions = [], colors = [], snows = [], hazes = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();

  // 능선 하나를 띠 모양 메쉬로 만든다. rows: [중심 쪽(-)·바깥 쪽(+)으로의 거리, 높이 비율]
  function addRidge({ radius, height, phi0, phi1, steps, rows, jitter, haze, paint }) {
    const grid = [];
    for (let i = 0; i <= steps; i++) {
      const phi = lerp(phi0, phi1, i / steps);
      const h = height(phi), r0 = typeof radius === 'function' ? radius(phi) : radius;
      const column = rows.map(([offset, factor], j) => {
        const inner = j > 0 && j < rows.length - 1;
        const r = r0 + offset + (inner ? rr(-jitter, jitter) : 0);
        const wobble = inner ? rr(-0.012, 0.012) : 0; // 방위각을 조금씩 흔들어 능선이 지그재그로 꺾이게 한다
        const y = factor < 0 ? -16 : h * factor * (inner ? rr(0.88, 1.1) : 1);
        return [Math.sin(phi + wobble) * r, y, -Math.cos(phi + wobble) * r];
      });
      grid.push(column);
    }
    const tri = (a, b, c) => {
      va.fromArray(a); vb.fromArray(b); vc.fromArray(c);
      const normal = ab.subVectors(vb, va).cross(ac.subVectors(vc, va)).normalize();
      if (normal.y < 0) { [b, c] = [c, b]; normal.negate(); } // 윗면이 항상 바깥을 보게
      const [rgb, snow] = paint((a[1] + b[1] + c[1]) / 3, normal.y);
      const shade = rr(0.9, 1.08); // 면마다 살짝 다른 밝기
      for (const v of [a, b, c]) {
        positions.push(v[0], v[1], v[2]);
        colors.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade);
        snows.push(snow);
        hazes.push(haze);
      }
    };
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < rows.length - 1; j++) {
        const p00 = grid[i][j], p10 = grid[i + 1][j], p01 = grid[i][j + 1], p11 = grid[i + 1][j + 1];
        if ((i + j) % 2) { tri(p00, p10, p11); tri(p00, p11, p01); } else { tri(p00, p10, p01); tri(p10, p11, p01); }
      }
    }
  }

  // 뒤: 만년설 봉우리. 높은 곳과 경사가 완만한 곳에 눈이 쌓이고, 가파른 면은 바위가 드러난다.
  addRidge({
    radius: SCENERY.BACK_RADIUS, height: backHeight, phi0: -112 * DEG, phi1: 112 * DEG, steps: 190, jitter: 9, haze: SCENERY.HAZE[2],
    rows: [[-95, -1], [-78, 0.12], [-58, 0.36], [-38, 0.62], [-18, 0.86], [0, 1], [24, 0.6], [60, 0.05]],
    paint(y, slope) {
      const line = SCENERY.SNOW_LINE + rr(-12, 12);
      if (y > line + 34 || (y > line && slope > 0.42) || (y > line - 22 && slope > 0.66)) return [pick(SNOW), 1];
      if (y < 30) return [pick(FOREST), 0];
      return [pick(ROCK), 0];
    },
  });
  // 가운데: 회색 암벽 능선. 아래는 숲, 높은 완경사에만 잔설.
  addRidge({
    radius: SCENERY.MID_RADIUS, height: midHeight, phi0: -122 * DEG, phi1: 122 * DEG, steps: 170, jitter: 8, haze: SCENERY.HAZE[1],
    rows: [[-75, -1], [-58, 0.16], [-38, 0.5], [-17, 0.84], [0, 1], [22, 0.55], [50, 0.05]],
    paint(y, slope) {
      if (y > 74 + rr(-8, 8) && slope > 0.5) return [pick(SNOW), 1];
      if (y < 26 + rr(-6, 6)) return [pick(FOREST), 0];
      return [pick(ROCK), 0];
    },
  });
  // 앞: 짙은 침엽수림 구릉 (한 바퀴). 땅 메쉬가 ±250m 에서 끝나는 경계를 밑동이 덮는다.
  addRidge({
    radius: frontRadius, height: frontHeight, phi0: -Math.PI, phi1: Math.PI, steps: 230, jitter: 6, haze: SCENERY.HAZE[0],
    rows: [[-62, -1], [-44, 0.2], [-26, 0.58], [-10, 0.9], [0, 1], [18, 0.5], [42, 0.05]],
    paint: () => [pick(FOREST), 0],
  });

  const mountainGeo = new THREE.BufferGeometry();
  mountainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mountainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mountainGeo.setAttribute('aSnow', new THREE.Float32BufferAttribute(snows, 1));
  mountainGeo.setAttribute('aHaze', new THREE.Float32BufferAttribute(hazes, 1));
  mountainGeo.computeVertexNormals(); // 인덱스가 없는 지오메트리라 면마다 따로 계산된다 → 로우폴리 음영
  const mountains = new THREE.Mesh(mountainGeo, terrainMaterial);
  mountains.frustumCulled = false;
  group.add(mountains);

  // =====================================================================
  // 2. 큰 강
  // =====================================================================
  const WY = SCENERY.WATER_Y;
  if (withRiver) {
  {
    // 물: 중심선을 따라가는 띠. 한 방향(동쪽)으로 흐르는 물결, 하늘색 반사, 해·달 쪽으로 길게 놓이는 윤슬.
    const X0 = -340, X1 = 340, NX = 85, NT = 4;
    const geo = new THREE.PlaneGeometry(1, 1, NX, NT);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, t = p.getY(i) * 2; // u: 0~1 (서→동), t: -1~1 (북→남)
      const x = lerp(X0, X1, u);
      p.setXYZ(i, x, WY, riverCenterZ(x) + t * (riverHalfWidth(x) + 9));
    }
    geo.computeBoundingSphere();
    const water = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...shared, uFlow: { value: SCENERY.FLOW_SPEED } },
      fog: false, side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uFlow;
        uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunDir; uniform vec3 uMoonDir;
        uniform float uSunGlint; uniform float uMoonGlint; uniform float uNight;
        uniform float uSubmerge; uniform vec3 uWaterFog;
        varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // 빛(해 또는 달)의 방위 쪽으로 길게 놓이는 반짝임의 길
        float glintPath(vec2 fromCam, vec3 lightDir, vec2 p, float t) {
          vec2 az = normalize(lightDir.xz + vec2(0.0, 0.0001));
          float along = max(dot(fromCam, az), 0.0);
          float path = pow(along, 26.0) + 0.35 * pow(along, 6.0);
          // 물결을 따라 흘러가며 켜졌다 꺼지는 잔 반짝임
          vec2 cell = floor(vec2(p.x * 0.55 - t * 0.9, p.y * 1.1));
          float seed = hash(cell);
          float twinkle = smoothstep(0.72, 1.0, sin(t * (1.5 + seed * 3.0) + seed * 40.0) * 0.5 + 0.5);
          float streak = 0.5 + 0.5 * sin(p.x * 0.8 - t * 1.6 + sin(p.y * 0.7) * 2.0);
          return path * (0.18 + 0.5 * streak * streak + 1.3 * twinkle * step(0.45, seed));
        }
        void main() {
          vec2 p = vWorld.xz;
          float t = uTime * uFlow;
          // 동쪽(+x)으로 흘러가는 물결 세 겹
          float w1 = sin(p.x * 0.33 - t * 1.25 + sin(p.y * 0.19) * 1.6);
          float w2 = sin(p.x * 0.85 - t * 2.0 + p.y * 0.55);
          float w3 = sin(p.y * 1.2 + p.x * 0.22 - t * 0.75);
          vec3 n = normalize(vec3(0.085 * w1 + 0.05 * w2, 1.0, 0.06 * w3 + 0.04 * w2));
          vec3 toCam = cameraPosition - vWorld;
          float dist = length(toCam);
          vec3 v = toCam / dist;
          vec3 r = reflect(-v, n);
          float fresnel = pow(1.0 - max(dot(v, n), 0.0), 3.0);
          vec3 sky = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.45));
          vec3 deep = mix(vec3(0.05, 0.24, 0.31), vec3(0.025, 0.07, 0.14), uNight);
          vec3 col = mix(deep, sky, 0.3 + 0.62 * fresnel);
          col += (w1 * w2) * 0.012; // 잔물결의 명암
          vec2 fromCam = normalize(p - cameraPosition.xz);
          col += vec3(1.0, 0.93, 0.76) * uSunGlint * glintPath(fromCam, uSunDir, p, t);
          col += vec3(0.72, 0.82, 1.0) * uMoonGlint * glintPath(fromCam, uMoonDir, p, t);
          col = mix(col, uHorizon, clamp(dist / 900.0, 0.0, 0.3)); // 멀수록 지평선 색에 살짝 물든다 (밤에도 새까맣게 묻히지 않는다)
          col = mix(col, uWaterFog, uSubmerge);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    water.frustumCulled = false;
    group.add(water);
  }

  // 강 건너편 침엽수 실루엣 (인스턴싱): 바다가 아니라 강으로 읽히게 한다
  {
    const cones = [];
    for (const [radius, height, y] of [[1.0, 1.5, 1.0], [0.78, 1.4, 1.75], [0.52, 1.3, 2.5]]) {
      const cone = new THREE.ConeGeometry(radius, height, 6).toNonIndexed();
      cone.translate(0, y, 0);
      cone.deleteAttribute('uv');
      const tone = 0.8 + y * 0.12;
      const c = new Float32Array(cone.attributes.position.count * 3);
      for (let i = 0; i < c.length; i += 3) { c[i] = 0.06 * tone; c[i + 1] = 0.16 * tone; c[i + 2] = 0.1 * tone; }
      cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
      cones.push(cone);
    }
    const treeGeo = mergeGeometries(cones, false);
    treeGeo.computeVertexNormals();
    const trees = new THREE.InstancedMesh(treeGeo, terrainMaterial, SCENERY.FAR_TREES);
    const dummy = new THREE.Object3D();
    let n = 0;
    for (let guard = 0; n < SCENERY.FAR_TREES && guard < SCENERY.FAR_TREES * 6; guard++) {
      const x = rr(-238, 238);
      const z = riverCenterZ(x) + riverHalfWidth(x) + 5 + Math.pow(random(), 1.5) * 60; // 물가에 가까울수록 빽빽하게
      if (z > 242 || Math.hypot(x, z) > SCENERY.SOUTH_RADIUS - 60) continue; // 구릉 밑동에 묻히는 자리는 건너뛴다
      const s = rr(2.2, 3.6);
      dummy.position.set(x, groundHeight(x, z) - 0.3, z);
      dummy.rotation.y = rr(0, Math.PI);
      dummy.scale.set(s, s * rr(0.9, 1.25), s);
      dummy.updateMatrix();
      trees.setMatrixAt(n++, dummy.matrix);
    }
    trees.count = n;
    trees.frustumCulled = false;
    group.add(trees);

    // 이쪽 강둑의 갈대: 가는 잎 세 가닥
    const blades = [];
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.ConeGeometry(0.06, 1, 3).toNonIndexed();
      blade.translate(0, 0.5, 0);
      blade.rotateZ((i - 1) * 0.22);
      blade.rotateY(i * 2.1);
      blade.deleteAttribute('uv');
      const c = new Float32Array(blade.attributes.position.count * 3);
      for (let k = 0; k < c.length; k += 3) { c[k] = 0.42 - i * 0.05; c[k + 1] = 0.44; c[k + 2] = 0.2; }
      blade.setAttribute('color', new THREE.BufferAttribute(c, 3));
      blades.push(blade);
    }
    const reedGeo = mergeGeometries(blades, false);
    reedGeo.computeVertexNormals();
    const reeds = new THREE.InstancedMesh(reedGeo, terrainMaterial, SCENERY.REEDS);
    n = 0;
    while (n < SCENERY.REEDS) {
      const x = rr(-170, 170) + rr(-6, 6);
      const side = random() < 0.8 ? -1 : 1; // 대부분 이쪽(북쪽) 강둑
      const z = riverCenterZ(x) + side * (riverHalfWidth(x) + rr(-1.5, 4.5));
      const s = rr(1.5, 2.8);
      dummy.position.set(x, Math.max(groundHeight(x, z), WY) - 0.1, z);
      dummy.rotation.set(0, rr(0, Math.PI * 2), 0);
      dummy.scale.set(s * 0.9, s, s * 0.9);
      dummy.updateMatrix();
      reeds.setMatrixAt(n++, dummy.matrix);
    }
    reeds.frustumCulled = false;
    group.add(reeds);
  }

  // 강 건너 마을 불빛과 물에 비친 그림자: 밤에만 보인다
  {
    const count = SCENERY.VILLAGE_LIGHTS;
    const pos = new Float32Array(count * 2 * 3), phase = new Float32Array(count * 2), kind = new Float32Array(count * 2);
    // 마을은 강 건너 구릉의 비탈에 있다 (물가 숲보다 높아서 나무에 가리지 않는다)
    const centers = [Math.PI - 0.27, Math.PI + 0.06, Math.PI + 0.33];
    for (let i = 0; i < count; i++) {
      const phi = centers[i % centers.length] + rr(-0.1, 0.1) + rr(-0.04, 0.04);
      const offset = rr(-46, -14); // 능선 꼭대기에서 안쪽으로 내려온 거리
      const r = frontRadius(phi) + offset - 2.5;
      const x = Math.sin(phi) * r, z = -Math.cos(phi) * r;
      const y = frontHeight(phi) * (0.2 + ((offset + 46) / 32) * 0.62) + 3;
      pos.set([x, y, z], i * 3);
      // 물에 비친 불빛: 같은 방향의 건너편 물가 앞 물 위에 놓는다
      const bankX = x * 0.72;
      const bank = riverCenterZ(bankX) + riverHalfWidth(bankX);
      pos.set([bankX + rr(-0.8, 0.8), WY + 0.06, bank - rr(3, 18)], (count + i) * 3);
      phase[i] = phase[count + i] = rr(0, Math.PI * 2);
      kind[i] = 0; kind[count + i] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    const lights = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `
        attribute float aPhase; attribute float aKind;
        uniform float uTime; uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          float flicker = 0.86 + 0.14 * sin(uTime * (0.7 + fract(aPhase) * 0.9) + aPhase); // 아주 은은한 깜빡임
          float shimmer = 0.55 + 0.45 * sin(uTime * 2.3 + aPhase * 3.0);                    // 물에 비친 쪽은 일렁인다
          vAlpha = mix(flicker, 0.42 * shimmer, aKind);
          gl_PointSize = mix(4.2, 5.0, aKind) * uPixelRatio;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uNight; uniform float uSubmerge;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.1, d) * vAlpha * uNight * (1.0 - uSubmerge);
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(1.0, 0.78, 0.45), a);
        }`,
    }));
    lights.frustumCulled = false;
    lights.renderOrder = 2;
    group.add(lights);
  }
  }

  group.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(group);

  return {
    group,
    // 낮밤 주기에서 호출: 해·달 방향과 밝기를 셰이더에 전한다
    setLight({ sunDir, moonDir, sunElev, moonElev, dayFactor, twilightFactor, nightVis }) {
      shared.uSunDir.value.copy(sunDir);
      shared.uMoonDir.value.copy(moonDir);
      const sunUp = smoothstep(-0.04, 0.18, sunElev);
      shared.uSun.value = 0.85 * sunUp;
      shared.uMoon.value = nightVis * smoothstep(-0.05, 0.2, moonElev);
      shared.uAmbient.value = lerp(0.1, 0.5, dayFactor);
      // 해가 낮을수록 햇빛이 주황빛을 띤다
      shared.uSunColor.value.setRGB(1.0, lerp(0.62, 0.95, smoothstep(0.0, 0.4, sunElev)), lerp(0.42, 0.86, smoothstep(0.0, 0.4, sunElev)));
      shared.uTwilight.value = twilightFactor;
      shared.uNight.value = nightVis;
      shared.uSunGlint.value = SCENERY.SUN_GLINT * sunUp;
      shared.uMoonGlint.value = SCENERY.MOON_GLINT * shared.uMoon.value;
    },
    // 매 프레임: 물결 시간, 물속 시점 여부
    update(t, underwater) {
      shared.uTime.value = t;
      shared.uSubmerge.value += ((underwater ? 1 : 0) - shared.uSubmerge.value) * 0.2;
    },
    setPixelRatio(ratio) { shared.uPixelRatio.value = ratio; },
    triangles: positions.length / 9,
  };
}
