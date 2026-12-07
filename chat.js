// 실시간 채팅: 우측 하단 콤팩트 채팅창(접기/펴기 지원)과 캐릭터 머리 위 말풍선
import * as THREE from 'three';
import { AVATAR_HEIGHT } from './avatars.js';

export const CHAT_MAX = 200;      // 한 번에 보낼 수 있는 글자 수
const LOG_LIMIT = 100;            // 채팅창에 남겨 두는 줄 수
const BUBBLE_MAX = 30;            // 말풍선에 보여 주는 글자 수
const BUBBLE_MS = 5000;           // 말풍선이 떠 있는 시간
const BUBBLE_Y = AVATAR_HEIGHT + 0.72; // 이름표 바로 위

export function cleanChatText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
}

function truncate(text, max) {
  const chars = Array.from(text); // 한글·이모지를 글자 단위로 센다
  return chars.length > max ? `${chars.slice(0, max).join('')}...` : text;
}

// onSend(text): 사용자가 입력을 보냈을 때 호출된다
// onCommand(text): "/"로 시작하는 입력(명령어)일 때 대신 호출된다. 이 입력은 채팅으로 보내지 않는다.
export function createChat({ onSend, onCommand }) {
  const box = document.getElementById('chat');
  const log = document.getElementById('chat-log');
  const input = document.getElementById('chat-input');
  const sendButton = document.getElementById('chat-send');
  const toggleButton = document.getElementById('chat-toggle');
  input.maxLength = CHAT_MAX;

  let collapsed = false;
  let unread = 0;

  function setCollapsed(next) {
    collapsed = next;
    box.classList.toggle('collapsed', collapsed);
    toggleButton.setAttribute('aria-expanded', String(!collapsed));
    if (collapsed) {
      toggleButton.textContent = unread > 0 ? `채팅 (${unread})` : '채팅';
    } else {
      unread = 0;
      toggleButton.textContent = '접기';
      log.scrollTop = log.scrollHeight;
    }
  }

  toggleButton.addEventListener('click', () => {
    setCollapsed(!collapsed);
  });

  function submit() {
    const text = cleanChatText(input.value);
    input.value = '';
    if (!text) return;
    if (text.startsWith('/') && onCommand) onCommand(text);
    else onSend(text);
  }

  function appendLine(line) {
    log.append(line);
    while (log.childElementCount > LOG_LIMIT) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
    if (collapsed) {
      unread += 1;
      toggleButton.textContent = `채팅 (${unread})`;
    }
  }

  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); // 입력 중에는 이동·시점 단축키로 넘어가지 않게 한다
    if (ev.key === 'Escape') { input.blur(); return; }
    if (ev.key !== 'Enter') return;
    // 한글 조합 중의 Enter는 글자를 확정하는 키라서 보내지 않는다 (마지막 글자 중복 전송 방지)
    if (ev.isComposing || ev.keyCode === 229) return;
    ev.preventDefault();
    submit();
  });
  input.addEventListener('keyup', (ev) => ev.stopPropagation());
  sendButton.addEventListener('click', () => { submit(); input.focus(); });

  // 입력창 밖에서 Enter를 누르면 채팅을 시작한다
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.isComposing || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLButtonElement) return;
    ev.preventDefault();
    if (collapsed) setCollapsed(false);
    input.focus();
  });

  return {
    input,
    // { nickname, text }를 "[닉네임]: 메시지" 한 줄로 붙이고 맨 아래로 스크롤한다
    add({ nickname, text }) {
      const line = document.createElement('p');
      const name = document.createElement('span');
      name.className = 'chat-name';
      name.textContent = `[${nickname}]`;
      line.append(name, `: ${text}`);
      appendLine(line);
    },
    // 시스템 문구 한 줄. kind: 'emote'(모두에게 보이는 노란 문구) · 'notice'(본인에게만 보이는 안내)
    system(text, kind = 'emote') {
      const line = document.createElement('p');
      line.className = kind === 'notice' ? 'chat-notice' : 'chat-system';
      line.textContent = text;
      appendLine(line);
    },
  };
}

// 말풍선: 3D 머리 위 좌표를 화면 좌표로 옮겨 HTML 요소를 가운데 정렬로 띄운다
export function createBubbles(camera, canvas) {
  const layer = document.getElementById('bubbles');
  const active = new Map(); // actor → { el, timer }
  const point = new THREE.Vector3();

  function remove(actor) {
    const bubble = active.get(actor);
    if (!bubble) return;
    clearTimeout(bubble.timer);
    bubble.el.remove();
    active.delete(actor);
  }

  return {
    // 같은 사람이 5초 안에 다시 말하면 내용을 바꾸고 5초를 처음부터 다시 센다
    show(actor, text) {
      let bubble = active.get(actor);
      if (!bubble) {
        const el = document.createElement('div');
        el.className = 'bubble';
        layer.append(el);
        bubble = { el, timer: 0 };
        active.set(actor, bubble);
      }
      clearTimeout(bubble.timer);
      bubble.el.textContent = truncate(text, BUBBLE_MAX);
      void bubble.el.offsetWidth; // 새로 만든 말풍선도 페이드인되도록 스타일을 한 번 확정한다
      bubble.el.classList.add('show');
      bubble.timer = setTimeout(() => bubble.el.classList.remove('show'), BUBBLE_MS);
    },
    remove,
    // 매 프레임: 캐릭터를 따라 위치를 갱신한다
    update() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      for (const [actor, bubble] of active) {
        point.copy(actor.group.position);
        point.y += BUBBLE_Y;
        point.project(camera);
        const onScreen = actor.group.visible && !actor.hideOverhead && point.z > -1 && point.z < 1; // hideOverhead: 1인칭일 때의 내 말풍선
        bubble.el.style.visibility = onScreen ? 'visible' : 'hidden';
        if (!onScreen) continue;
        const x = (point.x * 0.5 + 0.5) * w, y = (-point.y * 0.5 + 0.5) * h;
        bubble.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
    },
  };
}
