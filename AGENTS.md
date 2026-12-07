# AGENTS.md — Instructions for AI coding agents

This file is for AI agents (Claude Code, Codex, Gemini CLI, Cursor, etc.) working in this repository.
Most people who ask you to set up Starlit Chapel are **not developers**. They often found this project through a link and asked an AI to "install it". Follow the playbook below.

## How to talk to the user
- Reply in the user's language. If they write in Korean, answer in Korean.
- Use plain words. Avoid jargon, or explain it in one short phrase ("a terminal is a text window where you type commands").
- Do one step at a time and say what you are about to do before you do it.
- When the user must act (log in, click Allow, install something that needs their password), tell them exactly which button to press and wait for them to say "done".
- Never ask for, read, store or type passwords, verification codes, API keys or tokens. The user always logs in themselves in their own browser.

## Setup playbook

### 0. Ask two questions first
1. Mac or Windows? (Check it yourself if you can: `uname` / `ver`.)
2. Goal: **A)** look around alone on this computer, or **B)** put it online so friends and family can join (including phones)?
   - If they're unsure, recommend **B** when they want to play with other people.

### 1. Get the code
- If you are not already inside this repository, download it:
  - With git: `git clone https://github.com/Conzzang/starlit-chapel.git`
  - Without git: download and unzip https://github.com/Conzzang/starlit-chapel/archive/refs/heads/main.zip
- The project root is the folder that contains `index.html`.

### 2. Check Node.js (needed for A, and for the B command option)
- Run `node -v`. Any version 18 or newer is fine.
- If it's missing, don't silently install system software. Explain that Node.js is a free program from https://nodejs.org and ask the user to install the **LTS** version (or offer a package-manager install and ask first). After installing, open a new terminal session.

### Goal A: run locally
1. In the project root, run `npm start`. There are no dependencies, so there's no need for `npm install`. Run it in the background or a separate terminal, because it keeps running.
2. Tell the user to open http://localhost:3000 (open it for them if you can).
3. Explain:
   - Opening two browser tabs is a quick way to try multiplayer alone.
   - The address only works on this computer.
   - `Ctrl + C` stops it.
- If port 3000 is busy, use `PORT=3100 npm start` on macOS/Linux, or `set PORT=3100&& npm start` on Windows cmd (no space before `&&`).

### Goal B: deploy to Vercel (free)
Deploying publishes a website, so **confirm with the user before you deploy.**
- **Easiest for non-technical users (no terminal)**:
  1. They create a free **Hobby** account at https://vercel.com/signup.
  2. They open https://vercel.com/drop and drag the folder that contains `index.html` onto the page.
  3. Guide them through it step by step.
- **If you can run commands**:
  1. In the project root, run `npx vercel@latest --prod --yes`.
  2. If the CLI asks the user to log in, they complete it themselves in the browser. Never handle tokens.
  3. `vercel.json` already sets the build (`npm run build` → `dist/`), so don't change project settings.
- Afterwards, give them the production URL (`https://<name>.vercel.app`) and explain:
  - Everyone must open the **same address** to meet. Each site address is automatically its own separate world (see `APP_ID` in `net.js`).
  - An optional **room code** (4–16 letters or digits) creates a private room shared only by people who enter the same code.
  - Preview URLs may show a Vercel login page. Share the production domain instead.
  - To update: run the same command again (CLI), or drag the new folder onto the existing project in the Vercel dashboard (Drop). Dropping on vercel.com/drop again creates a new address.

### Troubleshooting
- `npm: command not found` / `'npm' is not recognized` → Node.js isn't installed or the terminal predates the install.
- `EADDRINUSE` → the server is already running. Use the open one or change `PORT`.
- Friends can't see each other → different address or room code, or a network that blocks WebRTC P2P (suggest mobile data).

## Project facts (for code changes)
- Vanilla JS ES modules loaded via an import map in `index.html` (Three.js 0.170 and Trystero 0.27 from the jsDelivr CDN). There is no bundler and no npm dependencies.
- `server.js` is a dependency-free local static server. `scripts/build.js` copies page files into `dist/` for deployment.
- Multiplayer is WebRTC P2P via Trystero (`net.js`). If you change the packet format, bump `PROTOCOL_VERSION`.
- Characters (`avatars.js`) and pets (`pets.js`) are procedural Three.js meshes. Add characters by appending to `AVATAR_PRESETS`.
- Comments are in Korean. Keep that style when editing existing files.
- Never add secrets, API keys, personal data or tracking to this repository.
