// 입장 전 선택 화면: 닉네임, 방 코드(선택), 캐릭터를 고른다
// 방 코드를 비우면 모두가 만나는 공개 광장, 코드를 넣으면 같은 코드를 넣은 사람끼리만 만나는 비공개 방이 된다.
import * as THREE from 'three';
import { AVATAR_HEIGHT, createAvatar, fetchModels } from './avatars.js';
import { unlockAudio } from './audio.js';

const NICK_MAX = 12;
const CODE_MAX = 16;
const STORE_KEY = 'starlit-chapel-profile';

function loadProfile() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function saveProfile(profile) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(profile)); } catch { /* 저장이 막혀 있어도 입장은 된다 */ }
}

export function cleanNick(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, NICK_MAX);
}

// 선택이 끝나면 { nick, avatarId, roomCode, models }로 resolve된다
export async function runLobby() {
  const root = document.getElementById('lobby');
  const form = root.querySelector('form');
  const nickInput = document.getElementById('nick');
  const codeInput = document.getElementById('room-code');
  const list = document.getElementById('avatar-list');
  const status = document.getElementById('lobby-status');
  const joinButton = document.getElementById('join');
  const canvas = document.getElementById('preview');
  const saved = loadProfile();
  nickInput.value = cleanNick(saved.nick);

  // 방 코드는 영문·숫자만 받는다
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.replace(/[^a-z0-9]/gi, '').slice(0, CODE_MAX);
    if (status.classList.contains('error')) {
      status.classList.remove('error');
      status.textContent = '';
    }
  });

  // 미리보기 전용의 작은 장면 (썸네일은 render 직후 같은 틱에서 캡처하므로 preserveDrawingBuffer 불필요 → Apple GPU 타일 렌더링 보존)
  document.body.classList.add('in-lobby');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff3dc', '#3a2a1c', 2.2));
  const key = new THREE.DirectionalLight('#ffe2b8', 2.4);
  key.position.set(2, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, AVATAR_HEIGHT * 0.56, 3.6);
  camera.lookAt(0, AVATAR_HEIGHT * 0.5, 0);
  const turntable = new THREE.Group();
  scene.add(turntable);
  function fitPreview() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  let models = [];
  try {
    models = await fetchModels();
  } catch (err) {
    status.textContent = err.message;
  }
  if (!models.length) {
    status.textContent = status.textContent || '캐릭터 목록이 비어 있습니다.';
    return new Promise(() => {});
  }

  status.textContent = '캐릭터를 불러오는 중…';
  const avatars = new Map();
  const buttons = new Map();
  let selected = null;

  function select(id) {
    selected = id;
    for (const [bid, button] of buttons) button.setAttribute('aria-checked', String(bid === id));
    turntable.clear();
    const avatar = avatars.get(id);
    if (avatar) turntable.add(avatar);
    joinButton.disabled = !avatar;
  }

  fitPreview();
  await Promise.all(models.map(async (model) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'avatar-card';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', 'false');
    const thumb = document.createElement('img');
    thumb.alt = '';
    const name = document.createElement('span');
    name.textContent = model.name;
    button.append(thumb, name);
    button.addEventListener('click', () => select(model.id));
    buttons.set(model.id, button);
    try {
      avatars.set(model.id, await createAvatar(model));
    } catch {
      button.disabled = true;
      name.textContent = `${model.name} (불러오기 실패)`;
    }
  }));
  for (const model of models) list.append(buttons.get(model.id));

  // 카드 썸네일: 같은 렌더러로 한 장씩 찍는다
  for (const [id, avatar] of avatars) {
    turntable.clear();
    turntable.rotation.y = 0.5;
    turntable.add(avatar);
    renderer.render(scene, camera);
    buttons.get(id).querySelector('img').src = canvas.toDataURL('image/png');
  }
  turntable.clear();

  const firstLoaded = models.find((m) => avatars.has(m.id));
  if (!firstLoaded) {
    status.textContent = '캐릭터를 불러오지 못했습니다.';
    return new Promise(() => {});
  }
  status.textContent = '';
  select(avatars.has(saved.avatarId) ? saved.avatarId : firstLoaded.id);

  let running = true;
  const clock = new THREE.Clock();
  (function spin() {
    if (!running) return;
    turntable.rotation.y += clock.getDelta() * 0.7;
    renderer.render(scene, camera);
    requestAnimationFrame(spin);
  })();
  window.addEventListener('resize', fitPreview);

  return new Promise((resolve) => {
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      unlockAudio(); // iOS 는 사용자의 터치 안에서 오디오를 만들어야 소리가 난다
      if (!selected || !avatars.has(selected)) return;

      const code = codeInput.value.trim().toLowerCase();
      if (code && code.length < 4) {
        status.classList.add('error');
        status.textContent = '비공개 방 코드는 4자 이상으로 정해 주세요. 비워 두면 공개 광장으로 들어갑니다.';
        codeInput.focus();
        return;
      }

      const nick = cleanNick(nickInput.value) || '방문자';
      saveProfile({ nick, avatarId: selected });
      running = false;
      window.removeEventListener('resize', fitPreview);
      turntable.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      document.body.classList.remove('in-lobby');
      root.hidden = true;
      resolve({ nick, avatarId: selected, roomCode: code, models });
    });

    nickInput.focus({ preventScroll: true });
  });
}
