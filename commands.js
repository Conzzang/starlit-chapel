// 채팅 명령어: "/"로 시작하는 입력을 채팅으로 보내지 않고 명령으로 처리한다.
// 다른 모듈(감정표현, 포즈, 나중의 스킬 등)이 register 로 명령을 추가한다.

// notify(text): 본인에게만 보이는 안내를 띄우는 함수
export function createCommands({ notify }) {
  const byName = new Map();
  const entries = [];

  const api = {
    // { names: ['앉기', 'sit'], help: '가까운 의자에 앉기', run(arg) {} }
    register(entry) {
      entries.push(entry);
      for (const name of entry.names) byName.set(name.toLowerCase(), entry);
    },
    // "/명령어 인자" 한 줄을 실행한다. 모르는 명령어는 본인에게만 안내한다.
    run(text) {
      const body = text.replace(/^\/+/, '').trim();
      const space = body.indexOf(' ');
      const name = (space < 0 ? body : body.slice(0, space)).toLowerCase();
      const arg = space < 0 ? '' : body.slice(space + 1).trim();
      if (!name) { notify('명령어를 입력해 주세요. 목록은 /도움말'); return; }
      const entry = byName.get(name);
      if (!entry) { notify(`"/${name}" 은(는) 없는 명령어예요. 목록은 /도움말`); return; }
      entry.run(arg);
    },
    helpLines() {
      return entries.filter((e) => e.help).map((e) => `/${e.names[0]} — ${e.help}`);
    },
  };

  api.register({
    names: ['도움말', '도움', '명령어', 'help', '?'],
    help: '명령어 목록 보기',
    run() { for (const line of api.helpLines()) notify(line, { toast: false }); },
  });
  return api;
}
