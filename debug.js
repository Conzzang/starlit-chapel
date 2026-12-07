// 주소에 ?debug=1 을 붙였을 때만 뜨는 작은 성능 표시: FPS, 드로우콜, 삼각형 수
export function createDebugHud(renderer) {
  if (new URLSearchParams(window.location.search).get('debug') !== '1') return null;
  const el = document.createElement('div');
  el.id = 'debug-hud';
  el.style.cssText = 'position:fixed;left:8px;top:42%;z-index:60;padding:5px 8px;border-radius:6px;' +
    'font:11px/1.35 ui-monospace,Menlo,monospace;color:#9effa8;background:rgba(0,0,0,.6);pointer-events:none;white-space:pre';
  document.body.append(el);
  let frames = 0, last = performance.now();
  return {
    // 매 프레임, renderer.render() 직후에 부른다 (renderer.info 는 렌더할 때마다 새로 집계된다)
    update(extra = '') {
      frames++;
      const now = performance.now();
      if (now - last < 500) return;
      const fps = (frames * 1000) / (now - last);
      frames = 0; last = now;
      const { calls, triangles } = renderer.info.render;
      el.textContent = `FPS ${fps.toFixed(0)}\n드로우콜 ${calls}\n삼각형 ${triangles.toLocaleString()}${extra ? `\n${extra}` : ''}`;
    },
  };
}
