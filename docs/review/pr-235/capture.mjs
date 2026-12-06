// PR #235 のスクリーンショット：ハルからのクラスパズルの誘いに、トークの返事ボタンで答える（開発サーバーを起動してから実行）。
// トークの画面の部品（renderChatConversation）を、本編と同じ返事ボタンの設定（juniorHighInviteChatScene）で描く。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 420, height: 720 } });
await page.goto(new URL('editor.html', base).href);
for (const [name, answer] of [['invite', null], ['answered', 'friend-play']]) {
  await page.evaluate(async answer => {
    await import('/src/ui/smartphone.css'); await import('/src/ui/phone-chat.css');
    const { renderChatConversation } = await import('/src/ui/phone-chat.ts');
    const jh = await import('/src/story/experience/jh-account.ts');
    const invite = { id: jh.JH_ACCOUNT_MESSAGE, outgoing: false, time: '16:20', text: '最近クラスパズルにハマってるんだ。一緒に遊ばない？ ストアから入手して、初回設定が済んだらフレンドマッチで僕を選んでね！', atMs: Date.now() - 60000, read: true };
    const messages = [invite];
    if (answer) messages.push({ id: 'me', outgoing: true, time: '16:21', text: jh.JH_ACCOUNT_ANSWERS[answer].outgoing, atMs: Date.now() - 30000, read: true },
      { id: jh.JH_ACCOUNT_REPLY, outgoing: false, time: '16:21', text: jh.JH_ACCOUNT_ANSWERS[answer].reply, atMs: Date.now(), read: true });
    const scene = answer ? undefined : jh.juniorHighInviteChatScene(jh.JH_ACCOUNT_THREAD, { stageId: 'junior-high', stepId: jh.JH_ACCOUNT_ID }, { experienced: () => false }, () => {});
    const { view } = renderChatConversation({ id: jh.JH_ACCOUNT_THREAD, name: 'ハル', contactId: 'review-friend', unreadCount: 0 }, messages,
      { scene, draft: '', maxLength: 280, onDraft: () => {}, canSend: () => true, online: () => true, onSend: () => true, send: () => true, onBack: () => {}, back: () => {} });
    document.body.innerHTML = '<div id="phone-screen" style="width:380px;height:680px;margin:16px;border-radius:24px;overflow:hidden;background:#fff;box-shadow:0 0 0 8px #222"></div>';
    document.body.style.background = '#d6cdb4';
    document.getElementById('phone-screen').append(view);
  }, answer);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, name + '.png') });
}
await browser.close();
