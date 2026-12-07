// 배포용 빌드: 브라우저가 쓰는 파일만 dist/ 에 모으고 수록 음원 목록을 만든다. (외부 의존성 없음)
// 사용법: npm run build
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// 서버·빌드 스크립트를 뺀, 최상위의 페이지 파일들
const pageFiles = fs.readdirSync(ROOT).filter((name) => /\.(html|js|css)$/.test(name) && name !== 'server.js');
for (const name of pageFiles) fs.copyFileSync(path.join(ROOT, name), path.join(DIST, name));

// audio/tracks/ 에 넣어 둔 음원 파일(.mp3, .m4a, .wav, .ogg, .opus)이 있으면 dist/audio/tracks/ 로 복사하고 목록을 만든다
const tracksSrcDir = path.join(ROOT, 'audio', 'tracks');
const tracksDistDir = path.join(DIST, 'audio', 'tracks');
fs.mkdirSync(tracksDistDir, { recursive: true });
const audioFiles = fs.existsSync(tracksSrcDir)
  ? fs.readdirSync(tracksSrcDir).filter((f) => /\.(mp3|m4a|wav|ogg|opus)$/i.test(f)).sort()
  : [];
const trackIndex = audioFiles.map((file, idx) => {
  const ext = path.extname(file).toLowerCase();
  const safeFile = `track-${idx + 1}${ext}`;
  const title = path.basename(file, path.extname(file)).normalize('NFC');
  fs.copyFileSync(path.join(tracksSrcDir, file), path.join(tracksDistDir, safeFile));
  return { file: safeFile, title };
});
fs.writeFileSync(path.join(tracksDistDir, 'index.json'), JSON.stringify(trackIndex));

console.log(`dist/ 준비 완료: 페이지 파일 ${pageFiles.length}개, 수록 음원 ${trackIndex.length}곡`);
