# 🌟 Starlit Chapel · 별빛 예배당

별이 빛나는 밤하늘 아래, 언덕 위 예배당과 정원을 친구들과 함께 걷는 **브라우저 3D 소셜 월드**입니다.
설치할 것도, 회원가입도, 서버 비용도 없습니다. 링크만 열면 PC와 모바일에서 바로 함께 놀 수 있어요.

A cozy **browser-based 3D social world**: walk around a hilltop chapel and garden under a starry sky with friends.
No install, no sign-up, no backend server. Open the link on desktop or mobile and you're in.

![별빛 예배당 게임 화면 — 예배당, 모닥불 광장, 2층 집과 수영장 / Starlit Chapel in-game screenshot](docs/screenshot.webp)

**목차 / Contents**
- [내 별빛 예배당 열기 · Get started](#-내-별빛-예배당-열기--get-started) — 설치 안내서 / install guide: [한국어](docs/INSTALL.ko.md) · [English](docs/INSTALL.en.md)
- [한국어 사용 설명서](#-한국어-사용-설명서)
- [English User Guide](#-english-user-guide)
- [개발자용 / For developers](#-개발자용--for-developers)

---

## 🚀 내 별빛 예배당 열기 · Get started

> 이 저장소에는 누구나 들어가는 공식 접속 주소가 없습니다. **나만의 사이트를 무료로 직접 만들어** 친구들에게 주소를 보내는 방식입니다. 코딩을 몰라도 됩니다.
> There's no official public server. **You host your own copy for free** and share the link. No coding needed.

| 방법 / Option | 이런 분께 / Best for | 필요한 것 / You need |
|---|---|---|
| 🤖 **AI에게 도움받기** / Ask an AI | 처음이라 막막할 때 / First-timers | ChatGPT · Claude · Gemini |
| 🌐 **인터넷에 올리기** / Put it online (Vercel) | 친구 · 가족과 함께 (휴대폰 OK) / Play with friends, phones too | 무료 Vercel 계정 / Free Vercel account |
| 💻 **내 컴퓨터에서 실행** / Run on my computer | 혼자 구경 / Just looking around | Node.js |

### 📖 단계별 설치 안내서 (완전 초보용) / Step-by-step guide
- 🇰🇷 **[한국어 설치 안내서 →](docs/INSTALL.ko.md)**
- 🇺🇸 **[English install guide →](docs/INSTALL.en.md)**

### ⚡ 1분 요약 / In a nutshell
1. **ZIP 내려받기 / Download**: https://github.com/Conzzang/starlit-chapel/archive/refs/heads/main.zip → 압축 풀기 / unzip
2. **인터넷에 올리기 / Put online**: [vercel.com](https://vercel.com/signup) 무료 가입 / free sign-up → **https://vercel.com/drop** 에 폴더를 끌어다 놓기 / drag the folder in → `○○○.vercel.app` 주소 완성 / your address is ready
3. **친구에게 보내기 / Share**: 주소와 (원하면) 방 코드를 보내기 / send the address and, optionally, a room code

> 🤖 **AI 도구(Claude Code · Codex · Gemini CLI)를 쓴다면 / Using a coding AI?** 이렇게 말하면 됩니다 / just say:
> "https://github.com/Conzzang/starlit-chapel 을 내 컴퓨터에 설치하고 실행해 줘. AGENTS.md를 따라 줘."
> AI가 읽는 설치 지침은 [AGENTS.md](AGENTS.md)에 있습니다. / The agent playbook lives in [AGENTS.md](AGENTS.md).

---

## 🇰🇷 한국어 사용 설명서

### 1. 처음 들어가기
1. 내가(또는 친구가) 만든 사이트 주소를 **Chrome 또는 Safari**에서 엽니다. 아직 사이트가 없다면 먼저 [설치 안내서](docs/INSTALL.ko.md)를 따라 만드세요.
   - 카카오톡 안에서 링크를 열었다면 오른쪽 아래 **⋯ → 다른 브라우저로 열기**를 눌러 주세요. 카카오톡 내장 브라우저에서는 실시간 접속이 잘 안 될 수 있습니다.
2. **닉네임**을 적습니다(최대 12자). 비워 두면 "방문자"가 됩니다.
3. **캐릭터**를 고릅니다. 별이 · 달이 · 로즈 · 민트 · 코코 · 구름이 6명 중 마음에 드는 친구를 누르세요.
4. **방 코드**(선택)
   - **비워 두면** 공개 광장으로 들어갑니다. 같은 사이트에 들어온 모든 사람과 만납니다.
   - 친구들끼리만 만나고 싶다면 **4~16자 코드**(영문·숫자)를 미리 정해서 다 같이 똑같이 입력하세요. 코드가 다르면 서로 보이지 않습니다.
5. **입장하기**를 누르면 모닥불 앞에서 시작합니다. 오른쪽 위 **"함께 있는 사람 N명"**에서 접속자 수를 볼 수 있어요.

> 💡 닉네임과 캐릭터는 브라우저에 기억되어, 다음에 들어올 때 그대로 채워집니다.

### 2. PC 조작법
| 하고 싶은 것 | 방법 |
|---|---|
| 걷기 | `W` `A` `S` `D` 또는 방향키 |
| 달리기 | `Shift`를 누른 채 이동, 또는 이동 키를 **빠르게 두 번** 누르기 |
| 원하는 곳으로 가기 | 땅을 **클릭**하면 그곳까지 자동으로 걸어갑니다 |
| 앉기 · 눕기 · 연주 | 의자 · 소파 · 침대 · 피아노 · 오르간을 **클릭**하면 걸어가서 바로 앉거나 눕습니다 |
| 둘러보기 | 마우스 **왼쪽 버튼 드래그** = 화면 회전 (캐릭터는 가던 방향 유지) |
| 캐릭터 방향 바꾸기 | 마우스 **오른쪽 버튼 드래그** |
| 앞으로 계속 걷기 | 마우스 왼쪽 + 오른쪽 버튼을 **동시에** 누르기 |
| 확대 · 1인칭 | 마우스 **휠**. 끝까지 당기면 1인칭 시점 |
| 점프 | `Space`. 공중에서 한 번 더 누르면 **2단 점프** |
| 하늘 날기(활공) | 2단 점프 후 `Space`를 **계속 누르고 있으면** 빛의 날개가 펼쳐져 천천히 내려옵니다 |
| 잠수 | 수영 중 `X` (또는 `C`, `Ctrl`) |
| 채팅 | `Enter`를 누르면 채팅창으로 이동, 입력 후 `Enter`로 전송 |
| 스킬 | 숫자키 `1` ~ `6` |
| 감정표현 | 왼쪽 아래 😊 버튼 |
| 조작 안내 보기 | 왼쪽 위 제목 옆 `?` 버튼 |

### 3. 모바일 조작법
- **이동**: 화면 왼쪽 아래 **조이스틱**을 밉니다. **끝까지 밀면 달리기**가 됩니다.
- **둘러보기**: 빈 화면을 손가락으로 드래그합니다.
- **원하는 곳으로 가기**: 땅이나 의자 · 침대 · 악기를 **톡** 누르면 알아서 걸어갑니다.
- **확대 · 1인칭**: 두 손가락으로 **핀치**합니다.
- **점프 · 잠수**: 화면 오른쪽 아래 **점프** 버튼, 물속에서는 **🫧 잠수** 버튼이 생깁니다.
- 가로 화면으로 돌리면 더 넓게 볼 수 있어요.

### 4. 화면 버튼 안내
| 위치 | 버튼 | 기능 |
|---|---|---|
| 위 가운데 | 나침반 · 시계 | 바라보는 방향과 현재 시각(KST) |
| 오른쪽 위 | 🙏 기도 올리기 | 짧은 기도문(40자)을 적으면 빛이 되어 하늘로 올라갑니다. 다른 사람에게도 보여요 |
| 오른쪽 위 | 🧭 / 🎥 | 시점 모드 전환. 🧭 자유 시점(기본) ↔ 🎥 캐릭터 등 뒤로 카메라가 자동으로 따라오는 모드 |
| 오른쪽 위 | 💿 | LP 턴테이블 열기 |
| 오른쪽 위 | 🔊 | 소리 켜기 / 끄기 |
| 왼쪽 아래 | 😊 | 감정표현 · 앉기 · 눕기 · 펫 패널 |
| 아래 가운데 | 1~6 칸 | 스킬 |
| 오른쪽 아래 | 대화창 | 채팅. "접기"로 작게 줄일 수 있어요 |

### 5. 월드 둘러보기
- **🔥 모닥불 광장** (시작 지점): 둥근 벤치와 바베큐 화로, 그 옆에 **LP 턴테이블 부스**가 있습니다.
- **⛪ 예배당** (북쪽): 나무 장의자와 **파이프 오르간**. 안에 들어가면 소리가 홀처럼 울립니다.
- **🏠 2층 집** (동쪽)
  - 1층: 벽난로, 거실 소파, 주방 홈바와 스툴, **피아노**
  - 2층: **2인용 침대**(두 사람이 나란히 누울 수 있어요), 라운지 소파, 발코니 전망 의자
- **🏊 수영장** (남동쪽): 선베드와 파라솔, 계단으로 물에 들어갈 수 있고, **물속 벤치**에도 앉을 수 있습니다.
- **🌊 강 · 숲 · 꽃밭**: 언덕 아래를 산책해 보세요. 반딧불과 별빛이 반겨 줍니다.

### 6. 할 수 있는 것들
**🪑 앉기 · 눕기**
- 의자나 소파, 벤치를 클릭하면 앉습니다. 걷거나 점프하면 일어나요.
- 야외에서 `/눕기`를 하면 잔디에 누워 별을 보는 **"별멍"** 모드가 됩니다.

**🏊 수영**
- 수영장 계단으로 들어가면 자동으로 수영 자세가 됩니다.
- `X` 또는 🫧 버튼으로 잠수할 수 있습니다. 숨은 **25초**까지 참을 수 있어요(화면에 숨 게이지가 나와요).

**🏃 달리기 게이지**
- 쉬지 않고 **7초**까지 달릴 수 있습니다. 다 쓰면 잠깐 걸으며 쉬어야 다시 달릴 수 있어요.

**😊 감정표현** (😊 버튼 또는 채팅 명령어)
- 👋 인사, 😄 웃음, 👏 박수, 🎉 환호, 🙏 기도, 💃 춤, 💖 하트

**✨ 스킬** (숫자키 1~6 또는 아래 칸)
| 키 | 스킬 | 효과 |
|---|---|---|
| 1 | 🕊️ 축복의 빛 기둥 | 하늘에서 빛 기둥이 내려옵니다 |
| 2 | ✨ 별빛 점멸 | 바라보는 방향으로 순간이동합니다 |
| 3 | 🎆 밤하늘 불꽃놀이 | 하늘에 불꽃이 터집니다 |
| 4 | 💠 평안의 성역 | 발밑에 빛나는 마법진이 펼쳐집니다 |
| 5 | 🔥 모닥불 피우기 | 그 자리에 모닥불을 피웁니다 |
| 6 | 🌠 별똥별 소원 | 별똥별이 떨어집니다 |

**🐶 펫**: 강아지 · 오리 · 반딧불 요정 중 하나를 데리고 다닐 수 있어요. 주인을 따라다니고, 앉으면 옆에 앉고, 물에도 같이 들어갑니다.

**💿 LP 턴테이블 (함께 듣는 음악)**
- 💿 버튼이나 모닥불 옆 턴테이블을 클릭해 엽니다.
- 목록에서 곡을 고르면 **방 안의 모두에게 같은 곡이 같은 타이밍으로** 재생됩니다. 누구나 DJ가 될 수 있어요.
- 기본으로 오리지널 3곡과 고전 캐롤 5곡이 들어 있습니다.
- 내 컴퓨터의 음악 파일을 창에 **끌어다 놓으면** 실시간으로 다 같이 들을 수 있습니다. 직접 권리가 있는 음원만 사용해 주세요.
- 턴테이블에서 멀어지면 소리가 작아지고, 좌우 위치에 따라 소리 방향도 바뀝니다.

**🎹 피아노 · 오르간 연주**
- 피아노(집 1층)나 오르간(예배당)을 클릭해 앉으면 건반 창이 열립니다.
- 키보드로 연주할 수 있어요.
  - `A` `S` `D` `F` `G` `H` `J` `K` `L` `;` → 흰 건반
  - `W` `E` `T` `Y` `U` `O` `P` → 검은 건반
  - `Z` / `X` → 옥타브 내리기 / 올리기, `Tab` → 페달
- 화면의 건반을 직접 눌러도 됩니다(모바일 가능).
- **Chrome**에서는 컴퓨터에 연결한 **USB MIDI 건반**도 자동으로 인식합니다.
- 내 연주는 **같은 방의 모두에게 실시간으로 들립니다**. 함께 합주해 보세요!

### 7. 채팅 명령어
채팅창에 `/`로 시작하는 명령어를 입력하면 바로 실행됩니다. 전체 목록은 `/도움말`.

| 명령어 | 기능 |
|---|---|
| `/도움말` | 명령어 목록 보기 |
| `/앉기` `/눕기` `/일어서기` | 포즈 (가까운 의자 · 침대가 있으면 그곳에) |
| `/인사` `/웃음` `/박수` `/환호` `/기도` `/춤` `/하트` | 감정표현 |
| `/펫 강아지` `/펫 오리` `/펫 요정` `/펫 해제` | 펫 부르기 · 보내기 |
| `/스킬` | 스킬 목록 보기 |
| `/음악` | LP 턴테이블 열기 |
| `/피아노` `/오르간` | 악기 앞으로 이동해서 연주하기 |
| `/자동시점` | 등 뒤 자동 시점 켜기 · 끄기 |
| `/시점` | 1인칭 · 3인칭 전환 방법 안내 |

### 8. 자주 묻는 질문
- **친구가 안 보여요.** 모두 **같은 사이트 주소**로 들어왔는지, 방 코드가 **똑같은지**(대소문자 무관) 확인하세요. 회사·학교 와이파이처럼 P2P 연결을 막는 네트워크에서는 연결이 안 될 수 있어요. 이럴 땐 휴대폰 데이터로 시도해 보세요.
- **소리가 안 나요.** 오른쪽 위 🔊 버튼을 확인하세요. 아이폰은 무음 스위치가 켜져 있으면 소리가 나지 않을 수 있어요.
- **화면이 버벅여요.** 다른 탭을 닫고, 가능하면 Chrome이나 Safari 최신 버전을 사용하세요.
- **"버전이 다르다"는 안내가 떠요.** 새 버전이 나온 것이니 페이지를 새로고침하세요.

### 9. 개인정보 안내
- 회원가입, 서버 저장, 광고, 분석 도구가 **없습니다**. 닉네임과 설정은 내 브라우저에만 저장됩니다.
- 채팅과 음악은 서버를 거치지 않고 **참가자끼리 직접** 주고받으며, 어디에도 기록되지 않습니다.
- P2P 방식이라 **같은 방 참가자에게 서로의 IP 주소가 보일 수 있습니다.** 모르는 사람과 만나기 싫다면 방 코드를 쓰세요.
- 마이크와 카메라는 사용하지 않습니다.

---

## 🇺🇸 English User Guide

### 1. Getting started
1. Open your (or a friend's) hosted copy in **Chrome or Safari**. No site yet? Follow the [install guide](docs/INSTALL.en.md) first. In-app browsers (e.g. KakaoTalk) may block real-time connections. Use "Open in browser".
2. Enter a **nickname** (up to 12 characters).
3. Pick one of six **characters**.
4. **Room code** (optional)
   - **Leave it empty** to join the public plaza with everyone on the site.
   - To meet only friends, agree on a **4–16 character code** (letters and digits) and all enter the same one.
5. Press **Enter (입장하기)**. You spawn by the campfire. The top-right counter shows how many people are here.

### 2. Desktop controls
| Action | Input |
|---|---|
| Walk | `W` `A` `S` `D` or arrow keys |
| Run | Hold `Shift`, or **double-tap** a move key |
| Go somewhere | **Click** the ground to walk there automatically |
| Sit / lie / play | **Click** a chair, sofa, bed, piano or organ |
| Look around | **Left-drag** |
| Turn your character | **Right-drag** |
| Keep walking forward | Hold **left + right** mouse buttons |
| Zoom / first person | Mouse **wheel**. Zoom all the way in for first person |
| Jump | `Space`. Press again mid-air to **double jump** |
| Glide | After a double jump, **hold** `Space` to spread wings of light |
| Dive | `X` (or `C`, `Ctrl`) while swimming |
| Chat | `Enter` to focus chat, type, `Enter` to send |
| Skills | Number keys `1`–`6` |
| Emotes | 😊 button (bottom-left) |

### 3. Mobile controls
- **Move** with the bottom-left joystick. Push it to the edge to run.
- **Drag** the screen to look around. **Tap** the ground or furniture to walk there.
- **Pinch** to zoom. Use the **Jump** and **🫧 Dive** buttons on the right.

### 4. On-screen buttons
- **Top center**: compass and clock (KST)
- **🙏 Prayer**: write a short prayer (40 characters). It rises into the sky as light, visible to everyone.
- **🧭 / 🎥**: switch between free camera (default) and auto-follow camera
- **💿**: LP turntable · **🔊**: sound on/off
- **😊**: emotes, poses and pets · **1–6**: skills · **chat box**: bottom-right

### 5. The world
- **🔥 Campfire plaza** (spawn) with round benches and the **LP turntable booth**
- **⛪ Chapel** (north) with pews and a **pipe organ**
- **🏠 Two-story house** (east)
  - Ground floor: fireplace, sofa, kitchen bar, **piano**
  - Upstairs: a **double bed** for two, a lounge and a balcony
- **🏊 Pool** (southeast) with sunbeds, steps and **underwater benches**
- **🌊 River, forest and flower fields** around the hill

### 6. Things to do
- **Sit and lie down**: click any seat. Use `/lie` outdoors to stargaze.
- **Swim and dive**: you can hold your breath for **25 s**.
- **Run**: up to **7 s** of continuous running, then it refills.
- **Emotes**: hi, laugh, clap, cheer, pray, dance, heart.
- **Skills (1–6)**
  1. Pillar of light
  2. Blink (teleport forward)
  3. Fireworks
  4. Sanctuary circle
  5. Campfire
  6. Shooting star
- **Pets**: a dog, a duck or a firefly fairy follows you, sits with you and swims with you.
- **LP turntable**
  - Pick a song and everyone in the room hears it **in sync**. Anyone can DJ.
  - It includes 3 originals and 5 public-domain carols.
  - Drag your own audio file into the window to stream it live (use only audio you have rights to).
- **Piano and organ**
  - Sit down to open the keyboard. Use `A`–`;` for white keys, `W`–`P` for black keys, `Z`/`X` for octave and `Tab` for sustain.
  - Chrome supports USB MIDI keyboards.
  - Everyone in the room hears you play.

### 7. Chat commands
Type `/help` for the full list.

| Command | Action |
|---|---|
| `/sit` `/lie` `/stand` | Poses |
| `/hi` `/laugh` `/clap` `/cheer` `/pray` `/dance` `/heart` | Emotes |
| `/pet dog` `/pet duck` `/pet fairy` `/pet off` | Pets |
| `/skill` | List skills |
| `/music` | Open the turntable |
| `/piano` `/organ` | Walk to an instrument and play |
| `/autofollow` | Toggle the auto-follow camera |

### 8. FAQ
- **Can't see my friends?** Make sure everyone opened the same site address and used an identical room code. Some office or school networks block P2P, so try mobile data.
- **No sound?** Check the 🔊 button and your phone's silent switch.
- **"Version mismatch" notice?** A new version is out. Refresh the page.

### 9. Privacy
- No accounts, no server storage, no ads, no analytics.
- Chat and music go directly between participants and are never recorded.
- Because it's peer-to-peer, **people in the same room can see each other's IP addresses**. Use a room code to meet only people you know.
- No microphone or camera access.

---

## 🛠 개발자용 / For developers

### 실행 / Run locally
Node.js 18 이상만 있으면 됩니다. 외부 패키지 설치는 필요 없습니다. / Requires Node.js 18+ (no dependencies).
```bash
npm start          # http://localhost:3000
```
- `?debug=1` → FPS · 드로우콜 표시 / show FPS and draw calls
- `?testroom=이름` (localhost 전용) → 분리된 시험 방 / isolated test room (localhost only)

### 배포 / Deploy
```bash
npm run build      # dist/
```
`dist/` 폴더를 GitHub Pages, Netlify, Vercel, Cloudflare Pages 같은 정적 호스팅에 올리면 됩니다. WebRTC 때문에 **HTTPS**가 필요합니다.
Upload `dist/` to any static host. **HTTPS** is required.

### 커스터마이즈 / Customize
- **캐릭터 추가 / Add a character**: `avatars.js`의 `AVATAR_PRESETS`에 한 줄을 추가합니다. 모자는 `beanie`, `cap`, `bow`, `ears`, `hair`, `halo` 중에서 고릅니다. / Add a line to `AVATAR_PRESETS` and pick one of those hats.
- **음악 추가 / Add music**: `audio/tracks/` 폴더에 mp3, m4a, wav, ogg, opus 파일을 넣습니다. / Drop audio files into `audio/tracks/`.
- **세계 분리 / World separation**: `net.js`의 `APP_ID`에 사이트 주소(호스트)가 자동으로 붙어서, 배포한 사이트마다 따로 분리됩니다. 따로 고칠 필요가 없습니다. / `APP_ID` in `net.js` includes the site's hostname, so every deployment is automatically its own world.

### 기술 / Tech
Vanilla JS (ES modules + import map, no bundler) · [Three.js](https://threejs.org/) 0.170 · [Trystero](https://github.com/dmotz/trystero) 0.27 (WebRTC P2P) · Web Audio API · Web MIDI API

### 라이선스 / License
[MIT](./LICENSE)
