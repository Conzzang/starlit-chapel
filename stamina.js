// 달리기 스태미나 (내 화면에서만 계산한다. 상대에게 보내는 패킷에는 들어가지 않는다)
//  - 실제로 달리는 동안 줄고, 달리지 않는 모든 상태에서 다시 찬다.
//  - 바닥나면 걷기로 돌아가고, 일정량이 찰 때까지 달리기가 잠긴다
//    (조이스틱을 끝까지 밀고 있어도 달렸다 걸었다를 반복하지 않게).

// ===== 조정할 수 있는 수치 =====
export const STAMINA = {
  MAX_SECONDS: 7,        // 가득 찬 상태에서 쉬지 않고 달릴 수 있는 시간(초)
  REFILL_SECONDS: 7,     // 빈 상태에서 가득 찰 때까지 걸리는 시간(초)
  UNLOCK_RATIO: 0.3,     // 바닥난 뒤 이 비율(30%)까지 차야 다시 달릴 수 있다
};

export function createStamina() {
  let value = STAMINA.MAX_SECONDS; // 남은 달리기 시간(초)
  let locked = false;

  return {
    // running: 이번 프레임에 실제로 달렸는가
    update(dt, running) {
      if (running) {
        value = Math.max(0, value - dt);
        if (value <= 0) locked = true;
      } else {
        value = Math.min(STAMINA.MAX_SECONDS, value + dt * (STAMINA.MAX_SECONDS / STAMINA.REFILL_SECONDS));
      }
      if (locked && value >= STAMINA.MAX_SECONDS * STAMINA.UNLOCK_RATIO) locked = false;
    },
    canRun: () => !locked && value > 0,
    get ratio() { return value / STAMINA.MAX_SECONDS; },
    get seconds() { return value; },
    get locked() { return locked; },
    get full() { return value >= STAMINA.MAX_SECONDS - 1e-3; },
  };
}
