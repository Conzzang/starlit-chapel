// WebRTC P2P 동기화 (Trystero)
// 메시지는 { t: 종류, v: 프로토콜 버전, ...내용 } 한 가지 모양이고, 종류(t)별 핸들러를 on()으로 등록해 받는다.
import { joinRoom, defaultRelayUrls } from 'trystero';

// 이 프로젝트를 고쳐 따로 배포한다면 APP_ID 를 자기만의 값으로 바꾸세요. 값이 다르면 서로 다른 세계로 분리됩니다.
const APP_ID = 'starlit-chapel-oss';
// 응답하지 않아 콘솔 오류와 초기 지연만 유발하는 릴레이는 제외한다
const RELAYS = Array.isArray(defaultRelayUrls)
  ? defaultRelayUrls.filter((url) => !url.includes('soloco.nl'))
  : undefined;

// 패킷 모양이 바뀌어 예전 화면과 호환되지 않을 때 1씩 올린다.
export const PROTOCOL_VERSION = 5; // 5: 공개판(방 코드 암호화) / 4: LP 주크박스 동기화·실시간 건반 합주 패킷 및 오디오 스트림

// hooks: { hello(): object, onLeave(id), onCount(n), onVersionMismatch(peerIsNewer), onStream?(stream, peerId) }
export function createNet(hooks, roomCode = '') {
  const roomId = roomCode ? `chapel-${roomCode}` : 'chapel';
  const config = { appId: APP_ID, identity: 'none' };
  // 비공개 방은 방 코드를 비밀번호로도 써서, 연결 정보(SDP)를 암호화하고 코드가 다른 사람의 접속을 막는다
  if (roomCode) config.password = `${APP_ID}:${roomCode}`;
  if (RELAYS && RELAYS.length) config.relayUrls = RELAYS;
  const room = joinRoom(config, roomId);
  const channel = room.makeAction('msg');
  const peers = new Set();
  const handlers = new Map(); // t → fn(peerId, msg)
  const warned = new Set();   // 버전 안내를 이미 띄운 상대
  let activeStream = null;
  let id = (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID().slice(0, 12)
    : `p-${Math.random().toString(36).slice(2, 10)}`;
  room.getSelf().then((self) => { if (self?.peerId) id = self.peerId; }).catch(() => {});

  function send(msg, target) {
    const packet = { ...msg, v: PROTOCOL_VERSION };
    Promise.resolve(target ? channel.send(packet, target) : channel.send(packet)).catch(() => {});
  }

  room.onPeerJoin((peer) => {
    const peerId = typeof peer === 'string' ? peer : peer?.peerId;
    if (!peerId) return;
    peers.add(peerId);
    const greet = () => {
      if (peers.has(peerId)) send({ t: 'hello', ...hooks.hello() }, peerId);
    };
    greet();
    setTimeout(greet, 800);
    if (activeStream) {
      try { room.addStream(activeStream, peerId); } catch { /* 스트림 미지원 환경 무시 */ }
    }
    hooks.onCount(peers.size);
  });
  room.onPeerLeave((peer) => {
    const peerId = typeof peer === 'string' ? peer : peer?.peerId;
    if (!peerId || !peers.delete(peerId)) return;
    warned.delete(peerId);
    hooks.onLeave(peerId);
    hooks.onCount(peers.size);
  });
  if (typeof room.onPeerStream === 'function') {
    room.onPeerStream((stream, peer) => {
      const peerId = typeof peer === 'string' ? peer : peer?.peerId;
      if (hooks.onStream) hooks.onStream(stream, peerId);
    });
  }
  channel.onMessage((msg, meta) => {
    const peerId = typeof meta === 'string' ? meta : meta?.peerId;
    if (!peerId || !msg || typeof msg !== 'object') return;
    // 버전이 없는 패킷은 버전 표기가 생기기 전(1)의 화면에서 온 것이다
    const peerVersion = Number.isFinite(msg.v) ? msg.v : 1;
    if (peerVersion !== PROTOCOL_VERSION && !warned.has(peerId)) {
      warned.add(peerId);
      if (hooks.onVersionMismatch) hooks.onVersionMismatch(peerVersion > PROTOCOL_VERSION);
    }
    const handler = handlers.get(msg.t);
    if (handler) handler(peerId, msg);
  });

  return {
    get id() { return id; },
    // 종류(t)별 수신 핸들러 등록. 모르는 종류의 패킷은 조용히 버린다.
    on(type, fn) { handlers.set(type, fn); },
    broadcast(msg) { if (peers.size) send(msg); },
    sendTo(peerId, msg) { if (peerId) send(msg, peerId); },
    // 드래그 앤 드롭 라이브 청음용 WebRTC 오디오 스트림 송출·해제
    setStream(stream) {
      if (activeStream && activeStream !== stream) {
        try { room.removeStream(activeStream); } catch { /* 무시 */ }
      }
      activeStream = stream || null;
      if (activeStream && peers.size) {
        try { room.addStream(activeStream); } catch { /* 무시 */ }
      }
    },
    close() {
      if (activeStream) { try { room.removeStream(activeStream); } catch { /* 무시 */ } activeStream = null; }
      Promise.resolve(room.leave()).catch(() => {});
    },
  };
}
