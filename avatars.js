// 캐릭터: 코드로 조립하는 둥근 치비 인형 (외부 3D 파일 없음), 이름표
// 정면은 +z, 발은 y=0, 키는 AVATAR_HEIGHT. 다리 길이(HIP_Y)는 game.js 의 SIT_DROP(0.5)과 맞춰
// 앉을 때 다리를 앞으로 접으면 엉덩이가 좌판 높이에 딱 놓인다.
import * as THREE from 'three';

export const AVATAR_HEIGHT = 1.5;
const HIP_Y = 0.5;       // 다리가 붙는 높이 (= 다리 길이)
const SHOULDER_Y = 0.9;  // 팔이 붙는 높이
const HEAD_Y = 1.17;     // 머리 중심
const HEAD_R = 0.3;

// 고를 수 있는 캐릭터 프리셋. id 는 접속자끼리 주고받으므로 바꾸면 상대 화면에서 기본 캐릭터로 보인다.
// 새 캐릭터를 추가하려면 아래 목록에 한 줄을 더하면 된다.
export const AVATAR_PRESETS = [
  { id: 'star',   name: '별이',   skin: '#ffd9bf', shirt: '#f2c14e', pants: '#3d4a7a', accent: '#fff4c2', hat: 'beanie' },
  { id: 'moon',   name: '달이',   skin: '#f6d2b8', shirt: '#6c7bd9', pants: '#2c2f45', accent: '#e8ecff', hat: 'cap' },
  { id: 'rose',   name: '로즈',   skin: '#ffe0cc', shirt: '#e86f8a', pants: '#5a3550', accent: '#ff9db3', hat: 'bow' },
  { id: 'mint',   name: '민트',   skin: '#f3cfb3', shirt: '#5ec2a0', pants: '#2f5248', accent: '#e9fff6', hat: 'ears' },
  { id: 'cocoa',  name: '코코',   skin: '#c98e6a', shirt: '#b5653d', pants: '#3b2a22', accent: '#5a3a28', hat: 'hair' },
  { id: 'cloud',  name: '구름이', skin: '#ffe6d5', shirt: '#eef2f7', pants: '#8b98ad', accent: '#ffd76a', hat: 'halo' },
];
const presetById = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

// 로비·게임이 쓰는 목록. 예전처럼 비동기 함수 모양을 유지한다.
export async function fetchModels() {
  return AVATAR_PRESETS.map((p) => ({ ...p }));
}

// ---------- 공유 지오메트리 (모든 캐릭터가 같이 쓴다) ----------
const GEO = {
  head: new THREE.SphereGeometry(HEAD_R, 20, 16),
  torso: new THREE.CapsuleGeometry(0.2, 0.2, 6, 14),
  limb: new THREE.CapsuleGeometry(0.075, 0.3, 4, 10),
  hand: new THREE.SphereGeometry(0.075, 10, 8),
  eye: new THREE.SphereGeometry(0.04, 10, 8),
  shine: new THREE.SphereGeometry(0.013, 6, 5),
  cheek: new THREE.CircleGeometry(0.045, 12),
  beanie: new THREE.SphereGeometry(HEAD_R * 1.04, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
  pompom: new THREE.SphereGeometry(0.07, 10, 8),
  capTop: new THREE.SphereGeometry(HEAD_R * 1.03, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
  capBrim: new THREE.CylinderGeometry(0.2, 0.2, 0.025, 16, 1, false, -Math.PI / 2, Math.PI),
  bow: new THREE.ConeGeometry(0.085, 0.16, 4),
  knot: new THREE.SphereGeometry(0.045, 8, 6),
  ear: new THREE.SphereGeometry(0.085, 10, 8),
  tuft: new THREE.SphereGeometry(HEAD_R * 1.05, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  halo: new THREE.TorusGeometry(0.2, 0.025, 8, 28),
};

// 같은 색 재질은 하나만 만들어 공유한다 (드로우콜·셰이더 수 절약)
const materials = new Map();
function mat(color, opts = {}) {
  const key = `${color}|${opts.emissive || ''}|${opts.side || ''}`;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshStandardMaterial({
      color, roughness: 0.82, metalness: 0,
      emissive: opts.emissive || '#000000', emissiveIntensity: opts.emissive ? 0.9 : 0,
      side: opts.side || THREE.FrontSide,
    }));
  }
  return materials.get(key);
}

function mesh(geo, material, pos = [0, 0, 0], scale = null, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  if (scale) m.scale.set(...scale);
  m.castShadow = shadow;
  return m;
}

// 팔·다리: 관절(붙는 곳)을 원점으로 하는 피벗 그룹. rotation.x 로 앞뒤로 흔든다.
function limb(name, material, pos, length, endMaterial) {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(...pos);
  pivot.add(mesh(GEO.limb, material, [0, -length / 2, 0], [1, length / 0.45, 1]));
  if (endMaterial) pivot.add(mesh(GEO.hand, endMaterial, [0, -length, 0]));
  return pivot;
}

function addHat(head, p) {
  const accent = mat(p.accent);
  switch (p.hat) {
    case 'beanie':
      head.add(mesh(GEO.beanie, mat(p.shirt), [0, 0.02, 0]));
      head.add(mesh(GEO.pompom, accent, [0, HEAD_R + 0.07, 0]));
      break;
    case 'cap': {
      head.add(mesh(GEO.capTop, mat(p.shirt), [0, 0.03, 0]));
      const brim = mesh(GEO.capBrim, accent, [0, 0.1, 0.12]);
      head.add(brim);
      break;
    }
    case 'bow':
      for (const sx of [-1, 1]) {
        const wing = mesh(GEO.bow, accent, [sx * 0.1, HEAD_R - 0.02, 0.02]);
        wing.rotation.z = sx * Math.PI / 2;
        head.add(wing);
      }
      head.add(mesh(GEO.knot, accent, [0, HEAD_R - 0.02, 0.02]));
      break;
    case 'ears':
      for (const sx of [-1, 1]) head.add(mesh(GEO.ear, mat(p.shirt), [sx * 0.19, HEAD_R - 0.04, 0], [0.75, 1.15, 0.55]));
      break;
    case 'hair':
      head.add(mesh(GEO.tuft, accent, [0, 0.015, -0.015]));
      break;
    case 'halo': {
      const ring = mesh(GEO.halo, mat('#ffe9a8', { emissive: p.accent }), [0, HEAD_R + 0.12, 0], null, false);
      ring.rotation.x = Math.PI / 2;
      head.add(ring);
      break;
    }
    default: break;
  }
}

function buildChibi(p) {
  const skin = mat(p.skin), shirt = mat(p.shirt), pants = mat(p.pants);
  const dark = mat('#2a211d'), white = mat('#ffffff');
  const root = new THREE.Group();

  // 몸통
  root.add(mesh(GEO.torso, shirt, [0, 0.72, 0], [1, 1, 0.85]));
  root.add(mesh(GEO.hand, pants, [0, HIP_Y + 0.04, 0], [2.4, 1.1, 2.0])); // 골반(바지 윗부분)

  // 머리
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, HEAD_Y, 0);
  head.add(mesh(GEO.head, skin));
  for (const sx of [-1, 1]) {
    head.add(mesh(GEO.eye, dark, [sx * 0.1, 0.0, HEAD_R - 0.035], [1, 1.25, 0.7], false));
    head.add(mesh(GEO.shine, white, [sx * 0.1 + 0.015, 0.02, HEAD_R - 0.005], null, false));
    const cheek = mesh(GEO.cheek, mat('#ff9e9e'), [sx * 0.17, -0.07, HEAD_R - 0.06], null, false);
    cheek.rotation.y = sx * 0.55;
    head.add(cheek);
  }
  addHat(head, p);
  root.add(head);

  // 팔·다리
  const armL = limb('armL', shirt, [-0.25, SHOULDER_Y, 0], 0.34, skin);
  const armR = limb('armR', shirt, [0.25, SHOULDER_Y, 0], 0.34, skin);
  armL.rotation.z = -0.12; armR.rotation.z = 0.12;
  const legL = limb('legL', pants, [-0.1, HIP_Y, 0], HIP_Y - 0.07, dark);
  const legR = limb('legR', pants, [0.1, HIP_Y, 0], HIP_Y - 0.07, dark);
  root.add(armL, armR, legL, legR);

  // game.js 가 매 프레임 불러 팔다리를 움직인다
  // stride: 걸음 위상(라디안), gait: 걷는 정도 0~1, runT: 달리기 0~1, sitT/lieT: 앉기/눕기 0~1, swim: 수영 중
  root.userData.animate = ({ stride = 0, gait = 0, runT = 0, sitT = 0, lieT = 0, swim = false, time = 0 }) => {
    if (swim) {
      const s = time * 5.5;
      armL.rotation.set(-Math.PI * 0.5 + Math.sin(s) * 0.9 * (0.3 + gait), 0, -0.25);
      armR.rotation.set(-Math.PI * 0.5 + Math.sin(s + Math.PI) * 0.9 * (0.3 + gait), 0, 0.25);
      legL.rotation.set(Math.sin(s * 1.4) * 0.35, 0, 0);
      legR.rotation.set(Math.sin(s * 1.4 + Math.PI) * 0.35, 0, 0);
      head.rotation.x = -0.5 * gait;
      return;
    }
    const swing = Math.sin(stride) * gait * (0.55 + 0.35 * runT);
    const fold = -Math.PI / 2 * sitT;
    legL.rotation.set(swing * (1 - sitT) + fold, 0, 0);
    legR.rotation.set(-swing * (1 - sitT) + fold, 0, 0);
    armL.rotation.set(-swing * 1.1 * (1 - sitT) - 0.35 * sitT, 0, -0.12 - 0.05 * lieT);
    armR.rotation.set(swing * 1.1 * (1 - sitT) - 0.35 * sitT, 0, 0.12 + 0.05 * lieT);
    head.rotation.x = 0;
  };
  return root;
}

export async function createAvatar(model) {
  const preset = presetById.get(model?.id) || { ...AVATAR_PRESETS[0], ...model };
  return buildChibi(preset);
}

// 떠난 접속자의 이름표 텍스처·개별 재질을 GPU 메모리에서 정리한다
export function disposeLabel(sprite) {
  if (!sprite) return;
  sprite.material?.map?.dispose();
  sprite.material?.dispose();
}

export function createLabel(text) {
  const FONT = '600 40px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = FONT;
  const w = Math.ceil(g.measureText(text).width) + 44;
  c.width = w; c.height = 64;
  g.font = FONT;
  g.fillStyle = 'rgba(24, 14, 8, 0.72)';
  g.beginPath();
  g.roundRect(0, 0, w, 64, 32);
  g.fill();
  g.fillStyle = '#f8ead0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  sprite.scale.set((w / 64) * 0.26, 0.26, 1);
  sprite.position.y = AVATAR_HEIGHT + 0.28;
  return sprite;
}
