import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { HS_FLOW, picDaysStoreListed } from '../src/story/hs-flow';

const ids = (phone: PhoneModel) => phone.storeCatalog.map(app => app.id);
const gate = (state: { listed: boolean }) => (id: string) => id !== 'picdays' || state.listed;

function storePhone(saved?: unknown): { phone: PhoneModel; state: { listed: boolean } } {
  const state = { listed: false };
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved });
  phone.setStoreListing(gate(state));
  phone.open(); phone.launch('store');
  return { phone, state };
}

describe('PicDays の掲載は高校の SNS 導入まで解放しない', () => {
  it('序盤はメモリンクだけを載せ、PicDays は入手できない', () => {
    const { phone } = storePhone();
    expect(ids(phone)).toEqual(['class-puzzle']);
    expect(phone.installApp('picdays')).toBe(false);
    expect(phone.installedAppState.installed).toEqual([]);
    expect(phone.installApp('class-puzzle')).toBe(true);
  });

  it('解放後は両方を載せ、PicDays を入手できる。以後も載せ続ける', () => {
    const { phone, state } = storePhone();
    state.listed = true;
    expect(ids(phone).sort()).toEqual(['class-puzzle', 'picdays']);
    expect(phone.installApp('picdays')).toBe(true);
    expect(phone.installedAppState.installed).toEqual(['picdays']);
  });

  it('掲載判定が戻っても、入手済みのアプリは載せ続ける', () => {
    const { phone, state } = storePhone();
    state.listed = true; phone.installApp('picdays');
    state.listed = false; phone.launch('store');
    expect(ids(phone)).toContain('picdays');
  });

  it('旧セーブの入手済みアプリ・アカウント・投稿を消さず、再読込でも保たれる', () => {
    const { phone, state } = storePhone();
    state.listed = true; phone.installApp('picdays'); phone.home();
    const saved = JSON.parse(JSON.stringify(phone.save()));
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved });
    restored.setStoreListing(gate({ listed: false }));
    expect(restored.installedAppState).toEqual(phone.installedAppState);
    expect(restored.content.apps.some(app => app.id === 'picdays')).toBe(true);
    restored.open(); restored.launch('store');
    expect(ids(restored)).toContain('picdays');
    expect(JSON.parse(JSON.stringify(restored.save())).installedApps).toEqual(saved.installedApps);
  });

  it('掲載判定がなければ従来どおり全件載せる（自由プレイ・レビュー）', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.open(); phone.launch('store');
    expect(ids(phone).sort()).toEqual(['class-puzzle', 'picdays']);
    expect(phone.installApp('picdays')).toBe(true);
  });
});

describe('picDaysStoreListed', () => {
  const at = (stage: string, stepsDone: string[] = [], current?: string) => picDaysStoreListed({
    stage: { id: stage }, stepsDone, currentStep: current ? { eventId: current } : undefined });
  it('中学では載せない', () => expect(at('junior-high', [HS_FLOW.snsInvite])).toBe(false));
  it('高校は SNS 導入の案内から載せる', () => {
    expect(at('high-school', [HS_FLOW.firstNight], HS_FLOW.snsInvite)).toBe(true);
    expect(at('high-school', [], HS_FLOW.firstNight)).toBe(false);
  });
  it('旧セーブで SNS 導入を過ぎていれば載せる', () => expect(at('high-school', [HS_FLOW.snsInvite], 'story.hs.sns-profile')).toBe(true));
  it('高校より後の区間では載せ続ける', () => expect(at('university')).toBe(true));
});
