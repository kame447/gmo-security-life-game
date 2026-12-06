/// <reference types="vite/client" />
import html from '../../index.html?raw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installPasswordManagerIgnore } from './password-manager-ignore';

class TestElement {
  readonly setAttribute = vi.fn();
  readonly addEventListener = vi.fn();
  readonly removeEventListener = vi.fn();

  constructor(private readonly field = false, private readonly fields: TestElement[] = []) {}
  matches() { return this.field; }
  querySelectorAll() { return this.fields; }
}

afterEach(() => vi.unstubAllGlobals());

describe('game password manager exclusion', () => {
  it('declares page-wide exclusion before the opening module runs', () => {
    expect(html).toContain('<body data-1p-ignore>');
    expect(html.indexOf('/src/ui/password-manager-ignore.ts')).toBeGreaterThan(0);
    expect(html.indexOf('/src/ui/password-manager-ignore.ts')).toBeLessThan(html.indexOf('/src/opening/entry.ts'));
  });

  it('marks current fields, dynamically added fields and immediately focused fields', () => {
    const existing = new TestElement(true);
    const root = new TestElement(false, [existing]);
    const observe = vi.fn();
    const disconnect = vi.fn();
    let update!: MutationCallback;
    vi.stubGlobal('Element', TestElement);
    vi.stubGlobal('MutationObserver', class {
      constructor(callback: MutationCallback) { update = callback; }
      observe = observe;
      disconnect = disconnect;
    });

    const stop = installPasswordManagerIgnore(root as unknown as HTMLElement);
    expect(root.setAttribute).toHaveBeenCalledWith('data-1p-ignore', '');
    expect(existing.setAttribute).toHaveBeenCalledWith('data-1p-ignore', '');
    expect(observe).toHaveBeenCalledWith(root, { childList: true, subtree: true });

    const direct = new TestElement(true);
    const nested = new TestElement(true);
    const container = new TestElement(false, [nested]);
    update([{ addedNodes: [direct, container] }] as unknown as MutationRecord[], {} as MutationObserver);
    expect(direct.setAttribute).toHaveBeenCalledWith('data-1p-ignore', '');
    expect(nested.setAttribute).toHaveBeenCalledWith('data-1p-ignore', '');
    expect(container.setAttribute).not.toHaveBeenCalled();

    const focused = new TestElement(true);
    const focus = root.addEventListener.mock.calls[0][1];
    focus({ target: focused });
    expect(focused.setAttribute).toHaveBeenCalledWith('data-1p-ignore', '');
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(root.removeEventListener).toHaveBeenCalledWith('focus', focus, true);
  });
});
