/**
 * 大学のPicDays（SNS）の出来事をスマホで操作する。
 *
 * 奪われたSNS（story.univ.secret-question）：
 *   ログインできない。「アカウントを取り戻す」から登録メールに届いた確認コードで本人確認し、
 *   新しいパスワードを決め、知らない端末をログアウトさせると recover。
 *   新しいアカウントを作り直すと abandon。友達へのトークで「送金しないで」と伝えることもできる。
 *
 * 勝手な投稿（story.univ.shared-pc-aftermath）：
 *   ハルのトークで知らせを受ける。自分のプロフィールで投稿を削除し、設定の「ログイン中の端末」から
 *   共用PCをログアウトさせると fix。投稿を残したまま事情だけ話すと leave。
 */
import { h } from '../../../ui/desktop/desktop';
import { Handset, hsButton, hsList, hsSection, hsText, type HandsetApp, type HandsetScreen } from '../../../ui/handset/handset';
import { phoneChatApp, phoneMailApp, type ChatThread, type PhoneMail } from '../../../ui/handset/apps';
import { workPasswordRules } from '../pc/work-account-setup';

const SNS_COLOR = '#d9487a';
const GAME_MAIL = 'player@life-mail.example';

function field(label: string, type = 'text'): { root: HTMLLabelElement; input: HTMLInputElement } {
  const root = h('label', 'hs-field', label);
  const input = h('input', 'hs-input');
  input.type = type;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('data-1p-ignore', '');
  root.append(input);
  return { root, input };
}

/* ======================= 奪われたSNS ======================= */

export function renderUnivSecretQuestion(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const state = { code: '', codeSent: false, verified: false, recovered: false, devicesCleared: false };
  const mails: PhoneMail[] = [{
    id: 'reset', from: 'PicDays', address: 'no-reply@picdays.example', subject: 'パスワードが再設定されました', date: '昨日 23:40',
    body: ['あなたのアカウントのパスワードが、秘密の質問への回答で再設定されました。', 'お心当たりがない場合は、アプリの「アカウントを取り戻す」から手続きしてください。'],
  }];
  const haru: ChatThread = {
    id: 'haru', name: 'ハル',
    messages: [{ from: 'ハル', text: 'ねえ、PicDaysのDMで「急ぎでお金貸して。あとで返すから」って来たんだけど、これ本当に君？' }],
    replies: () => haru.messages.some(message => message.from === 'me') ? [] : [
      { id: 'warn', label: '「乗っ取られたみたい」と知らせる', text: 'それ、自分じゃない！ アカウントを乗っ取られたみたい。絶対に送金しないで、みんなにも伝えて。' },
    ],
    onSend: () => { haru.messages.push({ from: 'ハル', text: 'やっぱり！ 送ってないよ。アオイたちにも伝えておくね。取り戻せるといいね。' }); },
  };

  const recoveryCodeMail = () => {
    state.code = String(Math.floor(100000 + Math.random() * 900000));
    state.codeSent = true;
    mails.unshift({ id: 'code', from: 'PicDays', address: 'no-reply@picdays.example', subject: '本人確認のコード', date: '今',
      body: [`アカウントを取り戻すための確認コード：${state.code}`, 'このコードは誰にも教えないでください。'] });
  };

  const loginScreen = (handset: Handset): HandsetScreen => ({
    title: 'PicDays',
    build: () => {
      const id = field('ユーザー名・メールアドレス');
      id.input.value = '@me_minato';
      const pw = field('パスワード', 'password');
      const status = hsText('', 'is-alert');
      status.setAttribute('role', 'status');
      const login = hsButton('ログイン', () => { status.textContent = 'パスワードが正しくありません。'; pw.input.value = ''; });
      const recover = hsButton('ログインできない場合：アカウントを取り戻す', () => handset.push(recoverScreen(handset)), 'is-link');
      recover.dataset.snsRecover = '';
      const create = hsButton('新しいアカウントを作成', () => handset.showSheet(close => {
        const box = h('div');
        box.style.display = 'grid';
        box.style.gap = '8px';
        const ok = hsButton('新しいアカウントを作る', () => { close(); finish('abandon'); });
        ok.dataset.snsNewAccount = '';
        box.append(hsText('前のアカウントは、そのまま残ります。', 'is-alert'),
          hsText('今ログインしている人は、前のアカウントを使い続けられます。'), ok, hsButton('やめる', close, 'is-secondary'));
        return box;
      }), 'is-link');
      create.dataset.snsCreate = '';
      return hsSection('ログイン', hsText('ログインの有効期限が切れました。もう一度ログインしてください。', 'is-muted'),
        id.root, pw.root, login, status, recover, create);
    },
  });

  const recoverScreen = (handset: Handset): HandsetScreen => ({
    title: 'アカウントを取り戻す',
    build: () => {
      const mail = field('登録したメールアドレス', 'email');
      mail.input.dataset.recoverMail = '';
      const fill = hsButton(`自分のメールアドレスを入れる（${GAME_MAIL}）`, () => { mail.input.value = GAME_MAIL; }, 'is-secondary');
      fill.dataset.recoverFill = '';
      const status = hsText('', 'is-alert');
      status.setAttribute('role', 'status');
      const send = hsButton('確認コードを送る', () => {
        if (mail.input.value.trim() !== GAME_MAIL) { status.textContent = '登録されているメールアドレスと一致しません。'; return; }
        recoveryCodeMail();
        handset.push(codeScreen(handset));
      });
      send.dataset.recoverSend = '';
      return hsSection('本人確認', hsText('アカウントに登録しているメールアドレスに、確認コードを送ります。秘密の質問は使いません。', 'is-muted'),
        mail.root, fill, send, status);
    },
  });

  const codeScreen = (handset: Handset): HandsetScreen => ({
    title: '確認コードの入力',
    build: () => {
      const code = field('確認コード（6桁）');
      code.input.inputMode = 'numeric';
      code.input.dataset.recoverCode = '';
      const status = hsText('', 'is-alert');
      status.setAttribute('role', 'status');
      const verify = hsButton('確認する', () => {
        if (code.input.value.trim() !== state.code) { status.textContent = 'コードが違います。メールに届いたコードを入力してください。'; return; }
        state.verified = true;
        handset.replace(newPasswordScreen(handset));
      });
      verify.dataset.recoverVerify = '';
      return hsSection('', hsText('メールアプリに届いた6桁のコードを入力してください。'), code.root, verify, status);
    },
  });

  const newPasswordScreen = (handset: Handset): HandsetScreen => ({
    title: '新しいパスワード',
    build: () => {
      const pw = field('新しいパスワード（ゲーム内だけで使うもの）', 'password');
      pw.input.dataset.snsNewPassword = '';
      const rules = h('ul');
      rules.style.margin = '0';
      rules.style.paddingLeft = '0';
      rules.style.listStyle = 'none';
      rules.style.fontSize = '12px';
      const status = hsText('', 'is-alert');
      const update = () => rules.replaceChildren(...workPasswordRules(pw.input.value, '').filter(rule => rule.id !== 'initial').map(rule =>
        h('li', '', `${rule.ok ? '✔' : '・'} ${rule.label}`)));
      pw.input.addEventListener('input', update);
      update();
      const save = hsButton('変更する', () => {
        if (!workPasswordRules(pw.input.value, '').every(rule => rule.ok)) { status.textContent = 'すべての条件を満たすパスワードにしてください。'; return; }
        pw.input.value = '';
        state.recovered = true;
        handset.replace(devicesScreen(handset));
      });
      save.dataset.snsSavePassword = '';
      return hsSection('', hsText('実際に使っているパスワードは入力しないでください。', 'is-muted'), pw.root, rules, save, status);
    },
  });

  const devicesScreen = (handset: Handset): HandsetScreen => ({
    title: 'ログイン中の端末',
    build: () => {
      const list = hsList([
        { title: 'このスマホ', detail: '今', run: () => undefined },
        ...(state.devicesCleared ? [] : [{ title: '不明な端末（Windows）', detail: '昨日 23:38　海外から', run: () => undefined }]),
      ]);
      const out = hsButton('ほかの端末をすべてログアウトさせる', () => { state.devicesCleared = true; handset.replace(devicesScreen(handset)); }, 'is-danger');
      out.dataset.snsSignOutOthers = '';
      const done = hsButton('取り戻した。友達にも知らせて終える', () => finish('recover'));
      done.dataset.snsRecovered = '';
      return hsSection('パスワードを変更しました', hsText('知らない端末が残っていると、まだ使われるおそれがあります。', 'is-muted'),
        list, ...(state.devicesCleared ? [hsText('ほかの端末はすべてログアウトしました。'), done] : [out]));
    },
  });

  const sns: HandsetApp = { id: 'sns', name: 'PicDays', color: SNS_COLOR, glyph: 'sns',
    screen: handset => state.recovered ? devicesScreen(handset) : loginScreen(handset) };

  const handset = new Handset({
    label: '自分のスマホ', time: '7:52',
    apps: [sns, phoneMailApp({ messages: () => mails, onLink: () => undefined }), phoneChatApp({ name: 'トーク', threads: () => [haru] })],
    hint: { goal: 'PicDaysにログインできない。どうするか決める', how: [
      '「PicDays」アプリのログイン画面の下に「アカウントを取り戻す」と「新しいアカウントを作成」がある',
      '取り戻しの確認コードは「メール」アプリに届く。コードを見たら「ホーム」から「PicDays」に戻って入力する',
      '「トーク」にハルからの連絡が来ている',
      'スマホ下の「ホーム」でアプリの一覧に、「‹ 戻る」で前の画面に戻れる',
    ] },
  });
  handset.mount(container);
  handset.notify({ app: 'トーク', glyph: 'chat', color: '#3aa876', title: 'ハル', body: 'DMで「お金貸して」って来たんだけど、これ本当に君？',
    onOpen: () => { handset.open('chat'); container.querySelector<HTMLButtonElement>('[data-row="haru"]')?.click(); } });
}

/* ======================= 勝手な投稿 ======================= */

export function renderUnivSharedPcAftermath(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const state = { postDeleted: false, pcSignedOut: false };
  const haru: ChatThread = {
    id: 'haru', name: 'ハル',
    messages: [
      { from: 'ハル', text: 'きのう、PicDaysに覚えのない投稿が出てたよ。「今日の講義つまらなすぎ（笑）」って……先生も見てるかも。' },
      { from: 'ハル', text: '共用のPCでログインしたままだったりしない？ 一緒に確かめようか？' },
    ],
    replies: () => haru.messages.some(message => message.from === 'me') ? [] : [
      { id: 'explain', label: '「自分じゃない」とだけ返す', text: 'それ自分じゃないんだ。知り合いには事情を話しておくよ。' },
    ],
    onSend: () => { haru.messages.push({ from: 'ハル', text: 'わかった。でも投稿が残ってると、事情を知らない人には君の投稿に見えちゃうよ。' }); },
  };

  const profile = (handset: Handset): HandsetScreen => ({
    title: '@me_minato',
    action: { label: '設定', id: 'sns-settings', run: () => handset.push(settings(handset)) },
    build: () => {
      const posts = h('div');
      if (!state.postDeleted) {
        const card = h('div', 'hs-card');
        const menu = hsButton('… 投稿のメニュー', () => handset.showSheet(close => {
          const box = h('div');
          box.style.display = 'grid';
          box.style.gap = '8px';
          const del = hsButton('この投稿を削除', () => { state.postDeleted = true; close(); handset.refresh(); }, 'is-danger');
          del.dataset.snsDeletePost = '';
          box.append(hsText('投稿のメニュー', 'is-muted'), del, hsButton('キャンセル', close, 'is-secondary'));
          return box;
        }), 'is-link');
        menu.dataset.snsPostMenu = '';
        card.append(hsText('今日の講義つまらなすぎ（笑）'), hsText('きのう 10:21　いいね 23・コメント 5', 'is-muted'), menu);
        posts.append(card);
      }
      const old = h('div', 'hs-card');
      old.append(hsText('図書館の窓ぎわの席、静かでおすすめ。'), hsText('4/30　いいね 8', 'is-muted'));
      posts.append(old);
      return posts;
    },
  });

  const settings = (handset: Handset): HandsetScreen => ({
    title: '設定 ＞ ログイン中の端末',
    build: () => {
      const list = hsList([
        { title: 'このスマホ', detail: '今', run: () => undefined },
        ...(state.pcSignedOut ? [] : [{ id: 'pc', title: 'Windows PC（ブラウザー）', detail: 'きのう 10:14　みなと大学のネットワーク', run: () => undefined }]),
      ]);
      const out = hsButton('Windows PC をログアウトさせる', () => { state.pcSignedOut = true; handset.refresh(); }, 'is-danger');
      out.dataset.snsSignOutPc = '';
      return hsSection('', list, ...(state.pcSignedOut ? [hsText('Windows PC からログアウトしました。')] : [out]));
    },
  });

  const handset = new Handset({
    label: '自分のスマホ', time: '8:03',
    apps: [{ id: 'sns', name: 'PicDays', color: SNS_COLOR, glyph: 'sns', screen: profile }, phoneChatApp({ name: 'トーク', threads: () => [haru] })],
    hint: { goal: 'ハルが知らせてくれた覚えのない投稿を確かめる', how: [
      '「トーク」でハルの連絡を読む',
      '「PicDays」アプリで自分の投稿が見られる。投稿の「… 投稿のメニュー」から削除できる',
      'PicDaysの右上「設定」で、ログイン中の端末を確かめられる',
      '終わったら上の「確かめ終えた」',
    ] },
    gameActions: [{ id: 'sns-done', label: '確かめ終えた', run: () => {
      if (state.postDeleted && state.pcSignedOut) finish('fix');
      else if (!state.postDeleted && !state.pcSignedOut) finish('leave');
      else handset.setHint(state.postDeleted ? '投稿は消した。でも共用PCのログインがまだ残っている。PicDaysの設定で確かめよう。'
        : '共用PCはログアウトさせた。投稿はまだ残っている。自分のプロフィールで確かめよう。');
    } }],
  });
  handset.mount(container);
  handset.notify({ app: 'トーク', glyph: 'chat', color: '#3aa876', title: 'ハル', body: 'きのう、PicDaysに覚えのない投稿が出てたよ。',
    onOpen: () => { handset.open('chat'); container.querySelector<HTMLButtonElement>('[data-row="haru"]')?.click(); } });
}
