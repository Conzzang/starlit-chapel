// 2층 미국 가정집 (리모델링 확장판): 남쪽 포치와 흔들의자, 서쪽 정원 출입문,
// 1층 거실(벽난로·3인용 소파·업라이트 피아노)과 주방(대형 아일랜드 홈바·바 의자 3석), 완만한 계단,
// 2층 박공지붕 침실(2인 동시 눕기 킹사이즈 침대·다락방 3인용 소파·책장·스탠드), 서쪽 파노라마 발코니.
//
// 드로우콜을 줄이기 위해 움직이지 않는 부재는 "재질별로" 지오메트리를 모아 mergeGeometries 로 하나씩 병합한다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- 치수 (월드 좌표, +z 가 남쪽 = 리조트 수영장·강 방향) ----------
const X0 = 10.2, X1 = 19.8;      // 서쪽·동쪽 외벽 (폭 9.6m — 기존 5.8m 대비 면적 약 2.75배)
const Z0 = -10.2, Z1 = -0.6;     // 북쪽·남쪽 외벽 (깊이 9.6m)
const T = 0.16;                  // 벽 두께
const PORCH_Z = 1.25;            // 남쪽 포치 끝 (수영장 우드 선데크와 마주 본다)
const FLOOR1 = 0.24;             // 1층 마루 높이 (땅 기준)
const STORY = 3.40;              // 1층 마루 → 2층 마루 (시원한 층고)
const SLAB = 0.18;               // 2층 바닥 두께
const KNEE = 1.55;               // 2층 남·북 무릎벽 높이
const RISE = 2.85;               // 무릎벽 위 → 용마루
const ZC = (Z0 + Z1) / 2, HALF_D = (Z1 - Z0) / 2;
const PITCH = RISE / HALF_D;     // 지붕 기울기 (m당 오르는 높이)
const DOOR = { x: 14.8, w: 1.65, h: 2.42 };                        // 남쪽 포치 현관문
const WEST_DOOR = { z: -5.35, w: 1.50, h: 2.42 };                  // 서쪽 광장·모닥불 방향 출입문
const STAIR = { minX: 18.10, maxX: X1 - T, zLow: -2.1, zHigh: -7.1 }; // 동쪽 벽을 따라 북쪽으로 오르는 넓은 계단
const BALCONY = { minX: 8.3, maxX: X0, minZ: -8.6, maxZ: -4.2, doorZ: -6.4, doorW: 1.4, doorH: 2.28 };
const IN = { minX: X0 + T, maxX: X1 - T, minZ: Z0 + T, maxZ: Z1 - T }; // 실내 안쪽 면

export const HOUSE = { X0, X1, Z0, Z1, PORCH_Z, FLOOR1, STORY, SLAB, STAIR, BALCONY, DOOR, WEST_DOOR, IN };

// ---------- 재질별 지오메트리 모음 (main.js 예배당·벤치·수영장에서도 함께 쓴다) ----------
export function createBatch() {
  const buckets = new Map(); // material → BufferGeometry[]
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scaleVec = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  function add(material, geometry, x, y, z, rx = 0, ry = 0, rz = 0, base = null, sx = 1, sy = 1, sz = 1) {
    euler.set(rx, ry, rz);
    scaleVec.set(sx, sy, sz);
    matrix.compose(pos.set(x, y, z), quat.setFromEuler(euler), scaleVec);
    if (base) matrix.premultiply(base);
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geo.applyMatrix4(matrix);
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    }
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(geo);
  }

  function boxGeometry(w, h, d, tiled) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (tiled) {
      const uv = geo.attributes.uv;
      const scale = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let face = 0; face < 6; face++) {
        for (let i = 0; i < 4; i++) {
          const k = face * 4 + i;
          uv.setXY(k, uv.getX(k) * scale[face][0], uv.getY(k) * scale[face][1]);
        }
      }
    }
    return geo;
  }

  function scope(base) {
    return {
      box(material, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        const g = boxGeometry(w, h, d, material.userData?.tiled);
        add(material, g, x, y, z, rx, ry, rz, base);
        g.dispose();
      },
      cyl(material, rTop, rBottom, h, x = 0, y = 0, z = 0, segments = 10, rx = 0, ry = 0, rz = 0) {
        const g = new THREE.CylinderGeometry(rTop, rBottom, h, segments);
        add(material, g, x, y, z, rx, ry, rz, base);
        g.dispose();
      },
      geo(material, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        add(material, geometry, x, y, z, rx, ry, rz, base, sx, sy, sz);
      },
    };
  }

  return {
    ...scope(null),
    place(x, y, z, ry = 0) {
      const base = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
        new THREE.Vector3(1, 1, 1),
      );
      const cos = Math.cos(ry), sin = Math.sin(ry);
      return {
        ...scope(base),
        ry,
        world: (lx, lz) => ({ x: x + lx * cos + lz * sin, z: z - lx * sin + lz * cos }),
        y,
      };
    },
    build(parent, { noShadow = new Set(), receiveOnly = new Set() } = {}) {
      for (const [material, list] of buckets) {
        if (!list.length) continue;
        const merged = mergeGeometries(list, false);
        for (const g of list) g.dispose();
        const mesh = new THREE.Mesh(merged, material);
        const shadows = !noShadow.has(material);
        mesh.castShadow = shadows && !receiveOnly.has(material);
        mesh.receiveShadow = shadows;
        parent.add(mesh);
      }
      buckets.clear();
    },
  };
}

function canvasTexture(w, h, draw, repeatPerMeter) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (repeatPerMeter) t.repeat.set(repeatPerMeter[0], repeatPerMeter[1]);
  return t;
}

function tiledMaterial(params) {
  const m = new THREE.MeshStandardMaterial(params);
  m.userData.tiled = true;
  return m;
}

// deps: { scene, groundY, colliders, floors, seats, beds, interactables, interiors, flickerLights, kit }
export function buildHouse({ scene, groundY: G, colliders, floors, seats, beds, interactables = [], interiors, flickerLights, kit }) {
  const F1 = G + FLOOR1;            // 1층 마루 윗면 (6.24m)
  const F2 = F1 + STORY;            // 2층 마루 윗면 (9.64m)
  const EAVE = F2 + KNEE;           // 무릎벽 윗면
  const RIDGE = EAVE + RISE;        // 용마루
  const roofAt = (z) => EAVE + (HALF_D - Math.abs(z - ZC)) * PITCH;
  const group = new THREE.Group();
  const batch = createBatch();

  // ---------- 재질 ----------
  const sidingTex = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#e9e1d0'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y, w, 3);
      g.fillStyle = 'rgba(60,45,30,0.35)'; g.fillRect(0, y + 14, w, 2);
    }
  }, [1 / 0.78, 1 / 0.78]);
  const shingleTex = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#484e58'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        g.fillStyle = `rgba(${row % 2 ? 20 : 235},${row % 2 ? 22 : 235},${row % 2 ? 28 : 245},${0.05 + ((row * 7 + col * 3) % 5) * 0.02})`;
        g.fillRect(col * 16 + (row % 2 ? 8 : 0), row * 16, 15, 15);
      }
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, row * 16 + 15, w, 1);
    }
  }, [1 / 0.95, 1 / 0.95]);
  const brickTex = canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#8e4a36'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9b8a4';
    for (let row = 0; row < 8; row++) {
      g.fillRect(0, row * 8, w, 1);
      for (let col = 0; col < 4; col++) g.fillRect(col * 16 + (row % 2 ? 8 : 0), row * 8, 1, 8);
    }
  }, [1 / 0.65, 1 / 0.65]);
  const plankTex = kit.makeWoodTexture('#9a7350', '#4a301a', 32);
  plankTex.repeat.set(1 / 1.7, 1 / 1.7);
  const deckTex = kit.makeWoodTexture('#8b6a4c', '#3b2616', 43);
  deckTex.repeat.set(1 / 1.4, 1 / 1.4);

  const sidingMat = tiledMaterial({ map: sidingTex, roughness: 0.92 });
  const roofMat = tiledMaterial({ map: shingleTex, roughness: 0.95 });
  const brickMat = tiledMaterial({ map: brickTex, roughness: 0.95 });
  const floorMat = tiledMaterial({ map: plankTex, roughness: 0.78 });
  const deckMat = tiledMaterial({ map: deckTex, roughness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.85 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: '#f2eadb', roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6a4528', roughness: 0.8 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#262320', roughness: 0.55, metalness: 0.3 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4af62', roughness: 0.35, metalness: 0.8 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: '#587882', roughness: 1 });
  const sofa2Mat = new THREE.MeshStandardMaterial({ color: '#8a6f5a', roughness: 1 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#e9dcc2', roughness: 1 });
  const linenMat = new THREE.MeshStandardMaterial({ color: '#f6f2e9', roughness: 1 });
  const quiltMat = new THREE.MeshStandardMaterial({ color: '#7a2f38', roughness: 1 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#789180', roughness: 0.8 });
  const counterMat = new THREE.MeshStandardMaterial({ color: '#dfd9cd', roughness: 0.48 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#2f4858', roughness: 0.75 });
  const stoneMat = kit.stoneMat;
  const paneOutMat = new THREE.MeshBasicMaterial({ color: '#ffc46b' });
  const paneInMat = new THREE.MeshBasicMaterial({ color: '#141c33' });
  const shadeMat = new THREE.MeshBasicMaterial({ color: '#ffe2ad' });
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff5a1a' });
  const noShadow = new Set([paneOutMat, paneInMat, shadeMat, emberMat]);

  // ---------- 충돌·바닥·좌석 등록 도우미 ----------
  const L1 = { minY: G - 3, maxY: F2 - 0.25 };
  const L2 = { minY: F2 - 0.25, maxY: RIDGE + 3 };
  const ALL = {};
  const blockBox = (minX, maxX, minZ, maxZ, range = ALL, wall = false) => colliders.push({ type: 'box', minX, maxX, minZ, maxZ, wall, ...range });
  const blockCamera = (minX, maxX, minZ, maxZ, range) => colliders.push({ type: 'box', minX, maxX, minZ, maxZ, wall: true, cameraOnly: true, ...range });
  const blockCircle = (x, z, r, range = ALL) => colliders.push({ type: 'circle', x, z, r, ...range });
  function blockLocal(spot, lx0, lx1, lz0, lz1, range) {
    const corners = [spot.world(lx0, lz0), spot.world(lx1, lz0), spot.world(lx0, lz1), spot.world(lx1, lz1)];
    blockBox(
      Math.min(...corners.map((c) => c.x)),
      Math.max(...corners.map((c) => c.x)),
      Math.min(...corners.map((c) => c.z)),
      Math.max(...corners.map((c) => c.z)),
      range,
    );
  }
  function seatLocal(spot, lx, lz, seatY, exitLx, exitLz, extra = {}) {
    const p = spot.world(lx, lz), e = spot.world(exitLx, exitLz);
    const entry = { x: p.x, y: spot.y + seatY, z: p.z, r: spot.ry, exitX: e.x, exitZ: e.z, ...extra };
    seats.push(entry);
    return entry;
  }

  // =====================================================================
  // 골조
  // =====================================================================
  const CX = (X0 + X1) / 2;
  // 석재 기초 (땅 밑까지 깊게 내려 틈새를 없앤다)
  batch.box(stoneMat, X1 - X0 + 0.36, 1.3, PORCH_Z - Z0 + 0.3, CX, F1 - 0.06 - 0.65, (Z0 + PORCH_Z) / 2 + 0.02);

  // 1층 마루, 남쪽 포치, 남쪽·서쪽 출입 계단
  batch.box(floorMat, IN.maxX - IN.minX, 0.06, IN.maxZ - IN.minZ, CX, F1 - 0.03, ZC);
  batch.box(deckMat, X1 - X0 + 0.24, 0.08, PORCH_Z - Z1 + 0.12, CX, F1 - 0.04, (Z1 + PORCH_Z) / 2 + 0.05);
  batch.box(stoneMat, 2.3, 0.13, 0.54, DOOR.x, G + 0.065, PORCH_Z + 0.3);
  batch.box(stoneMat, 0.58, 0.13, 2.1, X0 - 0.32, G + 0.065, WEST_DOOR.z);
  floors.push({ minX: X0, maxX: X1, minZ: Z0, maxZ: Z1, y: F1 });
  floors.push({ minX: X0 - 0.12, maxX: X1 + 0.12, minZ: Z1, maxZ: PORCH_Z + 0.06, y: F1 });
  floors.push({ minX: DOOR.x - 1.15, maxX: DOOR.x + 1.15, minZ: PORCH_Z + 0.04, maxZ: PORCH_Z + 0.6, y: G + 0.13 });
  floors.push({ minX: X0 - 0.62, maxX: X0 + 0.05, minZ: WEST_DOOR.z - 1.05, maxZ: WEST_DOOR.z + 1.05, y: G + 0.13 });

  // 1층 외벽 (북벽 통판, 동벽 통판, 남벽 현관문 개구부, 서벽 정원문 개구부)
  const H1 = F2 - G;
  const wallY1 = G + H1 / 2;
  const southPanels = [[X0, DOOR.x - DOOR.w / 2], [DOOR.x + DOOR.w / 2, X1]];
  const westPanels = [[Z0 + T, WEST_DOOR.z - WEST_DOOR.w / 2], [WEST_DOOR.z + WEST_DOOR.w / 2, Z1 - T]];

  batch.box(sidingMat, X1 - X0, H1, T, CX, wallY1, Z0 + T / 2); // 북
  for (const [a, b] of southPanels) batch.box(sidingMat, b - a, H1, T, (a + b) / 2, wallY1, Z1 - T / 2); // 남
  batch.box(sidingMat, DOOR.w, F2 - (F1 + DOOR.h), T, DOOR.x, (F2 + F1 + DOOR.h) / 2, Z1 - T / 2);
  for (const [a, b] of westPanels) batch.box(sidingMat, T, H1, b - a, X0 + T / 2, wallY1, (a + b) / 2); // 서
  batch.box(sidingMat, T, F2 - (F1 + WEST_DOOR.h), WEST_DOOR.w, X0 + T / 2, (F2 + F1 + WEST_DOOR.h) / 2, WEST_DOOR.z);
  batch.box(sidingMat, T, H1, Z1 - Z0 - 2 * T, X1 - T / 2, wallY1, ZC); // 동

  const P = 0.02;
  const inH1 = F2 - SLAB - F1;
  batch.box(plasterMat, IN.maxX - IN.minX, inH1, P, CX, F1 + inH1 / 2, IN.minZ + P / 2);
  for (const [a, b] of southPanels) {
    const pa = Math.max(a, IN.minX), pb = Math.min(b, IN.maxX);
    batch.box(plasterMat, pb - pa, inH1, P, (pa + pb) / 2, F1 + inH1 / 2, IN.maxZ - P / 2);
  }
  for (const [a, b] of westPanels) {
    batch.box(plasterMat, P, inH1, b - a, IN.minX + P / 2, F1 + inH1 / 2, (a + b) / 2);
  }
  batch.box(plasterMat, P, inH1, IN.maxZ - IN.minZ, IN.maxX - P / 2, F1 + inH1 / 2, ZC);

  // 2층 바닥(= 1층 천장): 동쪽 계단 구멍(STAIR.minX~maxX, zHigh~maxZ)을 남기고 두 조각
  const slabY = F2 - SLAB / 2;
  batch.box(floorMat, STAIR.minX - IN.minX, SLAB, IN.maxZ - IN.minZ, (IN.minX + STAIR.minX) / 2, slabY, ZC);
  batch.box(floorMat, IN.maxX - STAIR.minX, SLAB, STAIR.zHigh - IN.minZ, (STAIR.minX + IN.maxX) / 2, slabY, (IN.minZ + STAIR.zHigh) / 2);
  floors.push({ minX: X0, maxX: STAIR.minX, minZ: Z0, maxZ: Z1, y: F2 });
  floors.push({ minX: STAIR.minX, maxX: X1, minZ: Z0, maxZ: STAIR.zHigh, y: F2 });

  // 2층 무릎벽 (남·북) + 안쪽 회벽 마감
  batch.box(sidingMat, X1 - X0, KNEE, T, CX, F2 + KNEE / 2, Z0 + T / 2);
  batch.box(sidingMat, X1 - X0, KNEE, T, CX, F2 + KNEE / 2, Z1 - T / 2);
  batch.box(plasterMat, IN.maxX - IN.minX, KNEE, P, CX, F2 + KNEE / 2, IN.minZ + P / 2);
  batch.box(plasterMat, IN.maxX - IN.minX, KNEE, P, CX, F2 + KNEE / 2, IN.maxZ - P / 2);

  // 2층 박공벽 (동·서)
  function gableWall(xOuterMax, doorHole) {
    const shape = new THREE.Shape();
    shape.moveTo(Z0 + T, F2);
    shape.lineTo(Z1 - T, F2);
    shape.lineTo(Z1 - T, EAVE);
    shape.lineTo(ZC, RIDGE - 0.02);
    shape.lineTo(Z0 + T, EAVE);
    shape.closePath();
    if (doorHole) {
      const hole = new THREE.Path();
      const a = BALCONY.doorZ - BALCONY.doorW / 2, b = BALCONY.doorZ + BALCONY.doorW / 2;
      hole.moveTo(a, F2 + 0.001);
      hole.lineTo(b, F2 + 0.001);
      hole.lineTo(b, F2 + BALCONY.doorH);
      hole.lineTo(a, F2 + BALCONY.doorH);
      hole.closePath();
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2);
    batch.geo(sidingMat, geo, xOuterMax, 0, 0);
    geo.dispose();
  }
  gableWall(X0 + T, true);
  gableWall(X1, false);

  // 지붕 널 + 실내 천장 회벽
  const roofAngle = Math.atan(PITCH);
  const ROOF_W = X1 - X0 + 0.85, ROOF_T = 0.14;
  for (const [dir, reach] of [[1, HALF_D + (PORCH_Z - Z1) + 0.38], [-1, HALF_D + 0.55]]) {
    const len = reach / Math.cos(roofAngle);
    const mid = len / 2;
    batch.box(
      roofMat, ROOF_W, ROOF_T, len, CX,
      RIDGE - Math.sin(roofAngle) * mid + Math.cos(roofAngle) * ROOF_T / 2 + 0.03,
      ZC + dir * (Math.cos(roofAngle) * mid + Math.sin(roofAngle) * ROOF_T / 2),
      dir * roofAngle,
    );
  }
  batch.box(trimMat, ROOF_W + 0.06, 0.16, 0.24, CX, RIDGE + 0.11, ZC);
  for (const dir of [1, -1]) {
    const len = HALF_D / Math.cos(roofAngle) - 0.05, mid = len / 2;
    batch.box(
      plasterMat, IN.maxX - IN.minX, 0.03, len, CX,
      RIDGE - Math.sin(roofAngle) * mid - 0.05,
      ZC + dir * Math.cos(roofAngle) * mid,
      dir * roofAngle,
    );
  }

  // 벽난로 굴뚝 (남서쪽 외벽: 서쪽 문과 2층 발코니 남쪽 바깥이라 간섭 없음)
  const HEARTH_Z = -2.55;
  batch.box(brickMat, 0.48, roofAt(HEARTH_Z) + 1.0 - G, 1.35, X0 - 0.24 + 0.02, (roofAt(HEARTH_Z) + 1.0 + G) / 2, HEARTH_Z);
  batch.box(stoneMat, 0.58, 0.11, 1.45, X0 - 0.23, roofAt(HEARTH_Z) + 1.05, HEARTH_Z);
  blockBox(X0 - 0.5, X0, HEARTH_Z - 0.7, HEARTH_Z + 0.7);

  // 외벽 충돌 (남쪽 현관문·서쪽 정원문·2층 발코니 문만 개방)
  const E = 0.06;
  blockBox(X0 - E, X1 + E, Z0 - E, Z0 + T, ALL, true); // 북
  blockBox(X1 - T, X1 + E, Z0 - E, Z1 + E, ALL, true); // 동
  for (const [a, b] of southPanels) {
    blockBox(a - (a === X0 ? E : 0), b + (b === X1 ? E : 0), Z1 - T, Z1 + E, L1, true);
  }
  blockBox(X0 - E, X1 + E, Z1 - T, Z1 + E, L2, true); // 남 2층
  for (const [a, b] of westPanels) {
    blockBox(X0 - E, X0 + T, a, b, L1, true); // 서 1층 (정원문 제외)
  }
  blockBox(X0 - E, X0 + T, Z0 - E, BALCONY.doorZ - BALCONY.doorW / 2, L2, true); // 서 2층 북편
  blockBox(X0 - E, X0 + T, BALCONY.doorZ + BALCONY.doorW / 2, Z1 + E, L2, true); // 서 2층 남편
  blockBox(IN.minX, IN.maxX, IN.minZ, IN.minZ + 0.36, L2);
  blockBox(IN.minX, IN.maxX, IN.maxZ - 0.36, IN.maxZ, L2);

  // 남쪽 현관문 틀과 열린 문짝
  for (const sx of [-1, 1]) batch.box(trimMat, 0.11, DOOR.h + 0.12, T + 0.07, DOOR.x + sx * (DOOR.w / 2 + 0.055), F1 + (DOOR.h + 0.12) / 2, Z1 - T / 2);
  batch.box(trimMat, DOOR.w + 0.34, 0.13, T + 0.07, DOOR.x, F1 + DOOR.h + 0.065, Z1 - T / 2);
  {
    const swing = 2.05;
    const doorLeafW = 1.02;
    const hingeX = DOOR.x - DOOR.w / 2, hingeZ = Z1 + 0.04;
    const cx = hingeX + Math.cos(swing) * doorLeafW / 2, cz = hingeZ + Math.sin(swing) * doorLeafW / 2;
    batch.box(doorMat, doorLeafW, DOOR.h, 0.06, cx, F1 + DOOR.h / 2, cz, 0, -swing);
    colliders.push({ type: 'capsule', r: 0.06, ax: hingeX, az: hingeZ, bx: hingeX + Math.cos(swing) * doorLeafW, bz: hingeZ + Math.sin(swing) * doorLeafW, ...L1 });
  }
  // 서쪽 정원문 틀
  for (const sz of [-1, 1]) batch.box(trimMat, T + 0.07, WEST_DOOR.h + 0.12, 0.11, X0 + T / 2, F1 + (WEST_DOOR.h + 0.12) / 2, WEST_DOOR.z + sz * (WEST_DOOR.w / 2 + 0.055));
  batch.box(trimMat, T + 0.07, 0.13, WEST_DOOR.w + 0.32, X0 + T / 2, F1 + WEST_DOOR.h + 0.065, WEST_DOOR.z);

  // 2층 발코니 문틀
  for (const sz of [-1, 1]) batch.box(trimMat, T + 0.07, BALCONY.doorH + 0.1, 0.1, X0 + T / 2, F2 + BALCONY.doorH / 2, BALCONY.doorZ + sz * (BALCONY.doorW / 2 + 0.05));
  batch.box(trimMat, T + 0.07, 0.12, BALCONY.doorW + 0.3, X0 + T / 2, F2 + BALCONY.doorH + 0.06, BALCONY.doorZ);

  // ---------- 창문 ----------
  const glows = [];
  function windowAt(axis, along, wallPos, out, y, w, h) {
    const outer = wallPos + out * (T / 2 + 0.012), inner = wallPos - out * (T / 2 + P + 0.004);
    const put = (mat, sw, sh, depth, at, dy = 0, da = 0) => {
      if (axis === 'x') batch.box(mat, sw, sh, depth, along + da, y + dy, at);
      else batch.box(mat, depth, sh, sw, at, y + dy, along + da);
    };
    put(paneOutMat, w, h, 0.02, outer);
    put(paneInMat, w, h, 0.02, inner);
    for (const face of [outer + out * 0.012, inner - out * 0.012]) {
      put(trimMat, w + 0.18, 0.08, 0.04, face, h / 2 + 0.04);
      put(trimMat, w + 0.24, 0.09, 0.055, face, -h / 2 - 0.045);
      put(trimMat, 0.08, h, 0.04, face, 0, -w / 2 - 0.04);
      put(trimMat, 0.08, h, 0.04, face, 0, w / 2 + 0.04);
      put(trimMat, 0.035, h, 0.03, face);
      put(trimMat, w, 0.035, 0.03, face);
    }
    const glow = kit.glowSprite('#ffb45e', 2.8, 0.2);
    if (axis === 'x') glow.position.set(along, y, wallPos + out * 0.38);
    else glow.position.set(wallPos + out * 0.38, y, along);
    group.add(glow);
    glows.push(glow);
  }
  const WY1 = F1 + 1.6, WY2 = F2 + 1.5;
  windowAt('x', 12.1, Z1 - T / 2, 1, WY1, 1.65, 1.35);     // 남: 거실 대형 창
  windowAt('x', 17.5, Z1 - T / 2, 1, WY1, 1.45, 1.35);     // 남: 피아노 위 창
  windowAt('x', 13.1, Z0 + T / 2, -1, WY1 + 0.15, 1.8, 1.05); // 북: 주방 와이드 창
  windowAt('x', 17.3, Z0 + T / 2, -1, WY1, 1.25, 1.25);    // 북: 북동쪽 홀 창
  windowAt('z', -8.1, X0 + T / 2, -1, WY1, 1.4, 1.3);      // 서: 주방·다이닝 창
  windowAt('z', -4.6, X1 - T / 2, 1, WY1, 1.4, 1.35);      // 동: 계단 채광창
  windowAt('z', ZC, X1 - T / 2, 1, WY2 + 0.4, 1.6, 1.5);   // 동: 2층 박공 대형창
  windowAt('z', -8.0, X0 + T / 2, -1, WY2, 1.0, 1.15);     // 서: 2층 발코니 북쪽 창
  windowAt('x', 14.2, Z1 - T / 2, 1, F2 + 0.85, 1.5, 0.72); // 남: 2층 라운지 낮은 전망창

  // ---------- 남쪽 포치 ----------
  const postX = [X0 + 0.14, 13.6, 16.0, X1 - 0.14];
  for (const px of postX) {
    const top = roofAt(PORCH_Z - 0.14) - 0.08;
    batch.box(trimMat, 0.15, top - F1, 0.15, px, (top + F1) / 2, PORCH_Z - 0.14);
    blockCircle(px, PORCH_Z - 0.14, 0.1);
  }
  const railRange = { minY: G - 3, maxY: F1 + 0.98 };
  function porchRail(x0, x1, z0, z1) {
    const lx = Math.abs(x1 - x0), lz = Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    batch.box(trimMat, Math.max(lx, 0.07), 0.07, Math.max(lz, 0.07), cx, F1 + 0.9, cz);
    batch.box(trimMat, Math.max(lx, 0.05), 0.05, Math.max(lz, 0.05), cx, F1 + 0.15, cz);
    const n = Math.max(2, Math.round(Math.max(lx, lz) / 0.18));
    for (let i = 0; i <= n; i++) batch.box(trimMat, 0.036, 0.75, 0.036, x0 + ((x1 - x0) * i) / n, F1 + 0.52, z0 + ((z1 - z0) * i) / n);
    blockBox(Math.min(x0, x1) - 0.04, Math.max(x0, x1) + 0.04, Math.min(z0, z1) - 0.04, Math.max(z0, z1) + 0.04, railRange);
  }
  porchRail(X0 + 0.14, 13.6, PORCH_Z - 0.14, PORCH_Z - 0.14);
  porchRail(16.0, X1 - 0.14, PORCH_Z - 0.14, PORCH_Z - 0.14);
  porchRail(X0 + 0.14, X0 + 0.14, Z1 + 0.05, PORCH_Z - 0.14);
  porchRail(X1 - 0.14, X1 - 0.14, Z1 + 0.05, PORCH_Z - 0.14);

  // ---------- 넓은 완만 계단 (14단) ----------
  {
    const STEPS = 14, run = (STAIR.zLow - STAIR.zHigh) / STEPS, rise = STORY / STEPS;
    const cx = (STAIR.minX + STAIR.maxX) / 2, w = STAIR.maxX - STAIR.minX;
    for (let i = 0; i < STEPS; i++) {
      const top = F1 + rise * (i + 1);
      const sz = STAIR.zLow - run * (i + 0.5);
      batch.box(floorMat, w, 0.055, run + 0.035, cx, top - 0.027, sz);
      batch.box(plasterMat, w, top - 0.055 - F1, run, cx, (top - 0.055 + F1) / 2, sz);
    }
    floors.push({ type: 'ramp', minX: STAIR.minX, maxX: X1, minZ: STAIR.zHigh, maxZ: STAIR.zLow, zLow: STAIR.zLow, yLow: F1, zHigh: STAIR.zHigh, yHigh: F2 });
    const sideZ = STAIR.zLow - 0.9;
    blockBox(STAIR.minX - 0.1, STAIR.minX, STAIR.zHigh, sideZ);
    blockBox(STAIR.minX, IN.maxX, STAIR.zHigh - 0.08, STAIR.zHigh, { minY: G - 3, maxY: F2 - 0.35 });
    blockBox(STAIR.minX - 0.1, STAIR.minX, sideZ, IN.maxZ, L2);
    blockCamera(STAIR.minX, IN.maxX, STAIR.zHigh, STAIR.zLow - 1.3, L1);

    const slopeLen = Math.hypot(STAIR.zLow - STAIR.zHigh, STORY), slope = Math.atan2(STORY, STAIR.zLow - STAIR.zHigh);
    batch.box(woodMat, 0.065, 0.075, slopeLen, STAIR.minX - 0.045, F1 + STORY / 2 + 0.94, (STAIR.zLow + STAIR.zHigh) / 2, slope);
    for (let i = 0; i <= STEPS; i++) {
      const z = STAIR.zLow - run * i, base = F1 + rise * i;
      batch.box(trimMat, 0.04, 0.94, 0.04, STAIR.minX - 0.045, base + 0.47, z);
    }
    batch.box(woodMat, 0.065, 0.075, IN.maxZ - sideZ, STAIR.minX - 0.045, F2 + 0.96, (IN.maxZ + sideZ) / 2);
    for (let z = sideZ; z < IN.maxZ; z += 0.18) batch.box(trimMat, 0.036, 0.94, 0.036, STAIR.minX - 0.045, F2 + 0.48, z);
  }

  // ---------- 서쪽 2층 파노라마 발코니 + 전망 좌석 2석 ----------
  {
    const { minX, maxX, minZ, maxZ } = BALCONY;
    batch.box(deckMat, maxX - minX, 0.12, maxZ - minZ, (minX + maxX) / 2, F2 - 0.06, (minZ + maxZ) / 2);
    floors.push({ minX, maxX: X0 + T, minZ, maxZ, y: F2 });
    for (const pz of [minZ + 0.12, maxZ - 0.12]) {
      batch.box(woodMat, 0.15, F2 - 0.12 - G + 0.3, 0.15, minX + 0.12, (F2 - 0.12 + G - 0.3) / 2, pz);
      blockCircle(minX + 0.12, pz, 0.1, L1);
    }
    const railTop = { minY: F2 - 0.2, maxY: F2 + 1.05 };
    const rail = (x0, x1, z0, z1) => {
      const lx = Math.abs(x1 - x0), lz = Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      batch.box(woodMat, Math.max(lx, 0.075), 0.075, Math.max(lz, 0.075), cx, F2 + 0.96, cz);
      const n = Math.max(2, Math.round(Math.max(lx, lz) / 0.18));
      for (let i = 0; i <= n; i++) batch.box(woodMat, 0.04, 0.92, 0.04, x0 + ((x1 - x0) * i) / n, F2 + 0.48, z0 + ((z1 - z0) * i) / n);
      blockBox(Math.min(x0, x1) - 0.05, Math.max(x0, x1) + 0.05, Math.min(z0, z1) - 0.05, Math.max(z0, z1) + 0.05, railTop);
    };
    rail(minX + 0.05, minX + 0.05, minZ + 0.05, maxZ - 0.05);
    rail(minX + 0.05, maxX, minZ + 0.05, minZ + 0.05);
    rail(minX + 0.05, maxX, maxZ - 0.05, maxZ - 0.05);

    // 발코니 원형 티테이블과 전망 의자 2개 (서쪽 모닥불·예배당·설산을 내려다본다)
    batch.cyl(woodMat, 0.32, 0.32, 0.04, minX + 0.62, F2 + 0.62, -6.4, 14);
    batch.cyl(woodMat, 0.05, 0.18, 0.6, minX + 0.62, F2 + 0.3, -6.4, 10);
    blockCircle(minX + 0.62, -6.4, 0.3, L2);
    for (const [cz, ry] of [[-7.45, -Math.PI / 2 + 0.22], [-5.25, -Math.PI / 2 - 0.22]]) {
      const ch = batch.place(minX + 0.72, F2, cz, ry);
      ch.box(woodMat, 0.52, 0.05, 0.48, 0, 0.43, 0);
      ch.box(woodMat, 0.52, 0.5, 0.05, 0, 0.68, -0.22);
      for (const sx of [-0.22, 0.22]) for (const sz of [-0.2, 0.2]) ch.box(woodMat, 0.045, 0.42, 0.045, sx, 0.21, sz);
      blockCircle(minX + 0.72, cz, 0.26, L2);
      seatLocal(ch, 0, 0.04, 0.46, 0.58, 0.25, { label: '발코니 전망 의자' });
    }
  }

  // =====================================================================
  // 가구 조립 함수
  // =====================================================================
  function makeSofa(spot, range, mat = fabricMat, label = '소파') { // 넉넉한 3인용 소파 (폭 2.34m)
    spot.box(mat, 2.34, 0.32, 0.88, 0, 0.22, 0);
    spot.box(mat, 2.34, 0.66, 0.22, 0, 0.56, -0.39);
    for (const sx of [-1, 1]) spot.box(mat, 0.2, 0.52, 0.9, sx * 1.15, 0.34, 0);
    for (const sx of [-0.68, 0, 0.68]) spot.box(cushionMat, 0.64, 0.13, 0.62, sx, 0.44, 0.07);
    for (const sx of [-1, 1]) for (const sz of [-0.35, 0.35]) spot.box(woodMat, 0.08, 0.08, 0.08, sx * 1.05, 0.04, sz);
    blockLocal(spot, -1.25, 1.25, -0.5, 0.44, range);
    for (const [idx, sx] of [[-0.68, '왼쪽'], [0, '가운데'], [0.68, '오른쪽']].map((v, i) => [i, v[0]])) {
      seatLocal(spot, sx, 0.08, 0.49, sx, 0.92, { label });
      void idx;
    }
  }

  function makeCoffeeTable(spot, range) {
    spot.box(woodMat, 1.25, 0.05, 0.62, 0, 0.4, 0);
    for (const sx of [-0.52, 0.52]) for (const sz of [-0.24, 0.24]) spot.box(woodMat, 0.055, 0.38, 0.055, sx, 0.19, sz);
    blockLocal(spot, -0.64, 0.64, -0.33, 0.33, range);
  }

  function makeRug(spot, w, d) {
    spot.box(quiltMat, w, 0.012, d, 0, 0.006, 0);
    spot.box(cushionMat, w - 0.34, 0.014, d - 0.34, 0, 0.007, 0);
    spot.box(quiltMat, w - 0.56, 0.016, d - 0.56, 0, 0.008, 0);
  }

  function makeFireplace(spot, range) {
    spot.box(brickMat, 1.75, 1.4, 0.54, 0, 0.7, 0.27);
    spot.box(darkMat, 0.94, 0.7, 0.36, 0, 0.4, 0.38);
    spot.box(emberMat, 0.7, 0.035, 0.22, 0, 0.08, 0.44);
    for (const [lx, rz] of [[-0.14, 0.5], [0.14, -0.5]]) spot.cyl(woodMat, 0.05, 0.055, 0.56, lx, 0.15, 0.45, 7, 0, 0, Math.PI / 2 + rz * 0.3);
    spot.box(stoneMat, 1.96, 0.09, 0.68, 0, 1.44, 0.32);
    spot.box(stoneMat, 1.96, 0.06, 0.46, 0, 0.03, 0.68);
    spot.box(brickMat, 1.25, 1.85, 0.32, 0, 2.35, 0.16);
    spot.box(woodMat, 0.62, 0.44, 0.035, 0, 1.85, 0.34);
    spot.box(cushionMat, 0.52, 0.34, 0.04, 0, 1.85, 0.34);
    blockLocal(spot, -0.92, 0.92, 0, 0.6, range);
    const a = spot.world(-0.88, 0), b = spot.world(0.88, 0.55);
    blockCamera(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), range);
  }

  function makeKitchenCounter(spot, len, range) {
    spot.box(cabinetMat, len, 0.88, 0.62, 0, 0.44, 0.31);
    spot.box(counterMat, len + 0.06, 0.055, 0.68, 0, 0.905, 0.33);
    for (let i = 0; i < Math.round(len / 0.6); i++) spot.box(trimMat, 0.04, 0.18, 0.025, -len / 2 + 0.32 + i * 0.6, 0.64, 0.63);
    spot.box(darkMat, 0.72, 0.022, 0.46, len / 2 - 0.7, 0.94, 0.33);
    spot.box(trimMat, 0.62, 0.03, 0.42, -len / 2 + 0.8, 0.93, 0.33);
    spot.cyl(darkMat, 0.016, 0.016, 0.24, -len / 2 + 0.8, 1.05, 0.15, 6);
    spot.box(woodMat, len * 0.72, 0.045, 0.26, 0, 1.85, 0.14);
    for (let i = 0; i < 6; i++) spot.cyl(cushionMat, 0.065, 0.05, 0.1, -len * 0.3 + i * (len * 0.12), 1.92, 0.14, 8);
    blockLocal(spot, -len / 2 - 0.03, len / 2 + 0.03, 0, 0.68, range);
  }

  // 대형 아일랜드 홈바 + 바 의자(스툴) 3석: 사방 통로가 1.5~2.8m 이상 열려 어디서든 걸어 들어가 앉을 수 있다
  function makeIsland(spot, range) {
    spot.box(cabinetMat, 2.46, 0.88, 0.68, 0, 0.44, 0);
    spot.box(counterMat, 2.74, 0.065, 0.88, 0, 0.91, 0.06);
    spot.cyl(cushionMat, 0.18, 0.11, 0.08, -0.65, 0.98, -0.05, 12);
    for (const [fx, fz] of [[-0.7, -0.03], [-0.61, -0.08], [-0.65, 0.02]]) spot.cyl(quiltMat, 0.048, 0.04, 0.075, fx, 1.03, fz, 7);
    blockLocal(spot, -1.36, 1.36, -0.38, 0.46, range);
    for (const sx of [-0.82, 0, 0.82]) {
      spot.cyl(woodMat, 0.19, 0.19, 0.055, sx, 0.65, 0.86, 14);
      spot.cyl(cushionMat, 0.17, 0.18, 0.035, sx, 0.695, 0.86, 12);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        spot.cyl(woodMat, 0.02, 0.024, 0.64, sx + Math.cos(a) * 0.14, 0.32, 0.86 + Math.sin(a) * 0.14, 6);
      }
      // 스툴에 앉으면 아일랜드 홈바(-z)를 바라보고, 일어설 때는 남쪽 넓은 통로(+z)로 내린다
      const p = spot.world(sx, 0.86), e = spot.world(sx, 1.48);
      seats.push({ x: p.x, y: spot.y + 0.69, z: p.z, r: spot.ry + Math.PI, exitX: e.x, exitZ: e.z, label: '홈바 의자' });
      blockCircle(p.x, p.z, 0.17, range);
    }
  }

  function makeFridge(spot, range) {
    spot.box(trimMat, 0.86, 1.98, 0.74, 0, 0.99, 0);
    spot.box(darkMat, 0.032, 0.55, 0.032, -0.3, 1.38, 0.38);
    spot.box(darkMat, 0.86, 0.014, 0.75, 0, 0.78, 0);
    blockLocal(spot, -0.45, 0.45, -0.4, 0.4, range);
    const c = spot.world(0, 0);
    blockCamera(c.x - 0.45, c.x + 0.45, c.z - 0.4, c.z + 0.4, range);
  }

  // 1층 거실 어쿠스틱 업라이트 펠트 피아노 + 벤치 (클릭·착석 시 실시간 건반 연주 창이 열린다)
  function makeUprightPiano(spot, range) {
    spot.box(walnutMat, 1.48, 1.18, 0.52, 0, 0.59, -0.1);          // 본체 울림통
    spot.box(walnutMat, 1.54, 0.06, 0.58, 0, 1.2, -0.1);           // 상판 뚜껑
    spot.box(walnutMat, 1.46, 0.1, 0.34, 0, 0.72, 0.2);            // 건반대
    spot.box(linenMat, 1.28, 0.03, 0.2, 0, 0.78, 0.24);            // 흰 건반
    for (let i = -12; i <= 12; i++) {
      if ([0, 3, 7, 10].includes(((i % 7) + 7) % 7)) continue;
      spot.box(darkMat, 0.022, 0.025, 0.11, i * 0.046, 0.802, 0.2); // 검은 건반
    }
    for (const sx of [-0.66, 0.66]) spot.box(walnutMat, 0.07, 0.7, 0.07, sx, 0.35, 0.32); // 앞다리
    for (const px of [-0.1, 0, 0.1]) spot.box(brassMat, 0.03, 0.02, 0.1, px, 0.04, 0.18); // 황동 페달 3개
    spot.box(cushionMat, 0.38, 0.26, 0.02, 0, 0.96, 0.08, -0.2);   // 악보
    blockLocal(spot, -0.78, 0.78, -0.38, 0.38, range);

    // 피아노 의자 (+z 앞쪽에서 건반 -z 를 바라본다)
    spot.box(walnutMat, 0.76, 0.06, 0.36, 0, 0.44, 0.74);
    spot.box(cushionMat, 0.72, 0.04, 0.32, 0, 0.49, 0.74);
    for (const sx of [-0.32, 0.32]) for (const sz of [0.6, 0.88]) spot.box(walnutMat, 0.045, 0.44, 0.045, sx, 0.22, sz);
    const p = spot.world(0, 0.74), e = spot.world(0, 1.38), center = spot.world(0, 0.05);
    blockCircle(p.x, p.z, 0.2, range);
    const seat = {
      x: p.x, y: spot.y + 0.5, z: p.z, r: spot.ry + Math.PI, exitX: e.x, exitZ: e.z,
      label: '펠트 피아노 의자', instrument: 'piano',
    };
    seats.push(seat);
    interactables.push({
      id: 'piano', kind: 'piano', label: '🎹 어쿠스틱 펠트 피아노 연주',
      x: center.x, y: spot.y + 0.85, z: center.z, radius: 0.95, seat,
    });
  }

  // 2인 동시 눕기 킹사이즈 침대 (폭 2.56m × 길이 2.46m — 기존 침대 면적 대비 2배 이상)
  function makeKingBed(spot, range) {
    spot.box(woodMat, 2.56, 0.32, 2.46, 0, 0.2, 0);
    spot.box(woodMat, 2.64, 1.18, 0.11, 0, 0.59, -1.23);            // 넓은 머리판
    spot.box(woodMat, 2.64, 0.54, 0.08, 0, 0.32, 1.23);             // 발판
    spot.box(linenMat, 2.42, 0.22, 2.32, 0, 0.46, 0);               // 킹 매트리스
    spot.box(quiltMat, 2.46, 0.06, 1.52, 0, 0.59, 0.4);             // 2인용 넉넉한 이불
    spot.box(linenMat, 2.46, 0.065, 0.26, 0, 0.595, -0.4);          // 접어 넘긴 시트
    for (const sx of [-0.62, 0.62]) {
      spot.box(linenMat, 0.88, 0.14, 0.44, sx, 0.64, -0.88);        // 베개 2개
    }
    blockLocal(spot, -1.32, 1.32, -1.26, 1.26, range);
    // 좌·우 독립된 2인 눕기 자리 (옆 사람과 겹치지 않고 각자 가까운 옆쪽으로 내려온다)
    for (const [sx, exitSx, sideName] of [[-0.58, -1.68, '왼쪽'], [0.58, 1.68, '오른쪽']]) {
      const p = spot.world(sx, 0.14), e = spot.world(exitSx, 0.25);
      beds.push({ x: p.x, y: spot.y + 0.63, z: p.z, r: spot.ry, exitX: e.x, exitZ: e.z, label: `2층 킹사이즈 침대 (${sideName})` });
    }
  }

  function makeNightstand(spot, range) {
    spot.box(woodMat, 0.52, 0.56, 0.46, 0, 0.28, 0);
    spot.box(trimMat, 0.34, 0.03, 0.025, 0, 0.38, 0.235);
    spot.cyl(darkMat, 0.075, 0.095, 0.03, 0, 0.575, 0, 10);
    spot.cyl(darkMat, 0.015, 0.015, 0.32, 0, 0.74, 0, 6);
    spot.cyl(shadeMat, 0.1, 0.17, 0.22, 0, 0.96, 0, 12);
    blockLocal(spot, -0.28, 0.28, -0.25, 0.25, range);
    return spot.world(0, 0);
  }

  function makeBookshelf(spot, w, range) {
    spot.box(woodMat, w, 1.05, 0.34, 0, 0.525, 0.17);
    const colors = [quiltMat, cabinetMat, cushionMat, doorMat, fabricMat];
    for (let row = 0; row < 2; row++) {
      spot.box(darkMat, w - 0.1, 0.38, 0.02, 0, 0.28 + row * 0.48, 0.34);
      for (let i = 0; i < Math.floor((w - 0.18) / 0.08); i++) {
        const h = 0.26 + ((i * 7 + row * 3) % 5) * 0.022;
        spot.box(colors[(i + row * 2) % colors.length], 0.06, h, 0.22, -w / 2 + 0.14 + i * 0.08, 0.1 + row * 0.48 + h / 2, 0.23);
      }
    }
    blockLocal(spot, -w / 2, w / 2, 0, 0.36, range);
  }

  function makePendant(x, y, z, drop) {
    batch.cyl(darkMat, 0.009, 0.009, drop, x, y - drop / 2, z, 6);
    batch.cyl(shadeMat, 0.08, 0.24, 0.19, x, y - drop - 0.095, z, 14);
  }

  const rockers = [];
  function makeRockingChair(x, z, ry) {
    const chair = createBatch();
    chair.box(woodMat, 0.6, 0.05, 0.54, 0, 0.43, 0);
    chair.box(woodMat, 0.6, 0.05, 0.72, 0, 0.8, -0.32, -1.82);
    for (const sx of [-1, 1]) {
      chair.box(woodMat, 0.055, 0.045, 0.52, sx * 0.32, 0.64, 0.02);
      chair.box(woodMat, 0.048, 0.62, 0.048, sx * 0.29, 0.33, 0.21);
      chair.box(woodMat, 0.048, 0.62, 0.048, sx * 0.29, 0.33, -0.21);
      for (let k = 0; k < 5; k++) {
        const a = -0.5 + k * 0.25;
        chair.box(woodMat, 0.048, 0.042, 0.22, sx * 0.29, 0.02 + (1 - Math.cos(a)) * 0.9, Math.sin(a) * 0.76, -a);
      }
    }
    const pivot = new THREE.Group();
    pivot.position.set(x, F1, z);
    pivot.rotation.y = ry;
    const rock = new THREE.Group();
    chair.build(rock);
    pivot.add(rock);
    group.add(pivot);
    rockers.push({ rock, phase: rockers.length * 1.7 });
    blockCircle(x, z, 0.28, { minY: G - 3, maxY: F1 + 1.0 });
    seats.push({ x, y: F1 + 0.47, z, r: ry, exitX: x + Math.sin(ry) * 0.65, exitZ: z + Math.cos(ry) * 0.65, label: '포치 흔들의자' });
  }

  // ---------- 실내외 가구 배치 (모든 통로 최소 1.5~2.8m 확보) ----------
  // 1층 거실: 서쪽 벽 벽난로 + 넉넉히 떨어진 3인용 거실 소파 + 티테이블 + 계단 옆 흰 벽면에 밀착한 업라이트 피아노
  makeFireplace(batch.place(IN.minX + P, F1, HEARTH_Z, Math.PI / 2), L1);
  makeRug(batch.place(12.2, F1, HEARTH_Z, 0), 2.1, 2.7);
  makeCoffeeTable(batch.place(11.95, F1, HEARTH_Z, Math.PI / 2), L1);
  makeSofa(batch.place(13.35, F1, HEARTH_Z, -Math.PI / 2), L1, fabricMat, '1층 거실 소파');
  makeUprightPiano(batch.place(STAIR.minX - 0.37, F1, -5.65, -Math.PI / 2), L1);

  // 1층 주방 & 홈바: 북벽 조리대 + 아일랜드 홈바(스툴 3석, 거실 소파와 2.8m 통로 분리!) + 냉장고
  makeKitchenCounter(batch.place(13.2, F1, IN.minZ + P, 0), 4.4, L1);
  makeIsland(batch.place(13.4, F1, -7.75, 0), L1);
  makeFridge(batch.place(16.25, F1, -9.55, 0), L1);
  makePendant(13.4, F2 - SLAB, -7.75, 0.85);
  makePendant(15.3, F2 - SLAB, -3.2, 0.78);

  // 2층 침실 & 다락 라운지: 2인용 킹사이즈 침대 + 양옆 협탁 + 2층 3인용 소파 + 책장
  makeKingBed(batch.place(13.5, F2, -8.35, 0), L2);
  const lampSpotL = makeNightstand(batch.place(11.65, F2, -9.2, 0), L2);
  makeNightstand(batch.place(15.35, F2, -9.2, 0), L2);
  makeRug(batch.place(14.1, F2, -4.5, Math.PI / 2), 2.2, 3.0);
  makeSofa(batch.place(14.2, F2, -2.4, Math.PI), L2, sofa2Mat, '2층 라운지 소파');
  makeCoffeeTable(batch.place(14.2, F2, -3.65, 0), L2);
  makeBookshelf(batch.place(17.0, F2, IN.minZ + 0.38, 0), 2.1, L2);

  // 남쪽 포치 흔들의자 둘 (리조트 수영장과 큰 강을 내려다본다)
  makeRockingChair(11.4, 0.35, 0.08);
  makeRockingChair(12.85, 0.35, -0.06);

  batch.build(group, { noShadow });

  // ---------- 조명 (실내 고정 PointLight 3개로 유지해 셰이더 재컴파일과 픽셀 부하를 막는다) ----------
  const fireSpot = { x: IN.minX + 0.5, y: F1 + 0.45, z: HEARTH_Z };
  const fireLight = new THREE.PointLight('#ff8a3c', 11, 13, 2);
  fireLight.position.set(fireSpot.x + 0.4, F1 + 0.7, HEARTH_Z);
  const fireEntry = { light: fireLight, base: 11, amount: 0.14, speed: 3.6, phase: 0.8 };
  flickerLights.push(fireEntry);
  const pendantLight = new THREE.PointLight('#ffd9a0', 8, 15, 2);
  pendantLight.position.set(14.6, F2 - SLAB - 0.95, -5.2);
  const lampLight = new THREE.PointLight('#ffcf8a', 8, 13, 2);
  lampLight.position.set(14.0, F2 + 1.4, -6.2);
  group.add(fireLight, pendantLight, lampLight);

  const flames = [0, 1, 2].map((i) => {
    const s = kit.glowSprite(i === 1 ? '#ffd27a' : '#ff7a2a', 0.56, 0.85);
    s.position.set(fireSpot.x - 0.06, F1 + 0.34, HEARTH_Z + (i - 1) * 0.18);
    group.add(s);
    return s;
  });
  const fireGlow = kit.glowSprite('#ff7a2a', 2.5, 0.35);
  fireGlow.position.set(fireSpot.x + 0.22, F1 + 0.55, HEARTH_Z);
  const lampGlow = kit.glowSprite('#ffcf8a', 1.0, 0.5);
  lampGlow.position.set(lampSpotL.x, F2 + 0.96, lampSpotL.z);
  const pendantGlow = kit.glowSprite('#ffd9a0', 1.0, 0.5);
  pendantGlow.position.set(13.4, F2 - SLAB - 0.92, -7.75);
  const pendantGlow2 = kit.glowSprite('#ffd9a0', 1.0, 0.5);
  pendantGlow2.position.set(15.3, F2 - SLAB - 0.86, -3.2);
  group.add(fireGlow, lampGlow, pendantGlow, pendantGlow2);

  scene.add(group);

  // ---------- 카메라용 실내 구역 ----------
  const inStairwell = (x, z) => x > STAIR.minX && z > STAIR.zHigh;
  const roofCeil = (x, z) => roofAt(Math.min(IN.maxZ, Math.max(IN.minZ, z))) - 0.24;
  const zone = { minX: IN.minX, maxX: IN.maxX, minZ: IN.minZ, maxZ: IN.maxZ, glows, camDistance: 2.7 };
  const LEVEL_SPLIT = F2 + 0.6;
  interiors.push({
    ...zone, name: 'house-1f', minY: -Infinity, maxY: LEVEL_SPLIT,
    ceilAt: (x, z) => (inStairwell(x, z) ? roofCeil(x, z) : F2 - SLAB),
    floorAt: () => F1,
  });
  interiors.push({
    ...zone, name: 'house-2f', minY: LEVEL_SPLIT, maxY: Infinity,
    ceilAt: roofCeil,
    floorAt: (x, z) => (inStairwell(x, z) ? F1 : F2),
  });

  const dayPane = new THREE.Color('#7f93a8'), nightPane = new THREE.Color('#ffc46b');
  const dayInside = new THREE.Color('#bfe0ff'), nightInside = new THREE.Color('#141c33');
  const shadeDay = new THREE.Color('#d8cdb8'), shadeNight = new THREE.Color('#ffe2ad');

  return {
    group,
    fireplace: fireSpot,
    bounds: { minX: X0, maxX: X1, minZ: Z0, maxZ: Z1, f1: F1, f2: F2 },
    // 클릭 자동 이동용 문턱·계단 포털 좌표
    portals: {
      southOut: { x: DOOR.x, z: PORCH_Z + 0.9 },
      southIn: { x: DOOR.x, z: Z1 - 0.85 },
      westOut: { x: X0 - 1.0, z: WEST_DOOR.z },
      westIn: { x: X0 + 1.05, z: WEST_DOOR.z },
      stairBottom: { x: (STAIR.minX + STAIR.maxX) / 2, z: STAIR.zLow + 0.65 },
      stairTop: { x: (STAIR.minX + STAIR.maxX) / 2, z: STAIR.zHigh - 0.85 },
      stairHall2F: { x: STAIR.minX - 0.95, z: STAIR.zHigh - 0.85 },
      balconyIn: { x: X0 + 0.9, z: BALCONY.doorZ },
      balconyOut: { x: (BALCONY.minX + BALCONY.maxX) / 2, z: BALCONY.doorZ },
    },
    roofed: { minX: BALCONY.minX - 0.2, maxX: X1 + 0.35, minZ: Z0 - 0.35, maxZ: PORCH_Z + 0.25 },
    setNight(night) {
      paneOutMat.color.copy(dayPane).lerp(nightPane, night);
      paneInMat.color.copy(dayInside).lerp(nightInside, night);
      shadeMat.color.copy(shadeDay).lerp(shadeNight, night);
      for (const glow of glows) glow.material.opacity = 0.2 * night;
      pendantLight.intensity = 3.0 + 9.5 * night;
      lampLight.intensity = 2.0 + 7.5 * night;
      lampGlow.material.opacity = 0.12 + 0.45 * night;
      pendantGlow.material.opacity = 0.12 + 0.45 * night;
      pendantGlow2.material.opacity = 0.12 + 0.45 * night;
      fireEntry.base = 7 + 6 * night;
    },
    update(t) {
      flames.forEach((s, i) => {
        const f = 1 + Math.sin(t * (8 + i * 2.7) + i * 2.1) * 0.18 + Math.sin(t * 19 + i) * 0.08;
        s.scale.set(0.46 * f, 0.68 * f, 1);
        s.position.y = F1 + 0.34 + 0.05 * f;
      });
      fireGlow.material.opacity = 0.3 + Math.sin(t * 6.3) * 0.05;
      for (const r of rockers) r.rock.rotation.x = Math.sin(t * 1.25 + r.phase) * 0.045;
    },
  };
}
