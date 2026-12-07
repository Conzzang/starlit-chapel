// 펫 3종: 강아지 · 오리 · 반딧불 요정. 전부 코드로 만든 로우폴리 모델이다(.glb 없음).
//  - 펫의 좌표는 네트워크로 보내지 않는다. 각 화면이 "주인 캐릭터의 위치"만 보고 따로 계산한다.
//  - 움직이지 않는 부위는 하나로 병합하고(색은 꼭짓점 색), 꼬리·귀·다리·날개처럼 움직이는 부위만 따로 둔다.
//  - 나중에 .glb 로 바꿀 때는 buildDog / buildDuck / buildFairy 가 돌려주는 모양
//    ({ group, parts }: parts 는 이름으로 찾는 움직이는 부위)만 맞추면 animate* 함수는 그대로 쓸 수 있다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { audio } from './audio.js';

// ===== 조정할 수 있는 수치 =====
export const PET = {
  FOLLOW_BACK: 0.95,     // 주인 뒤쪽으로 떨어지는 거리(m)
  FOLLOW_SIDE: 0.7,      // 주인 오른쪽으로 비켜서는 거리(m)
  START_DISTANCE: 0.55,  // 목표 지점에서 이만큼 벗어나면 다시 걷기 시작한다
  STOP_DISTANCE: 0.16,   // 이만큼 가까워지면 멈춘다
  WALK_SPEED: 4.0,       // 걷는 주인을 따라갈 때의 최고 속도(m/s)
  RUN_SPEED: 7.0,        // 달리는 주인을 따라갈 때
  SWIM_SPEED: 3.0,
  WARP_DISTANCE: 6.5,    // 주인과 이보다 멀어지면 곁으로 순간이동
  WARP_LEVEL: 1.3,       // 주인과 높이가 이만큼 차이 난 채 잠시 지나면(층이 달라지면) 순간이동
  STUCK_TIME: 2.5,       // 벽에 막혀 이 시간(초) 동안 다가가지 못하면 순간이동
};

// 종류: 위치 패킷·hello 의 pt 값으로 그대로 실린다
export const PETS = {
  dog: { label: '강아지', icon: '🐶', names: ['강아지', '멍멍이', '개', 'dog'], sound: 'petBark' },
  duck: { label: '오리', icon: '🦆', names: ['오리', 'duck'], sound: 'petQuack' },
  fairy: { label: '요정', icon: '🧚', names: ['요정', '반딧불', '반딧불요정', 'fairy'], sound: 'petChime' },
};
export const isPetKind = (kind) => typeof kind === 'string' && Object.hasOwn(PETS, kind);

const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// ---------- 모델 조립 도우미 ----------
const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpColor = new THREE.Color();
// 도형 하나를 색칠하고 제자리에 놓는다. 색은 꼭짓점 색으로 넣어 재질 하나로 여러 색을 그린다.
function piece(geometry, color, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], [rx, ry, rz] = [0, 0, 0]) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  tmpMatrix.compose(new THREE.Vector3(x, y, z), tmpQuat.setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(tmpMatrix);
  geo.deleteAttribute('uv');
  tmpColor.set(color);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) { colors[i] = tmpColor.r; colors[i + 1] = tmpColor.g; colors[i + 2] = tmpColor.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}
const ball = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
// 여러 조각을 메쉬 하나로 합친다. pivot: 이 부위가 도는 중심 (조각들은 pivot 기준 좌표로 만든다)
function part(name, pieces, pivot = [0, 0, 0], material = bodyMaterial) {
  const mesh = new THREE.Mesh(mergeGeometries(pieces, false), material);
  mesh.name = name;
  mesh.position.set(pivot[0], pivot[1], pivot[2]);
  mesh.castShadow = material === bodyMaterial;
  return mesh;
}

let glowTexture = null;
function getGlowTexture() {
  if (!glowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowTexture = new THREE.CanvasTexture(c);
    glowTexture.colorSpace = THREE.SRGBColorSpace;
  }
  return glowTexture;
}

// ---------- 강아지 (정면 +z, 키 약 0.6m) ----------
function buildDog() {
  const FUR = '#d9a066', CREAM = '#f3e3c3', BROWN = '#8a5a34', DARK = '#2a1d16';
  const group = new THREE.Group();
  const torso = new THREE.Group(); // 앉을 때 통째로 세우는 몸통
  torso.name = 'torso';
  torso.position.set(0, 0.25, 0);
  torso.add(part('body', [
    piece(ball(0.17, 12, 9), FUR, [0, 0, 0], [1, 0.92, 1.4]),
    piece(ball(0.11), CREAM, [0, -0.05, 0.1], [1, 0.8, 1.1]),   // 배
  ]));
  const head = part('head', [
    piece(ball(0.17, 12, 10), FUR),
    piece(ball(0.085), CREAM, [0, -0.045, 0.14], [1.1, 0.85, 1]), // 주둥이
    piece(ball(0.028, 6, 5), DARK, [0, -0.02, 0.22]),              // 코
    piece(ball(0.026, 6, 5), DARK, [-0.07, 0.035, 0.145]),         // 눈
    piece(ball(0.026, 6, 5), DARK, [0.07, 0.035, 0.145]),
  ], [0, 0.2, 0.2]);
  for (const sx of [-1, 1]) { // 귀: 위쪽을 축으로 까딱인다
    const ear = part(sx < 0 ? 'earL' : 'earR', [piece(ball(0.07, 8, 6), BROWN, [0, -0.07, 0], [0.55, 1.25, 0.9])], [sx * 0.135, 0.1, -0.02]);
    head.add(ear);
  }
  torso.add(head);
  const tail = part('tail', [piece(new THREE.ConeGeometry(0.035, 0.2, 7), BROWN, [0, 0.1, 0])], [0, 0.07, -0.22]);
  tail.rotation.x = -0.7;
  torso.add(tail);
  group.add(torso);
  [[-0.09, 0.14, 'legFL'], [0.09, 0.14, 'legFR'], [-0.09, -0.15, 'legBL'], [0.09, -0.15, 'legBR']].forEach(([x, z, name]) => {
    group.add(part(name, [
      piece(new THREE.CylinderGeometry(0.042, 0.038, 0.17, 7), FUR, [0, -0.085, 0]),
      piece(ball(0.045, 7, 5), CREAM, [0, -0.165, 0.012], [1, 0.6, 1.25]), // 발
    ], [x, 0.19, z]));
  });
  return group;
}

// ---------- 오리 (정면 +z, 키 약 0.5m) ----------
function buildDuck() {
  const WHITE = '#f6f3ea', ORANGE = '#f29a2e', DARK = '#1f1a16', SHADE = '#e1dccd';
  const group = new THREE.Group();
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.set(0, 0.2, 0);
  torso.add(part('body', [
    piece(ball(0.16, 12, 9), WHITE, [0, 0, 0], [1, 0.88, 1.35]),
    piece(new THREE.ConeGeometry(0.07, 0.14, 7), WHITE, [0, 0.07, -0.2], [1, 1, 1], [-0.9, 0, 0]), // 치켜든 꽁지
    piece(ball(0.07, 8, 6), WHITE, [0, 0.13, 0.11], [1, 1.3, 1]),  // 목
  ]));
  torso.add(part('head', [
    piece(ball(0.11, 12, 9), WHITE),
    piece(ball(0.055, 8, 6), ORANGE, [0, -0.025, 0.115], [1.25, 0.5, 1.3]), // 부리
    piece(ball(0.02, 6, 5), DARK, [-0.055, 0.03, 0.085]),
    piece(ball(0.02, 6, 5), DARK, [0.055, 0.03, 0.085]),
  ], [0, 0.27, 0.14]));
  for (const sx of [-1, 1]) { // 날개: 어깨를 축으로 턴다
    torso.add(part(sx < 0 ? 'wingL' : 'wingR', [piece(ball(0.1, 9, 6), SHADE, [0, -0.07, -0.02], [0.3, 0.85, 1.25])], [sx * 0.155, 0.07, 0]));
  }
  group.add(torso);
  for (const sx of [-1, 1]) {
    group.add(part(sx < 0 ? 'footL' : 'footR', [
      piece(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 5), ORANGE, [0, -0.04, 0]),
      piece(ball(0.05, 7, 5), ORANGE, [0, -0.08, 0.03], [1, 0.25, 1.5]),
    ], [sx * 0.065, 0.095, 0]));
  }
  return group;
}

// ---------- 반딧불 요정 (어깨 높이에서 떠다닌다) ----------
function buildFairy() {
  const group = new THREE.Group();
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); // 스스로 빛나는 몸
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.add(part('body', [
    piece(ball(0.045, 9, 7), '#fff6c8', [0, 0.045, 0]),              // 머리
    piece(ball(0.04, 8, 6), '#e9ff9a', [0, -0.02, -0.005], [0.85, 1.3, 0.85]), // 빛나는 몸
  ], [0, 0, 0], lit));
  const wingMat = new THREE.MeshBasicMaterial({ color: '#f4fff0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const wingGeo = new THREE.CircleGeometry(0.075, 8).scale(1, 1.5, 1).translate(0.07, 0.04, 0);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.name = sx < 0 ? 'wingL' : 'wingR';
    wing.scale.x = sx;
    wing.position.set(0, 0.0, -0.02);
    torso.add(wing);
  }
  // 발광: 조명이 아니라 가산 블렌딩 스프라이트 (밤에는 더 크게, 더 밝게)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: '#e2ff7a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.name = 'glow';
  torso.add(glow);
  group.add(torso);
  return group;
}

const BUILDERS = { dog: buildDog, duck: buildDuck, fairy: buildFairy };
const FLOATING = { fairy: true }; // 바닥을 걷지 않고 떠다니는 펫
const protoCache = new Map(); // 종류별 원형 Group 캐시 (펫을 바꿔 불러도 지오메트리를 다시 만들지 않는다)

function createPetInstance(kind) {
  let proto = protoCache.get(kind);
  if (!proto) {
    proto = BUILDERS[kind]();
    protoCache.set(kind, proto);
  }
  const group = proto.clone(true);
  // 요정의 발광 스프라이트는 개체마다 투명도를 따로 바꾸므로 재질만 가볍게 복제한다
  const glow = group.getObjectByName('glow');
  if (glow && glow.material) glow.material = glow.material.clone();
  return group;
}

function findParts(group) {
  const parts = {};
  group.traverse((o) => { if (o.name) parts[o.name] = o; });
  return parts;
}

// ---------- 동작 ----------
// p: 펫 상태. gait(0~1 걷는 정도), stride(걸음 위상), sit(0~1 앉은 정도), swim(0~1), time
function animateDog(p, dt) {
  const { parts } = p;
  const swing = Math.sin(p.stride) * 0.75 * p.gait;
  const paddle = Math.sin(p.time * 11) * 0.7 * p.swim; // 개헤엄
  parts.legFL.rotation.x = swing + paddle;
  parts.legBR.rotation.x = swing * (1 - p.sit) - 1.25 * p.sit + paddle;
  parts.legFR.rotation.x = -swing - paddle;
  parts.legBL.rotation.x = -swing * (1 - p.sit) - 1.25 * p.sit - paddle;
  // 앉으면 엉덩이를 내리고 몸통을 세운 채 주인을 올려다본다
  parts.torso.rotation.x = -0.55 * p.sit + 0.12 * p.swim;
  parts.torso.position.y = 0.25 - 0.045 * p.sit + Math.abs(Math.sin(p.stride)) * 0.03 * p.gait;
  parts.torso.position.z = -0.03 * p.sit;
  parts.head.rotation.x = -0.25 * p.sit - 0.3 * p.swim + Math.sin(p.time * 1.3) * 0.04;
  parts.head.rotation.z = Math.sin(p.time * 0.7) * 0.12 * p.sit; // 고개 갸웃
  const flop = Math.sin(p.stride * 2) * 0.35 * p.gait;
  parts.earL.rotation.z = -0.25 - flop;
  parts.earR.rotation.z = 0.25 + flop;
  // 꼬리: 걸을 때 살랑, 주인 곁에 앉으면 신나게
  parts.tail.rotation.z = Math.sin(p.time * (8 + 9 * p.sit)) * (0.45 + 0.35 * p.sit);
}

function animateDuck(p, dt) {
  const { parts } = p;
  const land = 1 - p.swim;
  const step = Math.sin(p.stride);
  parts.torso.rotation.z = step * 0.24 * p.gait * land;                 // 뒤뚱뒤뚱
  parts.torso.rotation.y = step * 0.12 * p.gait * land;
  parts.torso.position.y = 0.2 + Math.abs(step) * 0.02 * p.gait * land + Math.sin(p.time * 2.2) * 0.012 * p.swim; // 물 위에서는 살짝 출렁
  parts.footL.rotation.x = step * 0.8 * p.gait;
  parts.footR.rotation.x = -step * 0.8 * p.gait;
  parts.footL.visible = parts.footR.visible = p.swim < 0.6;
  parts.head.rotation.x = Math.sin(p.stride * 2) * 0.1 * p.gait + Math.sin(p.time * 0.9) * 0.04;
  parts.head.rotation.y = Math.sin(p.time * 0.5) * 0.25 * (1 - p.gait);
  // 가끔 날개를 턴다
  p.flapIn -= dt;
  if (p.flapIn <= 0) { p.flapIn = 5 + Math.random() * 7; p.flap = 0.9; }
  let flap = 0;
  if (p.flap > 0) { p.flap -= dt; flap = Math.abs(Math.sin(p.flap * 22)) * Math.min(1, p.flap / 0.25); }
  parts.wingL.rotation.z = -0.08 - flap * 1.1;
  parts.wingR.rotation.z = 0.08 + flap * 1.1;
}

function animateFairy(p, dt, env) {
  const { parts } = p;
  const beat = Math.sin(p.time * 46);
  parts.wingL.rotation.y = 0.5 + beat * 0.6;
  parts.wingR.rotation.y = -0.5 - beat * 0.6;
  parts.torso.rotation.x = 0.25 * p.gait; // 날아갈 때 앞으로 살짝 숙인다
  const night = env.nightVis;
  const pulse = 0.85 + Math.sin(p.time * 3.1) * 0.15;
  parts.glow.scale.setScalar((0.34 + 0.5 * night) * pulse);
  parts.glow.material.opacity = (0.4 + 0.5 * night) * pulse;
}

const ANIMATORS = { dog: animateDog, duck: animateDuck, fairy: animateFairy };

// deps: { scene, fx, world, resolve(vec3, footY) }   resolve: 그 지점을 벽·가구 밖으로 밀어내는 함수
export function createPets({ scene, fx, world, resolve }) {
  const { walkHeight, pool, env } = world;
  const pets = new Map(); // 주인 actor → 펫 상태
  const target = new THREE.Vector3();
  const inBasin = (x, z) => x > pool.minX && x < pool.maxX && z > pool.minZ && z < pool.maxZ;

  function sparkle(x, y, z, strong) {
    fx.ring({ x, y: y + 0.04, z, color: '#ffe29a', r0: 0.12, r1: strong ? 0.85 : 0.55, life: 0.5, alpha: 0.85 });
    const count = strong ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      fx.emit({
        x, y: y + 0.25, z, vx: Math.cos(a) * 0.9, vy: 0.6 + Math.random() * 1.1, vz: Math.sin(a) * 0.9,
        gravity: 1.6, drag: 1.2, life: 0.6 + Math.random() * 0.4, size: 0.12, sizeEnd: 0.03, color: i % 2 ? '#fff0b8' : '#ffd166',
      });
    }
  }

  // 주인이 실제로 딛고 있는 바닥 높이 (앉으면 발이 좌석 속으로 내려가 있으므로 여유를 준다)
  const ownerFloor = (owner) => walkHeight(owner.group.position.x, owner.group.position.z, owner.group.position.y + 0.7);

  // 주인 곁의 자리 후보: [뒤로, 오른쪽으로] 떨어지는 거리. 앞의 것부터 시도한다.
  const SPOTS = [[PET.FOLLOW_BACK, PET.FOLLOW_SIDE], [PET.FOLLOW_BACK, -PET.FOLLOW_SIDE], [1.0, 0], [0.1, 0.8], [0.1, -0.8], [-0.7, 0.5], [0.35, 0]];
  const POSED_SPOTS = [[-0.15, 0.85], [-0.15, -0.85], [0.7, 0.5], [0.7, -0.5], [0.35, 0]];
  const probe = new THREE.Vector3();
  // 주인 곁에서 펫이 머물 자리를 고른다: 평소에는 뒤쪽 대각선, 주인이 앉거나 누우면 바로 옆.
  // 그 자리가 벽·가구 속이거나 주인과 다른 층(벽 너머 바깥, 계단 구멍 아래)이면 다음 후보로 넘어간다.
  // p.spot: 지금 쓰는 후보 번호. 아직 쓸 만하면 그대로 둬서 자리가 이리저리 바뀌지 않게 한다.
  function restSpot(owner, out, p) {
    const o = owner.group.position, h = owner.group.rotation.y;
    const fwdX = Math.sin(h), fwdZ = Math.cos(h), rightX = -fwdZ, rightZ = fwdX;
    const list = owner.pose !== 0 ? POSED_SPOTS : SPOTS;
    const floor = ownerFloor(owner);
    const usable = (index) => {
      const [back, side] = list[index];
      out.set(o.x - fwdX * back + rightX * side, floor, o.z - fwdZ * back + rightZ * side);
      if (p.floating) return true;
      probe.copy(out);
      resolve(probe, floor);
      if (Math.hypot(probe.x - out.x, probe.z - out.z) > 0.12) return false; // 벽이나 가구 속
      return Math.abs(walkHeight(out.x, out.z, floor) - floor) < 0.5;        // 주인과 같은 바닥
    };
    // 1.5초 동안은 고른 자리를 유지하고, 그 뒤에는 더 좋은(앞 순서) 자리가 다시 비었는지 본다
    const now = performance.now();
    if (p.spotList === list && now - p.spotAt < 1500 && usable(p.spot)) return out;
    p.spotList = list;
    p.spotAt = now;
    for (let i = 0; i < list.length; i++) if (usable(i)) { p.spot = i; return out; }
    p.spot = list.length - 1;
    out.set(o.x, floor, o.z); // 둘 곳이 없으면 주인 발치
    return out;
  }

  function place(p, owner) {
    restSpot(owner, target, p);
    if (p.floating) {
      p.pos.set(target.x, owner.group.position.y + 1.25, target.z);
    } else {
      p.pos.set(target.x, walkHeight(target.x, target.z, ownerFloor(owner)), target.z);
    }
    p.heading = owner.group.rotation.y;
    p.moving = false;
    p.stuck = 0; p.levelOff = 0;
    p.lastOwner.copy(owner.group.position);
  }

  function warp(p, owner) {
    sparkle(p.pos.x, p.pos.y, p.pos.z, false);
    place(p, owner);
    sparkle(p.pos.x, p.pos.y, p.pos.z, false);
  }

  function dismiss(owner, quiet) {
    const p = pets.get(owner);
    if (!p) return;
    pets.delete(owner);
    scene.remove(p.group);
    if (p.parts.glow?.material) p.parts.glow.material.dispose();
    if (!quiet) {
      sparkle(p.pos.x, p.pos.y, p.pos.z, true);
      audio.play('petBye', p.pos);
    }
  }

  return {
    // 주인(actor)의 펫을 바꾼다. kind 가 null 이면 해제. quiet: 이펙트·소리 없이 (이미 데리고 있던 펫이 처음 보일 때)
    set(owner, kind, { quiet = false } = {}) {
      const current = pets.get(owner);
      if ((current ? current.kind : null) === (kind || null)) return;
      dismiss(owner, quiet || Boolean(kind)); // 교체할 때는 새 펫의 소환 이펙트만 낸다
      if (!isPetKind(kind)) return;
      const group = createPetInstance(kind);
      const p = {
        kind, group, parts: findParts(group), floating: Boolean(FLOATING[kind]),
        pos: new THREE.Vector3(), heading: 0, moving: false,
        gait: 0, stride: 0, sit: 0, swim: 0, time: Math.random() * 10,
        spot: 0, spotList: null, spotAt: 0, stuck: 0, levelOff: 0, rippleIn: 0, trailIn: 0, flapIn: 3 + Math.random() * 4, flap: 0, grow: 0,
        lastOwner: new THREE.Vector3(),
      };
      place(p, owner);
      group.position.copy(p.pos);
      group.scale.setScalar(0.01);
      scene.add(group);
      pets.set(owner, p);
      if (!quiet) {
        sparkle(p.pos.x, p.pos.y, p.pos.z, true);
        audio.play(PETS[kind].sound, p.pos);
      }
    },
    remove(owner) { dismiss(owner, true); },
    kindOf(owner) { return pets.get(owner)?.kind || null; },
    get(owner) { return pets.get(owner) || null; },

    update(dt) {
      for (const [owner, p] of pets) {
        const o = owner.group.position;
        p.group.visible = owner.group.visible;
        if (!owner.group.visible) continue;
        p.time += dt;
        p.grow += (1 - p.grow) * damp(9, dt); // 소환될 때 톡 하고 커진다
        p.group.scale.setScalar(p.grow);

        // 주인이 한 번에 멀리 옮겨 갔으면(별빛 점멸, 좌석으로 붙기) 곧바로 따라간다
        const ownerJump = p.lastOwner.distanceTo(o);
        p.lastOwner.copy(o);
        const maxSpeed = owner.swimming ? PET.SWIM_SPEED : owner.running ? PET.RUN_SPEED : PET.WALK_SPEED;

        if (p.floating) {
          // ----- 떠다니는 펫: 주인 어깨 높이의 옆자리를 느슨하게 따라간다 -----
          restSpot(owner, target, p);
          const h = owner.group.rotation.y;
          target.x += Math.sin(h) * 0.55; target.z += Math.cos(h) * 0.55; // 뒤보다는 어깨 옆
          target.y = o.y + (owner.pose === 2 ? 0.85 : owner.pose === 1 ? 1.5 : 1.3) + Math.sin(p.time * 2.1) * 0.09;
          const dist = p.pos.distanceTo(target);
          if (dist > PET.WARP_DISTANCE || ownerJump > 3) { warp(p, owner); }
          else {
            const before = p.pos.clone();
            p.pos.lerp(target, damp(owner.running ? 5.5 : 3.5, dt));
            const moved = p.pos.distanceTo(before) / Math.max(dt, 1e-4);
            p.gait += (Math.min(1, moved / 2.5) - p.gait) * damp(6, dt);
            if (moved > 0.4) p.heading = lerpAngle(p.heading, Math.atan2(p.pos.x - before.x, p.pos.z - before.z), damp(8, dt));
            else p.heading = lerpAngle(p.heading, h, damp(3, dt));
          }
          p.trailIn -= dt;
          if (p.trailIn <= 0) { // 빛가루 꼬리
            p.trailIn = 0.045;
            fx.emit({
              x: p.pos.x + (Math.random() - 0.5) * 0.05, y: p.pos.y - 0.03, z: p.pos.z + (Math.random() - 0.5) * 0.05,
              vy: -0.15, life: 0.55 + Math.random() * 0.3, size: 0.07, sizeEnd: 0.015, color: '#e9ff9a', alpha: 0.5 + 0.4 * env.nightVis,
            });
          }
        } else {
          // ----- 걷는 펫 -----
          restSpot(owner, target, p);
          const floorOfOwner = ownerFloor(owner);
          const dx = target.x - p.pos.x, dz = target.z - p.pos.z;
          const dist = Math.hypot(dx, dz);
          if (!p.moving && dist > PET.START_DISTANCE) p.moving = true;
          else if (p.moving && dist < PET.STOP_DISTANCE) p.moving = false;

          let speed = 0;
          if (p.moving) {
            speed = Math.min(maxSpeed, dist * 4.5 + 0.6);
            const stepLen = Math.min(dist, speed * dt);
            const fromX = p.pos.x, fromZ = p.pos.z;
            p.pos.x += (dx / dist) * stepLen;
            p.pos.z += (dz / dist) * stepLen;
            resolve(p.pos, p.pos.y); // 벽·가구 속으로 들어가지 않는다
            const progressed = dist - Math.hypot(target.x - p.pos.x, target.z - p.pos.z);
            p.stuck = progressed < stepLen * 0.25 ? p.stuck + dt : 0;
            speed = Math.hypot(p.pos.x - fromX, p.pos.z - fromZ) / Math.max(dt, 1e-4);
            if (speed > 0.3) p.heading = lerpAngle(p.heading, Math.atan2(p.pos.x - fromX, p.pos.z - fromZ), damp(12, dt));
          } else {
            p.stuck = 0;
            // 멈추면 주인을 바라본다
            p.heading = lerpAngle(p.heading, Math.atan2(o.x - p.pos.x, o.z - p.pos.z), damp(5, dt));
          }

          // 바닥 높이: 층을 구분하는 판정 그대로 (계단·2층·수영장 데크). 물에서는 수면에 뜬다.
          const floorY = walkHeight(p.pos.x, p.pos.z, p.pos.y);
          const afloat = inBasin(p.pos.x, p.pos.z) && floorY < pool.waterY - 0.25;
          const restY = afloat ? pool.waterY - (p.kind === 'dog' ? 0.27 : 0.1) : floorY;
          p.pos.y += (restY - p.pos.y) * damp(afloat ? 6 : 16, dt);
          p.swim += ((afloat ? 1 : 0) - p.swim) * damp(7, dt);
          if (afloat && speed > 0.3) { // 물결 링
            p.rippleIn -= dt;
            if (p.rippleIn <= 0) {
              p.rippleIn = 0.4;
              fx.ring({ x: p.pos.x, y: pool.waterY + 0.015, z: p.pos.z, color: '#d8f8ff', r0: 0.1, r1: 0.5, life: 0.9, alpha: 0.55, ease: 2.5, soft: true });
            }
          }

          // 너무 멀어졌거나, 층이 달라졌거나, 막혀서 못 오면 곁으로 순간이동
          p.levelOff = Math.abs(floorOfOwner - p.pos.y) > PET.WARP_LEVEL && !afloat && !owner.swimming ? p.levelOff + dt : 0;
          if (Math.hypot(o.x - p.pos.x, o.z - p.pos.z) > PET.WARP_DISTANCE || ownerJump > 3 || p.levelOff > 0.7 || p.stuck > PET.STUCK_TIME) {
            warp(p, owner);
            speed = 0;
          }

          p.gait += ((speed > 0.4 ? 1 : 0) - p.gait) * damp(10, dt);
          p.stride += speed * dt * (p.kind === 'duck' ? 15 : 11);
          // 주인이 서 있고 나도 멈췄으면 앉는다 (강아지). 물에서는 앉지 않는다.
          const wantSit = !p.moving && !afloat && !owner.walking;
          p.sit += ((wantSit ? 1 : 0) - p.sit) * damp(4, dt);
        }

        p.group.position.copy(p.pos);
        p.group.rotation.y = p.heading;
        ANIMATORS[p.kind](p, dt, env);
      }
    },
  };
}
