import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATCH_FLIGHT_MS, CATCH_GRACE_MS, CATCH_REST_MS, CATCH_THROWS, judgeCatch } from '../src/story/experience/jh-park-catch-controls';
import { renderParkChoiceContent } from '../src/story/experience/jh-park-controls';
import { JH_PARK_PROJECT_ID, parkProjectRegistration } from '../src/story/experience/jh-park-project';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { shopDom } from './fixtures/shop-review-dom';

const event = parkProjectRegistration(STORY_EXPERIENCES.layout.stages).events.find(e => e.id === JH_PARK_PROJECT_ID)!;
const find = (view: HTMLElement, pick: (b: HTMLButtonElement) => boolean) =>
  Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(pick)!;

function setup() {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const handled = renderParkChoiceContent(view, { event, areaId: 'town-main', interactionId: 'park-friend' }, choose);
  const act = find(view, b => b.dataset.catchAction === 'true');
  const done = find(view, b => b.dataset.choiceId === 'catch');
  const later = find(view, b => b.dataset.choiceId === 'later');
  return { view, choose, handled, act, done, later };
}

describe('catch-ball timing', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('judges early, good and late presses generously', () => {
    expect(judgeCatch(0)).toBe('early');
    expect(judgeCatch(CATCH_FLIGHT_MS * 0.5)).toBe('caught');
    expect(judgeCatch(CATCH_FLIGHT_MS)).toBe('caught');
    expect(judgeCatch(CATCH_FLIGHT_MS + CATCH_GRACE_MS)).toBe('caught');
    expect(judgeCatch(CATCH_FLIGHT_MS + CATCH_GRACE_MS + 1)).toBe('missed');
  });

  it('offers the catch only after five throws, even when every throw is missed or mistimed', () => {
    const { handled, act, done, choose, view } = setup();
    expect(handled).toBe(true);
    expect(done.disabled).toBe(true);
    act.click(); // 投げてもらう
    for (let i = 0; i < CATCH_THROWS; i++) {
      expect(done.disabled).toBe(true);
      if (i % 2 === 0) act.click(); // 早押し
      else vi.advanceTimersByTime(CATCH_FLIGHT_MS + CATCH_GRACE_MS + 100); // 押さずに見送る
      vi.advanceTimersByTime(CATCH_REST_MS + 50);
    }
    expect(done.disabled).toBe(false);
    expect(view.textContent ?? '').not.toMatch(/失敗|ダメ|だめ/);
    done.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith('catch');
    done.click();
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it('counts a well-timed press as a catch and can be deferred at any time', () => {
    const { act, later, choose } = setup();
    act.click();
    vi.advanceTimersByTime(CATCH_FLIGHT_MS * 0.8);
    act.click();
    later.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith('later');
    vi.advanceTimersByTime(10_000); // 取りやめたあとにタイマーが選択を再送しない
    expect(choose).toHaveBeenCalledTimes(1);
  });
});
