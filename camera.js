// 3인칭 ↔ 1인칭 카메라 (WoW 방식)
//  - 휠·핀치로 거리를 0까지 당길 수 있고, 가까워지면 1인칭(눈높이)으로 부드럽게 넘어간다.
//  - 하늘을 올려다보다 카메라가 땅에 막혀 캐릭터에 바짝 붙게 되면 뒤통수에서 멈추지 않고 1인칭으로 넘어간다.
//  - 서 있든 움직이든 카메라는 캐릭터가 바라보는 방향의 등 뒤로 돌아온다 (좌우만. 위아래 각도는 그대로).
//    드래그 중에는 자유 시점, 손을 놓으면 잠깐 뒤 부드럽게 돌아온다. 1인칭·앉기·눕기 중에는 쉰다.
//  - 실내에 들어가면 어깨 뒤 근접 거리로 당겨지고, 나오면 들어가기 전 거리로 돌아간다.
//  - 야외에서 누우면 별멍 카메라로 넘어간다 (기존 동작).
import * as THREE from 'three';

// ===== 조정할 수 있는 수치 =====
export const CAMERA = {
  MAX_DISTANCE: 13,          // 넓어진 공간에 맞춰 휠로 밀 수 있는 최대 거리(m) 상향
  ZOOM_SNAP: 1.7,            // 휠로 당겨 이 거리(m) 아래가 되면 바로 1인칭(거리 0)으로 붙는다 (이보다 가까운 3인칭은 큰 머리가 화면을 가린다)
  ZOOM_OUT_FROM_FP: 1.9,     // 1인칭에서 휠을 한 칸 밀었을 때 나오는 3인칭 거리(m)
  FP_ENTER: 1.3,             // 벽에 막혀 실제 거리가 이보다 짧아지면 1인칭
  FP_ENTER_LOOKUP: 1.9,      // 하늘을 올려다보다 땅에 막혀 이보다 짧아지면 1인칭 (뒤통수가 화면을 가리기 전에 넘어간다)
  FP_EXIT_MARGIN: 0.3,       // 1인칭에서 빠져나올 때는 이만큼 더 여유가 생겨야 한다 (경계에서 깜빡이지 않게)
  FP_BLEND_RATE: 9,          // 3인칭 ↔ 1인칭 전환 빠르기 (클수록 빠름, 9 ≈ 0.3초)
  EYE_HEIGHT: 1.22,          // 1인칭 눈높이 (발 기준, m)
  FOLLOW_DELAY: 0.3,         // 드래그를 놓은 뒤 등 뒤로 돌아오기 시작하기까지의 시간(초)
  FOLLOW_RATE: 4,            // 등 뒤로 돌아오는 빠르기 (클수록 빨리 붙는다. 4 ≈ 0.6초에 대부분 따라옴)
  FOLLOW_RAMP: 6,            // 손을 놓은 뒤 복귀가 0에서 서서히 세지는 빠르기 (클수록 빨리, 툭 끊기지 않게)
  FOLLOW_MAX_TURN: 135,      // 자동 회전 속도 상한(초당 도°). 옆으로 걸을 때 화면이 휙 돌지 않게 한다
  INDOOR_DISTANCE: 2.1,      // 실내에서 자동으로 당겨지는 거리(m). 구역마다 따로 정할 수도 있다(house.js·main.js 의 camDistance)
  LABEL_FADE_NEAR: 1.6,      // 카메라가 내 이름표에 이보다 가까우면 완전히 숨긴다
  LABEL_FADE_FAR: 2.8,       // 이보다 멀면 완전히 보인다
};

const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const smooth = (t) => t * t * (3 - 2 * t);
const smoothstep = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 선분(a→b)이 상자에 처음 닿는 지점의 비율(0~1). 닿지 않으면 1.
function segmentHit(ax, az, bx, bz, box) {
  const dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  for (const [o, d, lo, hi] of [[ax, dx, box.minX, box.maxX], [az, dz, box.minZ, box.maxZ]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return 1; continue; }
    let n = (lo - o) / d, f = (hi - o) / d;
    if (n > f) [n, f] = [f, n];
    t0 = Math.max(t0, n); t1 = Math.min(t1, f);
    if (t0 > t1) return 1;
  }
  return t0;
}

// look: { yaw, pitch, distance(사용자가 원하는 야외 거리), dragging, dragEndAt }  — 입력 쪽(game.js createInput)이 채운다
// consumeZoom(): 지난 프레임 이후 휠·핀치로 들어온 배율 (1 = 입력 없음, 1보다 작으면 당김)
export function createCameraRig({ camera, look, consumeZoom, world, colliders }) {
  const { walkHeight, interiors, pool } = world;
  const wallBoxes = colliders.filter((c) => c.wall);
  const inPoolBasin = (x, z) => x > pool.minX && x < pool.maxX && z > pool.minZ && z < pool.maxZ;

  const focus = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const gazeLook = new THREE.Vector3();
  let started = false;
  let camDistance = look.distance; // 화면에 실제로 적용 중인 3인칭 거리 (부드럽게 따라간다)
  let fpOn = false;                // 1인칭으로 가야 하는 상태인가
  let fpT = 0;                     // 1인칭으로 넘어간 정도 0~1
  let gazeT = 0;                   // 별멍 카메라로 넘어간 정도 0~1
  let followT = 0;                 // 등 뒤 추적이 붙은 정도 0~1
  let zone = null;                 // 지금 들어가 있는 실내 구역 (문턱에서 출렁이지 않게 여유를 두고 판정한다)
  let indoorDistance = null;       // 실내에서 사용자가 휠로 직접 정한 거리 (없으면 자동 거리)
  let autoFollow = false;          // 기본은 자유 시점(false). 토글 버튼으로 WoW 등 뒤 자동 복귀(true)를 켤 수 있다

  const state = { firstPerson: false, cameraY: 0, cameraInPool: false, indoors: false, distance: 0, desired: 0 };

  function zoomed(distance, factor) {
    if (factor < 1) {
      const next = distance * factor;
      return next < CAMERA.ZOOM_SNAP ? 0 : next;
    }
    // 1인칭에서 밀면 가장 가까운 3인칭 거리부터 시작한다 (한 번에 많이 밀었으면 그만큼 더)
    if (distance < CAMERA.ZOOM_SNAP) return Math.min(CAMERA.MAX_DISTANCE, CAMERA.ZOOM_OUT_FROM_FP * Math.max(1, factor / 1.1));
    return Math.min(CAMERA.MAX_DISTANCE, distance * factor);
  }

  // 들어갈 때는 구역 안쪽으로 조금 들어와야, 나갈 때는 조금 벗어나야 바뀐다
  function findZone(x, z, levelY) {
    const inside = (zn, pad) => x > zn.minX - pad && x < zn.maxX + pad && z > zn.minZ - pad && z < zn.maxZ + pad;
    const level = (zn) => levelY >= zn.minY && levelY < zn.maxY;
    if (zone && inside(zone, 0.35)) {
      if (level(zone)) return zone;
      // 같은 건물의 다른 층으로 옮겨 간 경우
      for (const zn of interiors) if (zn.glows === zone.glows && inside(zn, 0.35) && level(zn)) return zn;
      return zone;
    }
    for (const zn of interiors) if (inside(zn, -0.2) && level(zn)) return zn;
    return null;
  }

  return {
    state,
    get autoFollow() { return autoFollow; },
    setAutoFollow(enabled) { autoFollow = Boolean(enabled); },
    // 순간이동(별빛 점멸 등) 뒤: 카메라가 뒤늦게 미끄러져 오지 않게 바로 옮긴다
    snapTo(pos) { focus.set(pos.x, pos.y + 1.15, pos.z); },

    // s: { pos, actor(내 캐릭터), heading(캐릭터가 바라보는 방향), pose 가 있는가(posed), wantGaze(야외에서 누움) }
    update(dt, s) {
      const { pos, actor } = s;
      const now = performance.now();

      // ----- 실내 구역과 "원하는 거리" -----
      const prevZone = zone;
      zone = findZone(pos.x, pos.z, pos.y + 1.15);
      if ((zone && zone.glows) !== (prevZone && prevZone.glows)) indoorDistance = null; // 건물을 드나들면 실내에서 고른 거리는 잊는다
      let desired = zone ? (indoorDistance ?? Math.min(look.distance, zone.camDistance ?? CAMERA.INDOOR_DISTANCE)) : look.distance;
      const zoom = consumeZoom();
      if (zoom !== 1) {
        desired = zoomed(desired, zoom);
        if (zone) indoorDistance = desired; // 실내에서 돌린 휠은 실내에서만 유효하다
        else look.distance = desired;
      }

      // ----- 등 뒤 자동 복귀 (yaw 만. pitch 는 건드리지 않는다) -----
      const sinceDrag = (now - look.dragEndAt) / 1000;
      const canFollow = autoFollow && !look.dragging && sinceDrag > CAMERA.FOLLOW_DELAY && !s.posed && !fpOn && gazeT < 0.05;
      followT += ((canFollow ? 1 : 0) - followT) * damp(canFollow ? CAMERA.FOLLOW_RAMP : 30, dt);
      if (canFollow && followT > 0.01) {
        // 카메라가 캐릭터 등 뒤에 있으려면 yaw = 바라보는 방향 + 180°
        const error = wrapAngle(s.heading + Math.PI - look.yaw);
        const maxStep = THREE.MathUtils.degToRad(CAMERA.FOLLOW_MAX_TURN) * dt;
        const step = error * damp(CAMERA.FOLLOW_RATE, dt) * followT;
        look.yaw = wrapAngle(look.yaw + Math.max(-maxStep, Math.min(maxStep, step)));
      }

      const yaw = look.yaw, pitch = look.pitch;

      // ----- 바라보는 중심 (앉거나 누우면 낮춘다) -----
      const focusHeight = 1.15 - 0.3 * actor.sitT - 0.75 * actor.lieT;
      if (!started) { focus.set(pos.x, pos.y + focusHeight, pos.z); started = true; }
      focus.x += (pos.x - focus.x) * damp(12, dt);
      focus.y += (pos.y + focusHeight - focus.y) * damp(12, dt);
      focus.z += (pos.z - focus.z) * damp(12, dt);

      // 중심에서 카메라로 향하는 방향
      const ox = Math.sin(yaw) * Math.cos(pitch), oy = Math.sin(pitch), oz = Math.cos(yaw) * Math.cos(pitch);
      let reach = desired;
      let lookUpBlocked = false;

      // 1) 벽: 층이 있는 건물은 카메라가 보는 높이의 층 것만 따진다
      for (const box of wallBoxes) {
        if (box.minY !== undefined && (focus.y < box.minY || focus.y >= box.maxY)) continue;
        if (focus.x > box.minX && focus.x < box.maxX && focus.z > box.minZ && focus.z < box.maxZ) continue; // 캐릭터가 그 상자 안(계단 위 등)
        const t = segmentHit(focus.x, focus.z, focus.x + ox * desired, focus.z + oz * desired, box);
        if (t < 1) reach = Math.min(reach, Math.max(0, desired * t - 0.2));
      }
      // 2) 올려다볼 때: 카메라가 땅·바닥 밑으로 내려가는 지점 앞에서 멈춘다
      if (oy < -0.01 && reach > 0.3) {
        const STEP = 0.2;
        for (let d = 0.3; d <= reach + 1e-6; d += STEP) {
          const tx = focus.x + ox * d, tz = focus.z + oz * d, ty = focus.y + oy * d;
          const floorLimit = inPoolBasin(tx, tz) ? pool.floorY + 0.16 : walkHeight(tx, tz, pos.y) + 0.28;
          if (ty < floorLimit) { reach = Math.max(0, d - STEP); lookUpBlocked = true; break; }
        }
      }

      // ----- 1인칭으로 넘어갈지: 뒤통수가 화면을 가릴 만큼 가까워지면 넘어간다 -----
      const enter = lookUpBlocked ? CAMERA.FP_ENTER_LOOKUP : CAMERA.FP_ENTER;
      if (!fpOn && reach < enter) fpOn = true;
      else if (fpOn && reach >= enter + CAMERA.FP_EXIT_MARGIN) fpOn = false;
      fpT += ((fpOn ? 1 : 0) - fpT) * damp(CAMERA.FP_BLEND_RATE, dt);
      if (fpT < 0.001) fpT = 0; else if (fpT > 0.999) fpT = 1;
      const k = smooth(fpT);

      // ----- 3인칭 위치 -----
      camDistance += (reach - camDistance) * damp(reach < camDistance ? 28 : 9, dt);
      let cx = focus.x + ox * camDistance, cz = focus.z + oz * camDistance;
      let cy = focus.y + oy * camDistance;
      let camZone = null; // 카메라가 들어가 있는 실내 구역: 천장과 바닥 사이에 가둔다
      for (const zn of interiors) {
        if (cx > zn.minX && cx < zn.maxX && cz > zn.minZ && cz < zn.maxZ && focus.y >= zn.minY && focus.y < zn.maxY) { camZone = zn; break; }
      }
      if (camZone) {
        const floorY = camZone.floorAt ? camZone.floorAt(cx, cz) : walkHeight(cx, cz, pos.y);
        cy = Math.max(floorY + 0.25, Math.min(cy, camZone.ceilAt(cx, cz) - 0.2));
      } else if (inPoolBasin(cx, cz)) {
        cy = Math.max(cy, pool.floorY + 0.18);
      } else {
        cy = Math.max(cy, walkHeight(cx, cz, pos.y) + 0.26);
      }

      // ----- 1인칭 위치(눈)와 섞기. 시선 방향은 두 시점이 같다(-o). -----
      const fwdX = Math.sin(s.heading), fwdZ = Math.cos(s.heading);
      const eyeH = CAMERA.EYE_HEIGHT - 0.06 * actor.sitT - (CAMERA.EYE_HEIGHT - actor.backDepth - 0.3) * actor.lieT;
      const ex = focus.x - fwdX * 0.55 * actor.lieT, ez = focus.z - fwdZ * 0.55 * actor.lieT; // 누우면 머리 쪽으로
      const ey = pos.y + eyeH;
      cx += (ex - cx) * k; cy += (ey - cy) * k; cz += (ez - cz) * k;
      lookAt.set(focus.x + (ex - ox * 6 - focus.x) * k, focus.y + (ey - oy * 6 - focus.y) * k, focus.z + (ez - oz * 6 - focus.z) * k);

      // ----- 별멍 카메라: 야외에서 누우면 캐릭터 옆 낮은 자리에서 하늘을 올려다본다 -----
      gazeT += ((s.wantGaze ? 1 : 0) - gazeT) * damp(2.4, dt);
      if (gazeT > 0.002) {
        const g = smooth(gazeT);
        const gx = pos.x + Math.sin(yaw) * 2.0, gz = pos.z + Math.cos(yaw) * 2.0;
        const gy = Math.max(walkHeight(gx, gz, pos.y + 0.3), pos.y) + 0.22;
        const elev = Math.min(1.35, Math.max(0.15, 0.62 - pitch * 0.62)); // 올려다보는 각도
        gazeLook.set(gx - Math.sin(yaw) * Math.cos(elev) * 10, gy + Math.sin(elev) * 10, gz - Math.cos(yaw) * Math.cos(elev) * 10);
        cx += (gx - cx) * g; cy += (gy - cy) * g; cz += (gz - cz) * g;
        lookAt.lerp(gazeLook, g);
      }
      camera.position.set(cx, cy, cz);
      camera.lookAt(lookAt);

      // ----- 내 캐릭터 가리기: 카메라가 머리 가까이 들어오면 몸·이름표·말풍선을 숨긴다 (상대 화면에는 그대로 보인다) -----
      const headDist = Math.hypot(cx - focus.x, cy - (pos.y + 1.05 - 0.6 * actor.lieT), cz - focus.z);
      const inside = headDist < 0.85 && gazeT < 0.5;
      actor.body.visible = !inside;
      actor.hideOverhead = inside || gazeT > 0.4;
      const labelDist = Math.hypot(cx - pos.x, cy - (pos.y + 1.78), cz - pos.z);
      const labelAlpha = actor.hideOverhead ? 0 : smoothstep(CAMERA.LABEL_FADE_NEAR, CAMERA.LABEL_FADE_FAR, labelDist);
      actor.label.material.opacity = labelAlpha;
      actor.label.visible = labelAlpha > 0.02;

      state.firstPerson = fpOn;
      state.cameraY = cy;
      state.cameraInPool = inPoolBasin(cx, cz);
      state.indoors = Boolean(zone);
      state.zoneName = zone ? zone.name : null;
      state.distance = camDistance;
      state.desired = desired;
      state.fpT = fpT;
      return state;
    },
  };
}
