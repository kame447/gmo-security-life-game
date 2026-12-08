import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWorkAccountFrozen } from '../src/story/experience/phone/work-money';
import { shopDom } from './fixtures/shop-review-dom';

function setup() {
  const { document, window } = shopDom();
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const timers = new Map<number, () => void>();
  let timerId = 0;
  window.setTimeout = callback => { const id = ++timerId; timers.set(id, callback); return id; };
  window.clearTimeout = id => timers.delete(id);
  // The shared DOM fixture does not simulate connectivity or elapsed time.
  Object.defineProperty(Object.getPrototypeOf(view), 'isConnected', {
    get(this: HTMLElement) { return view.contains(this); },
  });
  renderWorkAccountFrozen(view, choose);
  return {
    view, choose,
    connectCall() {
      expect(timers.size).toBe(1);
      const pending = [...timers.values()];
      timers.clear();
      for (const callback of pending) callback();
    },
  };
}

function button(view: HTMLElement, data: string, value = ''): HTMLButtonElement {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(element => element.dataset[data] === value);
  if (!found) throw new Error(`Missing button: ${data}=${value}`);
  return found;
}

afterEach(() => vi.unstubAllGlobals());

describe.each(['home', 'back', 'answered-home', 'decline'] as const)('account-frozen after %s', navigation => {
  it.each(['explain', 'deny'] as const)('can call the bank again and choose %s', outcome => {
    const { view, choose, connectCall } = setup();
    if (navigation === 'answered-home') button(view, 'callAccept').click();
    if (navigation === 'decline') {
      const decline = view.querySelector<HTMLButtonElement>('.is-decline');
      expect(decline).not.toBeNull();
      decline!.click();
    } else {
      button(view, navigation === 'back' ? 'handsetBack' : 'handsetHome').click();
    }
    expect(choose).not.toHaveBeenCalled();

    button(view, 'gameAction', 'call-back-bank').click();
    connectCall();
    expect(choose).not.toHaveBeenCalled();

    if (outcome === 'explain') {
      button(view, 'callShare').click();
      expect(choose).not.toHaveBeenCalled();
      button(view, 'gameAction', 'share-record').click();
    } else {
      button(view, 'callDeny').click();
    }
    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledWith(outcome);
  });
});
