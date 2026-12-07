// 입장 후: 캐릭터 이동·달리기, 수직 2단 점프, 수영장(수영·잠수·25초 숨 게이지), 앉기·눕기, 감정표현, 기도 올리기, 3인칭 카메라, 유령 정리, 나침반
import * as THREE from 'three';
import { AVATAR_HEIGHT, createAvatar, createLabel, disposeLabel } from './avatars.js';
import { cleanChatText, createBubbles, createChat } from './chat.js';
import { cleanNick } from './lobby.js';
import { createNet } from './net.js';
import { audio } from './audio.js';
import { createCommands } from './commands.js';
import { EMOTES, emoteMotion, startEmote } from './emotes.js';
import { createEmotePanel, createToast, initHintToggle } from './hud.js';
import { createSkills, createWings } from './skills.js';
import { createCameraRig } from './camera.js';
import { createStamina } from './stamina.js';
import { createPets, isPetKind, PETS } from './pets.js';
import { createMusicSuite } from './music.js';

const PLAYER_RADIUS = 0.3;
const WALK_SPEED = 3.4;             // m/s
const RUN_SPEED = 6.0;              // m/s (Shift, 이동 키 두 번 누르기, 또는 조이스틱을 끝까지)
const BACKPEDAL_SPEED_RATIO = 0.6;  // 뒷걸음 속도 = 걷기(수영 중엔 수영) 속도 × 이 값. 뒷걸음으로는 달릴 수 없다
const BACKPEDAL_ANGLE = THREE.MathUtils.degToRad(50); // 입력 방향이 정후방에서 좌우 이 각도 안이면 뒷걸음
const SWIM_SPEED = 2.5;             // m/s (수중 이동 속도)
const SWIM_V_SPEED = 2.6;           // m/s (수중 상승/하강 속도)
const JUMP_VELOCITY = 5.6;          // m/s (1단 점프)
const DOUBLE_JUMP_VELOCITY = 5.3;   // m/s (2단 점프)
const WATER_JUMP_VELOCITY = 7.5;    // m/s (수면에서 데크 위로 도약)
const GLIDE_FALL_SPEED = 1.25;      // m/s (빛의 날개로 활공할 때의 낙하 속도)
const BLINK_RANGE = 5;              // m (별빛 점멸 거리)
const GRAVITY = 16.5;               // m/s²
const SEND_INTERVAL = 1 / 12;       // 초
const LAWN_RADIUS = 54;             // 넓어진 언덕 초원 이동 범위
const GHOST_TIMEOUT_MS = 8000;      // 8초 이상 위치 신호가 끊기면 유령 캐릭터로 간주해 정리
export const MAX_STEP_UP = 0.5;     // 걸어서 올라갈 수 있는 턱/수영장 계단 최대 높이
const BODY_HEIGHT = 1.5;            // 머리 위 공간을 따질 때의 키
const MAX_BREATH = 25.0;            // 수중 숨 참기 한도 (초)

// 포즈: 위치 패킷의 p 값으로 상대에게도 전해진다
const POSE_NONE = 0, POSE_SIT = 1, POSE_LIE = 2;
const SIT_DROP = 0.5;               // 앉으면 좌판보다 이만큼 발이 내려간다 (다리를 굽힐 수 없어 좌석 속에 숨긴다)
const SEAT_RANGE = 1.5;             // 이 거리 안의 좌석에 앉을 수 있다
const BED_RANGE = 2.2;              // 이 거리 안의 침대에 눕는다

// 카메라 상하 각도: -1.18 rad(밤하늘 천정 감상) ~ +1.28 rad(부감 시점)
const MIN_PITCH = -1.18;
const MAX_PITCH = 1.28;

const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---------- 충돌 ----------
function pushOut(p, cx, cz, minDist, maxStep = Infinity) {
  const dx = p.x - cx, dz = p.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist) return false;
  if (d2 < 1e-10) {
    p.x += Math.min(minDist, maxStep);
    return true;
  }
  const d = Math.sqrt(d2);
  const push = Math.min(minDist - d, maxStep);
  p.x += (dx / d) * push;
  p.z += (dz / d) * push;
  return push > 1e-5;
}

// 충돌체의 높이 조건 두 가지:
//   maxH       : 땅에서 이만큼 떠 있으면 넘어간다 (벤치 등받이처럼 뛰어넘을 수 있는 것)
//   minY, maxY : 발 높이(footY)가 이 범위일 때만 걸린다 (집의 층별 벽·가구·난간. 2층에서 1층 가구에 걸리지 않는다)
function resolveCollisions(p, colliders, airHeight = 0, dt = 0.016, footY = p.y) {
  const softStep = Math.max(0.08, 6.5 * dt);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const c of colliders) {
      if (c.cameraOnly) continue; // 카메라만 막는 상자 (계단 덩어리 등)
      if (c.minY !== undefined && (footY >= c.maxY || footY + BODY_HEIGHT * 0.9 <= c.minY)) continue;
      const hasMaxH = c.maxH !== undefined;
      if (hasMaxH && airHeight >= c.maxH) continue;
      const stepLimit = hasMaxH ? softStep : Infinity;

      if (c.type === 'box') {
        const cx = Math.min(c.maxX, Math.max(c.minX, p.x));
        const cz = Math.min(c.maxZ, Math.max(c.minZ, p.z));
        if (cx === p.x && cz === p.z) {
          const exits = [p.x - c.minX, c.maxX - p.x, p.z - c.minZ, c.maxZ - p.z];
          const side = exits.indexOf(Math.min(...exits));
          if (side === 0) p.x -= Math.min(exits[0] + PLAYER_RADIUS, stepLimit);
          else if (side === 1) p.x += Math.min(exits[1] + PLAYER_RADIUS, stepLimit);
          else if (side === 2) p.z -= Math.min(exits[2] + PLAYER_RADIUS, stepLimit);
          else p.z += Math.min(exits[3] + PLAYER_RADIUS, stepLimit);
          moved = true;
        } else if (pushOut(p, cx, cz, PLAYER_RADIUS, stepLimit)) moved = true;
      } else if (c.type === 'circle') {
        if (pushOut(p, c.x, c.z, PLAYER_RADIUS + c.r, stepLimit)) moved = true;
      } else if (c.type === 'capsule') {
        const ex = c.bx - c.ax, ez = c.bz - c.az;
        const t = Math.min(1, Math.max(0, ((p.x - c.ax) * ex + (p.z - c.az) * ez) / (ex * ex + ez * ez)));
        if (pushOut(p, c.ax + ex * t, c.az + ez * t, PLAYER_RADIUS + c.r, stepLimit)) moved = true;
      }
    }
    if (!moved) break;
  }
}

function buildLawnBoundary(trees) {
  const BINS = 96, WINDOW = 0.32;
  const reach = new Array(BINS).fill(Infinity);
  for (const tree of trees) {
    const angle = Math.atan2(tree.z, tree.x), dist = Math.hypot(tree.x, tree.z);
    for (let i = 0; i < BINS; i++) {
      const a = (i / BINS) * Math.PI * 2 - Math.PI;
      if (Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) <= WINDOW) reach[i] = Math.min(reach[i], dist);
    }
  }
  for (let i = 0; i < BINS; i++) reach[i] = Math.min(reach[i], LAWN_RADIUS);
  for (let pass = 0; pass < 4; pass++) {
    const prev = reach.slice();
    for (let i = 0; i < BINS; i++) reach[i] = (prev[(i + BINS - 1) % BINS] + 2 * prev[i] + prev[(i + 1) % BINS]) / 4;
  }
  return (x, z) => {
    const f = ((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * BINS;
    const i = Math.floor(f) % BINS, k = f - Math.floor(f);
    return reach[i] * (1 - k) + reach[(i + 1) % BINS] * k;
  };
}

// ---------- 입력 ----------
function createInput(canvas) {
  const keys = new Set();
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
  const DIVE_KEYS = ['ControlLeft', 'ControlRight', 'KeyC', 'KeyX']; // WoW 기본 잠수 키(X) 포함
  const RUN_KEYS = ['ShiftLeft', 'ShiftRight'];
  const BACK_KEYS = ['KeyS', 'ArrowDown'];
  const DOUBLE_TAP_MS = 300; // 같은 이동 키를 이 시간(ms) 안에 두 번 누르면, 이동 키를 모두 뗄 때까지 달린다
  let tapRun = false;
  let lastTap = { code: '', at: -1e9 };
  let jumpRequested = false;
  let jumpHeld = false;
  let diveHeld = false;

  const isTextInput = (el) => (
    (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'range' && el.type !== 'file'))
    && !el.closest('[hidden]')
  );
  window.addEventListener('keydown', (ev) => {
    if (isTextInput(ev.target)) return;
    if (ev.code === 'Space') {
      if (!ev.repeat) jumpRequested = true;
      jumpHeld = true;
      ev.preventDefault();
      return;
    }
    if (DIVE_KEYS.includes(ev.code)) {
      keys.add(ev.code);
      diveHeld = true;
      ev.preventDefault();
      return;
    }
    if (RUN_KEYS.includes(ev.code)) { keys.add(ev.code); return; }
    if (!MOVE_KEYS.includes(ev.code)) return;
    if (!ev.repeat) {
      const now = performance.now();
      if (!BACK_KEYS.includes(ev.code) && lastTap.code === ev.code && now - lastTap.at < DOUBLE_TAP_MS) tapRun = true;
      lastTap = { code: ev.code, at: now };
    }
    keys.add(ev.code);
    ev.preventDefault();
  });
  window.addEventListener('keyup', (ev) => {
    keys.delete(ev.code);
    if (!MOVE_KEYS.some((k) => keys.has(k))) tapRun = false;
    if (ev.code === 'Space') jumpHeld = false;
    if (DIVE_KEYS.includes(ev.code)) {
      diveHeld = DIVE_KEYS.some((k) => keys.has(k));
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    tapRun = false;
    lastTap = { code: '', at: -1e9 };
    jumpRequested = false;
    jumpHeld = false;
    diveHeld = false;
  });
  window.addEventListener('focusin', (ev) => {
    if (isTextInput(ev.target)) {
      keys.clear();
      tapRun = false;
      lastTap = { code: '', at: -1e9 };
      jumpRequested = false;
      jumpHeld = false;
      diveHeld = false;
    }
  });

  const jumpBtn = document.getElementById('jump-btn');
  if (jumpBtn) {
    jumpBtn.addEventListener('pointerdown', (ev) => {
      jumpRequested = true;
      jumpHeld = true;
      ev.preventDefault();
      ev.stopPropagation();
    });
    const endJump = () => { jumpHeld = false; };
    jumpBtn.addEventListener('pointerup', endJump);
    jumpBtn.addEventListener('pointercancel', endJump);
    jumpBtn.addEventListener('pointerleave', endJump);
  }

  const diveBtn = document.getElementById('dive-btn');
  if (diveBtn) {
    diveBtn.addEventListener('pointerdown', (ev) => {
      diveHeld = true;
      ev.preventDefault();
      ev.stopPropagation();
    });
    const endDive = () => { diveHeld = DIVE_KEYS.some((k) => keys.has(k)); };
    diveBtn.addEventListener('pointerup', endDive);
    diveBtn.addEventListener('pointercancel', endDive);
    diveBtn.addEventListener('pointerleave', endDive);
  }

  const stick = { x: 0, y: 0, full: false };
  let runAvailable = true; // 스태미나가 잠기거나 뒷걸음이면 false → 조이스틱 달리기 강조를 끈다
  const pad = document.getElementById('joystick');
  const knob = pad.querySelector('.knob');
  let padPointer = null;
  function moveKnob(ev) {
    const rect = pad.getBoundingClientRect();
    const reach = rect.width / 2 - 22;
    let dx = ev.clientX - (rect.left + rect.width / 2), dy = ev.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > reach) { dx *= reach / len; dy *= reach / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick.x = dx / reach; stick.y = dy / reach;
    stick.full = len >= reach * 0.97; // 끝까지 밀면 달리기
    pad.classList.toggle('run', stick.full && runAvailable);
  }
  function releaseKnob(ev) {
    if (ev.pointerId !== padPointer) return;
    padPointer = null;
    stick.x = stick.y = 0;
    stick.full = false;
    pad.classList.remove('run');
    knob.style.transform = '';
  }
  pad.addEventListener('pointerdown', (ev) => {
    padPointer = ev.pointerId;
    pad.setPointerCapture(ev.pointerId);
    moveKnob(ev);
    ev.preventDefault();
  });
  pad.addEventListener('pointermove', (ev) => { if (ev.pointerId === padPointer) moveKnob(ev); });
  pad.addEventListener('pointerup', releaseKnob);
  pad.addEventListener('pointercancel', releaseKnob);

  // look.steering: 우클릭 드래그 중(캐릭터 진행 방향 조향). look.freeLook: 좌클릭/터치 드래그 중(시점만 회전, 진행 방향 유지)
  const look = { yaw: 0, pitch: 0.32, distance: 5.6, dragging: false, freeLook: false, steering: false, dragEndAt: -1e9 };
  const pointers = new Map();
  let pinch = 0;
  let zoomFactor = 1;
  let leftDown = false, rightDown = false;
  let pendingClick = null;
  const hover = { x: -1, y: -1, active: false };

  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse') {
      if (ev.button === 0) leftDown = true;
      if (ev.button === 2) rightDown = true;
    }
    pointers.set(ev.pointerId, {
      x: ev.clientX, y: ev.clientY, startX: ev.clientX, startY: ev.clientY,
      t0: performance.now(), button: ev.button, type: ev.pointerType, moved: 0,
    });
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* 무시 */ }
    pinch = 0;
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'mouse' && pointers.size === 0) {
      hover.x = ev.clientX; hover.y = ev.clientY; hover.active = true;
    } else {
      hover.active = false;
    }
    const p = pointers.get(ev.pointerId);
    if (!p) return;
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    p.moved = Math.hypot(ev.clientX - p.startX, ev.clientY - p.startY);

    if (pointers.size === 1) {
      if (p.moved > 5) {
        look.dragging = true;
        if (p.type === 'mouse' && p.button === 2) {
          look.steering = true;
          look.freeLook = false;
        } else {
          look.freeLook = true;
          look.steering = false;
        }
      }
      if (look.dragging) {
        const isTouch = ev.pointerType === 'touch';
        const yawSens = isTouch ? 0.019 : 0.0062;
        const pitchSens = isTouch ? 0.012 : 0.0044;
        look.yaw -= dx * yawSens;
        look.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, look.pitch + dy * pitchSens));
      }
    } else if (pointers.size === 2 && ev.pointerType === 'touch') {
      // 모바일 핀치 줌: 두 손가락 사이 거리가 일정 범위(35~380px) 안에서 변할 때만 반영해 버튼 빗맞힘 급전환을 막는다
      const [a, b] = [...pointers.values()];
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap > 35 && gap < 380) {
        if (pinch > 35) zoomFactor *= Math.max(0.88, Math.min(1.14, pinch / gap));
        pinch = gap;
      }
    }
  });
  const endPointer = (ev) => {
    const p = pointers.get(ev.pointerId);
    pointers.delete(ev.pointerId);
    if (ev.pointerType === 'mouse') {
      if (ev.button === 0) leftDown = false;
      if (ev.button === 2) rightDown = false;
    }
    // 드래그하지 않고 짧게 누른 클릭/터치는 이동·상호작용 클릭으로 전달한다
    if (p && p.moved <= 6 && performance.now() - p.t0 < 340 && !(leftDown && rightDown)) {
      pendingClick = { x: p.startX, y: p.startY, button: p.button, type: p.type };
    }
    pinch = 0;
    if (pointers.size === 0) {
      if (look.dragging) look.dragEndAt = performance.now();
      look.dragging = false;
      look.freeLook = false;
      look.steering = false;
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { hover.active = false; });
  canvas.addEventListener('wheel', (ev) => {
    zoomFactor *= ev.deltaY > 0 ? 1.1 : 0.9;
    ev.preventDefault();
  }, { passive: false });

  return {
    look,
    hover,
    isJumpHeld: () => jumpHeld,
    isDiveHeld: () => diveHeld,
    consumeClick() {
      const c = pendingClick;
      pendingClick = null;
      return c;
    },
    consumeZoom() {
      const factor = zoomFactor;
      zoomFactor = 1;
      return factor;
    },
    isRunHeld: () => stick.full || tapRun || RUN_KEYS.some((k) => keys.has(k)),
    setRunAvailable(available) {
      if (available === runAvailable) return;
      runAvailable = available;
      pad.classList.toggle('run', stick.full && runAvailable);
    },
    consumeJump() {
      const jumped = jumpRequested;
      jumpRequested = false;
      return jumped;
    },
    axes() {
      let right = stick.x, forward = -stick.y;
      if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;
      if (keys.has('KeyW') || keys.has('ArrowUp') || (leftDown && rightDown)) forward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
      const len = Math.hypot(right, forward);
      return len > 1 ? { right: right / len, forward: forward / len } : { right, forward };
    },
  };
}

// ---------- 2단 점프 빛 파동 · 수면 물결 링 (공용 풀 fx.js 사용) ----------
function doubleJumpFx(fx, x, y, z) {
  fx.ring({ x, y: y + 0.06, z, color: '#ffe29a', r0: 0.34, r1: 1.3, life: 0.55, alpha: 0.92 });
  const COUNT = 10;
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 1.1 + Math.random() * 0.9;
    fx.emit({
      x, y: y + 0.06, z,
      vx: Math.cos(a) * speed, vy: 0.6 + Math.random() * 0.9, vz: Math.sin(a) * speed,
      gravity: 2.4, life: 0.55, size: 0.16, sizeEnd: 0.08, color: i % 2 === 0 ? '#fff0b8' : '#ffd166',
    });
  }
  audio.play('doubleJump', { x, y, z });
}
function waterRipple(fx, waterY, x, z) {
  fx.ring({ x, y: waterY + 0.015, z, color: '#d8f8ff', r0: 0.22, r1: 0.92, life: 1.1, alpha: 0.65, ease: 2.5, soft: true });
}

// ---------- 걸음, 수직 2단 점프, 수영 모션 연출 ----------
const STEP_LENGTH = 0.75;
const RUN_STEP_LENGTH = 1.2;                  // 달릴 때의 보폭
const BOUNCE_HEIGHT = 0.09;
const WADDLE = THREE.MathUtils.degToRad(8);
const LEAN = THREE.MathUtils.degToRad(7);
const RUN_LEAN = THREE.MathUtils.degToRad(9); // 달릴 때 더 숙이는 각도
const BACKPEDAL_LEAN = -0.5;                  // 뒷걸음 때의 기울임 = 걷기 기울임 × 이 값 (음수: 살짝 뒤로 젖힌다)
const WALK_THRESHOLD = 0.35;
const SHADOW_RADIUS = 0.44;
const UP = new THREE.Vector3(0, 1, 0);

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const shadowTexture = makeShadowTexture();
const shadowGeometry = new THREE.CircleGeometry(SHADOW_RADIUS, 28).rotateX(-Math.PI / 2);

function makeContactShadow() {
  const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({
    map: shadowTexture, transparent: true, opacity: 0.72, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  shadow.position.y = 0.04;
  shadow.renderOrder = 1;
  return shadow;
}

function animateActor(actor, dt, time, travelled, world) {
  const { group, body, shadow } = actor;
  const { x, z } = group.position;
  const floorY = world.walkHeight(x, z, group.position.y + 0.05);
  const airHeight = Math.max(0, group.position.y - floorY);
  const speed = Math.min(travelled, 0.3) / Math.max(dt, 1e-4);
  const em = emoteMotion(actor, dt);
  // 뒷걸음 판정 준비: 바라보는 방향과 실제로 움직인 방향이 반대인가 (상대 캐릭터도 패킷 변경 없이 같은 방식으로 판정)
  const mvX = x - (actor.prevX ?? x), mvZ = z - (actor.prevZ ?? z);
  actor.prevX = x; actor.prevZ = z;
  const mvLen = Math.hypot(mvX, mvZ);
  const facing = mvLen > 1e-5 ? (mvX * Math.sin(group.rotation.y) + mvZ * Math.cos(group.rotation.y)) / mvLen : 0;

  // 앉기·눕기는 0→1로 부드럽게 넘어간다
  actor.sitT += ((actor.pose === POSE_SIT ? 1 : 0) - actor.sitT) * damp(9, dt);
  actor.lieT += ((actor.pose === POSE_LIE ? 1 : 0) - actor.lieT) * damp(6, dt);
  const upright = 1 - Math.max(actor.sitT, actor.lieT);

  if (actor.swimming) {
    const prevY = actor.prevSwimY ?? group.position.y;
    const vy = (group.position.y - prevY) / Math.max(dt, 1e-4);
    actor.prevSwimY = group.position.y;
    actor.walking = speed > 0.22 || Math.abs(vy) > 0.35;
    actor.gait += ((actor.walking ? 1 : 0) - actor.gait) * damp(8, dt);
    actor.runT = 0;
    const stroke = Math.sin(time * (actor.walking ? 5.8 : 2.1) + actor.breathPhase);
    // WoW 스타일 유영: 가만히 떠 있을 땐 살짝 세워 부력으로 흔들리고, 전진·잠영 시 수평 유선형으로 몸을 눕힌다
    const divePitch = Math.max(-0.45, Math.min(0.45, -vy * 0.16));
    body.position.set(0, stroke * (actor.walking ? 0.045 : 0.03) + actor.gait * 0.18, -actor.gait * 0.18);
    body.rotation.set(
      0.16 + actor.gait * 0.82 + divePitch,
      Math.sin(time * 2.9 + actor.breathPhase) * 0.08 * actor.gait,
      Math.cos(time * 3.8 + actor.breathPhase) * 0.11 * actor.gait,
    );
    body.scale.set(1, 1 + stroke * 0.018, 1);
    if (actor.walking && Math.random() < dt * 9) {
      world.fx.emit({
        x: x + (Math.random() - 0.5) * 0.28, y: group.position.y + 0.65, z: z + (Math.random() - 0.5) * 0.28,
        vy: 0.55 + Math.random() * 0.5, life: 0.65, size: 0.08, sizeEnd: 0.02, color: '#ccf6ff',
      });
    }
    shadow.visible = false;
    actor.glideT = 0;
    actor.wings.group.visible = false;
    actor.avatar?.userData.animate?.({ gait: actor.gait, swim: true, time: time + actor.breathPhase });
    return;
  }
  actor.prevSwimY = group.position.y;

  const posed = actor.pose !== POSE_NONE;
  shadow.visible = actor.sitT < 0.5; // 앉으면 발이 좌석 속에 있어 그림자를 숨긴다
  const airborne = !posed && airHeight > 0.06;

  actor.walking = !airborne && !posed && speed > WALK_THRESHOLD;
  actor.gait += ((actor.walking ? 1 : 0) - actor.gait) * damp(actor.walking ? 14 : 9, dt);
  actor.runT += ((actor.running && actor.walking ? 1 : 0) - actor.runT) * damp(8, dt);
  const backing = actor.walking && mvLen > 1e-5 && facing < -0.5;
  actor.backT = (actor.backT ?? 0) + ((backing ? 1 : 0) - (actor.backT ?? 0)) * damp(10, dt);
  const stepLength = STEP_LENGTH + (RUN_STEP_LENGTH - STEP_LENGTH) * actor.runT;
  if (actor.walking) actor.stride += (Math.min(travelled, 0.3) / stepLength) * Math.PI;
  else if (actor.gait < 0.02) actor.stride = 0;

  const hop = Math.abs(Math.sin(actor.stride)) * actor.gait;
  const sway = Math.sin(actor.stride) * actor.gait;
  const breath = Math.sin(time * 1.9 + actor.breathPhase) * (1 - actor.gait) * (airborne ? 0 : 1);
  const calm = 1 - actor.gait; // 걷기 시작하면 감정표현 동작은 스르르 풀린다

  body.position.set(
    0,
    hop * (BOUNCE_HEIGHT + 0.04 * actor.runT) + (breath * 0.5 + 0.5) * 0.018 * (1 - actor.gait) * upright
      + em.y * calm * upright + actor.lieT * actor.backDepth,
    actor.lieT * AVATAR_HEIGHT * 0.5, // 누우면 몸의 가운데가 서 있던 자리에 오게 한다
  );
  body.rotation.set(
    actor.gait * (LEAN + RUN_LEAN * actor.runT) * (1 + (BACKPEDAL_LEAN - 1) * actor.backT) + (airborne ? LEAN * 0.6 : 0) + em.rx * calm * (1 - actor.lieT)
      - actor.sitT * 0.1 - actor.lieT * Math.PI / 2, // 모델 정면이 +z 라서 -90° 돌리면 하늘을 보고 눕는다
    em.ry * calm * upright,
    sway * WADDLE + em.rz * calm,
  );

  const airStretch = Math.min(airHeight, 1.4) * 0.065;
  const stretch = 1 + (hop - 0.5 * actor.gait) * 0.07 + breath * 0.012 + airStretch + em.stretch * calm;
  body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  // 코드로 만든 캐릭터는 팔다리를 직접 흔든다 (avatars.js 의 animate 훅)
  actor.avatar?.userData.animate?.({
    stride: actor.stride, gait: actor.gait, runT: actor.runT, sitT: actor.sitT, lieT: actor.lieT, time,
  });

  // 달릴 때 발밑 흙먼지
  if (actor.runT > 0.5 && !airborne) {
    actor.dustTimer -= dt;
    if (actor.dustTimer <= 0) {
      actor.dustTimer = 0.085;
      const night = world.env.nightVis;
      world.fx.emitSoft({
        x: x + (Math.random() - 0.5) * 0.3, y: group.position.y + 0.06, z: z + (Math.random() - 0.5) * 0.3,
        vx: (Math.random() - 0.5) * 0.5, vy: 0.35 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.5,
        drag: 2.2, life: 0.55 + Math.random() * 0.3, size: 0.16, sizeEnd: 0.5,
        color: night > 0.5 ? '#5d5a58' : '#b5a488', alpha: 0.34,
      });
    }
  }

  // 빛의 날개: 활공하는 동안 등 뒤에 펼쳐져 천천히 날갯짓한다
  actor.glideT += ((actor.gliding ? 1 : 0) - actor.glideT) * damp(actor.gliding ? 9 : 6, dt);
  const wings = actor.wings;
  wings.group.visible = actor.glideT > 0.02;
  if (wings.group.visible) {
    const open = actor.glideT, flap = Math.sin(time * 5.2 + actor.breathPhase) * 0.2;
    wings.material.opacity = 0.9 * open;
    wings.group.scale.setScalar(0.5 + 0.5 * open);
    wings.right.rotation.set(0, -0.5 * open - flap + 0.1, 0.35);
    wings.left.rotation.set(0, 0.5 * open + flap - 0.1, -0.35);
    actor.sparkleTimer -= dt;
    if (actor.sparkleTimer <= 0 && open > 0.5) {
      actor.sparkleTimer = 0.06;
      world.fx.emit({
        x: x + (Math.random() - 0.5) * 1.5, y: group.position.y + 0.8 + Math.random() * 0.6, z: z + (Math.random() - 0.5) * 1.5,
        vy: -0.3, life: 0.7, size: 0.1, sizeEnd: 0.02, color: Math.random() < 0.5 ? '#fff3c8' : '#ffd76a',
      });
    }
  }

  const normal = actor.groundNormal;
  if (floorY > world.groundHeight(x, z) + 0.01) normal.copy(UP);
  else {
    const e = 0.25;
    normal.set(world.groundHeight(x - e, z) - world.groundHeight(x + e, z), 2 * e, world.groundHeight(x, z - e) - world.groundHeight(x, z + e)).normalize();
  }
  shadow.position.y = 0.04 - airHeight;
  shadow.quaternion.copy(group.quaternion).invert().multiply(actor.tilt.setFromUnitVectors(UP, normal));
  const shadowDrop = Math.min(airHeight, 1.6);
  shadow.scale.setScalar(Math.max(0.38, 1 - hop * 0.24 - shadowDrop * 0.3) * (1 + actor.lieT * 0.5));
  shadow.material.opacity = Math.max(0.16, 0.72 - hop * 0.26 - shadowDrop * 0.28);
}

// ---------- 하늘로 올라가는 기도 (향과 빛의 입자 시스템) ----------
function createPrayerSystem(scene, camera, canvas) {
  const labelsLayer = document.getElementById('prayer-labels');
  const prayers = [];
  const proj = new THREE.Vector3();

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 64;
  const gg = glowCanvas.getContext('2d');
  const grad = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 252, 235, 1)');
  grad.addColorStop(0.28, 'rgba(255, 224, 150, 0.75)');
  grad.addColorStop(0.65, 'rgba(255, 195, 110, 0.22)');
  grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 64, 64);
  const lightTex = new THREE.CanvasTexture(glowCanvas);
  lightTex.colorSpace = THREE.SRGBColorSpace;

  function spawn({ nickname, text, x, y, z }) {
    const group = new THREE.Group();
    group.position.set(x, y + 1.85, z);

    const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: lightTex, color: '#fff4d4', transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    coreHalo.scale.setScalar(0.95);

    const outerAura = new THREE.Sprite(new THREE.SpriteMaterial({
      map: lightTex, color: '#ffd27d', transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    outerAura.scale.setScalar(2.1);

    const PARTICLE_COUNT = 26;
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.36;
      const py = (Math.random() - 0.5) * 0.7;
      positions.set([Math.cos(a) * r, py, Math.sin(a) * r], i * 3);
      seeds.push({
        angle: a,
        radius: r,
        baseY: py,
        swirlSpeed: 0.9 + Math.random() * 1.1,
        riseSpeed: 0.12 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      map: lightTex,
      color: '#ffebba',
      size: 0.18,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(pGeo, pMat);

    group.add(outerAura, coreHalo, particles);
    scene.add(group);

    const tag = document.createElement('div');
    tag.className = 'prayer-tag';
    const nickEl = document.createElement('span');
    nickEl.className = 'p-nick';
    nickEl.textContent = `🙏 ${nickname}의 기도`;
    const bodyEl = document.createElement('span');
    bodyEl.textContent = text;
    tag.append(nickEl, bodyEl);
    labelsLayer.append(tag);

    prayers.push({
      group, coreHalo, outerAura, particles, pGeo, pMat, seeds, tag,
      age: 0,
      maxAge: 24,
      phase: Math.random() * Math.PI * 2,
      driftX: (Math.random() - 0.5) * 0.18,
      driftZ: (Math.random() - 0.5) * 0.18,
    });
  }

  function update(dt) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (let i = prayers.length - 1; i >= 0; i--) {
      const P = prayers[i];
      P.age += dt;
      if (P.age >= P.maxAge) {
        scene.remove(P.group);
        P.coreHalo.material.dispose();
        P.outerAura.material.dispose();
        P.pGeo.dispose();
        P.pMat.dispose();
        P.tag.remove();
        prayers.splice(i, 1);
        continue;
      }

      const progress = P.age / P.maxAge;
      P.group.position.y += (0.58 + progress * 0.35) * dt;
      P.group.position.x += (P.driftX + Math.sin(P.age * 1.1 + P.phase) * 0.14) * dt;
      P.group.position.z += (P.driftZ + Math.cos(P.age * 0.9 + P.phase) * 0.14) * dt;

      const posAttr = P.pGeo.attributes.position;
      for (let k = 0; k < P.seeds.length; k++) {
        const s = P.seeds[k];
        const a = s.angle + P.age * s.swirlSpeed;
        const r = s.radius * (1 + progress * 0.85) + Math.sin(P.age * 2 + s.phase) * 0.04;
        const y = s.baseY + Math.sin(P.age * 1.4 + s.phase) * 0.25 + P.age * s.riseSpeed * 0.25;
        posAttr.setXYZ(k, Math.cos(a) * r, y, Math.sin(a) * r);
      }
      posAttr.needsUpdate = true;

      const fadeIn = Math.min(1, P.age / 1.4);
      const fadeOut = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
      const alpha = fadeIn * fadeOut;
      const pulse = 0.9 + 0.1 * Math.sin(P.age * 3.5 + P.phase);

      P.coreHalo.material.opacity = 0.95 * alpha * pulse;
      P.outerAura.material.opacity = 0.45 * alpha;
      P.pMat.opacity = 0.95 * alpha;

      proj.copy(P.group.position);
      proj.y += 0.34;
      proj.project(camera);
      const onScreen = alpha > 0.02 && proj.z > -1 && proj.z < 1;
      P.tag.style.visibility = onScreen ? 'visible' : 'hidden';
      if (onScreen) {
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        P.tag.style.opacity = alpha.toFixed(2);
        P.tag.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      }
    }
  }

  return { spawn, update };
}

// ---------- 동서남북 방위 계산 ----------
const COMPASS_LABELS = ['북 (N)', '북동 (NE)', '동 (E)', '남동 (SE)', '남 (S)', '남서 (SW)', '서 (W)', '북서 (NW)'];
const camForward = new THREE.Vector3();

export async function createGame(world, profile) {
  const { scene, camera, canvas, fx, groundHeight, walkHeight, ceilingAbove, colliders, interiors, pool } = world;
  const modelById = new Map(profile.models.map((m) => [m.id, m]));
  const lawnReach = buildLawnBoundary(world.trees);
  const input = createInput(canvas);
  const hud = document.getElementById('hud-count');
  const compassDirEl = document.getElementById('compass-dir');
  const breathHud = document.getElementById('breath-hud');
  const breathFill = document.getElementById('breath-fill');
  const breathSec = document.getElementById('breath-sec');
  const staminaHud = document.getElementById('stamina-hud');
  const staminaFill = document.getElementById('stamina-fill');
  const staminaSec = document.getElementById('stamina-sec');
  const stamina = createStamina();

  function makeActor(nick, avatar) {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.add(avatar);
    const shadow = makeContactShadow();
    const label = createLabel(nick);
    const wings = createWings();
    body.add(wings.group);
    group.add(body, shadow, label);
    scene.add(group);
    const bounds = new THREE.Box3().setFromObject(avatar);
    return {
      group, body, shadow, label, avatar, walking: false, swimming: false, gait: 0, stride: 0,
      running: false, runT: 0, dustTimer: 0,
      wings, gliding: false, glideT: 0, sparkleTimer: 0,
      pose: POSE_NONE, sitT: 0, lieT: 0, emote: null,
      backDepth: Math.max(0.12, -bounds.min.z), // 누웠을 때 등이 땅에 닿도록 들어 올릴 높이
      breathPhase: Math.random() * Math.PI * 2,
      groundNormal: new THREE.Vector3(0, 1, 0), tilt: new THREE.Quaternion(),
      rippleTimer: 0,
    };
  }

  // ----- 나 -----
  const me = makeActor(profile.nick, await createAvatar(modelById.get(profile.avatarId)));
  const pos = new THREE.Vector3((Math.random() - 0.5) * 3, 0, 0.4 + Math.random() * 1.4);
  pos.y = groundHeight(pos.x, pos.z);
  resolveCollisions(pos, colliders, 0, 0.016);
  let groundY = walkHeight(pos.x, pos.z);
  let airOffset = 0;
  let verticalVel = 0;
  let jumpsUsed = 0;
  let breath = MAX_BREATH;
  pos.y = groundY;
  let heading = Math.PI;
  me.group.position.copy(pos);
  me.group.rotation.y = heading;

  const rig = createCameraRig({ camera, look: input.look, consumeZoom: input.consumeZoom, world, colliders });
  const AUTOFOLLOW_KEY = 'conzzum-autofollow';
  const autoFollowBtn = document.getElementById('autofollow-btn');
  function syncAutoFollowUi(showToast = false) {
    const on = rig.autoFollow;
    if (autoFollowBtn) {
      autoFollowBtn.classList.toggle('off', !on);
      autoFollowBtn.setAttribute('aria-pressed', String(on));
      autoFollowBtn.setAttribute('aria-label', on ? 'WoW 자동 시점 끄기 (자유 시점으로)' : 'WoW 자동 시점 켜기');
      autoFollowBtn.title = on ? '시점 모드: WoW 자동 추적 (클릭해 자유 시점으로)' : '시점 모드: 자유 시점 (클릭해 WoW 자동 추적으로)';
      autoFollowBtn.textContent = on ? '🎥' : '🧭';
    }
    if (showToast) notify(on ? 'WoW 자동 시점을 켰어요. (등 뒤 추적 · S 뒷걸음)' : '자유 시점으로 바꿨어요. (얼굴 보며 이동)');
  }
  try { if (localStorage.getItem(AUTOFOLLOW_KEY) === '1') rig.setAutoFollow(true); } catch { /* 무시 */ }
  syncAutoFollowUi(false);
  autoFollowBtn?.addEventListener('click', () => {
    const next = !rig.autoFollow;
    rig.setAutoFollow(next);
    try { localStorage.setItem(AUTOFOLLOW_KEY, next ? '1' : '0'); } catch { /* 무시 */ }
    syncAutoFollowUi(true);
    autoFollowBtn.blur();
  });

  // ----- 채팅, 기도, 2단 점프 빛 파동, 물결 링 -----
  const bubbles = createBubbles(camera, canvas);
  const prayerSystem = createPrayerSystem(scene, camera, canvas);

  const toast = createToast();
  // 본인에게만 보이는 안내: 채팅 로그(회색)와 화면 위 토스트
  function notify(text, { toast: showToast = true } = {}) {
    chat.system(text, 'notice');
    if (showToast) toast(text);
  }
  const commands = createCommands({ notify });

  const chat = createChat({
    onSend(text) {
      const event = { t: 'chat', senderId: net.id, nickname: profile.nick, text, timestamp: Date.now() };
      net.broadcast(event);
      chat.add(event);
      bubbles.show(me, text);
    },
    onCommand(text) { commands.run(text); },
  });

  // ----- 포즈 (앉기·눕기) -----
  let pose = POSE_NONE;
  let poseReturn = null; // 일어설 때 돌아갈 자리 (좌석·침대에서만)

  function setPose(next) {
    pose = next;
    me.pose = next;
    verticalVel = 0;
    airOffset = 0;
    jumpsUsed = 0;
    groundY = pos.y;
  }
  // 다른 사람이 이미 앉아(누워) 있는 자리는 건너뛰고, 반경 안에서 가장 가까운 자리를 고른다
  function isAnchorTaken(a) {
    for (const entry of others.values()) {
      if (!entry.actor || entry.ghosted || entry.actor.pose === POSE_NONE) continue;
      const g = entry.actor.group.position;
      if (Math.hypot(g.x - a.x, g.z - a.z) < 0.35 && Math.abs(g.y - a.y) < 1.0) return true;
    }
    return false;
  }
  function nearestAnchor(list, range) {
    let best = null, bestDist = range;
    for (const a of list) {
      if (Math.abs(a.y - pos.y) > 1.6) continue;
      const d = Math.hypot(a.x - pos.x, a.z - pos.z);
      if (d >= bestDist) continue;
      if (!isAnchorTaken(a)) { best = a; bestDist = d; }
    }
    return best;
  }
  function canPose(allowWaterSeat = false) {
    if (me.swimming && !allowWaterSeat) { notify('물속에서는 수중 벤치 근처에서만 앉을 수 있어요.'); return false; }
    if (pose === POSE_NONE && airOffset > 0.06 && !me.swimming) { notify('땅에 내려온 뒤에 해 주세요.'); return false; }
    return true;
  }
  let musicSuite = null;
  function standUp() {
    if (pose === POSE_NONE) return;
    musicSuite?.closeInstrument();
    if (poseReturn) { pos.x = poseReturn.x; pos.z = poseReturn.z; }
    pos.y = walkHeight(pos.x, pos.z, pos.y + 0.75);
    poseReturn = null;
    setPose(POSE_NONE);
  }
  function sitOnSeat(seat) {
    if (!seat) return false;
    if (isAnchorTaken(seat)) { notify('이미 다른 분이 앉아 계신 자리예요.'); return false; }
    if (!canPose(seat.label === '리조트 수중 벤치')) return false;
    me.swimming = false;
    wasSwimming = false;
    document.body.classList.remove('swimming');
    poseReturn = { x: seat.exitX, z: seat.exitZ };
    pos.set(seat.x, seat.y - SIT_DROP, seat.z);
    heading = seat.r;
    setPose(POSE_SIT);
    if (seat.instrument) musicSuite?.openInstrument(seat.instrument);
    else musicSuite?.closeInstrument();
    return true;
  }
  function sit() {
    const from = pose === POSE_LIE && poseReturn ? poseReturn : null;
    const seat = nearestAnchor(world.seats, SEAT_RANGE + (from ? 1 : 0));
    if (!seat) { notify('근처에 앉을 곳이 없어요. 의자를 직접 클릭해도 걸어가 앉을 수 있어요!'); return; }
    sitOnSeat(seat);
  }
  function lieOnBed(bed) {
    if (!bed) return false;
    if (isAnchorTaken(bed)) { notify('이미 다른 분이 누워 계신 자리예요.'); return false; }
    if (!canPose(false)) return false;
    musicSuite?.closeInstrument();
    poseReturn = { x: bed.exitX, z: bed.exitZ };
    pos.set(bed.x, bed.y, bed.z);
    heading = bed.r;
    setPose(POSE_LIE);
    return true;
  }
  function lie() {
    if (!canPose(false)) return;
    musicSuite?.closeInstrument();
    const bed = nearestAnchor(world.beds, BED_RANGE);
    if (bed) {
      lieOnBed(bed);
      return;
    }
    if (pose === POSE_SIT) standUp();
    setPose(POSE_LIE);
  }

  // ----- 감정표현 -----
  let lastEmoteAt = -10;
  function doEmote(id) {
    if (time - lastEmoteAt < 0.8) return;
    lastEmoteAt = time;
    startEmote(me, id, fx);
    chat.system(EMOTES[id].line(profile.nick));
    net.broadcast({ t: 'emote', e: id });
  }

  for (const [id, def] of Object.entries(EMOTES)) {
    commands.register({ names: def.names, help: def.help, run: () => doEmote(id) });
  }
  commands.register({ names: ['앉기', '앉아', 'sit'], help: '가까운 의자·벤치에 앉기 (1.5m 안)', run: sit });
  commands.register({ names: ['눕기', '누워', '별멍', 'lie'], help: '눕기 (야외에서는 별멍 모드, 침대 근처에서는 침대에)', run: lie });
  commands.register({ names: ['일어서기', '일어나', 'stand'], help: '일어서기 (이동·점프로도 풀림)', run: standUp });
  commands.register({
    names: ['시점', '카메라', '1인칭'], help: '시점 안내: 휠(핀치)을 끝까지 당기면 1인칭, 밀면 3인칭',
    run: () => notify('휠(모바일은 두 손가락 핀치)을 끝까지 당기면 1인칭, 다시 밀면 3인칭이에요. 우측 상단 🎥/🧭 버튼이나 /자동시점 으로 등 뒤 자동 복귀를 끄고 켤 수 있어요.'),
  });
  commands.register({
    names: ['자동시점', '시점고정', 'autofollow'], help: '등 뒤 자동 시점 복귀 켜기/끄기',
    run: () => autoFollowBtn?.click(),
  });
  // ----- 펫: 한 번에 한 마리. 좌표는 보내지 않고 종류만 알린다 (각 화면이 주인 위치를 보고 따로 움직인다) -----
  const PET_KEY = 'conzzum-pet';
  const pets = createPets({
    scene, fx, world,
    // 펫이 벽·가구 속에 머물지 않게 캐릭터와 같은 충돌 판정으로 밀어낸다
    resolve: (point, footY) => resolveCollisions(point, colliders, Math.max(0, footY - groundHeight(point.x, point.z)), 1, footY),
  });
  let myPet = null;
  function setMyPet(kind) {
    myPet = isPetKind(kind) ? kind : null;
    pets.set(me, myPet);
    try { localStorage.setItem(PET_KEY, myPet || ''); } catch { /* 저장이 막혀 있어도 소환은 된다 */ }
  }
  commands.register({
    names: ['펫', 'pet'], help: '펫 부르기: /펫 강아지 · /펫 오리 · /펫 요정 · /펫 해제',
    run(arg) {
      const word = arg.replace(/\s+/g, '').toLowerCase();
      if (['해제', '보내기', '없음', 'off', 'none'].includes(word)) {
        if (!myPet) { notify('데리고 있는 펫이 없어요.'); return; }
        setMyPet(null);
        return;
      }
      const kind = Object.keys(PETS).find((k) => PETS[k].names.includes(word));
      if (!kind) { notify('이렇게 불러 주세요: /펫 강아지 · /펫 오리 · /펫 요정 · /펫 해제'); return; }
      setMyPet(kind);
    },
  });
  createEmotePanel({
    onEmote: doEmote,
    onPose: (kind) => (kind === 'sit' ? sit() : kind === 'lie' ? lie() : standUp()),
    onPet: setMyPet,
  });
  initHintToggle();

  // 기도 올리기 UI 연결
  const prayerBtn = document.getElementById('prayer-btn');
  const prayerModal = document.getElementById('prayer-modal');
  const prayerForm = prayerModal.querySelector('form');
  const prayerInput = document.getElementById('prayer-input');
  const prayerCancel = document.getElementById('prayer-cancel');

  function closePrayerModal() {
    prayerModal.hidden = true;
    prayerInput.value = '';
  }

  prayerBtn.addEventListener('click', () => {
    prayerModal.hidden = false;
    prayerInput.focus({ preventScroll: true });
  });
  prayerCancel.addEventListener('click', closePrayerModal);
  prayerModal.addEventListener('click', (ev) => {
    if (ev.target === prayerModal) closePrayerModal();
  });
  prayerInput.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') closePrayerModal();
  });
  prayerInput.addEventListener('keyup', (ev) => ev.stopPropagation());

  prayerForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const prayerText = String(prayerInput.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    closePrayerModal();
    if (!prayerText) return;

    const payload = {
      t: 'prayer',
      nickname: profile.nick,
      text: prayerText,
      x: Math.round(pos.x * 100) / 100,
      y: Math.round(pos.y * 100) / 100,
      z: Math.round(pos.z * 100) / 100,
    };
    prayerSystem.spawn(payload);
    net.broadcast(payload);
    chat.add({ nickname: profile.nick, text: `🙏 기도제목: "${prayerText}"` });
  });

  // ----- 다른 접속자 및 유령 캐릭터 관리 -----
  const others = new Map();
  let peerCount = 0;

  function updateCountHud() {
    let activeOthers = 0;
    for (const entry of others.values()) {
      if (!entry.ghosted) activeOthers += 1;
    }
    const total = Math.max(peerCount, activeOthers) + 1;
    hud.textContent = `함께 있는 사람 ${total}명`;
  }

  function removeOther(id) {
    const entry = others.get(id);
    others.delete(id);
    if (entry && entry.actor) {
      bubbles.remove(entry.actor);
      pets.remove(entry.actor);
      scene.remove(entry.actor.group);
      disposeLabel(entry.actor.label);
      entry.actor.wings?.material?.dispose();
    }
    updateCountHud();
  }

  async function ensureOther(id, nick, avatarId) {
    if (others.has(id)) return others.get(id);
    const model = modelById.get(avatarId) || profile.models[0];
    if (!model) return null;
    const entry = {
      actor: null, target: new THREE.Vector3(), hasTarget: false, heading: 0,
      nick: cleanNick(nick) || '방문자',
      lastSeen: performance.now(),
      ghosted: false,
      pose: POSE_NONE, running: false,
      pet: null, petSeen: false,
    };
    others.set(id, entry);
    const avatar = await createAvatar(model);
    if (others.get(id) !== entry) return null;
    entry.actor = makeActor(entry.nick, avatar);
    entry.actor.pose = entry.pose;
    if (entry.hasTarget && !entry.ghosted) {
      entry.actor.group.position.copy(entry.target);
      entry.actor.group.rotation.y = entry.heading;
      entry.actor.group.visible = true;
    } else {
      entry.actor.group.visible = false;
    }
    updateCountHud();
    return entry;
  }

  // 개발용: 내 컴퓨터(localhost)에서 ?testroom=이름 을 붙이면 실제 방과 분리된 시험용 방에 들어간다.
  // 배포된 주소에서는 무시되므로 방 코드와 방 ID 규칙은 그대로다.
  const query = new URLSearchParams(window.location.search);
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const testRoom = isLocalHost ? (query.get('testroom') || '').replace(/[^a-z0-9]/gi, '').slice(0, 20) : '';
  const roomCode = testRoom ? `${profile.roomCode}-${testRoom}` : profile.roomCode;
  const versionBanner = document.getElementById('version-banner');
  const net = createNet({
    // 나중에 들어온 사람도 모닥불 같은 소환물과 현재 흐르는 LP 음악을 볼 수 있게 인사에 실어 보낸다
    hello: () => ({
      nick: profile.nick, avatar: profile.avatarId, pet: myPet || '',
      summons: skills.summonList(net.id), ...(musicSuite ? musicSuite.helloPayload() : {}),
    }),
    onLeave(id) { removeOther(id); },
    onStream(stream) { musicSuite?.onRemoteStream(stream); },
    onCount(n) {
      peerCount = n;
      updateCountHud();
    },
    onVersionMismatch(peerIsNewer) {
      if (!versionBanner) return;
      versionBanner.querySelector('span').textContent = peerIsNewer
        ? '새 버전이 있습니다. 새로고침 해주세요.'
        : '상대방이 이전 버전으로 접속해 있어요. 상대방 화면에서 새로고침 해주세요. (새 버전이 있습니다)';
      versionBanner.hidden = false;
    },
  }, roomCode);
  if (versionBanner) {
    versionBanner.querySelector('button').addEventListener('click', () => window.location.reload());
  }

  const findInteractable = (id) => (world.interactables || []).find((it) => it.id === id);
  musicSuite = createMusicSuite({
    net, fx, notify,
    getNick: () => profile.nick,
    positions: {
      turntable: findInteractable('turntable'),
      piano: findInteractable('piano'),
      organ: findInteractable('organ'),
    },
    vinylDiscMesh: world.vinylDiscMesh,
    onStandUp: () => standUp(),
  });
  commands.register({ names: ['음악', '주크박스', '턴테이블', 'lp', 'music'], help: '모닥불 옆 LP 턴테이블 열기', run: () => musicSuite.openJukebox() });
  commands.register({
    names: ['피아노', 'piano'], help: '1층 거실 펠트 피아노 앞으로 이동해 연주하기',
    run: () => { const p = findInteractable('piano'); if (p?.seat) startAutoMove(p.seat.exitX, p.seat.exitZ, p.seat.y - 0.5, { type: 'seat', target: p.seat }); },
  });
  commands.register({
    names: ['오르간', 'organ'], help: '예배당 파이프 오르간 앞으로 이동해 연주하기',
    run: () => { const o = findInteractable('organ'); if (o?.seat) startAutoMove(o.seat.exitX, o.seat.exitZ, o.seat.y - 0.5, { type: 'seat', target: o.seat }); },
  });

  net.on('hello', (id, msg) => {
    ensureOther(id, msg.nick, msg.avatar);
    const greeted = others.get(id);
    if (greeted && !greeted.petSeen) greeted.pet = isPetKind(msg.pet) ? msg.pet : null;
    skills.addSummons(msg.summons, net.id);
    musicSuite.applyHello(msg);
  });
  net.on('skill', (id, msg) => {
    const entry = others.get(id);
    const now = performance.now();
    if (entry) {
      if (now - (entry.lastSkillAt || 0) < 300) return; // 연타 방지
      entry.lastSkillAt = now;
    }
    skills.receive(id, msg);
    // 점멸은 걸어가는 것처럼 보이지 않게 도착점으로 바로 옮긴다
    if (msg.k === 2 && entry && entry.actor && [msg.x2, msg.y2, msg.z2].every(Number.isFinite)) {
      entry.target.set(msg.x2, msg.y2, msg.z2);
      entry.actor.group.position.copy(entry.target);
    }
  });
  net.on('s', (id, msg) => {
    if (![msg.x, msg.y, msg.z, msg.r].every(Number.isFinite)) return;
    let entry = others.get(id);
    if (!entry) {
      ensureOther(id, msg.n, msg.a);
      entry = others.get(id);
    }
    if (!entry) return;
    const firstOrReturned = !entry.hasTarget || entry.ghosted;
    entry.lastSeen = performance.now();
    if (entry.ghosted) {
      entry.ghosted = false;
      updateCountHud();
    }
    entry.target.set(msg.x, msg.y, msg.z);
    entry.hasTarget = true;
    entry.heading = msg.r;
    entry.moveFlag = Number(msg.m) || 0;
    entry.pose = msg.p === POSE_SIT || msg.p === POSE_LIE ? msg.p : POSE_NONE;
    entry.pet = isPetKind(msg.pt) ? msg.pt : null;
    entry.running = msg.m === 2;
    if (entry.actor) {
      entry.actor.swimming = Boolean(msg.w);
      entry.actor.pose = entry.pose;
      entry.actor.running = entry.running;
      entry.actor.gliding = Boolean(msg.g);
    }
    if (firstOrReturned && entry.actor) {
      entry.actor.group.position.copy(entry.target);
      entry.actor.group.rotation.y = entry.heading;
      entry.actor.group.visible = true;
    }
  });
  net.on('chat', (id, msg) => {
    const text = cleanChatText(msg.text);
    if (!text) return;
    const entry = others.get(id);
    if (entry) {
      entry.lastSeen = performance.now();
      if (entry.ghosted) {
        entry.ghosted = false;
        updateCountHud();
      }
    }
    const nickname = (entry && entry.nick) || cleanNick(msg.nickname) || '방문자';
    const timestamp = Number.isFinite(msg.timestamp) ? msg.timestamp : Date.now();
    chat.add({ senderId: id, nickname, text, timestamp });
    if (entry && entry.actor) bubbles.show(entry.actor, text);
  });
  net.on('prayer', (id, msg) => {
    const text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!text || ![msg.x, msg.y, msg.z].every(Number.isFinite)) return;
    const entry = others.get(id);
    const nickname = (entry && entry.nick) || cleanNick(msg.nickname) || '방문자';
    prayerSystem.spawn({ nickname, text, x: msg.x, y: msg.y, z: msg.z });
    chat.add({ nickname, text: `🙏 기도제목: "${text}"` });
  });
  net.on('emote', (id, msg) => {
    const def = typeof msg.e === 'string' && Object.hasOwn(EMOTES, msg.e) ? EMOTES[msg.e] : null;
    const entry = others.get(id);
    if (!def || !entry || !entry.actor || entry.ghosted) return;
    const now = performance.now();
    if (now - (entry.lastEmoteAt || 0) < 500) return; // 연타 방지
    entry.lastEmoteAt = now;
    startEmote(entry.actor, msg.e, fx);
    chat.system(def.line(entry.nick));
  });
  net.on('dj', (id, msg) => {
    if ([msg.x, msg.y, msg.z].every(Number.isFinite)) doubleJumpFx(fx, msg.x, msg.y, msg.z);
  });

  // ----- 스킬 -----
  const blinkProbe = new THREE.Vector3();
  // 별빛 점멸의 도착점: 바라보는 방향으로 조금씩 나아가 보며, 걸어서 갈 수 있는 곳까지만 간다.
  // (벽·가구에 밀려나는 곳, 잔디밭 경계 밖, 수영장, 올라설 수 없는 턱, 낭떠러지에서 멈춘다)
  function blinkDestination() {
    const dirX = Math.sin(heading), dirZ = Math.cos(heading);
    const STEP = 0.2;
    let bx = pos.x, bz = pos.z, by = groundY;
    for (let d = STEP; d <= BLINK_RANGE + 1e-6; d += STEP) {
      const tx = pos.x + dirX * d, tz = pos.z + dirZ * d;
      blinkProbe.set(tx, by, tz);
      resolveCollisions(blinkProbe, colliders, Math.max(0, by - groundHeight(tx, tz)), 1, by);
      if (Math.hypot(blinkProbe.x - tx, blinkProbe.z - tz) > 0.02) break;
      if (ceilingAbove(tx, tz, by) < by + BODY_HEIGHT) break;
      if (Math.hypot(tx, tz) > lawnReach(tx, tz) - 0.8) break;
      if (isInPoolBasin(tx, tz)) break;
      const fy = walkHeight(tx, tz, by);
      if (fy > by + MAX_STEP_UP || fy < by - 0.6) break;
      bx = tx; bz = tz; by = fy;
    }
    return { x: bx, y: by, z: bz };
  }
  const skills = createSkills({
    scene, fx, world, notify, commands,
    getCaster: () => ({
      x: pos.x, y: me.swimming ? pool.waterY : groundY, z: pos.z, heading,
      swimming: me.swimming, posed: pose !== POSE_NONE, airborne: airOffset > 0.05,
    }),
    blink() {
      const to = blinkDestination();
      if (Math.hypot(to.x - pos.x, to.z - pos.z) < 0.5) return null;
      const from = { x: pos.x, y: pos.y, z: pos.z };
      pos.x = to.x; pos.z = to.z;
      groundY = to.y;
      pos.y = groundY + airOffset;
      rig.snapTo(pos); // 카메라도 함께 건너간다
      return { from, to: { x: pos.x, y: pos.y, z: pos.z } };
    },
    send: (packet) => net.broadcast({ t: 'skill', ...packet }),
  });

  // 남쪽 강물 소리 & 집 1층 벽난로 장작불 소리
  const river = world.river;
  if (river.volume > 0) audio.startLoop('river', { x: 0, y: river.waterY, z: river.bankZ(0) }, river.volume, 'river', { near: river.near, far: river.far });
  if (world.house?.fireplace) audio.startLoop('hearth', world.house.fireplace, 0.85, 'fire', null, true);

  hud.textContent = '함께 있는 사람 1명';
  window.addEventListener('pagehide', () => net.close());
  let sendTimer = 0;
  let time = 0;
  let lastCompassText = '';
  let wasSwimming = false;
  let wasUnderwater = false;

  const isInPoolBasin = (x, z) => x > pool.minX && x < pool.maxX && z > pool.minZ && z < pool.maxZ;
  const SURFACE_FEET_Y = pool.waterY - 1.18;

  // ----- MMORPG 클릭 이동(Click-to-Move) & 가구·악기 스마트 피킹 + 문턱·계단 자동 경유 -----
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rayPt = new THREE.Vector3();
  const interactHint = document.getElementById('interact-hint');
  let navQueue = [];       // [{ x, z }]
  let navAction = null;    // 도착 시 실행할 동작: { type: 'seat' | 'bed' | 'turntable', target }
  let navStuckTimer = 0;
  let moveLockedYaw = null; // 좌클릭 자유 시점 드래그 중 잠가 두는 이동 기준 방향

  function regionOf(x, z, y) {
    const hb = world.house?.bounds;
    if (hb && x >= hb.minX && x <= hb.maxX && z >= hb.minZ && z <= hb.maxZ) {
      return y >= hb.f2 - 0.5 ? 'house2f' : 'house1f';
    }
    const bal = world.house?.portals && x >= hb.minX - 2.1 && x <= hb.minX && z >= -8.7 && z <= -4.1 && y >= hb.f2 - 0.5;
    if (bal) return 'balcony';
    const cb = world.chapelPortals?.bounds;
    if (cb && x >= cb.minX && x <= cb.maxX && z >= cb.minZ && z <= cb.maxZ) return 'chapel';
    return 'outdoor';
  }

  function startAutoMove(tx, tz, ty = pos.y, action = null) {
    const lim = lawnReach(tx, tz) - 0.85;
    const distR = Math.hypot(tx, tz);
    if (distR > lim && distR > 1e-4) { tx *= lim / distR; tz *= lim / distR; }
    navQueue = [];
    navAction = action;
    navStuckTimer = 0;

    const fromReg = regionOf(pos.x, pos.z, pos.y);
    const toReg = regionOf(tx, tz, ty);
    const hp = world.house?.portals;
    const cp = world.chapelPortals;

    if (fromReg !== toReg) {
      // 출발 구역에서 야외 또는 1층으로 나오는 포털
      if (fromReg === 'chapel' && cp) navQueue.push(cp.in, cp.out);
      else if (fromReg === 'balcony' && hp) navQueue.push(hp.balconyOut, hp.balconyIn);
      if ((fromReg === 'house2f' || fromReg === 'balcony') && toReg !== 'house2f' && toReg !== 'balcony' && hp) {
        navQueue.push(hp.stairHall2F, hp.stairTop, hp.stairBottom);
      }
      if ((fromReg === 'house1f' || fromReg === 'house2f' || fromReg === 'balcony') && (toReg === 'outdoor' || toReg === 'chapel') && hp) {
        const useWest = tx < world.house.bounds.minX;
        navQueue.push(useWest ? hp.westIn : hp.southIn, useWest ? hp.westOut : hp.southOut);
      }
      // 야외에서 목표 실내로 들어가는 포털
      if (toReg === 'chapel' && cp && fromReg !== 'chapel') {
        navQueue.push(cp.out, cp.in);
      } else if ((toReg === 'house1f' || toReg === 'house2f' || toReg === 'balcony') && (fromReg === 'outdoor' || fromReg === 'chapel') && hp) {
        const useWest = pos.x < world.house.bounds.minX - 0.5 && tz < -2.2;
        navQueue.push(useWest ? hp.westOut : hp.southOut, useWest ? hp.westIn : hp.southIn);
      }
      if ((toReg === 'house2f' || toReg === 'balcony') && fromReg !== 'house2f' && fromReg !== 'balcony' && hp) {
        navQueue.push(hp.stairBottom, hp.stairTop, hp.stairHall2F);
      }
      if (toReg === 'balcony' && fromReg !== 'balcony' && hp) {
        navQueue.push(hp.balconyIn, hp.balconyOut);
      }
    }
    // 목표가 수영장 바깥인데 경로가 수조를 가로지르면 가장 가까운 모서리로 우회한다
    if (!isInPoolBasin(tx, tz)) {
      const last = navQueue[navQueue.length - 1] || { x: pos.x, z: pos.z };
      const pad = 0.45;
      const pMinX = pool.minX - pad, pMaxX = pool.maxX + pad, pMinZ = pool.minZ - pad, pMaxZ = pool.maxZ + pad;
      const cross = (t) => { const x = last.x + (tx - last.x) * t, z = last.z + (tz - last.z) * t; return x > pMinX && x < pMaxX && z > pMinZ && z < pMaxZ; };
      if (!isInPoolBasin(last.x, last.z) && [0.25, 0.5, 0.75].some(cross)) {
        const corners = [
          { x: pool.minX - 0.85, z: pool.minZ - 0.85 },
          { x: pool.maxX + 0.85, z: pool.minZ - 0.85 },
          { x: pool.minX - 0.85, z: pool.maxZ + 0.85 },
          { x: pool.maxX + 0.85, z: pool.maxZ + 0.85 },
        ];
        corners.sort((a, b) => (Math.hypot(a.x - last.x, a.z - last.z) + Math.hypot(tx - a.x, tz - a.z)) - (Math.hypot(b.x - last.x, b.z - last.z) + Math.hypot(tx - b.x, tz - b.z)));
        navQueue.push(corners[0]);
      }
    }
    navQueue.push({ x: tx, z: tz });
  }

  // 화면 좌표 (clientX, clientY) 에서 가구·악기 또는 지면 목표점을 빠르게 찾는다 (별도 투명 메쉬 없이 해석적 광선 검사)
  function pickWorldTarget(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ro = raycaster.ray.origin, rd = raycaster.ray.direction;

    let bestPick = null, bestT = Infinity;
    const testSphere = (cx, cy, cz, radius, payload) => {
      const ocx = ro.x - cx, ocy = ro.y - cy, ocz = ro.z - cz;
      const b = ocx * rd.x + ocy * rd.y + ocz * rd.z;
      const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
      const disc = b * b - c;
      if (disc < 0) return;
      const t = -b - Math.sqrt(disc);
      if (t > 0.25 && t < 38 && t < bestT) { bestT = t; bestPick = payload; }
    };

    for (const it of world.interactables || []) {
      testSphere(it.x, it.y, it.z, it.radius || 0.9, { kind: 'interact', item: it, label: it.label });
    }
    for (const seat of world.seats) {
      if (isAnchorTaken(seat)) continue;
      testSphere(seat.x, seat.y + 0.18, seat.z, 0.48, {
        kind: 'seat', seat, label: seat.instrument ? `🎹 ${seat.label} 앉아 연주` : `🪑 ${seat.label || '의자'} 앉기`,
      });
    }
    for (const bed of world.beds) {
      if (isAnchorTaken(bed)) continue;
      testSphere(bed.x, bed.y + 0.16, bed.z, 0.68, { kind: 'bed', bed, label: `🛏️ ${bed.label || '침대'} 눕기` });
    }
    if (bestPick) return bestPick;

    // 지면·마루 교차 탐색 (광선을 따라 내려가며 walkHeight / 수면과 만나는 첫 지점 이분 탐색)
    if (rd.y < 0.08) {
      let prevT = 0.4;
      rayPt.copy(ro).addScaledVector(rd, prevT);
      let prevDiff = rayPt.y - walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.4);
      for (let t = 1.0; t <= 62; t += 0.75) {
        rayPt.copy(ro).addScaledVector(rd, t);
        const surfY = isInPoolBasin(rayPt.x, rayPt.z) ? Math.max(pool.waterY, walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.4)) : walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.4);
        const diff = rayPt.y - surfY;
        if (prevDiff >= 0 && diff <= 0) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 6; k++) {
            const mid = (lo + hi) * 0.5;
            rayPt.copy(ro).addScaledVector(rd, mid);
            const sy = isInPoolBasin(rayPt.x, rayPt.z) ? Math.max(pool.waterY, walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.4)) : walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.4);
            if (rayPt.y - sy > 0) lo = mid; else hi = mid;
          }
          rayPt.copy(ro).addScaledVector(rd, (lo + hi) * 0.5);
          const fy = walkHeight(rayPt.x, rayPt.z, rayPt.y + 0.5);
          return { kind: 'ground', x: rayPt.x, y: fy, z: rayPt.z };
        }
        prevT = t;
        prevDiff = diff;
      }
    }
    return null;
  }

  let hoverTimer = 0;
  function update(dt) {
    const { right, forward } = input.axes();
    const yaw = input.look.yaw;
    const pitch = input.look.pitch;
    time += dt;

    // 마우스 오버 시 가구·악기 상호작용 힌트 표시 (0.06초 간격으로 가볍게 검사)
    hoverTimer += dt;
    if (hoverTimer >= 0.06 && interactHint) {
      hoverTimer = 0;
      if (input.hover.active && !input.look.dragging) {
        const hp = pickWorldTarget(input.hover.x, input.hover.y);
        if (hp && hp.kind !== 'ground') {
          interactHint.textContent = hp.label;
          interactHint.style.transform = `translate(${input.hover.x + 14}px, ${input.hover.y - 12}px)`;
          interactHint.classList.add('show');
          canvas.style.cursor = 'pointer';
        } else {
          interactHint.classList.remove('show');
          canvas.style.cursor = '';
        }
      } else {
        interactHint.classList.remove('show');
        canvas.style.cursor = '';
      }
    }

    // 빈 땅·가구 클릭 처리 (MMORPG 클릭 이동 및 자동 착석·악기 실행)
    const click = input.consumeClick();
    if (click) {
      const picked = pickWorldTarget(click.x, click.y);
      if (picked) {
        if (pose !== POSE_NONE) standUp();
        if (picked.kind === 'interact') {
          const it = picked.item;
          if (it.kind === 'turntable') {
            if (Math.hypot(pos.x - it.x, pos.z - it.z) < 2.3) musicSuite.openJukebox();
            else {
              fx.ring({ x: it.standX, y: walkHeight(it.standX, it.standZ) + 0.04, z: it.standZ, color: '#ffd591', r0: 0.14, r1: 0.55, life: 0.55 });
              startAutoMove(it.standX, it.standZ, walkHeight(it.standX, it.standZ), { type: 'turntable', target: it });
            }
          } else if (it.seat) {
            if (Math.hypot(pos.x - it.seat.x, pos.z - it.seat.z) < 2.0 && Math.abs(pos.y - it.seat.y) < 1.5) sitOnSeat(it.seat);
            else {
              fx.ring({ x: it.seat.exitX, y: it.seat.y - 0.44, z: it.seat.exitZ, color: '#ffe09e', r0: 0.14, r1: 0.55, life: 0.55 });
              startAutoMove(it.seat.exitX, it.seat.exitZ, it.seat.y - 0.5, { type: 'seat', target: it.seat });
            }
          }
        } else if (picked.kind === 'seat') {
          const s = picked.seat;
          if (Math.hypot(pos.x - s.x, pos.z - s.z) < 1.85 && Math.abs(pos.y - s.y) < 1.5) sitOnSeat(s);
          else {
            fx.ring({ x: s.exitX, y: s.y - 0.42, z: s.exitZ, color: '#ffe09e', r0: 0.14, r1: 0.52, life: 0.5 });
            startAutoMove(s.exitX, s.exitZ, s.y - 0.45, { type: 'seat', target: s });
          }
        } else if (picked.kind === 'bed') {
          const b = picked.bed;
          if (Math.hypot(pos.x - b.x, pos.z - b.z) < 2.25 && Math.abs(pos.y - b.y) < 1.5) lieOnBed(b);
          else {
            fx.ring({ x: b.exitX, y: b.y - 0.52, z: b.exitZ, color: '#ffe09e', r0: 0.14, r1: 0.52, life: 0.5 });
            startAutoMove(b.exitX, b.exitZ, b.y - 0.55, { type: 'bed', target: b });
          }
        } else if (picked.kind === 'ground') {
          const markY = isInPoolBasin(picked.x, picked.z) ? Math.max(picked.y, pool.waterY) + 0.03 : picked.y + 0.04;
          fx.ring({ x: picked.x, y: markY, z: picked.z, color: '#a8f0c6', r0: 0.12, r1: 0.58, life: 0.52, alpha: 0.85 });
          startAutoMove(picked.x, picked.z, picked.y, null);
        }
      }
    }

    // 정통 WoW 시점·조향 분리:
    //  - 좌클릭(또는 터치) 드래그(freeLook) 중에는 드래그 시작 순간의 이동 기준 방향(moveLockedYaw)을 유지해 캐릭터가 꺾이지 않고 직진한다!
    //  - 우클릭 드래그(steering) 중에는 카메라 시선 방향(yaw + π)으로 캐릭터 몸통과 이동 방향이 즉시 조향된다!
    const manualInput = Math.hypot(right, forward) > 0.08;
    if (manualInput || input.look.steering) {
      if (navQueue.length) { navQueue = []; navAction = null; }
    }
    if (input.look.freeLook && manualInput) {
      if (moveLockedYaw === null) moveLockedYaw = heading + Math.PI;
    } else {
      moveLockedYaw = null;
    }
    const basisYaw = moveLockedYaw !== null ? moveLockedYaw : yaw;
    let mx = -Math.sin(basisYaw) * forward + Math.cos(basisYaw) * right;
    let mz = -Math.cos(basisYaw) * forward - Math.sin(basisYaw) * right;

    // 자동 이동(Click-to-Move) 진행
    let autoMoving = false;
    if (!manualInput && navQueue.length > 0 && pose === POSE_NONE) {
      const wp = navQueue[0];
      const dx = wp.x - pos.x, dz = wp.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const arriveDist = navQueue.length === 1 && navAction ? 0.55 : 0.34;
      if (dist <= arriveDist) {
        navQueue.shift();
        navStuckTimer = 0;
        if (navQueue.length === 0 && navAction) {
          const act = navAction;
          navAction = null;
          if (act.type === 'seat') sitOnSeat(act.target);
          else if (act.type === 'bed') lieOnBed(act.target);
          else if (act.type === 'turntable') { heading = act.target.standR ?? heading; musicSuite.openJukebox(); }
        }
      } else {
        autoMoving = true;
        mx = dx / dist;
        mz = dz / dist;
        // 전방 작은 장애물 회피 조향 (나무·벤치 등에 걸리면 부드럽게 옆으로 비켜 간다)
        blinkProbe.set(pos.x + mx * 0.45, pos.y, pos.z + mz * 0.45);
        resolveCollisions(blinkProbe, colliders, Math.max(0, pos.y - groundHeight(blinkProbe.x, blinkProbe.z)), 0.05, pos.y);
        if (Math.hypot(blinkProbe.x - (pos.x + mx * 0.45), blinkProbe.z - (pos.z + mz * 0.45)) > 0.02) {
          const sideSign = ((pos.x * mz - pos.z * mx) >= 0) ? 1 : -1;
          const rx = -mz * sideSign * 0.65, rz = mx * sideSign * 0.65;
          const nl = Math.hypot(mx + rx, mz + rz) || 1;
          mx = (mx + rx) / nl; mz = (mz + rz) / nl;
        }
      }
    }

    const fromX = pos.x, fromZ = pos.z;
    let jumpPressed = input.consumeJump();
    if (jumpPressed && navQueue.length) { navQueue = []; navAction = null; }

    // 포즈 중: 이동 입력이나 점프로 풀린다. 풀리지 않았다면 그 자리에 고정한다 (가구 충돌에도 밀리지 않는다).
    if (pose !== POSE_NONE && (Math.hypot(right, forward) > 0.35 || jumpPressed)) {
      standUp();
      jumpPressed = false;
    }
    me.running = false;
    let backpedal = false;
    if (pose === POSE_NONE) {
    const currentlyInBasin = isInPoolBasin(pos.x, pos.z);
    const swimmingNow = currentlyInBasin && pos.y < pool.waterY - 0.65 && verticalVel <= 0.1;
    me.swimming = swimmingNow;
    if (swimmingNow !== wasSwimming) {
      wasSwimming = swimmingNow;
      document.body.classList.toggle('swimming', swimmingNow);
    }

    backpedal = (rig.autoFollow || rig.state.firstPerson) && !autoMoving && forward < 0 && Math.abs(Math.atan2(right, -forward)) < BACKPEDAL_ANGLE && Math.hypot(mx, mz) > 0.08;
    me.running = !swimmingNow && !backpedal && (input.isRunHeld() || (autoMoving && navQueue.length > 0 && Math.hypot(navQueue[navQueue.length - 1].x - pos.x, navQueue[navQueue.length - 1].z - pos.z) > 9)) && Math.hypot(mx, mz) > 0.5 && stamina.canRun();
    const baseSpeed = swimmingNow ? SWIM_SPEED : me.running ? RUN_SPEED : WALK_SPEED;
    const moveSpeed = backpedal ? baseSpeed * BACKPEDAL_SPEED_RATIO : baseSpeed;
    if (Math.hypot(mx, mz) > 0.08) {
      pos.x += mx * moveSpeed * dt;
      pos.z += mz * moveSpeed * dt;
      if (!rig.state.firstPerson && !backpedal) heading = lerpAngle(heading, Math.atan2(mx, mz), damp(12, dt));
    }
    // 우클릭 드래그(WoW 조향) 또는 1인칭에서는 카메라가 보는 방향으로 캐릭터 몸통이 즉시 함께 돈다
    if (input.look.steering && !manualInput) {
      heading = lerpAngle(heading, yaw + Math.PI, damp(20, dt));
    } else if (rig.state.firstPerson) {
      heading = lerpAngle(heading, yaw + Math.PI, damp(16, dt));
    }

    const jumpHeld = input.isJumpHeld();
    const diveHeld = input.isDiveHeld();

    if (swimmingNow) {
      // 수영 및 잠수 물리
      jumpsUsed = 0;
      const minFloor = walkHeight(pos.x, pos.z);
      groundY = minFloor;
      airOffset = 0;

      if (jumpPressed && pos.y >= SURFACE_FEET_Y - 0.14) {
        // 수면에서 데크 위로 도약
        verticalVel = WATER_JUMP_VELOCITY;
        pos.y += 0.08;
        airOffset = Math.max(0.08, pos.y - minFloor);
        jumpsUsed = 1;
        me.swimming = false;
      } else {
        let vy = 0;
        if (jumpHeld) vy += SWIM_V_SPEED;
        if (diveHeld) vy -= SWIM_V_SPEED;

        // WoW 시선 유영: 수면에 떠 있을 때도 시선을 아래(pitch > 0.22)로 두고 전진하면 즉시 물속으로 잠영한다!
        if (!jumpHeld && !diveHeld && Math.hypot(mx, mz) > 0.15) {
          if (pitch > 0.22 || (pos.y < SURFACE_FEET_Y - 0.08 && Math.abs(pitch) > 0.2)) {
            vy -= Math.sin(pitch) * SWIM_V_SPEED * 0.92;
          }
        }

        if (vy !== 0) {
          pos.y += vy * dt;
        } else if (pos.y > SURFACE_FEET_Y) {
          // 수면 위로는 가라앉아 어깨선 부력으로 수면 유지
          pos.y = Math.max(SURFACE_FEET_Y, pos.y - 3.6 * dt);
        }

        // 숨 게이지 0 도달 시 안전 부상
        if (breath <= 0.01) {
          pos.y += 2.2 * dt;
        }

        pos.y = Math.max(minFloor, Math.min(pool.waterY - 0.66, pos.y));
        groundY = pos.y;
      }
    } else {
      // 지상 걷기 & 1·2단 점프 물리
      const prevFloorY = groundY;
      // 지금 발 높이에서 올라설 수 있는 바닥만 고른다 (1층에서 2층 바닥으로 끌려 올라가지 않는다)
      const candidateFloorY = walkHeight(pos.x, pos.z, pos.y);
      // 올라설 수 없는 높이의 바닥이 몸통 높이에 걸쳐 있으면(높은 턱, 계단 옆면) 그쪽으로는 못 간다
      if (candidateFloorY > pos.y + MAX_STEP_UP || ceilingAbove(pos.x, pos.z, pos.y) < pos.y + BODY_HEIGHT) {
        pos.x = fromX;
        pos.z = fromZ;
      } else {
        const oldHeight = prevFloorY + airOffset;
        groundY += (candidateFloorY - groundY) * damp(22, dt);
        airOffset = Math.max(0, oldHeight - groundY);
      }

      if (jumpPressed) {
        if (airOffset <= 0.015) {
          verticalVel = JUMP_VELOCITY;
          airOffset = 0.02;
          jumpsUsed = 1;
        } else if (jumpsUsed === 1) {
          verticalVel = DOUBLE_JUMP_VELOCITY;
          jumpsUsed = 2;
          const fxX = Math.round(pos.x * 100) / 100;
          const fxY = Math.round(pos.y * 100) / 100;
          const fxZ = Math.round(pos.z * 100) / 100;
          doubleJumpFx(fx, fxX, fxY, fxZ);
          net.broadcast({ t: 'dj', x: fxX, y: fxY, z: fxZ });
        }
      }
      // 2단 점프 뒤 내려오는 동안 점프를 누르고 있으면 빛의 날개로 천천히 활공한다
      const gliding = jumpsUsed === 2 && jumpHeld && verticalVel < 0 && airOffset > 0.2;
      if (gliding && !me.gliding) audio.play('wings', pos);
      me.gliding = gliding;
      if (airOffset > 0 || verticalVel !== 0) {
        airOffset += verticalVel * dt;
        verticalVel -= GRAVITY * dt;
        if (gliding) verticalVel = Math.max(verticalVel, -GLIDE_FALL_SPEED);
        // 위층 바닥에 머리가 닿으면 더 올라가지 않는다
        const headroom = ceilingAbove(pos.x, pos.z, groundY + Math.max(0, airOffset)) - 0.2 - BODY_HEIGHT - groundY;
        if (verticalVel > 0 && airOffset > headroom) {
          airOffset = Math.max(0, headroom);
          verticalVel = 0;
        }
        if (airOffset <= 0) {
          airOffset = 0;
          verticalVel = 0;
          jumpsUsed = 0;
        }
      }
      pos.y = groundY + airOffset;
    }

    const totalHeightAboveGround = Math.max(0, pos.y - groundHeight(pos.x, pos.z));
    resolveCollisions(pos, colliders, totalHeightAboveGround, dt, pos.y);
    const r = Math.hypot(pos.x, pos.z), limit = lawnReach(pos.x, pos.z) - 0.8;
    if (r > limit) { pos.x *= limit / r; pos.z *= limit / r; }
    } else if (me.swimming) {
      me.swimming = false;
      wasSwimming = false;
      document.body.classList.remove('swimming');
    }
    if (pose !== POSE_NONE || me.swimming) me.gliding = false;

    me.group.position.copy(pos);
    me.group.rotation.y = heading;
    const movedDist = Math.hypot(pos.x - fromX, pos.z - fromZ);
    if (autoMoving) {
      if (movedDist < 0.25 * dt) {
        navStuckTimer += dt;
        if (navStuckTimer > 0.85) { navQueue = []; navAction = null; navStuckTimer = 0; }
      } else {
        navStuckTimer = 0;
      }
    }
    animateActor(me, dt, time, movedDist, world);

    // 달리기 스태미나 (stamina.js): 실제로 달린 프레임만 줄인다 (벽에 막혀 제자리면 줄지 않는다)
    stamina.update(dt, me.running && movedDist / Math.max(dt, 1e-4) > WALK_SPEED * 0.5);
    input.setRunAvailable(stamina.canRun() && !backpedal);
    if (staminaHud) {
      const showStamina = !stamina.full;
      staminaHud.classList.toggle('show', showStamina);
      if (showStamina) {
        staminaHud.classList.toggle('locked', stamina.locked);
        staminaFill.style.width = `${(stamina.ratio * 100).toFixed(1)}%`;
        staminaSec.textContent = stamina.locked ? '🔒 회복 중' : `${Math.ceil(stamina.seconds)}초`;
      }
    }

    // 물결 링 생성 (수영장 안에서 움직일 때)
    if (isInPoolBasin(pos.x, pos.z) && pos.y < pool.waterY && movedDist > 0.005) {
      me.rippleTimer -= dt;
      if (me.rippleTimer <= 0) {
        me.rippleTimer = 0.28;
        waterRipple(fx, pool.waterY, pos.x, pos.z);
      }
    }

    // 25초 수중 숨 게이지 갱신 (머리 높이 pos.y + 1.32 기준)
    const headUnderwater = isInPoolBasin(pos.x, pos.z) && (pos.y + 1.32 < pool.waterY);
    if (headUnderwater) {
      breath = Math.max(0, breath - dt);
    } else {
      breath = Math.min(MAX_BREATH, breath + dt * 5.0);
    }
    if (breathHud) {
      const showBreath = headUnderwater || breath < MAX_BREATH - 0.05;
      breathHud.classList.toggle('show', showBreath);
      if (showBreath) {
        breathHud.classList.toggle('low', breath < 6.0);
        breathFill.style.width = `${((breath / MAX_BREATH) * 100).toFixed(1)}%`;
        breathSec.textContent = `${Math.ceil(breath)}초`;
      }
    }

    // 실내에 있으면 창밖 빛 번짐을 숨기고, 공간 음향 리버브(예배당 우드 홀 / 가정집 코지 룸 / 야외 드라이)를 자동 전환한다
    let indoors = false;
    let soundSpace = 'outdoor';
    for (const zone of interiors) {
      const here = pos.x > zone.minX && pos.x < zone.maxX && pos.z > zone.minZ && pos.z < zone.maxZ;
      if (here) {
        indoors = true;
        soundSpace = zone.name === 'chapel' ? 'chapel' : 'house';
      }
      if (zone.glowsHidden !== here) {
        zone.glowsHidden = here;
        for (const glow of zone.glows) glow.visible = !here;
      }
    }
    audio.setSpace(soundSpace);
    const roofed = world.house.roofed;
    const underRoof = indoors || (pos.x > roofed.minX && pos.x < roofed.maxX && pos.z > roofed.minZ && pos.z < roofed.maxZ);

    // 카메라 (camera.js): 3인칭 ↔ 1인칭, 등 뒤 자동 복귀, 실내 자동 거리, 별멍
    const cam = rig.update(dt, {
      pos, actor: me, heading,
      posed: pose !== POSE_NONE,
      wantGaze: pose === POSE_LIE && !underRoof,
    });
    const camInPool = cam.cameraInPool, cy = cam.cameraY;

    // 카메라가 수면 아래로 내려갈 때만 수중 안개 & 시야 오버레이 적용
    const camUnderwater = camInPool && cy < pool.waterY;
    if (camUnderwater !== wasUnderwater) {
      wasUnderwater = camUnderwater;
      document.body.classList.toggle('underwater', camUnderwater);
      if (camUnderwater) {
        scene.fog.color.set('#0b4f6c');
        scene.fog.density = 0.085;
      }
    }

    if (compassDirEl) {
      camera.getWorldDirection(camForward);
      const deg = ((Math.round(THREE.MathUtils.radToDeg(Math.atan2(camForward.x, -camForward.z))) % 360) + 360) % 360;
      const idx = Math.round(deg / 45) % 8;
      const nextText = `${COMPASS_LABELS[idx]} · ${deg}°`;
      if (nextText !== lastCompassText) {
        lastCompassText = nextText;
        compassDirEl.textContent = nextText;
      }
    }

    const now = performance.now();
    let countDirty = false;
    for (const entry of others.values()) {
      if (!entry.actor || !entry.hasTarget) continue;
      if (now - entry.lastSeen > GHOST_TIMEOUT_MS) {
        if (!entry.ghosted) {
          entry.ghosted = true;
          entry.actor.group.visible = false;
          bubbles.remove(entry.actor);
          pets.remove(entry.actor); // 유령 처리되면 펫도 함께 사라진다
          entry.petSeen = false;
          if (peerCount > 0) peerCount = Math.max(0, peerCount - 1);
          countDirty = true;
        }
        continue;
      }
      const g = entry.actor.group;
      g.visible = true;
      const prevX = g.position.x, prevZ = g.position.z;
      g.position.lerp(entry.target, damp(11, dt));
      g.rotation.y = lerpAngle(g.rotation.y, entry.heading, damp(12, dt));
      const rawMoved = Math.hypot(g.position.x - prevX, g.position.z - prevZ);
      // 83ms 간격 패킷 사이에서 보간 속도가 잠깐 줄어들어도 상대 이동 플래그(m)가 켜져 있으면 걸음 모션이 끊기지 않게 유지한다
      const minStep = entry.moveFlag === 2 ? RUN_SPEED * 0.72 * dt : entry.moveFlag === 1 ? WALK_SPEED * 0.72 * dt : 0;
      const peerMoved = Math.max(rawMoved, minStep);
      animateActor(entry.actor, dt, time, peerMoved, world);
      // 상대의 펫: 종류가 바뀌었을 때만 새로 부른다. 처음 보일 때는 이펙트 없이 조용히.
      if (pets.kindOf(entry.actor) !== entry.pet) pets.set(entry.actor, entry.pet, { quiet: !entry.petSeen });
      entry.petSeen = true;

      if (isInPoolBasin(g.position.x, g.position.z) && g.position.y < pool.waterY && peerMoved > 0.005) {
        entry.actor.rippleTimer -= dt;
        if (entry.actor.rippleTimer <= 0) {
          entry.actor.rippleTimer = 0.32;
          waterRipple(fx, pool.waterY, g.position.x, g.position.z);
        }
      }
    }
    if (countDirty) updateCountHud();

    pets.update(dt);
    prayerSystem.update(dt);
    skills.update(dt);
    musicSuite.update(dt);
    audio.moveLoop('river', pos.x, river.waterY, river.bankZ(pos.x));
    audio.setListener(pos.x, pos.y, pos.z, yaw);
    bubbles.update();

    sendTimer += dt;
    if (sendTimer >= SEND_INTERVAL) {
      sendTimer = 0;
      const round = (v) => Math.round(v * 1000) / 1000;
      net.broadcast({
        t: 's', x: round(pos.x), y: round(pos.y), z: round(pos.z), r: round(heading),
        m: me.walking ? (me.running ? 2 : 1) : 0, w: me.swimming ? 1 : 0, p: pose, g: me.gliding ? 1 : 0, pt: myPet || '', a: profile.avatarId, n: profile.nick,
      });
    }
  }

  // 지난번에 데리고 있던 펫을 다시 부른다
  try { const saved = localStorage.getItem(PET_KEY); if (isPetKind(saved)) setMyPet(saved); } catch { /* 저장소를 못 쓰면 건너뛴다 */ }

  return {
    update,
    // ?debug=1 자동 검증용
    debug: {
      pos, me, others, input, commands, skills, pets, stamina, cam: rig.state,
      get pose() { return pose; },
      get heading() { return heading; },
      teleport(x, z, y) { pos.x = x; pos.z = z; pos.y = y ?? walkHeight(x, z); groundY = pos.y; airOffset = 0; verticalVel = 0; },
    },
  };
}
