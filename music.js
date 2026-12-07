// 프로듀서 사운드 스위트:
//   1) 모닥불 벤치 옆 공동 DJ LP 턴테이블 (폴더 수록곡 + 내장 시그니처 3곡 KST 동기화 + 드래그 앤 드롭 실시간 스트리밍)
//   2) 1층 거실 어쿠스틱 펠트 피아노 & 예배당 성당 파이프 오르간 실시간 합주 (터치·자판·Chrome USB MIDI 건반 지원)
import { audio, unlockAudio } from './audio.js';

const BUILTIN_TRACKS = [
  {
    id: 'builtin:nocturne',
    title: '별빛 예배당 로파이 녹턴',
    tag: '내장 LP · Lo-Fi Felt',
    bpm: 72,
    chords: [[60, 64, 67, 71], [57, 60, 64, 69], [53, 57, 60, 64], [55, 59, 62, 67]],
    melody: [72, 71, 67, 64, 69, 67, 64, 60, 65, 64, 60, 57, 67, 64, 62, 59],
    tone: 'piano',
  },
  {
    id: 'builtin:campfire',
    title: '모닥불 어쿠스틱 앰비언트',
    tag: '내장 LP · Warm Pad',
    bpm: 64,
    chords: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]],
    melody: [74, 69, 66, 62, 71, 66, 62, 59, 67, 62, 59, 55, 69, 64, 61, 57],
    tone: 'pad',
  },
  {
    id: 'builtin:sanctuary',
    title: '강가의 새벽 찬양 오르골',
    tag: '내장 LP · Celesta',
    bpm: 80,
    chords: [[53, 60, 65, 69], [55, 62, 67, 71], [57, 64, 69, 72], [48, 55, 60, 64]],
    melody: [77, 76, 72, 69, 79, 76, 74, 71, 81, 79, 76, 72, 76, 72, 67, 64],
    tone: 'celesta',
  },
  {
    id: 'carol:silent-night',
    title: 'Silent Night (고요한 밤 거룩한 밤)',
    tag: '고전 캐롤 · Felt Piano',
    bpm: 78,
    tone: 'piano',
    loopBeats: 72, // 3/4박 24마디 완곡
    harmony: [
      [0, 6, [48, 55, 60, 64]], [6, 6, [48, 55, 60, 64]], [12, 6, [43, 55, 59, 62]], [18, 6, [48, 55, 60, 64]],
      [24, 6, [41, 53, 57, 60]], [30, 6, [48, 55, 60, 64]], [36, 6, [41, 53, 57, 60]], [42, 6, [48, 55, 60, 64]],
      [48, 6, [43, 55, 59, 65]], [54, 6, [48, 57, 60, 64]], [60, 3, [48, 55, 60]], [63, 3, [43, 53, 59]], [66, 6, [48, 55, 60, 64]],
    ],
    notes: [
      [0, 1.5, 67], [1.5, 0.5, 69], [2, 1, 67], [3, 3, 64],
      [6, 1.5, 67], [7.5, 0.5, 69], [8, 1, 67], [9, 3, 64],
      [12, 2, 74], [14, 1, 74], [15, 3, 71],
      [18, 2, 72], [20, 1, 72], [21, 3, 67],
      [24, 2, 69], [26, 1, 69], [27, 1.5, 72], [28.5, 0.5, 71], [29, 1, 69],
      [30, 1.5, 67], [31.5, 0.5, 69], [32, 1, 67], [33, 3, 64],
      [36, 2, 69], [38, 1, 69], [39, 1.5, 72], [40.5, 0.5, 71], [41, 1, 69],
      [42, 1.5, 67], [43.5, 0.5, 69], [44, 1, 67], [45, 3, 64],
      [48, 2, 74], [50, 1, 74], [51, 1.5, 77], [52.5, 0.5, 74], [53, 1, 71],
      [54, 3, 72], [57, 3, 76],
      [60, 1, 72], [61, 1, 67], [62, 1, 64], [63, 1.5, 67], [64.5, 0.5, 65], [65, 1, 62],
      [66, 5.5, 60],
    ],
  },
  {
    id: 'carol:jingle-bells',
    title: 'Jingle Bells (징글벨)',
    tag: '고전 캐롤 · Bright Piano',
    bpm: 132,
    tone: 'piano',
    loopBeats: 64, // 4/4박 16마디 후렴 완곡
    harmony: [
      [0, 8, [48, 55, 60, 64]], [8, 8, [48, 55, 60, 64]], [16, 4, [53, 57, 60, 65]], [20, 4, [48, 55, 60, 64]],
      [24, 4, [50, 57, 62, 66]], [28, 4, [43, 55, 59, 65]], [32, 8, [48, 55, 60, 64]], [40, 8, [48, 55, 60, 64]],
      [48, 4, [53, 57, 60, 65]], [52, 4, [48, 55, 60, 64]], [56, 4, [43, 55, 59, 65]], [60, 4, [48, 55, 60, 64]],
    ],
    notes: [
      [0, 1, 76], [1, 1, 76], [2, 2, 76], [4, 1, 76], [5, 1, 76], [6, 2, 76],
      [8, 1, 76], [9, 1, 79], [10, 1.5, 72], [11.5, 0.5, 74], [12, 3.8, 76],
      [16, 1, 77], [17, 1, 77], [18, 1.5, 77], [19.5, 0.5, 77], [20, 1, 77], [21, 1, 76], [22, 1, 76], [23, 0.5, 76], [23.5, 0.5, 76],
      [24, 1, 76], [25, 1, 74], [26, 1, 74], [27, 1, 76], [28, 2, 74], [30, 2, 79],
      [32, 1, 76], [33, 1, 76], [34, 2, 76], [36, 1, 76], [37, 1, 76], [38, 2, 76],
      [40, 1, 76], [41, 1, 79], [42, 1.5, 72], [43.5, 0.5, 74], [44, 3.8, 76],
      [48, 1, 77], [49, 1, 77], [50, 1.5, 77], [51.5, 0.5, 77], [52, 1, 77], [53, 1, 76], [54, 1, 76], [55, 0.5, 76], [55.5, 0.5, 76],
      [56, 1, 79], [57, 1, 79], [58, 1, 77], [59, 1, 74], [60, 3.8, 72],
    ],
  },
  {
    id: 'carol:joy-to-the-world',
    title: 'Joy to the World (기쁘다 구주 오셨네)',
    tag: '고전 캐롤 · Sanctuary Organ',
    bpm: 102,
    tone: 'organ',
    loopBeats: 56,
    harmony: [
      [0, 4, [48, 55, 60, 64]], [4, 4, [43, 55, 59, 62]], [8, 4, [48, 55, 60, 64]], [12, 4, [48, 55, 60, 64]],
      [16, 4, [41, 53, 57, 60]], [20, 4, [43, 55, 59, 62]], [24, 4, [48, 55, 60, 64]], [28, 4, [48, 55, 60, 64]],
      [32, 4, [48, 55, 60, 64]], [36, 4, [48, 55, 60, 64]], [40, 4, [43, 55, 59, 62]], [44, 4, [48, 55, 60, 64]],
      [48, 4, [41, 53, 57, 60]], [50, 2, [43, 55, 59, 65]], [52, 4, [48, 55, 60, 64]],
    ],
    notes: [
      [0, 2, 72], [2, 1.5, 71], [3.5, 0.5, 69], [4, 3, 67], [7, 1, 65],
      [8, 2, 64], [10, 2, 62], [12, 3, 60], [15, 1, 67],
      [16, 3, 69], [19, 1, 69], [20, 3, 71], [23, 1, 71], [24, 3, 72], [27, 1, 72],
      [28, 1, 72], [29, 1, 71], [30, 1, 69], [31, 1, 67], [32, 1.5, 67], [33.5, 0.5, 65], [34, 1, 64], [35, 1, 72],
      [36, 1, 72], [37, 1, 71], [38, 1, 69], [39, 1, 67], [40, 1.5, 67], [41.5, 0.5, 65], [42, 2, 64],
      [44, 1, 64], [45, 1, 64], [46, 1, 64], [47, 0.5, 64], [47.5, 0.5, 65], [48, 2, 67],
      [50, 1, 65], [51, 1, 62], [52, 3.8, 60],
    ],
  },
  {
    id: 'carol:we-wish-you',
    title: 'We Wish You a Merry Christmas',
    tag: '고전 캐롤 · Acoustic Waltz',
    bpm: 132,
    tone: 'piano',
    loopBeats: 48, // 3/4박 16마디 (못갖춘마디 포함)
    harmony: [
      [1, 3, [53, 57, 60]], [4, 3, [46, 58, 62]], [7, 3, [43, 55, 59]], [10, 3, [48, 55, 60]],
      [13, 3, [45, 57, 61]], [16, 3, [50, 57, 62]], [19, 3, [48, 58, 64]], [22, 3, [53, 57, 60]],
      [25, 3, [53, 57, 60]], [28, 3, [48, 55, 60]], [31, 3, [48, 58, 64]], [34, 3, [53, 57, 60]],
      [37, 3, [53, 60, 65]], [40, 3, [48, 55, 60]], [43, 3, [48, 58, 64]], [46, 2, [53, 57, 60]],
    ],
    notes: [
      [0, 1, 60],
      [1, 1, 65], [2, 0.5, 65], [2.5, 0.5, 67], [3, 0.5, 65], [3.5, 0.5, 64], [4, 1, 62], [5, 1, 62], [6, 1, 62],
      [7, 1, 67], [8, 0.5, 67], [8.5, 0.5, 69], [9, 0.5, 67], [9.5, 0.5, 65], [10, 1, 64], [11, 1, 60], [12, 1, 60],
      [13, 1, 69], [14, 0.5, 69], [14.5, 0.5, 70], [15, 0.5, 69], [15.5, 0.5, 67], [16, 1, 65], [17, 1, 62], [18, 0.5, 60], [18.5, 0.5, 60],
      [19, 1, 62], [20, 1, 67], [21, 1, 64], [22, 2, 65], [24, 1, 60],
      [25, 1, 65], [26, 1, 65], [27, 1, 65], [28, 2, 64], [30, 1, 64],
      [31, 1, 65], [32, 1, 64], [33, 1, 62], [34, 2, 60], [36, 1, 67],
      [37, 1, 69], [38, 0.5, 67], [38.5, 0.5, 67], [39, 0.5, 65], [39.5, 0.5, 65], [40, 1, 72], [41, 1, 60], [42, 0.5, 60], [42.5, 0.5, 60],
      [43, 1, 62], [44, 1, 67], [45, 1, 64], [46, 2, 65],
    ],
  },
  {
    id: 'carol:angels-on-high',
    title: 'Angels We Have Heard on High',
    tag: '고전 캐롤 · Piano & Choir Organ',
    bpm: 112,
    tone: 'piano',
    padTone: 'organ',
    loopBeats: 64, // 4/4박 16마디 (절 + Gloria 후렴 완곡)
    harmony: [
      [0, 4, [53, 57, 60]], [4, 4, [48, 58, 64]], [8, 4, [53, 57, 60]], [12, 4, [48, 55, 60]],
      [16, 4, [53, 57, 60]], [20, 4, [48, 58, 64]], [24, 4, [53, 57, 60]], [28, 4, [53, 57, 60]],
      [32, 2, [53, 60, 65]], [34, 2, [50, 57, 62]], [36, 2, [43, 55, 58]], [38, 2, [48, 55, 60]],
      [40, 2, [41, 53, 57]], [42, 2, [46, 53, 58]], [44, 4, [48, 55, 60]],
      [48, 2, [53, 60, 65]], [50, 2, [50, 57, 62]], [52, 2, [43, 55, 58]], [54, 2, [48, 55, 60]],
      [56, 2, [41, 53, 57]], [58, 2, [46, 58, 62]], [60, 2, [48, 58, 64]], [62, 2, [53, 57, 60]],
    ],
    notes: [
      [0, 1, 69], [1, 1, 69], [2, 1, 69], [3, 1, 72], [4, 1.5, 72], [5.5, 0.5, 70], [6, 2, 69],
      [8, 1, 69], [9, 1, 67], [10, 1, 69], [11, 1, 72], [12, 1.5, 69], [13.5, 0.5, 67], [14, 2, 65],
      [16, 1, 69], [17, 1, 69], [18, 1, 69], [19, 1, 72], [20, 1.5, 72], [21.5, 0.5, 70], [22, 2, 69],
      [24, 1, 69], [25, 1, 67], [26, 1, 69], [27, 1, 72], [28, 1.5, 69], [29.5, 0.5, 67], [30, 2, 65],
      // Glo-o-o-ria in excelsis Deo
      [32, 2, 72], [34, 0.5, 74], [34.5, 0.5, 72], [35, 0.5, 70], [35.5, 0.5, 69],
      [36, 2, 70], [38, 0.5, 72], [38.5, 0.5, 70], [39, 0.5, 69], [39.5, 0.5, 67],
      [40, 2, 69], [42, 0.5, 70], [42.5, 0.5, 69], [43, 0.5, 67], [43.5, 0.5, 65],
      [44, 1.5, 67], [45.5, 0.5, 60], [46, 2, 60],
      [48, 2, 72], [50, 0.5, 74], [50.5, 0.5, 72], [51, 0.5, 70], [51.5, 0.5, 69],
      [52, 2, 70], [54, 0.5, 72], [54.5, 0.5, 70], [55, 0.5, 69], [55.5, 0.5, 67],
      [56, 2, 69], [58, 1, 70], [59, 1, 69], [60, 2, 67], [62, 2, 65],
    ],
  },
];

// 자판 → 반음 오프셋 (A ~ ; 흰건반, W E T Y U O P 검은건반)
const KEY_OFFSETS = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6,
  KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13,
  KeyL: 14, KeyP: 15, Semicolon: 16,
};

const midiToFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);

// 벨로시티 감응형 어쿠스틱 펠트 피아노 & 성당 파이프 오르간 보이스 합성기
function createVoiceSynth() {
  const active = new Map();     // key → { stop(immediate), sustained }
  const heldByPedal = new Set();

  function routeOut(ctx, node, pos, inst) {
    const g = ctx.createGain();
    const dist = pos ? audio.distanceGain(pos) : 1;
    g.gain.value = Math.max(0.02, dist);
    node.connect(g);
    let tail = g;
    if (pos && typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = audio.stereoPanFor(pos);
      tail.connect(pan);
      tail = pan;
    }
    if (audio.dryBus) tail.connect(audio.dryBus);
    // 오르간은 성당 우드 홀 리버브를 풍성하게 태우고, 피아노는 포근한 거실 룸 리버브를 태운다
    if (inst === 'organ' && audio.chapelConvolver) {
      const send = ctx.createGain();
      send.gain.value = 0.52;
      tail.connect(send).connect(audio.chapelConvolver);
    } else if (audio.houseConvolver) {
      const send = ctx.createGain();
      send.gain.value = 0.28;
      tail.connect(send).connect(audio.houseConvolver);
    }
    return g;
  }

  function noteOn(id, inst, midi, velocity = 0.8, pos = null) {
    unlockAudio();
    const ctx = audio.context;
    if (!ctx || audio.muted) return;
    if (active.has(id)) active.get(id).stop(true);

    const vel = Math.max(0.08, Math.min(1, velocity));
    const f = midiToFreq(midi);
    const t0 = ctx.currentTime;
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const oscs = [];

    if (inst === 'organ') {
      // 파이프 오르간: 16' Sub + 8' Principal + 4' Flute 배음 조합
      filter.frequency.setValueAtTime(1800 + vel * 2200, t0);
      for (const [mul, type, amp, det] of [[0.5, 'sine', 0.055, 0], [1, 'triangle', 0.085, 3], [2, 'sine', 0.04, -3], [3, 'sine', 0.016, 0]]) {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f * mul, t0);
        o.detune.value = det;
        og.gain.value = amp * (0.45 + vel * 0.55);
        o.connect(og).connect(filter);
        o.start(t0);
        oscs.push(o);
      }
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(1.0, t0 + 0.045);
    } else {
      // 어쿠스틱 펠트 피아노: 타건 강약에 따라 필터가 열리고 서서히 감쇠한다
      filter.frequency.setValueAtTime(620 + Math.pow(vel, 1.3) * 3800, t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(380, f * 1.6), t0 + 2.4);
      for (const [mul, type, amp, det] of [[1, 'triangle', 0.14, -2.5], [1, 'sine', 0.11, 2.5], [2, 'sine', 0.045, 0]]) {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f * mul, t0);
        o.detune.value = det;
        og.gain.value = amp * vel;
        o.connect(og).connect(filter);
        o.start(t0);
        oscs.push(o);
      }
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(1.0, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0008, t0 + 4.2);
    }

    filter.connect(env);
    const bus = routeOut(ctx, env, pos, inst);

    const voice = {
      sustained: false,
      stop(immediate = false) {
        active.delete(id);
        heldByPedal.delete(voice);
        const now = ctx.currentTime;
        const rel = immediate ? 0.04 : inst === 'organ' ? 0.16 : 0.28;
        try {
          env.gain.cancelScheduledValues(now);
          env.gain.setValueAtTime(Math.max(0.0002, env.gain.value), now);
          env.gain.exponentialRampToValueAtTime(0.0001, now + rel);
        } catch { /* 무시 */ }
        setTimeout(() => {
          for (const o of oscs) { try { o.stop(); } catch { /* 무시 */ } }
          try { env.disconnect(); bus.disconnect(); } catch { /* 무시 */ }
        }, rel * 1000 + 80);
      },
    };
    active.set(id, voice);
  }

  function noteOff(id, pedalDown = false) {
    const v = active.get(id);
    if (!v) return;
    if (pedalDown) {
      v.sustained = true;
      heldByPedal.add(v);
      return;
    }
    v.stop(false);
  }

  function releasePedal() {
    for (const v of Array.from(heldByPedal)) v.stop(false);
    heldByPedal.clear();
  }

  function stopAll() {
    for (const v of Array.from(active.values())) v.stop(true);
    active.clear();
    heldByPedal.clear();
  }

  return { noteOn, noteOff, releasePedal, stopAll };
}

// deps: { net, fx, notify, getNick, positions: { turntable, piano, organ }, vinylDiscMesh, onStandUp? }
export function createMusicSuite(deps) {
  const { net, fx, notify, getNick, positions, vinylDiscMesh } = deps;
  const synth = createVoiceSynth();

  // ---------- 1) 공동 DJ LP 턴테이블 ----------
  const jbModal = document.getElementById('jukebox-modal');
  const jbClose = document.getElementById('jb-close');
  const jbStop = document.getElementById('jb-stop');
  const jbList = document.getElementById('jb-list');
  const jbDrop = document.getElementById('jb-dropzone');
  const jbFile = document.getElementById('jb-file');
  const jbVol = document.getElementById('jb-vol');
  const jbNowTitle = document.getElementById('jb-now-title');
  const jbNowMeta = document.getElementById('jb-now-meta');
  const nowPlayingBtn = document.getElementById('now-playing');
  const npText = document.getElementById('np-text');
  const lpQuickBtn = document.getElementById('lp-quick-btn');

  let tracks = [...BUILTIN_TRACKS];
  let lpState = { playing: false, trackId: '', title: '', dj: '', startedAt: 0, liveStream: false };
  let musicVolume = 0.75;
  let fileAudioEl = null;
  let fileMediaSource = null;
  let fileGainNode = null;
  let streamDest = null;
  let remoteAudioEl = null;
  let remoteMediaSource = null;
  let remoteGainNode = null;
  let remotePanNode = null;
  let builtinStepTimer = 0;
  let playGen = 0;
  let lastBeatIdx = -1;
  let noteParticleAcc = 0;

  // audio/tracks/index.json 에 음원 파일 목록이 있으면 자동으로 플레이리스트 맨 앞에 합친다
  fetch('./audio/tracks/index.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      if (Array.isArray(list) && list.length) {
        const fileTracks = list.map((item) => ({
          id: `file:${item.file}`,
          title: item.title || item.file.replace(/\.[^.]+$/, ''),
          url: `./audio/tracks/${encodeURIComponent(item.file)}`,
          tag: '수록 음원',
        }));
        tracks = [...fileTracks, ...BUILTIN_TRACKS];
        renderTrackList();
        if (lpState.playing && lpState.trackId.startsWith('file:')) applyLpState(lpState, false);
      }
    })
    .catch(() => {});

  function ensureFileAudio() {
    unlockAudio();
    const ctx = audio.context;
    if (!fileAudioEl) {
      fileAudioEl = new Audio();
      fileAudioEl.crossOrigin = 'anonymous';
      fileAudioEl.loop = true;
      fileAudioEl.playsInline = true;
    }
    if (ctx && !fileMediaSource) {
      try {
        fileMediaSource = ctx.createMediaElementSource(fileAudioEl);
        fileGainNode = ctx.createGain();
        fileGainNode.gain.value = musicVolume * 0.65;
        fileMediaSource.connect(fileGainNode);
        if (audio.dryBus) fileGainNode.connect(audio.dryBus);
      } catch { /* iOS 구형 폴백 */ }
    }
    return fileAudioEl;
  }

  function stopLocalPlayback() {
    playGen += 1;
    clearInterval(builtinStepTimer);
    builtinStepTimer = 0;
    lastBeatIdx = -1;
    synth.stopAll();
    if (fileAudioEl) {
      fileAudioEl.pause();
      if (fileAudioEl.src.startsWith('blob:')) URL.revokeObjectURL(fileAudioEl.src);
    }
    if (remoteAudioEl) remoteAudioEl.pause();
  }

  function startBuiltinEngine(track) {
    clearInterval(builtinStepTimer);
    lastBeatIdx = -1;
    const gen = playGen;
    // 16분음표(0.25박) 정밀 그리드로 고전 캐롤의 부점·3/4박·멜리스마까지 정확히 발음한다
    const subSec = 60 / track.bpm / 4;
    const tick = () => {
      if (gen !== playGen || !lpState.playing || audio.muted) return;
      const elapsed = Math.max(0, (Date.now() - lpState.startedAt) / 1000);
      const subIdx = Math.floor(elapsed / subSec);
      if (subIdx === lastBeatIdx) return;
      lastBeatIdx = subIdx;
      const pos = positions.turntable;
      const dist = pos ? audio.distanceGain(pos) : 1;
      if (dist < 0.015) return;
      const vol = musicVolume * Math.min(1, dist * 1.35);

      if (track.notes) {
        const loopSubs = Math.round(track.loopBeats * 4);
        const curSub = ((subIdx % loopSubs) + loopSubs) % loopSubs;
        const beat = curSub / 4;
        const beatSec = 60 / track.bpm;
        const chordTone = track.padTone || (track.tone === 'organ' ? 'organ' : 'piano');
        const melTone = track.tone === 'organ' ? 'organ' : 'piano';
        for (const [hb, hd, chord] of track.harmony) {
          if (Math.abs(hb - beat) < 0.01) {
            chord.forEach((n, i) => {
              setTimeout(() => { if (gen === playGen) synth.noteOn(`lp-h-${i}`, chordTone, n, (chordTone === 'organ' ? 0.24 : 0.31) * vol, pos); }, i * 18);
              setTimeout(() => { if (gen === playGen) synth.noteOff(`lp-h-${i}`, false); }, Math.max(120, hd * beatSec * 920));
            });
          }
        }
        for (const [nb, nd, midi] of track.notes) {
          if (Math.abs(nb - beat) < 0.01) {
            synth.noteOn('lp-mel', melTone, midi, 0.56 * vol, pos);
            setTimeout(() => { if (gen === playGen) synth.noteOff('lp-mel', false); }, Math.max(90, nd * beatSec * 900));
          }
        }
        return;
      }

      // 기본 내장 3곡(8분음표 그리드)
      if (subIdx % 2 !== 0) return;
      const stepIdx = Math.floor(subIdx / 2);
      const stepSec = subSec * 2;
      const stepInBar = stepIdx % 8;
      const barIdx = Math.floor(stepIdx / 8) % track.chords.length;
      if (stepInBar === 0) {
        track.chords[barIdx].forEach((n, i) => {
          setTimeout(() => { if (gen === playGen) synth.noteOn(`lp-c-${i}`, track.tone === 'pad' ? 'organ' : 'piano', n, 0.34 * vol, pos); }, i * 28);
          setTimeout(() => { if (gen === playGen) synth.noteOff(`lp-c-${i}`, false); }, stepSec * 7200);
        });
      }
      if (stepInBar % 2 === 0) {
        const mel = track.melody[(barIdx * 4 + Math.floor(stepInBar / 2)) % track.melody.length];
        synth.noteOn('lp-m', 'piano', mel, 0.48 * vol, pos);
        setTimeout(() => { if (gen === playGen) synth.noteOff('lp-m', false); }, stepSec * 1500);
      }
    };
    tick();
    builtinStepTimer = setInterval(tick, 35);
  }

  function updateJukeboxUi() {
    const active = lpState.playing;
    if (nowPlayingBtn) nowPlayingBtn.classList.toggle('active', active);
    if (lpQuickBtn) lpQuickBtn.classList.toggle('spinning', active);
    if (npText) npText.textContent = active ? `${lpState.title} · DJ ${lpState.dj || '방문자'}` : '재생 중인 곡 없음';
    if (jbNowTitle) jbNowTitle.textContent = active ? `💿 ${lpState.title}` : '재생 중인 곡 없음';
    if (jbNowMeta) {
      jbNowMeta.textContent = active
        ? `선곡: ${lpState.dj || '방문자'} · ${lpState.liveStream ? '실시간 파일 스트리밍 중' : 'KST 동기화 재생 중'}`
        : '아래 목록에서 곡을 고르거나 오디오 파일을 올려 주세요';
    }
    renderTrackList();
  }

  function applyLpState(next, broadcast = false) {
    stopLocalPlayback();
    if (!broadcast && lpState.liveStream && !next.liveStream) net.setStream(null);
    lpState = { ...next };
    if (lpState.playing && !lpState.liveStream) {
      const found = tracks.find((t) => t.id === lpState.trackId);
      if (found) {
        if (found.id.startsWith('builtin:') || found.id.startsWith('carol:')) {
          startBuiltinEngine(found);
        } else if (found.url) {
          const el = ensureFileAudio();
          if (el.dataset.trackId !== found.id) {
            el.src = found.url;
            el.dataset.trackId = found.id;
          }
          const syncSeek = () => {
            if (Number.isFinite(el.duration) && el.duration > 0) {
              el.currentTime = Math.max(0, ((Date.now() - lpState.startedAt) / 1000) % el.duration);
            }
            el.play().catch(() => {});
          };
          if (el.readyState >= 1) syncSeek();
          else el.addEventListener('loadedmetadata', syncSeek, { once: true });
        }
      }
    }
    updateJukeboxUi();
    if (broadcast) net.broadcast({ t: 'lp', ...lpState });
  }

  function renderTrackList() {
    if (!jbList) return;
    jbList.replaceChildren();
    for (const tr of tracks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jb-track' + (lpState.playing && lpState.trackId === tr.id ? ' active' : '');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = `🎵 ${tr.title}`;
      const tagSpan = document.createElement('span');
      tagSpan.className = 'jb-track-tag';
      tagSpan.textContent = tr.tag || '';
      btn.append(nameSpan, tagSpan);
      btn.addEventListener('click', () => {
        unlockAudio();
        net.setStream(null);
        applyLpState({
          playing: true, trackId: tr.id, title: tr.title,
          dj: getNick(), startedAt: Date.now(), liveStream: false,
        }, true);
      });
      jbList.append(btn);
    }
  }

  function handleLocalAudioFile(file) {
    if (!file) return;
    unlockAudio();
    stopLocalPlayback();
    const el = ensureFileAudio();
    el.dataset.trackId = '';
    el.src = URL.createObjectURL(file);
    const ctx = audio.context;
    if (ctx && fileMediaSource && typeof ctx.createMediaStreamDestination === 'function') {
      if (!streamDest) {
        streamDest = ctx.createMediaStreamDestination();
        fileMediaSource.connect(streamDest);
      }
      net.setStream(streamDest.stream);
    }
    el.play().catch(() => {});
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 36);
    lpState = { playing: true, trackId: 'live:drop', title: cleanName, dj: getNick(), startedAt: Date.now(), liveStream: true };
    updateJukeboxUi();
    net.broadcast({ t: 'lp', ...lpState });
    notify(`💿 "${cleanName}" 실시간 청음 스트리밍을 시작했어요!`);
  }

  // 턴테이블 모달 이벤트 연결
  function openJukebox() {
    unlockAudio();
    renderTrackList();
    if (jbModal) jbModal.hidden = false;
  }
  function closeJukebox() {
    if (jbModal) jbModal.hidden = true;
    if (document.activeElement && jbModal?.contains(document.activeElement)) {
      document.activeElement.blur?.();
    }
  }

  jbClose?.addEventListener('click', closeJukebox);
  jbModal?.addEventListener('click', (e) => { if (e.target === jbModal) closeJukebox(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && jbModal && !jbModal.hidden) closeJukebox();
  });
  lpQuickBtn?.addEventListener('click', () => { openJukebox(); lpQuickBtn.blur(); });
  nowPlayingBtn?.addEventListener('click', () => { openJukebox(); nowPlayingBtn.blur(); });
  jbStop?.addEventListener('click', () => {
    net.setStream(null);
    applyLpState({ playing: false, trackId: '', title: '', dj: '', startedAt: 0, liveStream: false }, true);
  });
  jbVol?.addEventListener('input', () => {
    musicVolume = Number(jbVol.value) / 100;
    if (fileGainNode && audio.context) fileGainNode.gain.setTargetAtTime(musicVolume * 0.65, audio.context.currentTime, 0.08);
    if (remoteGainNode && audio.context) remoteGainNode.gain.setTargetAtTime(musicVolume * 0.72, audio.context.currentTime, 0.08);
    if (remoteAudioEl) remoteAudioEl.volume = musicVolume;
  });
  jbFile?.addEventListener('change', () => {
    if (jbFile.files?.[0]) handleLocalAudioFile(jbFile.files[0]);
    jbFile.value = '';
  });
  if (jbDrop) {
    for (const ev of ['dragenter', 'dragover']) {
      jbDrop.addEventListener(ev, (e) => { e.preventDefault(); jbDrop.classList.add('dragover'); });
    }
    for (const ev of ['dragleave', 'drop']) {
      jbDrop.addEventListener(ev, (e) => { e.preventDefault(); jbDrop.classList.remove('dragover'); });
    }
    jbDrop.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) handleLocalAudioFile(f);
    });
  }
  renderTrackList();

  // ---------- 2) 실시간 피아노 & 파이프 오르간 건반 + USB MIDI ----------
  const instBar = document.getElementById('instrument-bar');
  const instTitle = document.getElementById('inst-title');
  const instMidi = document.getElementById('inst-midi');
  const instKeys = document.getElementById('inst-keys');
  const octDownBtn = document.getElementById('inst-oct-down');
  const octUpBtn = document.getElementById('inst-oct-up');
  const octLabel = document.getElementById('inst-oct-label');
  const sustainBtn = document.getElementById('inst-sustain');
  const instCloseBtn = document.getElementById('inst-close');

  let activeInst = null; // null | 'piano' | 'organ'
  let baseOctave = 4;    // C4 (MIDI 60) 기준
  let sustainOn = false;
  const keyEls = new Map(); // offset(0..24) → DOM element
  const downCodes = new Set();

  // 2옥타브(25건반: C ~ C) 렌더링
  function buildKeyboardDom() {
    if (!instKeys) return;
    instKeys.replaceChildren();
    keyEls.clear();
    const whiteHints = { 0: 'A', 2: 'S', 4: 'D', 5: 'F', 7: 'G', 9: 'H', 11: 'J', 12: 'K', 14: 'L', 16: ';' };
    const blackHints = { 1: 'W', 3: 'E', 6: 'T', 8: 'Y', 10: 'U', 13: 'O', 15: 'P' };
    const whiteList = [];
    for (let s = 0; s <= 24; s++) {
      if ([1, 3, 6, 8, 10].includes(s % 12)) continue;
      whiteList.push(s);
    }
    whiteList.forEach((semi) => {
      const el = document.createElement('div');
      el.className = 'pkey-white';
      const lbl = document.createElement('span');
      lbl.textContent = whiteHints[semi] || '';
      el.append(lbl);
      bindPointerKey(el, semi);
      instKeys.append(el);
      keyEls.set(semi, el);
    });
    const whiteCount = whiteList.length; // 15개 흰건반
    for (let s = 0; s <= 24; s++) {
      const mod = s % 12;
      if (![1, 3, 6, 8, 10].includes(mod)) continue;
      const prevWhiteIdx = whiteList.findIndex((w) => w > s) - 1;
      const el = document.createElement('div');
      el.className = 'pkey-black';
      el.style.width = `${(100 / whiteCount) * 0.64}%`;
      el.style.left = `${((prevWhiteIdx + 1) / whiteCount) * 100 - (100 / whiteCount) * 0.32}%`;
      const lbl = document.createElement('span');
      lbl.textContent = blackHints[s] || '';
      el.append(lbl);
      bindPointerKey(el, s);
      instKeys.append(el);
      keyEls.set(s, el);
    }
  }

  function bindPointerKey(el, semi) {
    let pressedMidi = null;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!activeInst) return;
      pressedMidi = baseOctave * 12 + 12 + semi;
      triggerLocalNote(pressedMidi, 0.85, true);
    };
    const up = () => {
      if (pressedMidi !== null) {
        triggerLocalNote(pressedMidi, 0, false);
        pressedMidi = null;
      }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }

  function markKeyVisual(midi, isDown) {
    const semi = midi - (baseOctave * 12 + 12);
    const el = keyEls.get(semi);
    if (el) el.classList.toggle('down', isDown);
  }

  function instWorldPos(inst) {
    return inst === 'organ' ? positions.organ : positions.piano;
  }

  function emitNoteSparkle(pos, inst) {
    if (!fx || !pos) return;
    const baseY = (pos.y || 6.8) + 0.35;
    fx.glyph(Math.random() < 0.5 ? '🎵' : '🎶', {
      x: pos.x + (Math.random() - 0.5) * 0.3, y: baseY, z: pos.z + (Math.random() - 0.5) * 0.3,
      vy: 0.65, life: 1.35, size: 0.24, sway: 0.22,
    });
    for (let i = 0; i < 2; i++) {
      fx.emit({
        x: pos.x + (Math.random() - 0.5) * 0.35, y: baseY, z: pos.z + (Math.random() - 0.5) * 0.35,
        vx: (Math.random() - 0.5) * 0.5, vy: 0.7 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.5,
        gravity: -0.15, life: 0.95, size: 0.09, sizeEnd: 0.02, color: inst === 'organ' ? '#ffe08a' : '#a8e6ff',
      });
    }
  }

  function triggerLocalNote(midi, velocity, isOn) {
    if (!activeInst) return;
    const pos = instWorldPos(activeInst);
    if (isOn) {
      synth.noteOn(`me-${midi}`, activeInst, midi, velocity, null);
      markKeyVisual(midi, true);
      emitNoteSparkle(pos, activeInst);
      net.broadcast({ t: 'note', inst: activeInst, n: midi, v: Math.round(velocity * 100), on: 1 });
    } else {
      synth.noteOff(`me-${midi}`, sustainOn);
      markKeyVisual(midi, false);
      net.broadcast({ t: 'note', inst: activeInst, n: midi, on: 0, ped: sustainOn ? 1 : 0 });
    }
  }

  function setOctave(next) {
    baseOctave = Math.max(2, Math.min(6, next));
    if (octLabel) octLabel.textContent = `C${baseOctave}`;
  }

  function setSustain(next) {
    sustainOn = Boolean(next);
    sustainBtn?.classList.toggle('on', sustainOn);
    if (!sustainOn) {
      synth.releasePedal();
      if (activeInst) net.broadcast({ t: 'note', inst: activeInst, pedRelease: 1 });
    }
  }

  octDownBtn?.addEventListener('click', () => setOctave(baseOctave - 1));
  octUpBtn?.addEventListener('click', () => setOctave(baseOctave + 1));
  sustainBtn?.addEventListener('click', () => setSustain(!sustainOn));
  instCloseBtn?.addEventListener('click', () => {
    closeInstrument();
    if (deps.onStandUp) deps.onStandUp();
  });

  // 자판 연주 (건반 바가 열려 있고 텍스트 입력창에 포커스가 없을 때만 가로챈다)
  window.addEventListener('keydown', (e) => {
    if (!activeInst || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const ae = document.activeElement;
    if (ae && (ae.matches('textarea') || (ae.matches('input') && ae.type !== 'range' && ae.type !== 'file'))) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      closeInstrument();
      if (deps.onStandUp) deps.onStandUp();
      return;
    }
    if (e.code === 'KeyZ') { e.preventDefault(); setOctave(baseOctave - 1); return; }
    if (e.code === 'KeyX') { e.preventDefault(); setOctave(baseOctave + 1); return; }
    if (e.code === 'Tab') { e.preventDefault(); setSustain(!sustainOn); return; }
    const semi = KEY_OFFSETS[e.code];
    if (semi !== undefined) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const midi = baseOctave * 12 + 12 + semi;
      downCodes.add(e.code);
      elFocusBlur();
      triggerLocalNote(midi, 0.82, true);
    }
  }, true);

  window.addEventListener('keyup', (e) => {
    if (!downCodes.has(e.code)) return;
    downCodes.delete(e.code);
    const semi = KEY_OFFSETS[e.code];
    if (semi !== undefined) triggerLocalNote(baseOctave * 12 + 12 + semi, 0, false);
  }, true);

  function elFocusBlur() {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
  }

  // USB MIDI 마스터 건반 자동 감지 (Chrome 지원, Safari 폴백 안내)
  let midiReady = false;
  function initWebMidi() {
    if (midiReady) return;
    midiReady = true;
    if (typeof navigator.requestMIDIAccess !== 'function') {
      if (instMidi) instMidi.textContent = '자판(A~;)·터치 연주 (USB MIDI는 Chrome 지원)';
      return;
    }
    navigator.requestMIDIAccess().then((access) => {
      const bindInputs = () => {
        const names = [];
        for (const input of access.inputs.values()) {
          names.push(input.name || 'MIDI 건반');
          input.onmidimessage = (msg) => {
            if (!activeInst) return;
            const [status, data1, data2] = msg.data;
            const cmd = status & 0xf0;
            if (cmd === 0x90 && data2 > 0) triggerLocalNote(data1, data2 / 127, true);
            else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) triggerLocalNote(data1, 0, false);
            else if (cmd === 0xb0 && data1 === 64) setSustain(data2 >= 64); // 서스테인 페달(CC64)
          };
        }
        if (instMidi) {
          if (names.length) {
            instMidi.textContent = `🎹 MIDI 연결됨: ${names[0]}`;
            instMidi.classList.add('connected');
          } else {
            instMidi.textContent = '자판(A~;)·터치·USB MIDI 대기 중';
            instMidi.classList.remove('connected');
          }
        }
      };
      bindInputs();
      access.onstatechange = bindInputs;
    }).catch(() => {});
  }

  buildKeyboardDom();

  function openInstrument(kind) {
    unlockAudio();
    initWebMidi();
    activeInst = kind === 'organ' ? 'organ' : 'piano';
    if (instTitle) {
      instTitle.textContent = activeInst === 'organ' ? '🎼 성당 파이프 오르간 (예배당)' : '🎹 어쿠스틱 펠트 피아노 (거실)';
    }
    if (instBar) instBar.hidden = false;
  }

  function closeInstrument() {
    if (!activeInst) return;
    synth.stopAll();
    downCodes.clear();
    for (const el of keyEls.values()) el.classList.remove('down');
    activeInst = null;
    if (instBar) instBar.hidden = true;
  }

  // ---------- 3) P2P 네트워크 수신 ----------
  net.on('lp', (_peerId, msg) => {
    if (typeof msg.playing !== 'boolean') return;
    applyLpState({
      playing: msg.playing,
      trackId: String(msg.trackId || ''),
      title: String(msg.title || '').slice(0, 40),
      dj: String(msg.dj || '').slice(0, 14),
      startedAt: Number.isFinite(msg.startedAt) ? msg.startedAt : Date.now(),
      liveStream: Boolean(msg.liveStream),
    }, false);
  });

  net.on('note', (peerId, msg) => {
    const inst = msg.inst === 'organ' ? 'organ' : 'piano';
    if (msg.pedRelease) { synth.releasePedal(); return; }
    const n = Number(msg.n);
    if (!Number.isFinite(n) || n < 12 || n > 115) return;
    const pos = instWorldPos(inst);
    if (msg.on) {
      const v = Math.max(0.08, Math.min(1, (Number(msg.v) || 75) / 100));
      synth.noteOn(`${peerId}-${n}`, inst, n, v, pos);
      emitNoteSparkle(pos, inst);
    } else {
      synth.noteOff(`${peerId}-${n}`, Boolean(msg.ped));
    }
  });

  return {
    openJukebox,
    closeJukebox,
    openInstrument,
    closeInstrument,
    get isPlayingInstrument() { return Boolean(activeInst); },
    helloPayload() {
      return lpState.playing ? { lp: lpState } : {};
    },
    applyHello(msg) {
      if (msg.lp && msg.lp.playing && !lpState.playing) applyLpState(msg.lp, false);
    },
    onRemoteStream(stream) {
      unlockAudio();
      if (!remoteAudioEl) {
        remoteAudioEl = new Audio();
        remoteAudioEl.autoplay = true;
        remoteAudioEl.playsInline = true;
      }
      remoteAudioEl.srcObject = stream;
      remoteAudioEl.volume = musicVolume;
      // WebRTC 수신 스트림도 모닥불 옆 LP 턴테이블 공간 음향 버스로 라우팅한다
      const ctx = audio.context;
      if (ctx && audio.dryBus) {
        try {
          if (remoteMediaSource) { try { remoteMediaSource.disconnect(); } catch { /* 무시 */ } }
          remoteMediaSource = ctx.createMediaStreamSource(stream);
          if (!remoteGainNode) remoteGainNode = ctx.createGain();
          if (!remotePanNode && typeof ctx.createStereoPanner === 'function') remotePanNode = ctx.createStereoPanner();
          remoteGainNode.gain.value = musicVolume * 0.72;
          if (remotePanNode) remoteMediaSource.connect(remoteGainNode).connect(remotePanNode).connect(audio.dryBus);
          else remoteMediaSource.connect(remoteGainNode).connect(audio.dryBus);
          remoteAudioEl.muted = true; // 이중 출력 방지 (백그라운드 스트림 유지용으로만 재생)
        } catch {
          remoteAudioEl.muted = false;
        }
      }
      remoteAudioEl.play().catch(() => {});
    },
    update(dt) {
      if (lpState.playing && vinylDiscMesh) {
        vinylDiscMesh.rotation.y -= dt * 3.49; // 33⅓ RPM 회전
        noteParticleAcc += dt;
        if (noteParticleAcc >= 0.75 && positions.turntable && fx) {
          noteParticleAcc = 0;
          const tx = positions.turntable.x, ty = positions.turntable.y + 0.16, tz = positions.turntable.z;
          fx.glyph(Math.random() < 0.5 ? '🎵' : '🎶', {
            x: tx + (Math.random() - 0.5) * 0.24, y: ty, z: tz + (Math.random() - 0.5) * 0.24,
            vy: 0.55, life: 1.5, size: 0.22, sway: 0.2,
          });
          fx.emit({
            x: tx + (Math.random() - 0.5) * 0.25, y: ty, z: tz + (Math.random() - 0.5) * 0.25,
            vx: (Math.random() - 0.5) * 0.35, vy: 0.55 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 0.35,
            gravity: -0.1, life: 1.2, size: 0.08, sizeEnd: 0.02, color: '#ffd591',
          });
        }
      }
      if (lpState.playing && audio.context && positions.turntable) {
        const g = musicVolume * 0.72 * Math.min(1, audio.distanceGain(positions.turntable) * 1.45);
        if (fileGainNode) fileGainNode.gain.setTargetAtTime(g, audio.context.currentTime, 0.2);
        if (remoteGainNode) remoteGainNode.gain.setTargetAtTime(g, audio.context.currentTime, 0.2);
        if (remotePanNode) remotePanNode.pan.setTargetAtTime(audio.stereoPanFor(positions.turntable), audio.context.currentTime, 0.15);
      }
    },
  };
}
