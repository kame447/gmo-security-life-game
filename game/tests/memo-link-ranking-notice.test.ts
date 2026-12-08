import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { MEMO_LINK_RANKING_NOTICE_ID, PhoneModel } from '../src/phone/model';
import { HS_TRIP_CONTACT, HS_TRIP_THREAD as JH_ACCOUNT_THREAD } from '../src/data/hs-phone';
import { registerGameAccount } from './helpers/game-account';

const phone = (saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved, clock: () => 0, epochClock: () => 1000 });
/** メモリンクを入れて登録し、ハルをフレンドに加えた電話。 */
function ready(privacy?: { ranking: boolean; history: boolean }) {
  const model = phone();
  expect(model.ensureChatThread(JH_ACCOUNT_THREAD, HS_TRIP_CONTACT)).toBe(true);
  model.open(); model.launch('store'); model.installApp('class-puzzle'); model.launch('class-puzzle');
  expect(registerGameAccount(model, 'class-puzzle', 'a'.repeat(64))).toBe(true);
  if (privacy) { model.navigate('preferences'); expect(model.setMemoLinkPrivacy(privacy)).toBe(true); model.back(); }
  return model;
}
const notices = (model: PhoneModel) => model.mails.filter(mail => mail.id === MEMO_LINK_RANKING_NOTICE_ID);

describe('memo-link ranking notice mail', () => {
  it.each([
    [{ ranking: true, history: true }, 'history', /名前、得点、対戦相手、対戦の履歴/],
    [{ ranking: true, history: false }, 'rank', /掲載された内容：名前、得点\n/],
  ] as const)('delivers the notice once after the Haru match (%o)', (privacy, exposure, published) => {
    const model = ready(privacy);
    expect(notices(model)).toHaveLength(0);
    expect(model.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')).toBe(true);
    expect(model.memoLinkProgress.haruExposure).toBe(exposure);
    const [mail] = notices(model);
    expect(notices(model)).toHaveLength(1);
    expect(mail.subject).toBe('ランキング掲載のお知らせ');
    expect(mail.from).toBe('メモリンク運営');
    expect(mail.body).toMatch(published);
    expect(mail.body).toContain('アプリ内の設定から確認できます');
    // 2回目の対戦、保存と復元のあとにも、重複しない。
    model.close(); model.open(); model.launch('class-puzzle');
    expect(model.recordPuzzle(12, 'lose', { size: 24, points: 12 }, 'haru')).toBe(true);
    expect(notices(model)).toHaveLength(1);
    const restored = phone(JSON.parse(JSON.stringify(model.save())));
    expect(notices(restored)).toHaveLength(1);
    restored.open(); restored.launch('class-puzzle');
    if (restored.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')) expect(notices(restored)).toHaveLength(1);
  });

  it('sends no notice when nothing is published, and the later setting does not change the record', () => {
    const model = ready({ ranking: false, history: false });
    expect(model.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')).toBe(true);
    expect(model.memoLinkProgress.haruExposure).toBe('private');
    expect(notices(model)).toHaveLength(0);
    model.close(); model.open(); model.launch('class-puzzle'); model.navigate('preferences');
    expect(model.setMemoLinkPrivacy({ ranking: true, history: true })).toBe(true);
    expect(model.memoLinkProgress.haruExposure).toBe('private');
    expect(notices(model)).toHaveLength(0);
  });

  it('does not send the notice for a match that is not with Haru, and keeps the sign-in code mail unchanged', () => {
    const model = ready();
    expect(model.mails.some(mail => mail.subject === 'アカウント登録認証コード')).toBe(true);
    expect(model.recordPuzzle(12, 'win', { size: 24, points: 24 })).toBe(true);
    expect(notices(model)).toHaveLength(0);
  });
});
