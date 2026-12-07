// 감정표현: 뼈대가 없는 통짜 캐릭터라 몸 전체 동작 + 머리 위 이모지 + 짧은 효과음으로 표현한다.
// 리깅된 캐릭터가 준비되면 motion() 대신 애니메이션 클립을 재생하도록 바꾸면 된다 (REPORT.md 참고).
import { AVATAR_HEIGHT } from './avatars.js';
import { audio } from './audio.js';

const bell = (t) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const ease = (t) => t * t * (3 - 2 * t);

// motion(t01, sec, out): 0~1 진행도와 경과 초를 받아 몸 전체의 추가 움직임을 out 에 적는다.
//   out.y 위로 뜨는 높이(m) · out.rx 앞으로 숙임(rad) · out.rz 좌우 기울임 · out.ry 제자리 회전 · out.stretch 세로로 늘어남
export const EMOTES = {
  bow: {
    names: ['인사', 'bow', 'hi'], label: '인사', icon: '👋', help: '공손하게 인사하기',
    line: (n) => `* ${n}님이 반갑게 인사합니다.`,
    duration: 1.7, sound: 'bow', glyphs: ['👋'], glyphCount: 1,
    motion(t, sec, o) { o.rx = bell(ease(t)) * 0.72; },
  },
  laugh: {
    names: ['웃음', '웃기', 'laugh', 'ㅋㅋ'], label: '웃음', icon: '😄', help: '환하게 웃기',
    line: (n) => `* ${n}님이 환하게 웃습니다.`,
    duration: 1.8, sound: 'laugh', glyphs: ['😄', '😆'], glyphCount: 3,
    motion(t, sec, o) { o.rx = -0.16; o.y = Math.abs(Math.sin(sec * 17)) * 0.05; o.stretch = Math.sin(sec * 34) * 0.02; },
  },
  clap: {
    names: ['박수', 'clap'], label: '박수', icon: '👏', help: '기쁘게 박수 치기',
    line: (n) => `* ${n}님이 기쁘게 박수를 칩니다.`,
    duration: 1.8, sound: 'clap', glyphs: ['👏'], glyphCount: 4,
    motion(t, sec, o) { const beat = Math.sin(sec * Math.PI * 2 * 5.9); o.rx = 0.07; o.rz = beat * 0.05; o.stretch = beat * 0.035; },
  },
  cheer: {
    names: ['환호', 'cheer'], label: '환호', icon: '🎉', help: '제자리에서 뛰며 환호하기',
    line: (n) => `* ${n}님이 신나게 환호합니다!`,
    duration: 1.8, sound: 'cheer', glyphs: ['🎉', '✨', '🙌'], glyphCount: 5,
    motion(t, sec, o) { const hop = Math.abs(Math.sin(t * Math.PI * 3)); o.y = hop * 0.42; o.rx = -0.1; o.stretch = (hop - 0.4) * 0.08; },
  },
  pray: {
    names: ['기도', 'pray'], label: '기도', icon: '🙏', help: '고개 숙여 기도하기',
    line: (n) => `* ${n}님이 조용히 기도합니다.`,
    duration: 3.4, sound: 'pray', glyphs: ['🙏', '✨'], glyphCount: 3, glow: true,
    motion(t, sec, o) { o.rx = 0.4; o.y = -0.02; },
  },
  dance: {
    names: ['춤', '댄스', 'dance'], label: '춤', icon: '💃', help: '즐겁게 춤추기',
    line: (n) => `* ${n}님이 즐겁게 춤을 춥니다.`,
    duration: 4.2, sound: 'dance', glyphs: ['🎵', '🎶'], glyphCount: 6,
    motion(t, sec, o) { o.rz = Math.sin(sec * 6.2) * 0.2; o.y = Math.abs(Math.sin(sec * 6.2)) * 0.09; o.ry = ease(t) * Math.PI * 4; o.stretch = Math.sin(sec * 12.4) * 0.03; },
  },
  heart: {
    names: ['하트', '사랑', 'heart'], label: '하트', icon: '💖', help: '하트 보내기',
    line: (n) => `* ${n}님이 하트를 보냅니다.`,
    duration: 1.8, sound: 'heart', glyphs: ['💖', '💗', '💕'], glyphCount: 5,
    motion(t, sec, o) { o.y = bell(t * 2) * 0.14; o.rz = Math.sin(sec * 9) * 0.07; },
  },
};

const blank = { y: 0, rx: 0, rz: 0, ry: 0, stretch: 0 };
const out = { y: 0, rx: 0, rz: 0, ry: 0, stretch: 0 };

// 감정표현 시작: 몸 동작을 걸고, 머리 위 이모지와 소리를 낸다
export function startEmote(actor, id, fx) {
  const def = EMOTES[id];
  if (!def) return false;
  actor.emote = { def, sec: 0 };
  const p = actor.group.position;
  const headY = p.y + (actor.pose === 2 ? 0.7 : AVATAR_HEIGHT + 0.25);
  for (let i = 0; i < def.glyphCount; i++) {
    fx.glyph(def.glyphs[i % def.glyphs.length], {
      x: p.x + (Math.random() - 0.5) * 0.7, y: headY + Math.random() * 0.2, z: p.z + (Math.random() - 0.5) * 0.7,
      vy: 0.5 + Math.random() * 0.3, life: 1.5 + Math.random() * 0.5, size: 0.3 + Math.random() * 0.1,
      delay: i * (def.duration * 0.55 / def.glyphCount),
    });
  }
  if (def.glow) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.35;
      fx.emit({
        x: p.x + Math.cos(a) * r, y: p.y + 0.3 + Math.random() * 0.9, z: p.z + Math.sin(a) * r,
        vy: 0.35 + Math.random() * 0.35, life: 1.6 + Math.random() * 1.2, size: 0.11, sizeEnd: 0.03,
        color: i % 2 ? '#ffe9b0' : '#fff7e0', alpha: 0.8, fadeIn: 0.25,
      });
    }
  }
  audio.play(def.sound, p);
  return true;
}

// 매 프레임: 진행 중인 감정표현의 몸 동작을 돌려준다 (없으면 0으로 채운 값)
export function emoteMotion(actor, dt) {
  const e = actor.emote;
  if (!e) return blank;
  e.sec += dt;
  if (e.sec >= e.def.duration) { actor.emote = null; return blank; }
  out.y = out.rx = out.rz = out.ry = out.stretch = 0;
  e.def.motion(e.sec / e.def.duration, e.sec, out);
  // 시작과 끝을 부드럽게 잇는다 (회전은 한 바퀴 단위로 끝나므로 그대로 둔다)
  const env = Math.min(1, e.sec / 0.18, (e.def.duration - e.sec) / 0.25);
  out.y *= env; out.rx *= env; out.rz *= env; out.stretch *= env;
  return out;
}
