// 로컬 개발용 서버 (의존성 없음): 정적 파일 + 수록 음원 목록
// node server.js → http://localhost:3000
// 접속자 연결은 서버를 거치지 않는다 (net.js 참고). 배포는 npm run build 로 만든 dist/ 를 올린다.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const TRACKS_DIR = path.join(ROOT, 'audio', 'tracks');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
};

// audio/tracks/ 폴더에 음원을 넣기만 하면 LP 턴테이블 목록에 뜨게 한다
function sendTrackIndex(res) {
  const list = fs.existsSync(TRACKS_DIR)
    ? fs.readdirSync(TRACKS_DIR)
        .filter((f) => /\.(mp3|m4a|wav|ogg|opus)$/i.test(f))
        .sort()
        .map((file) => ({ file, title: path.basename(file, path.extname(file)).normalize('NFC') }))
    : [];
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(list));
}

function serveStatic(res, urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { res.writeHead(400).end('Bad request'); return; }
  const file = path.join(ROOT, path.normalize(decoded === '/' ? '/index.html' : decoded));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  // .git, .env 같은 숨김 파일·폴더와 node_modules 는 내보내지 않는다
  if (path.relative(ROOT, file).split(path.sep).some((seg) => seg.startsWith('.') || seg === 'node_modules')) { res.writeHead(404).end('Not found'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/audio/tracks/index.json') return sendTrackIndex(res);
  return serveStatic(res, url.pathname);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
