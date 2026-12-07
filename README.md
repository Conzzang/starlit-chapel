# 🌟 Starlit Chapel · 별빛 예배당

별이 빛나는 밤하늘 아래, 언덕 위 예배당과 정원을 친구들과 함께 걷는 **브라우저 3D 소셜 월드**입니다.
설치할 것도, 서버 비용도 없습니다. 링크만 열면 PC와 모바일에서 바로 함께 놀 수 있어요.

A cozy **browser-based 3D social world**: walk around a hilltop chapel and garden under a starry sky with friends.
No install, no backend server — open the link on desktop or mobile and you're in.

> 스크린샷 자리 / Screenshot placeholder — `docs/screenshot.png`

---

## 한국어

### 특징
- **서버 없는 멀티플레이**: [Trystero](https://github.com/dmotz/trystero) WebRTC P2P로 접속자끼리 직접 연결됩니다. 정적 호스팅만 있으면 됩니다.
- **코드로 만든 캐릭터**: 외부 3D 파일 없이 Three.js 기본 도형으로 조립한 치비 캐릭터 6종. 걷기·달리기·앉기·눕기·수영 동작이 있습니다.
- **월드**: 예배당(파이프 오르간), 2층 가정집(벽난로·피아노·침대), 리조트 수영장(잠수·유영), 강, 숲, 모닥불
- **음악**: LP 턴테이블에서 코드로 합성한 오리지널 곡과 고전 캐롤(퍼블릭 도메인)을 재생합니다. 내 음원을 드래그해 실시간으로 함께 들을 수도 있습니다.
- **합주**: 피아노·오르간 건반 연주를 함께 듣습니다. Chrome에서는 USB MIDI 건반도 지원합니다.
- **소셜**: 채팅 말풍선, 감정표현, 스킬 이펙트, 펫(강아지·오리·요정), 하늘로 올라가는 기도
- **공간 음향**: 거리 감쇠, 스테레오 패닝, 실내 리버브, 벽난로·강물 앰비언스
- **조작**: WASD/클릭 이동, 자유 시점·WoW식 시점, 모바일 조이스틱·핀치 줌

### 사용법
1. 사이트를 열고 **닉네임**과 **캐릭터**를 고릅니다.
2. 친구들과만 만나고 싶다면 **방 코드**(4~16자)를 정해 똑같이 입력합니다. 비우면 공개 광장으로 들어갑니다.
3. **입장하기**를 누릅니다. 같은 방에 들어온 사람은 바로 보입니다.

**PC 조작**
| 동작 | 방법 |
|---|---|
| 이동 / 달리기 | `WASD` 또는 방향키 / `Shift` (이동 키 두 번 눌러도 달리기) |
| 클릭 이동 | 빈 땅·의자·침대·악기를 클릭하면 알아서 걸어가 앉거나 연주합니다 |
| 시점 | 마우스 왼쪽 드래그 = 시점 회전, 오른쪽 드래그 = 캐릭터 방향 전환, 휠 = 줌(끝까지 당기면 1인칭) |
| 점프 / 잠수 | `Space` / 수영 중 `X` |
| 스킬 | 숫자키 `1`~`6` 또는 화면 아래 칸 |
| 채팅 | 오른쪽 아래 입력창 (`/도움말`로 명령어 목록) |
| 건반 연주 | 피아노·오르간에 앉아 `A`~`;` 흰건반, `W`~`P` 검은건반, `Z`/`X` 옥타브, `Tab` 페달. Chrome은 USB MIDI 건반 지원 |

**모바일 조작**: 왼쪽 조이스틱으로 이동(끝까지 밀면 달리기), 화면 드래그로 시점, 빈 땅·가구 터치로 이동, 핀치로 줌

**자주 쓰는 명령어**
- `/앉기` `/눕기` `/일어서기`: 포즈
- `/인사` `/웃음` `/박수` `/환호` `/기도` `/춤` `/하트`: 감정표현
- `/펫 강아지` `/펫 오리` `/펫 요정` `/펫 해제`: 펫
- `/음악`(LP 턴테이블) `/피아노` `/오르간` `/자동시점`

### 실행
Node.js 18 이상만 있으면 됩니다(외부 패키지 설치 없음).

```bash
npm start          # http://localhost:3000
```

- 같은 컴퓨터에서 여러 탭을 열면 멀티플레이를 시험할 수 있습니다.
- 개발용으로 `?debug=1`을 붙이면 FPS가 보이고, `?testroom=이름`을 붙이면 분리된 시험 방에 들어갑니다.

### 배포
```bash
npm run build      # dist/ 폴더 생성
```
`dist/` 폴더를 GitHub Pages, Netlify, Vercel, Cloudflare Pages 같은 정적 호스팅에 올리면 됩니다.
WebRTC·MIDI 같은 브라우저 기능 때문에 **HTTPS 주소**에서 열어야 합니다.

### 방 코드
- 로비에서 방 코드를 **비우면 공개 광장**으로 들어갑니다. 같은 사이트에 들어온 누구와도 만납니다.
- 방 코드(4~16자, 영문·숫자)를 넣으면 **같은 코드를 넣은 사람끼리만** 만나는 비공개 방이 됩니다. 코드는 연결 암호로도 쓰입니다.
- 직접 고쳐서 배포한다면 `net.js`의 `APP_ID`를 자기만의 값으로 바꾸세요. 다른 배포본과 방이 섞이지 않습니다.

### 커스터마이즈
- **캐릭터 추가**: `avatars.js`의 `AVATAR_PRESETS`에 한 줄을 추가합니다. 피부·옷·바지·포인트 색과 모자(`beanie`, `cap`, `bow`, `ears`, `hair`, `halo`)를 고를 수 있습니다.
- **음악 추가**: `audio/tracks/` 폴더에 직접 권리를 가진 음원(mp3/m4a/wav/ogg/opus)을 넣으면 턴테이블 목록에 나타납니다.

### 프라이버시 · 보안 안내
- 이 앱은 회원가입, 서버 DB, 분석 도구, API 키를 쓰지 않습니다. 닉네임과 설정은 브라우저 `localStorage`에만 저장됩니다.
- P2P 특성상 **같은 방 참가자에게 서로의 IP 주소가 노출될 수 있습니다.** 접속 중개에는 Trystero의 공개 릴레이를 씁니다.
- 채팅과 음원 스트림은 서버에 저장되지 않으며 참가자끼리 직접 전달됩니다. 마이크는 사용하지 않습니다.

---

## English

### Features
- **Serverless multiplayer** via [Trystero](https://github.com/dmotz/trystero) (WebRTC P2P). Any static host works.
- **Procedural characters**: 6 chibi presets built from Three.js primitives, no 3D model files. Includes walk, run, sit, lie and swim animations.
- **World**: chapel with a pipe organ, a two-story house (fireplace, piano, bed), a resort pool with diving and swimming, a river, a forest and a campfire.
- **Music**: an LP turntable plays procedurally synthesized originals and public-domain carols. You can also drag in your own audio to stream it live.
- **Jam together**: shared piano and organ playing, with USB MIDI keyboard support in Chrome.
- **Social**: chat bubbles, emotes, skill effects, pets (dog, duck, fairy) and floating prayers.
- **Spatial audio**: distance attenuation, panning, room reverb and ambience.

### How to play
1. Open the site and pick a **nickname** and **character**.
2. To meet only your friends, agree on a **room code** (4–16 characters) and enter the same code. Leave it empty for the public plaza.
3. Press **Enter (입장하기)**. Everyone in the same room appears right away.

**Desktop controls**
| Action | Input |
|---|---|
| Move / Run | `WASD` or arrow keys / `Shift` (or double-tap a move key) |
| Click to move | Click the ground, a chair, a bed or an instrument to walk there and sit or play |
| Camera | Left-drag = orbit, right-drag = turn character, wheel = zoom (all the way in = first person) |
| Jump / Dive | `Space` / `X` while swimming |
| Skills | Number keys `1`–`6` or the bottom bar |
| Chat | Bottom-right box (`/help` lists commands) |
| Play keys | Sit at the piano or organ: `A`–`;` white keys, `W`–`P` black keys, `Z`/`X` octave, `Tab` sustain. USB MIDI keyboards work in Chrome |

**Mobile**: left joystick to move (push to the edge to run), drag to look, tap ground or furniture to walk there, pinch to zoom.

**Handy commands**: `/sit` `/lie` `/stand` · emotes `/hi` `/laugh` `/clap` `/cheer` `/pray` `/dance` `/heart` · pets `/pet dog` `/pet duck` `/pet fairy` · `/music` `/piano` `/organ`

### Run locally
Requires Node.js 18+ (no dependencies to install).
```bash
npm start          # http://localhost:3000
```

### Deploy
```bash
npm run build      # outputs dist/
```
Upload `dist/` to any static host. It must be served over **HTTPS** (required by WebRTC and Web MIDI).

### Rooms
- Leave the room code empty to join the **public plaza**.
- Enter a code (4–16 letters or digits) to create a **private room** shared only with people using the same code. The code also acts as the connection password.
- If you deploy your own fork, change `APP_ID` in `net.js` so your rooms don't mix with other deployments.

### Privacy
No accounts, no database, no analytics, no API keys. Because the app is peer-to-peer, **participants in the same room can see each other's IP addresses**. Signaling uses Trystero's public relays.

---

## Tech
Vanilla JS (ES modules + import map, no bundler) · [Three.js](https://threejs.org/) 0.170 · [Trystero](https://github.com/dmotz/trystero) 0.27 · Web Audio API · Web MIDI API

## License
[MIT](./LICENSE)
