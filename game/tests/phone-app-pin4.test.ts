import { describe, expect, it, vi } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { fictionalAccountToken } from '../src/phone/fictional-account-token';
import { PhoneModel } from '../src/phone/model';
import { APP_PIN4_HINT, renderAppPassword } from '../src/ui/phone-settings';
import { shopDom } from './fixtures/shop-review-dom';
import { registerGameAccount } from './helpers/game-account';

const settle = () => new Promise(resolve => setTimeout(resolve, 20));
const LEGACY = 'fictional-legacy-704';
type Node = HTMLElement & { fire(type: string, event?: object): void; dataset: Record<string, string>; children: Node[] };
const walk = (node: Node, test: (n: Node) => boolean): Node | undefined => {
  if (test(node)) return node;
  for (const child of node.children) { const hit = walk(child, test); if (hit) return hit; }
};
const text = (node: Node): string => [node.textContent, ...node.children.map(text)].join(' ');

function setup() {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, epochClock: () => 100_000 });
  phone.open();
  expect(phone.launch('store')).toBe(true);
  expect(phone.installApp('picdays')).toBe(true);
  expect(phone.launch('picdays')).toBe(true);
  expect(phone.navigate('preferences')).toBe(true);
  return phone;
}
const render = (phone: PhoneModel, mode: 'create' | 'change' | 'login', done = vi.fn()) => {
  const root = renderAppPassword(phone, 'picdays', mode, done, () => undefined) as unknown as Node;
  (root as unknown as { isConnected: boolean }).isConnected = true;
  return { root, done };
};
const field = (root: Node, key: string) => walk(root, n => n.dataset?.passwordField === key) as unknown as HTMLInputElement & Node;
const hint = (root: Node) => walk(root, n => n.dataset?.pinHint !== undefined)!;
const email = (root: Node) => walk(root, n => n.dataset?.accountEmail !== undefined) as unknown as HTMLInputElement;
const submit = async (root: Node) => {
  walk(root, n => n.tagName === 'FORM')!.fire('submit', { preventDefault() {} });
  await settle();
};
const typed = (input: HTMLInputElement & Node, value: string) => { input.value = value; input.fire('input'); };

describe('4-digit in-game PIN for MemoLink and PicDays', () => {
  it('shows the hint only on blur or submit, never while typing', () => {
    const { root } = render(setup(), 'create');
    const input = field(root, 'new');
    expect(input.maxLength).toBe(4);
    expect(input.inputMode).toBe('numeric');
    expect(text(root)).toContain('実際に使っているパスワードは入力しないでください');
    expect(hint(root).hidden).toBe(true);
    typed(input, '12ab');
    expect(hint(root).hidden).toBe(true);
    input.fire('blur');
    expect(hint(root).hidden).toBe(false);
    expect(hint(root).textContent).toBe(APP_PIN4_HINT);
    typed(input, '4827');
    expect(hint(root).hidden).toBe(true);
  });

  it('does not register invalid input, and registers 4 digits', async () => {
    const phone = setup();
    const { root } = render(phone, 'create');
    email(root).value = 'player@life-mail.example';
    for (const bad of ['', '123', '12345', 'abcd', '１２３４', 'fictional-demo-704']) {
      typed(field(root, 'new'), bad); typed(field(root, 'confirm'), bad);
      await submit(root);
      expect(hint(root).hidden, bad).toBe(false);
      expect(phone.appRegistrationCodePending('picdays'), bad).toBe(false);
    }
    typed(field(root, 'new'), '4827'); typed(field(root, 'confirm'), '4827');
    await submit(root);
    expect(phone.appRegistrationCodePending('picdays')).toBe(true);
  });

  it('applies the rule to the new password on change, but accepts a legacy current password', async () => {
    const phone = setup();
    expect(registerGameAccount(phone, 'picdays', await fictionalAccountToken(LEGACY))).toBe(true);
    const { root, done } = render(phone, 'change');
    expect(field(root, 'old').maxLength).toBe(64);
    typed(field(root, 'old'), LEGACY);
    typed(field(root, 'new'), 'longer-new-password'); typed(field(root, 'confirm'), 'longer-new-password');
    await submit(root);
    expect(hint(root).hidden).toBe(false);
    expect(done).not.toHaveBeenCalled();
    typed(field(root, 'new'), '5391'); typed(field(root, 'confirm'), '5391');
    await submit(root);
    expect(done).toHaveBeenCalledTimes(1);
    // 新しい番号でログインできる（古い番号ではできない）。
    expect(phone.signOutApp('picdays')).toBe(true);
    expect(phone.signInApp('picdays', await fictionalAccountToken('5391'), 'player@life-mail.example')).not.toBe('invalid');
  });

  it('keeps logging in with an old non-4-digit password and has no hint on login', async () => {
    const phone = setup();
    expect(registerGameAccount(phone, 'picdays', await fictionalAccountToken(LEGACY))).toBe(true);
    expect(phone.signOutApp('picdays')).toBe(true);
    expect(phone.launch('picdays')).toBe(true);
    const { root } = render(phone, 'login');
    expect(field(root, 'new').maxLength).toBe(64);
    expect(walk(root, n => n.dataset?.pinHint !== undefined)).toBeUndefined();
    email(root).value = 'player@life-mail.example';
    typed(field(root, 'new'), LEGACY);
    await submit(root);
    expect(text(root)).not.toContain('メールアドレスまたはパスワードが違います');
    expect(text(root)).not.toContain(APP_PIN4_HINT);
  });
});
