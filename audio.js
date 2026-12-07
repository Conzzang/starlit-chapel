// 효과음: 오디오 파일 없이 Web Audio 로 전부 합성한다. 작고 따뜻하게.
// AudioContext 는 로비의 입장 버튼을 누르는 순간(unlockAudio) 만든다. iOS 는 사용자의 터치 안에서
// 만들어야 소리가 난다. 음소거 여부는 localStorage 에 기억한다.

const MUTE_KEY = 'conzzum-muted';
const MASTER = 0.55;
const HEAR_RANGE = 46; // 이보다 멀면 재생하지 않는다

let ctx = null;
let master = null;
let limiter = null;
let dryBus = null;
let chapelSend = null;
let houseSend = null;
let chapelConv = null;
let houseConv = null;
let outdoorFilter = null; // 실내에 들어가면 바깥 강물·모닥불 소리가 벽 너머로 먹먹해지는 로우패스 필터
let noiseBuffer = null;
let currentSpace = 'outdoor'; // 'outdoor' | 'chapel' | 'house'
let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* 저장이 막혀 있으면 기본값 */ }

const listener = { x: 0, y: 0, z: 0, yaw: 0 };
const loops = new Map(); // key → { gain, pan, nodes, timer, x, y, z, volume, indoor }
const muteListeners = new Set();

// 외부 음원 파일 없이 따뜻한 공간 잔향(Early Reflections + 지수 감쇠 스테레오 테일) 임펄스 응답을 합성한다
function buildImpulseResponse(context, seconds, decay, lpStartHz, lpEndHz, earlyMs = []) {
  const rate = context.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = context.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lp = 0;
    for (const [ms, amp] of earlyMs) {
      const idx = Math.min(len - 1, Math.floor(((ms + ch * 3.7) / 1000) * rate));
      out[idx] += amp * (ch === 0 ? 1 : -0.92);
    }
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, decay);
      const cut = lpStartHz + (lpEndHz - lpStartHz) * t;
      const alpha = Math.min(0.95, (2 * Math.PI * cut) / rate);
      const white = (Math.random() * 2 - 1) * env;
      lp += alpha * (white - lp);
      out[i] += lp * 0.48;
    }
  }
  return buf;
}

export function unlockAudio() {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER;

      // 화음·효과음·주크박스가 동시에 울려도 피크가 찢어지지 않도록 마스터 리미터를 건다
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 8;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.16;
      limiter.connect(master);
      master.connect(ctx.destination);

      dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;
      dryBus.connect(limiter);

      // 예배당 우드 홀 리버브 (잔향 1.95초, 따뜻한 목재 초기 반사음)
      chapelConv = ctx.createConvolver();
      chapelConv.buffer = buildImpulseResponse(ctx, 1.95, 2.5, 3200, 850, [[17, 0.34], [31, 0.25], [49, 0.19], [73, 0.13]]);
      chapelSend = ctx.createGain();
      chapelSend.gain.value = 0.05;
      chapelSend.connect(chapelConv).connect(limiter);

      // 가정집 코지 룸 리버브 (잔향 0.68초, 포근한 거실 앰비언스)
      houseConv = ctx.createConvolver();
      houseConv.buffer = buildImpulseResponse(ctx, 0.68, 3.1, 4200, 1400, [[9, 0.28], [19, 0.18]]);
      houseSend = ctx.createGain();
      houseSend.gain.value = 0.0;
      houseSend.connect(houseConv).connect(limiter);

      // 야외 환경음 오클루전 필터 (실내 진입 시 벽 너머 소리로 자연스럽게 감쇠)
      outdoorFilter = ctx.createBiquadFilter();
      outdoorFilter.type = 'lowpass';
      outdoorFilter.frequency.value = 18000;
      outdoorFilter.connect(dryBus);

      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* 소리가 없어도 나머지는 동작한다 */ }
}
// 탭을 다녀오면 브라우저가 소리를 멈춰 두기도 한다: 다음 조작 때 다시 깨운다
for (const type of ['pointerdown', 'keydown']) {
  window.addEventListener(type, () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }, { passive: true });
}

function distanceGain(pos) {
  if (!pos) return 1;
  const d = Math.hypot(pos.x - listener.x, (pos.y ?? listener.y) - listener.y, pos.z - listener.z);
  if (d > HEAR_RANGE) return 0;
  return 1 / (1 + (d / 7) * (d / 7));
}

// 부드럽게 올라갔다 사라지는 음 하나
function tone(out, { freq, to, type = 'sine', at = 0, attack = 0.01, decay = 0.3, gain = 0.1, detune = 0 }) {
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + attack + decay);
  osc.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  osc.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + attack + decay + 0.05);
}

// 필터를 거친 잡음 한 덩이
function noise(out, { at = 0, attack = 0.005, decay = 0.2, gain = 0.1, filter = 'bandpass', freq = 1200, to, q = 1 }) {
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + attack + decay);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + attack + decay + 0.05);
}

const C4 = 261.63, E4 = 329.63, G4 = 392.0, A4 = 440.0, C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880.0, C6 = 1046.5;

// 이름 → 소리 만드는 법. out 은 거리 감쇠가 이미 걸린 출력이다.
const RECIPES = {
  // ----- 감정표현 -----
  bow(out) { tone(out, { freq: G4, to: E4, decay: 0.45, gain: 0.09 }); },
  laugh(out) { [E5, D5, C5, D5].forEach((f, i) => tone(out, { freq: f, type: 'triangle', at: i * 0.11, decay: 0.12, gain: 0.07 })); },
  clap(out) { for (let i = 0; i < 4; i++) noise(out, { at: i * 0.17, decay: 0.07, gain: 0.11, freq: 1700 + Math.random() * 500, q: 1.4 }); },
  cheer(out) { [C5, E5, G5, C6].forEach((f, i) => tone(out, { freq: f, type: 'triangle', at: i * 0.08, decay: 0.3, gain: 0.07 })); },
  pray(out) { [C4, G4, E5].forEach((f, i) => tone(out, { freq: f, at: i * 0.05, attack: 0.5, decay: 2.2, gain: 0.05 })); },
  dance(out) { [C5, E5, G5, E5, A5, G5].forEach((f, i) => tone(out, { freq: f, type: 'triangle', at: i * 0.2, decay: 0.16, gain: 0.055 })); },
  heart(out) { tone(out, { freq: E5, decay: 0.3, gain: 0.07 }); tone(out, { freq: A5, at: 0.14, decay: 0.5, gain: 0.07 }); },
  // ----- 펫 -----
  petBark(out) { // 멍! 멍!
    for (const at of [0, 0.17]) {
      tone(out, { freq: 620, to: 360, type: 'triangle', at, attack: 0.008, decay: 0.09, gain: 0.07 });
      noise(out, { at, decay: 0.05, gain: 0.03, freq: 900, q: 1.2 });
    }
  },
  petQuack(out) { // 꽥 꽥
    for (const at of [0, 0.2]) {
      tone(out, { freq: 520, to: 330, type: 'sawtooth', at, attack: 0.01, decay: 0.12, gain: 0.03 });
      tone(out, { freq: 1040, to: 700, type: 'triangle', at, attack: 0.01, decay: 0.1, gain: 0.02 });
    }
  },
  petChime(out) { [1568, 2093, 2637, 3136].forEach((f, i) => tone(out, { freq: f, at: i * 0.07, decay: 0.7, gain: 0.03 })); },
  petBye(out) { [1318, 1046, 784].forEach((f, i) => tone(out, { freq: f, at: i * 0.08, decay: 0.4, gain: 0.03 })); },
  // ----- 움직임 -----
  doubleJump(out) { tone(out, { freq: 880, to: 1320, decay: 0.22, gain: 0.035 }); },
  wings(out) { noise(out, { attack: 0.25, decay: 0.7, gain: 0.035, filter: 'lowpass', freq: 500, to: 1400 }); },
  // ----- 스킬 -----
  holy(out) {
    [C4, E4, G4, C5].forEach((f, i) => tone(out, { freq: f, at: i * 0.06, attack: 0.6, decay: 2.6, gain: 0.05 }));
    tone(out, { freq: G5 * 2, at: 0.5, attack: 0.02, decay: 1.8, gain: 0.025 });
    noise(out, { attack: 0.8, decay: 1.6, gain: 0.02, filter: 'highpass', freq: 5000 });
  },
  blink(out) {
    noise(out, { attack: 0.02, decay: 0.28, gain: 0.07, freq: 700, to: 4200, q: 2 });
    tone(out, { freq: 1200, to: 2300, decay: 0.2, gain: 0.03 });
    tone(out, { freq: 2637, at: 0.16, decay: 0.5, gain: 0.02 });
  },
  fireworkLaunch(out) {
    tone(out, { freq: 320, to: 980, attack: 0.05, decay: 1.0, gain: 0.03 });
    noise(out, { attack: 0.1, decay: 0.9, gain: 0.025, filter: 'bandpass', freq: 900, to: 2600, q: 3 });
  },
  fireworkBurst(out) {
    noise(out, { decay: 0.7, gain: 0.3, filter: 'lowpass', freq: 240, to: 60 });
    tone(out, { freq: 90, to: 40, decay: 0.5, gain: 0.2 });
    for (let i = 0; i < 14; i++) noise(out, { at: 0.12 + Math.random() * 0.9, decay: 0.03 + Math.random() * 0.04, gain: 0.035, filter: 'highpass', freq: 3200 + Math.random() * 2500 });
  },
  sanctuary(out) {
    tone(out, { freq: 110, attack: 1.0, decay: 3.2, gain: 0.07 });
    tone(out, { freq: 165, attack: 1.2, decay: 3.0, gain: 0.04 });
    [C5, G5, E5].forEach((f, i) => tone(out, { freq: f, at: 0.5 + i * 0.7, attack: 0.01, decay: 1.6, gain: 0.03 }));
  },
  campfireLight(out) {
    noise(out, { attack: 0.15, decay: 0.8, gain: 0.09, filter: 'lowpass', freq: 300, to: 1500 });
    for (let i = 0; i < 5; i++) noise(out, { at: 0.2 + Math.random() * 0.6, decay: 0.03, gain: 0.05, filter: 'highpass', freq: 2500 });
  },
  meteor(out) {
    [0, 0.5, 0.95, 1.5].forEach((at, i) => tone(out, { freq: 2100 - i * 160, to: 900 - i * 60, at, attack: 0.02, decay: 0.9, gain: 0.028 }));
    tone(out, { freq: C6, at: 1.9, decay: 1.6, gain: 0.03 });
  },
};

// 계속 이어지는 소리 (장작불). 잡음 바탕 + 불규칙한 '탁' 소리.
function startFireLoop(entry) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  const bed = ctx.createGain();
  bed.gain.value = 0.05;
  src.connect(low).connect(bed).connect(entry.gain);
  src.start();
  entry.nodes.push(src);
  entry.timer = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || entry.gain.gain.value < 0.004) return;
    if (Math.random() < 0.5) noise(entry.gain, { decay: 0.02 + Math.random() * 0.05, gain: 0.05 + Math.random() * 0.09, filter: 'bandpass', freq: 1400 + Math.random() * 3000, q: 0.8 });
  }, 130);
}

// 강물 소리: 낮게 깔리는 물소리 + 느리게 일렁이는 높은 물결 소리
function startRiverLoop(entry) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 520;
  const bed = ctx.createGain();
  bed.gain.value = 0.085;
  src.connect(low).connect(bed).connect(entry.gain);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1500;
  band.Q.value = 0.6;
  const ripple = ctx.createGain();
  ripple.gain.value = 0.02;
  const lfo = ctx.createOscillator(); // 물결 소리가 천천히 커졌다 작아진다
  lfo.frequency.value = 0.23;
  const depth = ctx.createGain();
  depth.gain.value = 0.012;
  lfo.connect(depth).connect(ripple.gain);
  src.connect(band).connect(ripple).connect(entry.gain);
  src.start(0, 0.7);
  lfo.start();
  entry.nodes.push(src, lfo);
}

function applyMute() {
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.05);
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* 무시 */ }
  for (const fn of muteListeners) fn(muted);
}

// 듣는 사람의 시선 방향(yaw)을 기준으로 소리 위치의 좌·우 스테레오 패닝(-0.85 ~ +0.85)을 계산한다
function stereoPanFor(pos) {
  if (!pos) return 0;
  const dx = pos.x - listener.x, dz = pos.z - listener.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return 0;
  const rightX = Math.cos(listener.yaw), rightZ = -Math.sin(listener.yaw);
  const dot = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-0.85, Math.min(0.85, dot * 0.85));
}

function connectSpatial(sourceNode, pos, reverbBoost = 1) {
  let tail = sourceNode;
  let panNode = null;
  if (pos && typeof ctx.createStereoPanner === 'function') {
    panNode = ctx.createStereoPanner();
    panNode.pan.value = stereoPanFor(pos);
    tail.connect(panNode);
    tail = panNode;
  }
  tail.connect(dryBus);
  if (chapelSend && reverbBoost > 0) tail.connect(chapelSend);
  if (houseSend && reverbBoost > 0) tail.connect(houseSend);
  return { tail, panNode };
}

export const audio = {
  get context() { return ctx; },
  get dryBus() { return dryBus; },
  get chapelConvolver() { return chapelConv; },
  get houseConvolver() { return houseConv; },
  get limiter() { return limiter; },
  get space() { return currentSpace; },
  distanceGain,
  stereoPanFor,

  // 현재 캐릭터가 서 있는 공간('outdoor' | 'chapel' | 'house')에 맞춰 홀/룸 리버브와 야외음 먹먹함을 부드럽게 전환한다
  setSpace(space) {
    if (!ctx || space === currentSpace) return;
    currentSpace = space;
    const now = ctx.currentTime;
    const chapelWet = space === 'chapel' ? 0.46 : space === 'outdoor' ? 0.05 : 0.0;
    const houseWet = space === 'house' ? 0.26 : 0.0;
    const outdoorCut = space === 'chapel' ? 620 : space === 'house' ? 920 : 18000;
    if (chapelSend) chapelSend.gain.setTargetAtTime(chapelWet, now, 0.32);
    if (houseSend) houseSend.gain.setTargetAtTime(houseWet, now, 0.28);
    if (outdoorFilter) outdoorFilter.frequency.setTargetAtTime(outdoorCut, now, 0.35);
  },

  // name: RECIPES 의 이름, pos: { x, y, z } 를 주면 거리 감쇠 + 좌우 패닝 + 공간 리버브가 함께 걸린다
  play(name, pos, volume = 1) {
    if (!ctx || muted || ctx.state !== 'running' || !RECIPES[name]) return;
    const gain = distanceGain(pos) * volume;
    if (gain < 0.01) return;
    const out = ctx.createGain();
    out.gain.value = gain;
    const { tail } = connectSpatial(out, pos, 1);
    try { RECIPES[name](out); } catch { /* 소리 하나가 실패해도 게임은 계속된다 */ }
    setTimeout(() => { try { out.disconnect(); tail.disconnect(); } catch { /* 무시 */ } }, 5500);
  },
  // kind: 'fire'(장작불) | 'river'(강물). indoor: 실내 벽난로 여부(야외 오클루전 필터 제외)
  startLoop(key, pos, volume = 1, kind = 'fire', range = null, indoor = false) {
    if (!ctx || loops.has(key)) { const old = loops.get(key); if (old) Object.assign(old, pos); return; }
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    const entry = { gain: ctx.createGain(), pan, nodes: [], timer: 0, x: pos.x, y: pos.y, z: pos.z, volume, range, indoor: indoor || key === 'hearth' };
    entry.gain.gain.value = 0;
    const dest = entry.indoor ? dryBus : (outdoorFilter || dryBus);
    if (pan) entry.gain.connect(pan).connect(dest);
    else entry.gain.connect(dest);
    loops.set(key, entry);
    if (kind === 'river') startRiverLoop(entry);
    else startFireLoop(entry);
  },
  moveLoop(key, x, y, z) {
    const entry = loops.get(key);
    if (entry) { entry.x = x; entry.y = y; entry.z = z; }
  },
  stopLoop(key) {
    const entry = loops.get(key);
    if (!entry) return;
    loops.delete(key);
    clearInterval(entry.timer);
    entry.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    setTimeout(() => {
      for (const n of entry.nodes) { try { n.stop(); } catch { /* 이미 멈춤 */ } }
      try { entry.gain.disconnect(); entry.pan?.disconnect(); } catch { /* 무시 */ }
    }, 900);
  },
  // 매 프레임: 듣는 위치와 카메라 시선 방향(yaw)을 반영해 거리 감쇠와 좌·우 스테레오 패닝을 갱신한다
  setListener(x, y, z, yaw = listener.yaw) {
    listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const entry of loops.values()) {
      let gain = distanceGain(entry);
      if (entry.range) {
        const d = Math.hypot(entry.x - x, entry.z - z);
        const k = Math.min(1, Math.max(0, (entry.range.far - d) / (entry.range.far - entry.range.near)));
        gain = k * k * (3 - 2 * k);
      }
      if (entry.indoor && currentSpace === 'outdoor') gain *= 0.35; // 밖에서는 실내 벽난로 소리가 작게 들린다
      entry.gain.gain.setTargetAtTime(gain * entry.volume, now, 0.22);
      if (entry.pan) entry.pan.pan.setTargetAtTime(stereoPanFor(entry), now, 0.15);
    }
  },
  get muted() { return muted; },
  setMuted(next) { muted = Boolean(next); applyMute(); },
  onMuteChange(fn) { muteListeners.add(fn); fn(muted); },
};

// 음소거 토글 버튼 연결
export function bindMuteButton(button) {
  if (!button) return;
  audio.onMuteChange((isMuted) => {
    button.textContent = isMuted ? '🔇' : '🔊';
    button.setAttribute('aria-pressed', String(isMuted));
    button.setAttribute('aria-label', isMuted ? '소리 켜기' : '소리 끄기');
  });
  button.addEventListener('click', () => { unlockAudio(); audio.setMuted(!audio.muted); button.blur(); });
}
