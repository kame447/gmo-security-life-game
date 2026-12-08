/**
 * 中学の公園で、ハルとキャッチボールをする操作画面。ボールがハルから飛んでくるので、
 * グローブの位置に近づいたところで「キャッチ！」を押す（クリック・タップ・Space・Enter）。
 * 5球で終わり、早すぎても遅すぎても叱らず、次の球に進む。成功数は報酬に影響しない。
 * 終えたところで選択 ID（catch）を渡す。
 */
import { JH_PARK_CATCH_ID } from './jh-park-project';
import './jh-park-catch-controls.css';

export const CATCH_THROWS = 5;
/** ボールがハルの手からグローブに届くまで。 */
export const CATCH_FLIGHT_MS = 1700;
/** 飛行時間のこの割合より前に押すと「早い」。以降は、届いたあとの猶予まで「キャッチ」。 */
export const CATCH_FROM = 0.5;
export const CATCH_GRACE_MS = 300;
export const CATCH_REST_MS = 900;
export type CatchResult = 'caught' | 'early' | 'missed';

/** 投げてからの経過時間で、押したときの結果を決める。 */
export function judgeCatch(elapsedMs: number): CatchResult {
  if (elapsedMs < CATCH_FLIGHT_MS * CATCH_FROM) return 'early';
  return elapsedMs <= CATCH_FLIGHT_MS + CATCH_GRACE_MS ? 'caught' : 'missed';
}

const MESSAGES: Readonly<Record<CatchResult, string>> = {
  caught: 'ナイスキャッチ！',
  early: 'ボールはまだ遠かったね。次はもう少し引きつけよう。',
  missed: 'おしい！ ボールが転がっていった。ハルが拾いに行く。',
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label: string, action: () => void): HTMLButtonElement {
  const node = element('button', label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function renderCatchball(container: HTMLElement, choose: (choiceId: string) => void): boolean {
  let committed = false;
  let thrown = 0;
  let caught = 0;
  let flightStart: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const root = element('section', undefined, 'park-project park-catch');
  const field = element('div', undefined, 'park-catch-field');
  const zone = element('span', undefined, 'park-catch-zone');
  zone.style.left = (CATCH_FROM * 100) + '%';
  const ball = element('span', undefined, 'park-catch-ball');
  ball.hidden = true;
  field.append(element('span', 'ハル', 'park-catch-haru'), zone, element('span', '自分', 'park-catch-you'), ball);
  const status = element('p', 'ハルとキャッチボール。ボールがグローブに近づいたら「キャッチ！」を押そう。', 'park-catch-message');
  status.setAttribute('role', 'status');
  const count = element('p', undefined, 'park-catch-count');
  const act = button('投げてもらう', () => press());
  act.dataset.catchAction = 'true';
  act.dataset.lifeChoiceInitialFocus = 'true';
  const done = button('ひと休みする', () => {
    if (committed || thrown < CATCH_THROWS) return;
    committed = true;
    stop();
    choose(JH_PARK_CATCH_ID);
  });
  done.dataset.choiceId = JH_PARK_CATCH_ID;
  done.disabled = true;
  const defer = button('今日はまた今度', () => {
    if (committed) return;
    committed = true;
    stop();
    choose('later');
  });
  defer.dataset.choiceId = 'later';
  const footer = element('div', undefined, 'park-catch-footer');
  footer.append(done, defer);
  root.append(field, status, count, act, footer);
  container.replaceChildren(root);
  updateCount();

  function stop(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    flightStart = undefined;
  }

  function updateCount(): void {
    count.textContent = `投げ合い ${thrown}/${CATCH_THROWS}　キャッチ ${caught}`;
  }

  function place(progress: number): void {
    const p = Math.min(1, progress);
    ball.style.left = (p * 100) + '%';
    ball.style.bottom = (8 + 36 * Math.sin(Math.PI * p)) + 'px';
  }

  function throwBall(): void {
    timer = undefined;
    if (committed || thrown >= CATCH_THROWS) return;
    flightStart = now();
    ball.hidden = false;
    act.textContent = 'キャッチ！';
    status.textContent = 'ハルが投げた！';
    tick();
  }

  function tick(): void {
    if (committed || flightStart === undefined || !container.contains(root)) return stop();
    const elapsed = now() - flightStart;
    place(elapsed / CATCH_FLIGHT_MS);
    if (elapsed > CATCH_FLIGHT_MS + CATCH_GRACE_MS) return finishThrow('missed');
    timer = setTimeout(tick, 33);
  }

  function press(): void {
    if (committed) return;
    if (flightStart !== undefined) return finishThrow(judgeCatch(now() - flightStart));
    if (timer === undefined) throwBall();
  }

  function finishThrow(result: CatchResult): void {
    stop();
    thrown++;
    if (result === 'caught') { caught++; place(1); } else ball.hidden = true;
    updateCount();
    if (thrown >= CATCH_THROWS) {
      ball.hidden = true;
      act.disabled = true;
      act.textContent = '投げ合いが終わった';
      status.textContent = `${MESSAGES[result]} 何度か投げ合って、ちょうどいい疲れだ。ひと休みしよう。`;
      done.disabled = false;
      done.focus({ preventScroll: true });
      return;
    }
    status.textContent = MESSAGES[result];
    act.textContent = '次の球を待つ';
    // 結果を読む間だけ待ち、次の球は自動で投げてもらう。
    timer = setTimeout(throwBall, CATCH_REST_MS);
  }

  return true;
}
