# Starlit Chapel Install Guide (for complete beginners)

[한국어](./INSTALL.ko.md) · [Back to README](../README.md)

This guide is written for people who **don't usually work with computers**.
Go slowly, one step at a time. If you get stuck, **take a screenshot and show it to an AI chatbot** (ChatGPT, Claude or Gemini). That fixes most problems.

---

## First: what do you want to do?

| I want to… | Do this | Time |
|---|---|---|
| 🧑‍🤝‍🧑 **Play with friends or family** (phones too) | [Option 2. Put it online](#option-2-put-it-online-and-play-with-friends-vercel) | ~10 min |
| 👀 **Just look around on my own computer** | [Option 1. Run on my computer](#option-1-run-it-on-your-computer) | ~10 min |
| 🤖 **Have an AI walk me through it** | [Option 0. Get help from an AI](#option-0-get-help-from-an-ai-easiest) | as you chat |

> 💡 **Good to know**
> - It's free, and it doesn't need a server.
> - There is no official public game address. **You create your own address.**
> - **Never share your passwords or verification codes** with an AI or anyone else. Always log in yourself.

---

## Option 0. Get help from an AI (easiest)

### 0-1. Ask a chat AI (ChatGPT, Claude, Gemini)
1. Open the AI chat you normally use: https://chatgpt.com, https://claude.ai or https://gemini.google.com.
2. **Copy everything** in the gray box below. The 📋 button in its top-right corner copies it all at once.
3. **Paste** it into the chat (Mac `Cmd + V`, Windows `Ctrl + V`) and send it.
4. The AI will ask you questions one at a time. Answer them and follow along.

```text
Hi! I'm a complete beginner with computers.
I want to set up a free, open-source browser 3D game called "Starlit Chapel".
Please guide me from start to finish using the information below.

[About the game]
- Repository: https://github.com/Conzzang/starlit-chapel
- ZIP download: https://github.com/Conzzang/starlit-chapel/archive/refs/heads/main.zip
- Unzipping creates a "starlit-chapel-main" folder that contains index.html.
  (On Windows there may be a second folder with the same name inside it. The real folder is the one that contains index.html.)
- It's a static website. It needs no server and no database. Friends who enter the same room code meet in a private room.

[Option 1: run it only on my computer]
- Install the Node.js LTS version from https://nodejs.org.
- Open a terminal (Command Prompt "cmd" on Windows) in the folder that contains index.html and type "npm start".
- Open http://localhost:3000 in a browser. This address only works on my own computer.

[Option 2: put it online and play with friends]
- Use the free service Vercel. Create a free (Hobby) account at https://vercel.com.
- Open https://vercel.com/drop and drag the folder that contains index.html onto the page. That creates a web address.
- If that doesn't work, install Node.js and run "npx vercel@latest --prod --yes" in that folder instead.
- Send the finished address (like something.vercel.app) to friends. Everyone must use the same address to meet.

[Please follow these rules]
1. First, ask whether my computer is a Mac or Windows.
2. Then ask whether I want to "look around alone on my computer" or "put it online to play with friends".
3. Give me one step at a time. Move on only after I say "done".
4. Explain which button to press and where to look, simply enough for a grandparent to follow.
5. Show each command separately so it's easy to copy, and remind me to press Enter afterward.
6. Never ask for my passwords, verification codes or tokens. I'll log in myself.
7. If there's an error, ask me for a screenshot.
```

> ⚠️ AI can make mistakes. If its instructions differ from this guide, trust this guide.

### 0-2. Let an AI do it on your computer (Claude Code, etc.)
**Coding AI tools** such as Claude Code, Codex and Gemini CLI can download and run things on your computer for you.
The easiest one to start with is the **Claude desktop app** (https://claude.ai/download), using its **Code** tab.

Open the tool, copy the text below and send it.

```text
Please download https://github.com/Conzzang/starlit-chapel and run it on my computer.
I'm a beginner, so please explain things simply.
After downloading, follow the instructions in the repository's AGENTS.md.
Ask me before putting anything online (deploying).
```

- If the AI asks "May I run this command?", read it and approve it.
- If a login window appears, **log in yourself**.

---

## Option 1. Run it on your computer

> The address this creates (`localhost`) **only works on your own computer**. To play with friends, see [Option 2](#option-2-put-it-online-and-play-with-friends-vercel).

### Step 1. Install Node.js (once)
Node.js is a free program that runs the game on your computer.
1. Go to https://nodejs.org.
2. Click the big **"LTS"** button to download the installer.
3. Open the downloaded file.
   - **Mac**: open the `.pkg` file and click **Continue → Continue → Agree → Install**. Type your Mac password yourself if asked.
   - **Windows**: open the `.msi` file, click **Next** until the end, then **Install → Finish**.

### Step 2. Download the game
1. Click this link and the ZIP downloads right away:
   **https://github.com/Conzzang/starlit-chapel/archive/refs/heads/main.zip**
2. Unzip it.
   - **Mac**: double-click `starlit-chapel-main.zip` in your **Downloads** folder. Safari sometimes unzips it for you. You should see a `starlit-chapel-main` folder.
   - **Windows**: in **Downloads**, right-click the ZIP → **Extract All** → **Extract**.

### Step 3. Start it

**🍎 Mac**
1. Press `Cmd + Space`, type **Terminal** and press `Enter`. A window with only text opens.
2. Copy this line, paste it into Terminal (`Cmd + V`) and press `Enter`:
   ```bash
   cd ~/Downloads/starlit-chapel-main
   ```
   - If you see `No such file or directory`, the folder is somewhere else. Type `cd ` (with **one space** after it), drag the `starlit-chapel-main` folder from Finder into the Terminal window, then press `Enter`.
3. Paste this line and press `Enter`:
   ```bash
   npm start
   ```

**🪟 Windows**
1. Open the unzipped folder and go into the folder where you can **see `index.html`**. If there's a folder with the same name inside, go into that one.
2. Click once on the **address bar** at the top of the window (where the folder path is shown).
3. Delete the text, type `cmd` and press `Enter`. A black window (Command Prompt) opens.
4. Type this and press `Enter`:
   ```bat
   npm start
   ```
5. If a "Windows Security / Firewall" window appears, click **Allow**.

### Step 4. Open the game
1. When you see `http://localhost:3000`, it worked.
2. Open Chrome or Safari and type **localhost:3000** in the address bar.
3. Pick a nickname and a character, then press **입장하기 (Enter)**. 🎉
   - **Test multiplayer alone**: open a second tab with the same address. You'll see both characters.

### Stop and restart
- **Stop**: click the terminal (black window) and press `Ctrl + C`, or close the window.
- **Restart**: repeat from Step 3. You don't need Steps 1–2 again.

### If something goes wrong
| You see | Fix |
|---|---|
| `command not found: npm` / `'npm' is not recognized` | Node.js isn't installed, or the window was opened before installing. Redo Step 1, then close and reopen the terminal. |
| `EADDRINUSE` | It's already running. Close other terminal windows, or just open localhost:3000. |
| `ENOENT ... package.json` | You're in the wrong folder. Run it in the folder that contains `index.html`. |

---

## Option 2. Put it online and play with friends (Vercel)

**Vercel** is a service that puts websites online for free.
**Drag the game folder** onto it and you get your own address like `something.vercel.app`. Send that address to your friends.

### Step 1. Download the game
Same as [Option 1, Step 2](#step-2-download-the-game). Download the ZIP and **unzip it**.

### Step 2. Create a free Vercel account
1. Go to https://vercel.com/signup.
2. When asked about a plan, choose **Hobby** (personal, free).
3. Sign up the easy way, e.g. **Continue with Google**.
   - You can upload without an account, but then **the site disappears after a while**. Please sign up.

### Step 3. Drag and drop
1. While logged in, open **https://vercel.com/drop**.
2. Put your folder window and browser window side by side.
3. **Drag the folder that contains `index.html`** into the middle of the browser page.
   - On Windows, if there are two folders with the same name, drag the **inner** one.
4. Wait for the upload to finish. It usually takes 1–2 minutes.
5. You'll get an address like `https://something.vercel.app`. Click it and check that the game opens. 🎉

### Step 4. Send it to friends
1. Copy the address and send it by text or chat.
2. To meet only your group, also agree on a **room code**.
   > Example: "Starlit Chapel: https://xxxx.vercel.app / room code: `ourhome2026` (type it in the room code box when you enter)"
3. Links opened inside chat apps may use an in-app browser. Ask friends to choose **Open in Safari/Chrome**.

> 🔒 **Your site never mixes with other people's copies.** Each site address automatically becomes its own world.
> That's also why **everyone must use the same address** to meet.

### If drag-and-drop doesn't work: upload with a command
1. Install Node.js as in [Option 1, Step 1](#step-1-install-nodejs-once).
2. Open a terminal in the game folder as in [Option 1, Step 3](#step-3-start-it). Don't type `npm start`.
3. Paste this and press `Enter`:
   ```bash
   npx vercel@latest --prod --yes
   ```
   - If you see `Need to install the following packages ... Ok to proceed? (y)`, type `y` and press `Enter`.
   - If it asks you to log in and a browser opens, **log in yourself** with the account from Step 2 and approve.
4. After 1–2 minutes, an address like `Production: https://something.vercel.app` appears. Done!

### Updating later
- **If you used drag-and-drop**: open your project at https://vercel.com/dashboard and drag the new folder onto that project page. The new version goes to the same address. (Dropping on vercel.com/drop again creates a **new** address.)
- **If you used the command**: run `npx vercel@latest --prod --yes` again in the same folder.
- If friends see a "version mismatch" notice after an update, ask them to **refresh** the page.

### If something goes wrong
| Problem | Fix |
|---|---|
| The address shows a Vercel login page | You opened a preview address. Use the short address under **Domains** on your project page. |
| Friends can't see each other | Check that ① everyone uses the **same address** and ② the **same room code**. ③ Work or school Wi-Fi may block P2P, so try mobile data. |
| My site disappeared | Uploads made without an account expire. Sign up and upload again. |
| Does it cost money? | The Hobby plan is free for personal, non-commercial use. The game uses very little bandwidth because there's no server. |

---

## Privacy and safety
- No accounts, no server storage, no ads, no analytics.
- People in the same room connect directly (P2P), so **they may see each other's IP addresses**. Use a room code to meet only people you know.
- Audio you stream from the turntable is heard live by everyone in the room. **Only use audio you have the rights to.**
