// 화면 위 작은 UI 조각: 잠깐 떴다 사라지는 안내(토스트), 감정표현·포즈 패널
import { EMOTES } from './emotes.js';
import { PETS } from './pets.js';

// 화면 가운데 위쪽에 잠깐 뜨는 안내. 채팅창을 접어 둔 모바일에서도 보인다.
export function createToast() {
  const el = document.getElementById('toast');
  let timer = 0;
  return (text) => {
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), 2600);
  };
}

// 감정표현·포즈 패널: 😊 버튼을 누르면 펼쳐지고, 고르거나 바깥을 누르면 닫힌다.
// onEmote(id), onPose('sit' | 'lie' | 'stand'), onPet('dog' | 'duck' | 'fairy' | null)
export function createEmotePanel({ onEmote, onPose, onPet }) {
  const button = document.getElementById('emote-btn');
  const panel = document.getElementById('emote-panel');
  if (!button || !panel) return;

  function addItem(icon, label, run) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'emote-item';
    const i = document.createElement('span');
    i.className = 'emote-icon';
    i.textContent = icon;
    const l = document.createElement('span');
    l.textContent = label;
    item.append(i, l);
    item.addEventListener('click', () => { setOpen(false); run(); });
    panel.append(item);
  }
  for (const [id, def] of Object.entries(EMOTES)) addItem(def.icon, def.label, () => onEmote(id));
  addItem('🪑', '앉기', () => onPose('sit'));
  addItem('🌙', '눕기', () => onPose('lie'));
  addItem('🧍', '일어서기', () => onPose('stand'));
  for (const [kind, def] of Object.entries(PETS)) addItem(def.icon, def.label, () => onPet(kind));
  addItem('👋', '펫 보내기', () => onPet(null));

  function setOpen(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.blur(); // 포커스가 남으면 Space(점프)가 버튼을 다시 누른다
  }
  button.addEventListener('click', () => setOpen(panel.hidden));
  // 패널 바깥(게임 화면 등)을 누르면 닫는다
  window.addEventListener('pointerdown', (ev) => {
    if (panel.hidden || panel.contains(ev.target) || button.contains(ev.target)) return;
    setOpen(false);
  }, true);
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !panel.hidden) setOpen(false); });
}

// 상단 조작 안내 문구 보기/숨기기 토글 (모바일은 기본 숨김, 데스크톱은 기본 표시)
export function initHintToggle() {
  const caption = document.querySelector('.caption');
  const toggle = document.getElementById('hint-toggle');
  if (!caption || !toggle) return;
  const KEY = 'conzzum-hide-hint';
  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  let hidden = isTouch;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === '1' || saved === '0') hidden = saved === '1';
  } catch { /* 저장소를 못 쓰면 기본값 사용 */ }

  const apply = () => {
    caption.classList.toggle('hint-hidden', hidden);
    toggle.setAttribute('aria-expanded', String(!hidden));
    toggle.classList.toggle('active', !hidden);
  };
  apply();
  toggle.addEventListener('click', () => {
    hidden = !hidden;
    try { localStorage.setItem(KEY, hidden ? '1' : '0'); } catch { /* 무시 */ }
    apply();
    toggle.blur();
  });
}
