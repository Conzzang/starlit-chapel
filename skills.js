// 스킬 6종과 하단 액션바. 자원·피해·회복이 없는 순수 연출이다.
// 입자·링·조명은 전부 공용 풀(fx.js)에서 빌려 쓰고, 빛 기둥·마법진·모닥불 모형은 시작할 때 소수만 만들어 둔다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { audio } from './audio.js';

const CAMPFIRE_LIFE = 180; // 초 (3분)
const SANCTUARY_LIFE = 12;

// k: 패킷에 실리는 번호(=단축키). swim/pose: 수영 중·앉거나 누운 중에도 쓸 수 있는가
export const SKILLS = [
  { k: 1, id: 'holy', name: '축복의 빛 기둥', icon: '🕊️', cooldown: 8, swim: true, pose: true, names: ['빛기둥', '축복'] },
  { k: 2, id: 'blink', name: '별빛 점멸', icon: '✨', cooldown: 5, swim: false, pose: false, names: ['점멸'] },
  { k: 3, id: 'firework', name: '밤하늘 불꽃놀이', icon: '🎆', cooldown: 6, swim: true, pose: true, names: ['불꽃놀이', '불꽃'] },
  { k: 4, id: 'sanctuary', name: '평안의 성역', icon: '💠', cooldown: 14, swim: false, pose: true, names: ['성역'] },
  { k: 5, id: 'campfire', name: '모닥불 피우기', icon: '🔥', cooldown: 8, swim: false, pose: true, names: ['모닥불'] },
  { k: 6, id: 'meteor', name: '별똥별 소원', icon: '🌠', cooldown: 10, swim: true, pose: true, names: ['별똥별', '소원'] },
];
const byKey = new Map(SKILLS.map((s) => [s.k, s]));

const rnd = (a, b) => a + Math.random() * (b - a);

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 미리 만들어 두는 모형 ----------
function makeBeams(scene, count) {
  // 아래는 밝고 위로 갈수록 사라지는 세로 빛줄기
  const tex = canvasTexture(128, (g, s) => {
    const grad = g.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0, 'rgba(255,236,180,0.95)');
    grad.addColorStop(0.35, 'rgba(255,220,150,0.5)');
    grad.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) { // 세로 결
      g.fillStyle = `rgba(255,255,235,${rnd(0.04, 0.16)})`;
      g.fillRect(rnd(0, s), 0, rnd(1, 5), s);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
  const glowTex = canvasTexture(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
  const beams = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#ffc870', transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 3;
    const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd98a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.visible = false;
    scene.add(mesh, pool);
    beams.push({ mesh, mat, pool, busy: false });
  }
  return { beams, glowTex };
}

function makeCircles(scene, count) {
  // 기하학 마법진: 겹원 + 육각별 + 눈금
  const tex = canvasTexture(512, (g, s) => {
    const c = s / 2;
    g.translate(c, c);
    g.strokeStyle = 'rgba(255,236,170,0.95)';
    g.lineCap = 'round';
    const circle = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
    circle(246, 5); circle(228, 2); circle(150, 3); circle(64, 2);
    for (const turn of [0, Math.PI]) { // 삼각형 둘 = 육각별
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = turn + (i / 3) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * 226, y = Math.sin(a) * 226;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
      g.stroke();
    }
    g.lineWidth = 2;
    for (let i = 0; i < 36; i++) { // 눈금
      const a = (i / 36) * Math.PI * 2, r0 = i % 3 ? 232 : 220;
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * 244, Math.sin(a) * 244); g.stroke();
    }
    for (let i = 0; i < 6; i++) { // 꼭짓점 작은 원
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      g.beginPath(); g.arc(Math.cos(a) * 150, Math.sin(a) * 150, 15, 0, Math.PI * 2); g.stroke();
    }
    g.lineWidth = 4; // 가운데 십자가
    g.beginPath(); g.moveTo(0, -40); g.lineTo(0, 40); g.moveTo(-24, -14); g.lineTo(24, -14); g.stroke();
  });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const circles = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#ffe7a8', transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    circles.push({ mesh, mat, busy: false });
  }
  return circles;
}

function makeCampfires(scene, count, glowTex) {
  const logMat = new THREE.MeshStandardMaterial({ color: '#3a2415', roughness: 1, emissive: '#ff5a14', emissiveIntensity: 0.22 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#6c7078', roughness: 1 });
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff5a1a' });
  const flameTex = canvasTexture(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s * 0.68, 0, s / 2, s * 0.6, s * 0.5);
    grad.addColorStop(0, 'rgba(255,250,210,1)');
    grad.addColorStop(0.3, 'rgba(255,190,80,0.85)');
    grad.addColorStop(0.7, 'rgba(255,90,20,0.3)');
    grad.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = grad;
    g.beginPath(); // 위가 뾰족한 불꽃 모양
    g.moveTo(s / 2, 2);
    g.bezierCurveTo(s * 0.95, s * 0.5, s * 0.85, s * 0.98, s / 2, s * 0.98);
    g.bezierCurveTo(s * 0.15, s * 0.98, s * 0.05, s * 0.5, s / 2, 2);
    g.fill();
  });
  // 장작 여섯 개를 원뿔처럼 기대 세우고, 돌을 둥글게 두른다 (각각 하나의 메쉬로 병합)
  const logs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const log = new THREE.CylinderGeometry(0.045, 0.055, 0.62, 6);
    log.rotateZ(0.95);
    log.rotateY(-a);
    log.translate(Math.cos(a) * 0.17, 0.2, Math.sin(a) * 0.17);
    logs.push(log);
  }
  const logGeo = mergeGeometries(logs, false);
  const stones = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stone = new THREE.DodecahedronGeometry(0.1, 0);
    stone.scale(1.2, 0.7, 1);
    stone.rotateY(a * 3);
    stone.translate(Math.cos(a) * 0.46, 0.05, Math.sin(a) * 0.46);
    stones.push(stone);
  }
  const stoneGeo = mergeGeometries(stones, false);
  const emberGeo = new THREE.CircleGeometry(0.32, 16).rotateX(-Math.PI / 2).translate(0, 0.03, 0);

  const fires = [];
  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    const logMesh = new THREE.Mesh(logGeo, logMat);
    logMesh.castShadow = true;
    const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;
    group.add(logMesh, stoneMesh, new THREE.Mesh(emberGeo, emberMat));
    const flames = [];
    for (let f = 0; f < 3; f++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sprite.center.set(0.5, 0.1);
      sprite.position.set((f - 1) * 0.1, 0.12, f === 1 ? 0.06 : -0.05);
      group.add(sprite);
      flames.push(sprite);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff7a2a', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.position.y = 0.45;
    glow.scale.setScalar(2.4);
    group.add(glow);
    group.visible = false;
    scene.add(group);
    fires.push({ group, flames, glow, busy: false });
  }
  return fires;
}

// ---------- 본체 ----------
// deps: { scene, fx, world, notify, commands, getCaster(), blink(), send(packet) }
//   getCaster(): { x, y, z, heading, swimming, posed, airborne }  (y 는 발밑 바닥 높이, 수영 중이면 수면)
//   blink(): 순간이동을 실제로 수행하고 { from: {x,y,z}, to: {x,y,z} } 를 돌려준다 (못 가면 null)
export function createSkills({ scene, fx, world, notify, commands, getCaster, blink, send }) {
  const { beams, glowTex } = makeBeams(scene, 2);
  const circles = makeCircles(scene, 3);
  const campfires = makeCampfires(scene, 3, glowTex);

  const running = [];          // 진행 중인 연출: update(dt) 가 false 를 돌려주면 끝
  const summons = new Map();   // 남아 있는 소환물: `${owner}:${k}` → { k, owner, x, y, z, left, stop() }
  const cooldownLeft = new Map(SKILLS.map((s) => [s.k, 0]));

  // 풀에서 하나 빌린다. 모자라면 가장 앞의 것을 정리하고 다시 쓴다.
  // token 은 "지금 이 모형을 쓰는 연출"의 표식이다: 빼앗긴 옛 연출은 token 이 달라진 것을 보고 조용히 끝난다.
  const take = (pool) => {
    const item = pool.find((p) => !p.busy) || pool[0];
    if (item.busy && item.release) item.release();
    item.busy = true;
    item.token = Symbol('fx');
    return item;
  };

  // 1) 축복의 빛 기둥
  function holy(x, y, z) {
    const beam = take(beams);
    const token = beam.token;
    const LIFE = 3.6;
    let age = 0, feather = 0, helix = 0, secondRing = false;
    beam.mesh.position.set(x, y, z);
    beam.pool.position.set(x, y + 0.15, z);
    beam.mesh.visible = beam.pool.visible = true;
    beam.release = () => { beam.busy = false; beam.mesh.visible = beam.pool.visible = false; beam.release = null; };
    fx.ring({ x, y: y + 0.05, z, color: '#ffe29a', r0: 0.3, r1: 2.4, life: 0.9, alpha: 0.9 });
    fx.flash({ x, y: y + 2.4, z, color: '#ffd98a', intensity: 13, distance: 14, life: LIFE });
    audio.play('holy', { x, y, z });
    running.push((dt) => {
      if (beam.token !== token) return false;
      age += dt;
      if (age >= LIFE) { beam.release(); return false; }
      const env = Math.min(1, age / 0.3) * Math.min(1, (LIFE - age) / 1.2);
      const pulse = 1 + Math.sin(age * 5) * 0.04;
      beam.mesh.scale.set(1.15 * pulse * (0.3 + 0.7 * Math.min(1, age / 0.35)), 17, 1.15 * pulse * (0.3 + 0.7 * Math.min(1, age / 0.35)));
      beam.mesh.rotation.y = age * 0.4;
      beam.mat.opacity = 0.25 * env;
      beam.pool.scale.setScalar(4.6 * pulse);
      beam.pool.material.opacity = 0.3 * env;
      if (!secondRing && age > 0.55 && (secondRing = true)) fx.ring({ x, y: y + 0.05, z, color: '#fff3c8', r0: 0.4, r1: 3.0, life: 1.1, alpha: 0.6 });
      // 천천히 내려오는 흰 깃털 입자
      feather -= dt;
      if (feather <= 0 && age < LIFE - 0.8) {
        feather = 0.035;
        const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 1.5;
        fx.emit({
          x: x + Math.cos(a) * r, y: y + rnd(3.2, 6.5), z: z + Math.sin(a) * r,
          vx: rnd(-0.25, 0.25), vy: rnd(-1.5, -0.8), vz: rnd(-0.25, 0.25),
          life: rnd(1.8, 2.8), size: rnd(0.1, 0.17), sizeEnd: 0.05, color: '#ffffff', alpha: 0.9, fadeIn: 0.15,
        });
      }
      // 몸을 감싸며 올라가는 금빛 두 줄기
      helix -= dt;
      if (helix <= 0 && age < LIFE - 1) {
        helix = 0.03;
        for (const offset of [0, Math.PI]) {
          const a = age * 4.2 + offset, r = 0.95;
          fx.emit({
            x: x + Math.cos(a) * r, y: y + 0.1 + ((age * 1.1) % 2.6), z: z + Math.sin(a) * r,
            vy: 0.3, life: 0.7, size: 0.13, sizeEnd: 0.03, color: '#ffd76a',
          });
        }
      }
      return true;
    });
  }

  // 2) 별빛 점멸: 출발점의 잔상, 길 위의 별가루, 도착점의 반짝임
  function blinkFx(from, to) {
    for (let i = 0; i < 16; i++) { // 서 있던 자리에 남는 은빛 잔상
      fx.emit({
        x: from.x + rnd(-0.22, 0.22), y: from.y + rnd(0.1, 1.5), z: from.z + rnd(-0.22, 0.22),
        vy: rnd(0.1, 0.5), life: rnd(0.5, 0.95), size: 0.2, sizeEnd: 0.04, color: i % 2 ? '#dfe9ff' : '#ffffff', alpha: 0.9,
      });
    }
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const steps = Math.max(1, Math.round(Math.hypot(dx, dz) / 0.16));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      fx.emit({
        x: from.x + dx * t + rnd(-0.12, 0.12), y: from.y + dy * t + rnd(0.3, 1.2), z: from.z + dz * t + rnd(-0.12, 0.12),
        vx: rnd(-0.3, 0.3), vy: rnd(-0.2, 0.5), vz: rnd(-0.3, 0.3),
        life: 0.45 + t * 0.5, size: rnd(0.08, 0.16), sizeEnd: 0.02, color: i % 3 ? '#cfdcff' : '#ffffff',
      });
    }
    fx.ring({ x: from.x, y: from.y + 0.05, z: from.z, color: '#cfdcff', r0: 0.5, r1: 0.1, life: 0.35, alpha: 0.8 });
    fx.ring({ x: to.x, y: to.y + 0.05, z: to.z, color: '#eaf1ff', r0: 0.15, r1: 1.1, life: 0.5, alpha: 0.9 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      fx.emit({ x: to.x, y: to.y + 0.8, z: to.z, vx: Math.cos(a) * 1.6, vy: rnd(-0.3, 1.2), vz: Math.sin(a) * 1.6, drag: 2.5, life: 0.6, size: 0.14, sizeEnd: 0.03, color: '#ffffff' });
    }
    fx.glyph('✨', { x: to.x, y: to.y + 1.7, z: to.z, vy: 0.5, life: 0.9, size: 0.34, sway: 0.1 });
    fx.flash({ x: to.x, y: to.y + 1, z: to.z, color: '#cfe0ff', intensity: 12, distance: 9, life: 0.45 });
    audio.play('blink', to);
  }

  // 3) 밤하늘 불꽃놀이: 빛구슬 세 발이 차례로 올라가 금빛·청빛으로 터진다
  function firework(x0, y, z0, heading = 0) {
    // 바라보는 방향 앞쪽 하늘에서 터져야 고개를 조금만 들어도 보인다
    const x = x0 + Math.sin(heading) * 12, z = z0 + Math.cos(heading) * 12;
    const PALETTES = [['#ffd76a', '#fff1b8', '#ffb347'], ['#7ab8ff', '#bfe0ff', '#5a8dff'], ['#ffd76a', '#7ab8ff', '#ffffff']];
    PALETTES.forEach((colors, shell) => {
      const sx = x + (shell ? rnd(-3.5, 3.5) : 0), sz = z + (shell ? rnd(-3.5, 3.5) : 0);
      const top = y + rnd(9, 12.5), RISE = 1.1;
      let age = -shell * 0.55, done = false, trail = 0;
      running.push((dt) => {
        age += dt;
        if (age < 0) return true;
        if (!done && age - dt <= 0) audio.play('fireworkLaunch', { x, y, z }, 0.8);
        if (age < RISE) { // 올라가는 빛구슬과 꼬리
          const t = age / RISE, h = y + 1 + (top - y - 1) * (1 - (1 - t) * (1 - t));
          trail -= dt;
          if (trail <= 0) {
            trail = 0.016;
            fx.emit({ x: sx + rnd(-0.05, 0.05), y: h, z: sz + rnd(-0.05, 0.05), vy: -0.6, life: 0.5, size: 0.3, sizeEnd: 0.04, color: '#fff1c2' });
          }
          return true;
        }
        if (done) return false;
        done = true;
        fx.emit({ x: sx, y: top, z: sz, life: 0.3, size: 9, sizeEnd: 2, color: colors[1], alpha: 0.9 }); // 터지는 순간의 섬광
        const COUNT = 120;
        for (let i = 0; i < COUNT; i++) {
          // 구 표면에 고르게 흩뿌린다
          const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
          const speed = rnd(5.5, 9.5);
          fx.emit({
            x: sx, y: top, z: sz,
            vx: Math.cos(a) * s * speed, vy: u * speed + 1.2, vz: Math.sin(a) * s * speed,
            gravity: 2.6, drag: 1.5, life: rnd(1.4, 2.4), size: rnd(0.4, 0.62), sizeEnd: 0.08,
            color: colors[i % colors.length],
          });
        }
        fx.flash({ x: sx, y: Math.min(top, y + 9), z: sz, color: colors[0], intensity: 34, distance: 30, life: 0.7 });
        audio.play('fireworkBurst', { x, y, z }, 0.9);
        return false;
      });
    });
  }

  // 4) 평안의 성역: 발밑 마법진 + 모여드는 반딧불이. 남아 있는 소환물이다.
  function sanctuary(owner, x, y, z, life = SANCTUARY_LIFE, quiet = false) {
    const key = `${owner}:4`;
    summons.get(key)?.stop();
    const circle = take(circles);
    const token = circle.token;
    const flies = Array.from({ length: 12 }, (_, i) => ({ a: (i / 12) * Math.PI * 2, r0: rnd(4.5, 7), r1: rnd(0.7, 2.3), h: rnd(0.35, 1.5), w: rnd(0.7, 1.4), phase: rnd(0, 6) }));
    let age = SANCTUARY_LIFE - life, emit = 0;
    const entry = { k: 4, owner, x, y, z, get left() { return SANCTUARY_LIFE - age; }, stop() { age = Infinity; } };
    summons.set(key, entry);
    circle.mesh.position.set(x, y + 0.05, z);
    circle.mesh.visible = true;
    circle.release = () => { circle.busy = false; circle.mesh.visible = false; circle.release = null; if (summons.get(key) === entry) summons.delete(key); };
    if (!quiet) {
      fx.ring({ x, y: y + 0.06, z, color: '#ffe7a8', r0: 0.2, r1: 2.9, life: 0.8, alpha: 0.8 });
      audio.play('sanctuary', { x, y, z });
    }
    running.push((dt) => {
      if (circle.token !== token) return false;
      age += dt;
      if (age >= SANCTUARY_LIFE) { circle.release(); return false; }
      const grow = Math.min(1, age / 0.7), ease = 1 - Math.pow(1 - grow, 3);
      const fade = Math.min(1, (SANCTUARY_LIFE - age) / 1.6);
      circle.mesh.scale.setScalar(5.4 * ease);
      circle.mesh.rotation.y = age * 0.22;
      circle.mat.opacity = (0.62 + Math.sin(age * 2.4) * 0.12) * fade;
      emit -= dt;
      if (emit <= 0) {
        emit = 0.07;
        const gather = Math.min(1, age / 3.2), g = gather * gather * (3 - 2 * gather);
        for (const f of flies) { // 멀리서 나선을 그리며 모여들어 마법진 위를 맴돈다
          const a = f.a + age * f.w, r = f.r0 + (f.r1 - f.r0) * g;
          fx.emit({
            x: x + Math.cos(a) * r, y: y + f.h + Math.sin(age * 1.7 + f.phase) * 0.25, z: z + Math.sin(a) * r,
            life: 0.42, size: 0.15, sizeEnd: 0.05, color: '#d9ff7a', alpha: 0.9 * fade,
          });
        }
        if (Math.random() < 0.5) { // 바닥에서 피어오르는 빛
          const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 2.4;
          fx.emit({ x: x + Math.cos(a) * r, y: y + 0.1, z: z + Math.sin(a) * r, vy: rnd(0.3, 0.7), life: rnd(1, 1.8), size: 0.09, sizeEnd: 0.02, color: '#ffe7a8', alpha: 0.7 * fade, fadeIn: 0.2 });
        }
      }
      return true;
    });
  }

  // 5) 모닥불: 그 자리에 3분간 남는다. 한 사람당 하나.
  function campfire(owner, x, y, z, life = CAMPFIRE_LIFE, quiet = false) {
    const key = `${owner}:5`;
    summons.get(key)?.stop();
    const fire = take(campfires);
    const token = fire.token;
    const light = fx.takeLight();
    const loopKey = `campfire:${key}`;
    let left = life, age = 0, spark = 0, smoke = 0;
    const entry = { k: 5, owner, x, y, z, get left() { return left; }, stop() { left = Math.min(left, 0.01); } };
    summons.set(key, entry);
    fire.group.position.set(x, y, z);
    fire.group.rotation.y = rnd(0, 6);
    fire.group.visible = true;
    fire.release = () => {
      fire.busy = false; fire.group.visible = false; fire.release = null;
      if (light) fx.releaseLight(light);
      audio.stopLoop(loopKey);
      if (summons.get(key) === entry) summons.delete(key);
    };
    if (light) { light.color.set('#ff8a3a'); light.distance = 13; light.position.set(x, y + 0.7, z); }
    audio.startLoop(loopKey, { x, y, z }, 1);
    if (!quiet) {
      audio.play('campfireLight', { x, y, z });
      fx.ring({ x, y: y + 0.05, z, color: '#ffb066', r0: 0.2, r1: 1.4, life: 0.6, alpha: 0.8 });
      for (let i = 0; i < 18; i++) fx.emit({ x, y: y + 0.2, z, vx: rnd(-1, 1), vy: rnd(1, 3), vz: rnd(-1, 1), gravity: 2, life: rnd(0.5, 1), size: 0.1, sizeEnd: 0.02, color: '#ffb347' });
    }
    running.push((dt) => {
      if (fire.token !== token) return false;
      left -= dt; age += dt;
      if (left <= 0) { fire.release(); return false; }
      const env = Math.min(1, age / 0.8) * Math.min(1, left / 2.5); // 피어오르고, 꺼질 때는 사그라든다
      const flicker = 1 + Math.sin(age * 9.1) * 0.08 + Math.sin(age * 23.7) * 0.05 + Math.sin(age * 5.3) * 0.06;
      fire.flames.forEach((sprite, i) => {
        const wob = 1 + Math.sin(age * (7 + i * 2.3) + i * 2) * 0.16;
        sprite.scale.set(0.42 * env * (i === 1 ? 1.15 : 0.85), 0.78 * env * wob * (i === 1 ? 1.2 : 0.8), 1);
        sprite.material.opacity = 0.9 * env;
      });
      fire.glow.material.opacity = 0.42 * env * flicker;
      if (light) light.intensity = 15 * env * flicker;
      spark -= dt;
      if (spark <= 0) {
        spark = rnd(0.08, 0.2);
        fx.emit({ x: x + rnd(-0.15, 0.15), y: y + 0.4, z: z + rnd(-0.15, 0.15), vx: rnd(-0.25, 0.25), vy: rnd(0.8, 1.7), vz: rnd(-0.25, 0.25), drag: 0.4, life: rnd(0.8, 1.7), size: 0.07, sizeEnd: 0.02, color: '#ffa040', alpha: 0.9 * env });
      }
      smoke -= dt;
      if (smoke <= 0) {
        smoke = 0.4;
        fx.emitSoft({ x: x + rnd(-0.08, 0.08), y: y + 0.85, z: z + rnd(-0.08, 0.08), vx: rnd(-0.1, 0.1), vy: 0.55, vz: rnd(-0.1, 0.1), life: 2.4, size: 0.25, sizeEnd: 0.9, color: '#6b6660', alpha: 0.13 * env, fadeIn: 0.2 });
      }
      return true;
    });
  }

  // 6) 별똥별 소원: 이미 있는 유성우 코드를 불러 머리 위 하늘로 여러 개를 지나가게 한다
  function meteor(x, y, z) {
    audio.play('meteor', { x, y, z });
    fx.glyph('🌠', { x, y: y + 1.9, z, vy: 0.45, life: 2.2, size: 0.4, sway: 0.08 });
    for (let i = 0; i < 18; i++) { // 하늘로 올라가는 소원의 빛
      fx.emit({ x: x + rnd(-0.3, 0.3), y: y + rnd(0.6, 1.6), z: z + rnd(-0.3, 0.3), vy: rnd(1.5, 3.5), drag: 0.3, life: rnd(1.2, 2.4), size: 0.11, sizeEnd: 0.02, color: i % 2 ? '#fff6dc' : '#bcd4ff', fadeIn: 0.1 });
    }
    const tracks = [];
    let age = 0, launched = 0;
    const COUNT = 8;
    running.push((dt) => {
      age += dt;
      while (launched < COUNT && age >= 0.25 + launched * 0.32) {
        launched++;
        const m = world.launchMeteor(x, y, z);
        if (m) tracks.push({ ...m, start: m.start.clone(), vel: m.vel.clone(), t: 0 });
      }
      for (const m of tracks) { // 유성 머리에 빛 꼬리를 덧붙인다
        if (m.t >= m.duration) continue;
        m.t += dt;
        fx.emit({ x: m.start.x + m.vel.x * m.t, y: m.start.y + m.vel.y * m.t, z: m.start.z + m.vel.z * m.t, life: 0.45, size: 2.6, sizeEnd: 0.3, color: '#fff6dc', alpha: 0.85 });
      }
      return launched < COUNT || tracks.some((m) => m.t < m.duration);
    });
  }

  // ---------- 시전 ----------
  // 내 화면과 상대 화면이 같은 함수를 쓴다. owner 는 소환물의 주인을 구분하는 키.
  function perform(owner, k, p) {
    if (k === 1) holy(p.x, p.y, p.z);
    else if (k === 2) blinkFx({ x: p.x, y: p.y, z: p.z }, { x: p.x2, y: p.y2, z: p.z2 });
    else if (k === 3) firework(p.x, p.y, p.z, Number.isFinite(p.r) ? p.r : 0);
    else if (k === 4) sanctuary(owner, p.x, p.y, p.z);
    else if (k === 5) campfire(owner, p.x, p.y, p.z);
    else if (k === 6) meteor(p.x, p.y, p.z);
  }

  const round = (v) => Math.round(v * 100) / 100;
  function cast(k) {
    const skill = byKey.get(k);
    if (!skill) return;
    if (cooldownLeft.get(k) > 0) return;
    const c = getCaster();
    if (c.swimming && !skill.swim) { notify(`${skill.name}: 물속에서는 쓸 수 없어요.`); return; }
    if (c.posed && !skill.pose) { notify(`${skill.name}: 일어선 뒤에 쓸 수 있어요.`); return; }
    const packet = { k, x: round(c.x), y: round(c.y), z: round(c.z), r: round(c.heading) };
    if (k === 2) {
      const moved = blink();
      if (!moved) { notify('앞이 막혀 있어요.'); return; }
      Object.assign(packet, { x: round(moved.from.x), y: round(moved.from.y), z: round(moved.from.z), x2: round(moved.to.x), y2: round(moved.to.y), z2: round(moved.to.z) });
    } else if (k === 5) {
      if (c.airborne) { notify('땅에 내려온 뒤에 피워 주세요.'); return; }
      // 발밑이 아니라 바라보는 방향 한 걸음 앞에 피운다 (그 자리가 같은 높이의 바닥일 때만)
      const fxX = c.x + Math.sin(c.heading) * 0.95, fxZ = c.z + Math.cos(c.heading) * 0.95;
      const fy = world.walkHeight(fxX, fxZ, c.y);
      if (Math.abs(fy - c.y) < 0.3 && !world.inPool(fxX, fxZ)) Object.assign(packet, { x: round(fxX), y: round(fy), z: round(fxZ) });
    }
    cooldownLeft.set(k, skill.cooldown);
    perform('me', k, packet);
    send(packet);
  }

  // ---------- 액션바 ----------
  const bar = document.getElementById('hotbar');
  const slots = new Map();
  for (const skill of SKILLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill-slot';
    button.title = `${skill.k}. ${skill.name}`;
    button.setAttribute('aria-label', `${skill.k}번 ${skill.name}`);
    const icon = document.createElement('span');
    icon.className = 'skill-icon';
    icon.textContent = skill.icon;
    const keyLabel = document.createElement('span');
    keyLabel.className = 'skill-key';
    keyLabel.textContent = String(skill.k);
    const shade = document.createElement('span');
    shade.className = 'skill-shade';
    const count = document.createElement('span');
    count.className = 'skill-count';
    button.append(icon, keyLabel, shade, count);
    button.addEventListener('click', () => { cast(skill.k); button.blur(); });
    bar.append(button);
    slots.set(skill.k, { button, shade, count, shown: -1 });
  }
  // 숫자키 1~6 (입력창에 글을 쓰는 중에는 반응하지 않는다)
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    const m = /^(?:Digit|Numpad)([1-6])$/.exec(ev.code);
    if (!m) return;
    cast(Number(m[1]));
    ev.preventDefault();
  });
  for (const skill of SKILLS) {
    commands.register({ names: [skill.name.replace(/\s+/g, ''), ...skill.names], run: () => cast(skill.k) });
  }
  commands.register({
    names: ['스킬', 'skill'], help: '스킬 목록 보기 (숫자키 1~6 또는 화면 아래 칸)',
    run() { for (const s of SKILLS) notify(`${s.k}. ${s.icon} ${s.name} — /${s.names[0]}`, { toast: false }); },
  });

  const finite = (...values) => values.every((v) => Number.isFinite(v) && Math.abs(v) < 1000);

  return {
    cast,
    // 상대가 보낸 시전 패킷
    receive(owner, msg) {
      if (!byKey.has(msg.k) || !finite(msg.x, msg.y, msg.z)) return;
      if (msg.k === 2 && !finite(msg.x2, msg.y2, msg.z2)) return;
      perform(owner, msg.k, msg);
    },
    // hello 에 실어 보낼, 지금 남아 있는 소환물 목록 { k, o(주인), x, y, z, l(남은 초) }
    summonList(selfId) {
      const list = [];
      for (const s of summons.values()) {
        if (s.left > 1) list.push({ k: s.k, o: s.owner === 'me' ? selfId : s.owner, x: round(s.x), y: round(s.y), z: round(s.z), l: Math.round(s.left) });
      }
      return list;
    },
    // 나중에 들어왔을 때: 상대가 알려 준 소환물을 남은 수명만큼 조용히 되살린다
    addSummons(list, selfId) {
      if (!Array.isArray(list)) return;
      for (const s of list.slice(0, 8)) {
        if (!s || !finite(s.x, s.y, s.z, s.l) || s.l <= 1 || typeof s.o !== 'string') continue;
        const owner = s.o === selfId ? 'me' : s.o.slice(0, 64);
        if (summons.has(`${owner}:${s.k}`)) continue;
        if (s.k === 5) campfire(owner, s.x, s.y, s.z, Math.min(s.l, CAMPFIRE_LIFE), true);
        else if (s.k === 4) sanctuary(owner, s.x, s.y, s.z, Math.min(s.l, SANCTUARY_LIFE), true);
      }
    },
    update(dt) {
      for (let i = running.length - 1; i >= 0; i--) {
        if (!running[i](dt)) running.splice(i, 1);
      }
      for (const skill of SKILLS) {
        const left = Math.max(0, cooldownLeft.get(skill.k) - dt);
        cooldownLeft.set(skill.k, left);
        const slot = slots.get(skill.k);
        const shown = Math.ceil(left);
        slot.shade.style.height = `${(left / skill.cooldown) * 100}%`;
        if (shown !== slot.shown) { // 숫자는 초가 바뀔 때만 다시 쓴다
          slot.shown = shown;
          slot.count.textContent = shown > 0 ? String(shown) : '';
          slot.button.classList.toggle('cooling', shown > 0);
        }
      }
    },
    get summonCount() { return summons.size; },
  };
}

// ---------- 빛의 날개 (2단 점프 뒤 점프를 누르고 있으면 펼쳐지는 활공 날개) ----------
let wingTexture = null;
let wingGeometry = null;
export function createWings() {
  if (!wingTexture) {
    wingTexture = canvasTexture(128, (g, s) => {
      // 깃털 여러 장이 부채꼴로 겹친 날개 한 짝 (왼쪽 가장자리가 등 쪽)
      for (let i = 0; i < 7; i++) {
        const a = -0.95 + i * 0.26, len = s * (0.95 - i * 0.07);
        g.save();
        g.translate(4, s * 0.3);
        g.rotate(a + 0.75);
        const grad = g.createLinearGradient(0, 0, len, 0);
        grad.addColorStop(0, 'rgba(255,250,225,0.95)');
        grad.addColorStop(0.6, 'rgba(255,225,150,0.55)');
        grad.addColorStop(1, 'rgba(255,205,120,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.ellipse(len / 2, 0, len / 2, s * 0.075, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    });
    wingGeometry = new THREE.PlaneGeometry(1.05, 1.05).translate(0.525, -0.1, 0);
  }
  const material = new THREE.MeshBasicMaterial({ map: wingTexture, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const group = new THREE.Group();
  const right = new THREE.Mesh(wingGeometry, material);
  const left = new THREE.Mesh(wingGeometry, material);
  left.scale.x = -1;
  group.add(right, left);
  group.position.set(0, 1.0, -0.2); // 등 뒤 어깨 높이
  group.visible = false;
  return { group, right, left, material };
}
