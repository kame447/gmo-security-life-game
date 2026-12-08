/**
 * 「父と自転車の点検」の操作画面。タイヤを押し比べて空気を補う、ライトの向きを父に伝えて合わせる。
 * どちらの点検でも、終えたところで従来の選択 ID（check-tires / check-light）を渡す。
 * すべてゲーム内の再現で、他の端末や実機は操作しない。見た目は jh-account-controls.css を共用する。
 */
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { JH_FATHER_BIKE_ID } from './jh-father';

const PRESSURE_MIN = 2.5;

function node(tag: 'h3' | 'p', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function button(label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', run);
  return el;
}

export const renderJuniorHighBikeCheck: RenderLifeChoiceContent = (container, pending, choose) => {
  if (pending.event.id !== JH_FATHER_BIKE_ID) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('check-tires') || !ids.has('check-light')) return false;

  const root = document.createElement('section');
  root.className = 'jh-account-form';
  let front = 1.5;
  let beam = -2;
  let lightOn = false;
  let pressedFront = false;
  let pressedBack = false;

  function show(...nodes: HTMLElement[]): void {
    const later = button('また今度にする', () => choose('later'));
    later.dataset.choiceId = 'later';
    root.replaceChildren(...nodes, later);
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function menu(): void {
    show(node('h3', '玄関先で自転車を点検する'), node('p', '父が車体を支えてくれている。どこを見る？'),
      button('タイヤ', tires), button('ライト', light));
  }

  function tires(): void {
    const lines = [pressedFront ? `前輪を押した：${front < PRESSURE_MIN ? 'やわらかい' : 'ほどよくかたい'}` : '前輪：まだ押していない',
      pressedBack ? '後輪を押した：ほどよくかたい' : '後輪：まだ押していない',
      `タイヤの側面の目安：${PRESSURE_MIN.toFixed(1)}〜3.5 bar　前輪の空気圧：${front.toFixed(1)} bar`];
    const done = button('空気を補えたので、点検を終える', () => choose('check-tires'));
    done.dataset.choiceId = 'check-tires';
    done.disabled = front < PRESSURE_MIN;
    show(node('h3', 'タイヤ'), ...lines.map(line => node('p', line)),
      button('前輪を押す', () => { pressedFront = true; tires(); }),
      button('後輪を押す', () => { pressedBack = true; tires(); }),
      button('前輪にポンプで空気を入れる', () => { front = Math.min(3.5, front + 0.5); tires(); }),
      done, button('点検する場所へ戻る', menu));
  }

  function light(): void {
    const where = beam === 0 ? '真ん中' : beam < 0 ? `左に ${-beam} 目盛り寄っている` : `右に ${beam} 目盛り寄っている`;
    const done = button('ライトの向きが合ったので、点検を終える', () => choose('check-light'));
    done.dataset.choiceId = 'check-light';
    done.disabled = !lightOn || beam !== 0;
    show(node('h3', 'ライト'), node('p', lightOn ? `壁に映る光：${where}` : 'ライト：消えている'),
      button('ライトを点ける', () => { lightOn = true; light(); }),
      button('父に「もう少し右」と伝える', () => { if (lightOn) beam = Math.min(3, beam + 1); light(); }),
      button('父に「もう少し左」と伝える', () => { if (lightOn) beam = Math.max(-3, beam - 1); light(); }),
      done, button('点検する場所へ戻る', menu));
  }

  container.replaceChildren(root);
  menu();
  return true;
};
