// 공용 이펙트 풀: 입자(빛/먼지), 바닥 링, 이모지 스프라이트, 예비 조명
// 모든 재질·지오메트리·조명은 시작할 때 한 번만 만든다. 발동할 때는 빈 칸을 골라 값만 채우므로
// 재질 생성·폐기나 조명 추가(셰이더 재컴파일)로 화면이 끊기지 않는다. 입자 전체가 드로우콜 2번이다.
import * as THREE from 'three';

const GLOW_CAP = 1400;  // 가산 블렌딩 입자(빛)
const SOFT_CAP = 260;   // 일반 블렌딩 입자(흙먼지, 연기)
const RING_CAP = 12;    // 종류별 바닥 링
const GLYPH_CAP = 22;   // 이모지 스프라이트
const LIGHT_CAP = 3;    // 스킬용 예비 PointLight

const colorCache = new Map();
function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    colorCache.set(hex, c);
  }
  return c;
}

function makeParticleLayer(scene, cap, blending) {
  const pos = new Float32Array(cap * 3);
  const col = new Float32Array(cap * 4);
  const size = new Float32Array(cap);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = { uScale: { value: 600 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending,
    vertexShader: `
      attribute vec4 aColor; attribute float aSize;
      uniform float uScale;
      varying vec4 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(aSize * uScale / max(-mv.z, 0.05), 220.0);
        gl_Position = aSize > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying vec4 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(vColor.rgb, vColor.a * a * a);
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);

  // 입자별 상태 (구조체 배열 대신 평평한 배열: 매 프레임 훑기 좋다)
  const vel = new Float32Array(cap * 3);
  const life = new Float32Array(cap);     // 남은 수명
  const span = new Float32Array(cap);     // 전체 수명
  const s0 = new Float32Array(cap), s1 = new Float32Array(cap);
  const alpha = new Float32Array(cap);
  const grav = new Float32Array(cap), drag = new Float32Array(cap);
  const fadeIn = new Float32Array(cap);
  let cursor = 0, lastCursor = 0, alive = 0;

  return {
    uniforms,
    emit(o) {
      const i = cursor;
      cursor = (cursor + 1) % cap; // 가득 차면 가장 오래된 것을 덮어쓴다
      pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
      vel[i * 3] = o.vx || 0; vel[i * 3 + 1] = o.vy || 0; vel[i * 3 + 2] = o.vz || 0;
      span[i] = life[i] = o.life || 1;
      s0[i] = o.size ?? 0.12;
      s1[i] = o.sizeEnd ?? s0[i] * 0.4;
      alpha[i] = o.alpha ?? 1;
      grav[i] = o.gravity || 0;
      drag[i] = o.drag || 0;
      fadeIn[i] = o.fadeIn || 0;
      const c = rgb(o.color || '#ffffff');
      col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 0;
    },
    update(dt) {
      if (!alive && cursor === lastCursor) return; // 살아 있는 입자가 없으면 훑지도, GPU로 다시 올리지도 않는다
      lastCursor = cursor;
      let count = 0;
      for (let i = 0; i < cap; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) { size[i] = 0; col[i * 4 + 3] = 0; continue; }
        count++;
        const k = Math.max(0, 1 - drag[i] * dt);
        const j = i * 3;
        vel[j] *= k; vel[j + 1] = vel[j + 1] * k - grav[i] * dt; vel[j + 2] *= k;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const t = 1 - life[i] / span[i]; // 0 → 1
        size[i] = s0[i] + (s1[i] - s0[i]) * t;
        const fin = fadeIn[i] > 0 ? Math.min(1, t / fadeIn[i]) : 1;
        col[i * 4 + 3] = alpha[i] * fin * (1 - t) ;
      }
      if (count || alive) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
      }
      alive = count;
    },
    get alive() { return alive; },
  };
}

function makeRingLayer(scene, geometry, blending) {
  const rings = [];
  for (let i = 0; i < RING_CAP; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending, depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.visible = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    rings.push({ mesh, mat, age: 0, life: 0, r0: 0, r1: 1, alpha: 1, ease: 3 });
  }
  let cursor = 0;
  return {
    spawn(o) {
      const r = rings[cursor];
      cursor = (cursor + 1) % RING_CAP;
      r.age = 0; r.life = o.life || 0.6;
      r.r0 = o.r0 ?? 0.3; r.r1 = o.r1 ?? 1.2;
      r.alpha = o.alpha ?? 0.9; r.ease = o.ease ?? 3;
      r.mat.color.set(o.color || '#ffffff');
      r.mat.opacity = r.alpha;
      r.mesh.position.set(o.x, o.y, o.z);
      r.mesh.scale.setScalar(r.r0);
      r.mesh.visible = true;
    },
    update(dt) {
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.age += dt;
        if (r.age >= r.life) { r.mesh.visible = false; continue; }
        const t = r.age / r.life;
        const e = 1 - Math.pow(1 - t, r.ease);
        r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
        r.mat.opacity = r.alpha * (1 - t);
      }
    },
  };
}

export function createFx(scene) {
  const glow = makeParticleLayer(scene, GLOW_CAP, THREE.AdditiveBlending);
  const soft = makeParticleLayer(scene, SOFT_CAP, THREE.NormalBlending);

  // 바닥 링: 반지름 1짜리를 scale 로 키운다 (안쪽 반지름은 바깥의 60%)
  const ringGeo = new THREE.RingGeometry(0.6, 1, 40).rotateX(-Math.PI / 2);
  const glowRings = makeRingLayer(scene, ringGeo, THREE.AdditiveBlending);
  const softRings = makeRingLayer(scene, ringGeo, THREE.NormalBlending);

  // 이모지 스프라이트 (감정표현 머리 위 입자). 글자별 텍스처는 처음 쓸 때 한 번만 그린다.
  const glyphTextures = new Map();
  function glyphTexture(char) {
    let tex = glyphTextures.get(char);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d');
      g.font = '72px "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(char, 48, 54);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      glyphTextures.set(char, tex);
    }
    return tex;
  }
  const blank = glyphTexture(' ');
  const glyphs = [];
  for (let i = 0; i < GLYPH_CAP; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: blank, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sprite.visible = false;
    sprite.renderOrder = 6;
    scene.add(sprite);
    glyphs.push({ sprite, age: 0, life: 0, vx: 0, vy: 0, vz: 0, size: 0.3, sway: 0, phase: 0, delay: 0 });
  }
  let glyphCursor = 0;

  // 예비 조명: 세기 0으로 미리 장면에 넣어 두고 빌려 쓴다 (조명 수가 바뀌면 셰이더가 다시 컴파일된다)
  const lights = [];
  for (let i = 0; i < LIGHT_CAP; i++) {
    const light = new THREE.PointLight('#ffffff', 0, 14, 2);
    light.position.set(0, -50, 0);
    scene.add(light);
    lights.push({ light, held: false, flashAge: 0, flashLife: 0, flashPeak: 0 });
  }

  return {
    // 빛 입자 하나. { x, y, z, vx, vy, vz, life, size, sizeEnd, color, alpha, gravity, drag, fadeIn }
    emit(o) { glow.emit(o); },
    // 흙먼지·연기처럼 빛나지 않는 입자
    emitSoft(o) { soft.emit(o); },
    // 바닥에서 퍼지는 링. { x, y, z, color, r0, r1, life, alpha, ease, soft }
    ring(o) { (o.soft ? softRings : glowRings).spawn(o); },
    // 떠오르는 이모지. { x, y, z, vx, vy, vz, life, size, sway, delay }
    glyph(char, o) {
      const g = glyphs[glyphCursor];
      glyphCursor = (glyphCursor + 1) % GLYPH_CAP;
      g.sprite.material.map = glyphTexture(char);
      g.sprite.position.set(o.x, o.y, o.z);
      g.sprite.scale.setScalar(0.001);
      g.sprite.material.opacity = 0;
      g.sprite.visible = true;
      g.age = 0; g.life = o.life || 1.6; g.delay = o.delay || 0;
      g.vx = o.vx || 0; g.vy = o.vy ?? 0.6; g.vz = o.vz || 0;
      g.size = o.size || 0.32; g.sway = o.sway ?? 0.25; g.phase = Math.random() * 6.28;
    },
    // 잠깐 번쩍이는 빛. 남는 조명이 없으면 조용히 건너뛴다.
    flash({ x, y, z, color = '#ffffff', intensity = 20, distance = 14, life = 0.6 }) {
      const slot = lights.find((l) => !l.held && l.flashLife <= 0);
      if (!slot) return;
      slot.light.position.set(x, y, z);
      slot.light.color.set(color);
      slot.light.distance = distance;
      slot.flashAge = 0; slot.flashLife = life; slot.flashPeak = intensity;
    },
    // 오래 켜 둘 조명(모닥불 등)을 빌린다. 없으면 null. 다 쓰면 releaseLight 로 돌려준다.
    takeLight() {
      const slot = lights.find((l) => !l.held && l.flashLife <= 0) || lights.find((l) => !l.held);
      if (!slot) return null;
      slot.held = true;
      slot.flashLife = 0;
      slot.light.intensity = 0;
      return slot.light;
    },
    releaseLight(light) {
      const slot = lights.find((l) => l.light === light);
      if (!slot) return;
      slot.held = false;
      light.intensity = 0;
      light.position.set(0, -50, 0);
    },
    // 원근에 맞는 입자 크기를 위해 화면 높이(px)와 시야각을 알려 준다
    setViewport(heightPx, fovDeg) {
      const scale = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
      glow.uniforms.uScale.value = scale;
      soft.uniforms.uScale.value = scale;
    },
    update(dt) {
      glow.update(dt);
      soft.update(dt);
      glowRings.update(dt);
      softRings.update(dt);
      for (const g of glyphs) {
        if (!g.sprite.visible) continue;
        if (g.delay > 0) { g.delay -= dt; continue; }
        g.age += dt;
        if (g.age >= g.life) { g.sprite.visible = false; continue; }
        const t = g.age / g.life;
        const p = g.sprite.position;
        p.x += (g.vx + Math.sin(g.age * 3 + g.phase) * g.sway) * dt;
        p.y += g.vy * dt;
        p.z += (g.vz + Math.cos(g.age * 2.6 + g.phase) * g.sway) * dt;
        const pop = Math.min(1, t / 0.15);
        g.sprite.scale.setScalar(g.size * (0.4 + 0.6 * pop));
        g.sprite.material.opacity = Math.min(1, pop * 1.2) * Math.min(1, (1 - t) / 0.35);
      }
      for (const l of lights) {
        if (l.held || l.flashLife <= 0) continue;
        l.flashAge += dt;
        if (l.flashAge >= l.flashLife) { l.flashLife = 0; l.light.intensity = 0; l.light.position.set(0, -50, 0); continue; }
        const t = l.flashAge / l.flashLife;
        l.light.intensity = l.flashPeak * Math.min(1, t / 0.12) * (1 - t);
      }
    },
    get particleCount() { return glow.alive + soft.alive; },
  };
}
