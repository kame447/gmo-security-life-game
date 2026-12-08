/**
 * 大学 202共用PC室のパソコン。大学のWebメールとPicDaysにログインしたまま、レポートを印刷し終えた場面。
 * 各サイトの右上のアカウントメニューからログアウトし、上の帯の「席を立つ」で次の人に譲る。
 * ブラウザを閉じてもログインは残り、もう一度開くと自分のアカウントのまま表示される。
 * 結果の ID は従来どおり univSharedPcExitChoice（メール・SNSのログイン状態の組み合わせ）。
 */
import { Desktop, h } from '../../../ui/desktop/desktop';
import { browserApp, type BrowserNav } from '../../../ui/desktop/browser';
import { filesApp, openDocument } from '../../../ui/desktop/apps';
import { loginForm, siteHeader, webButton, webPage } from '../../../ui/desktop/web-kit';
import { univSharedPcExitChoice } from '../univ-security';

export const SHARED_PC_MAIL_URL = 'https://mail.minato-univ.example/inbox';
export const SHARED_PC_SNS_URL = 'https://picdays.example/home';
const MAIL_COLOR = '#1f5f99';
const SNS_COLOR = '#d9487a';
const PORTAL_URL = 'https://portal.minato-univ.example/';

export function renderUnivSharedPc(container: HTMLElement, choose: (choiceId: string) => void): void {
  const session = { mail: true, sns: true };
  let finished = false;

  const mailPage = (nav: BrowserNav) => {
    if (!session.mail) return loginForm('みなと大学 Webメール', MAIL_COLOR, 'サインアウトしました。続けて使うには、学籍番号とパスワードを入力してください。');
    const page = webPage();
    page.append(siteHeader('みなと大学 Webメール', MAIL_COLOR, {
      nav: [nav.link('ポータル', PORTAL_URL)],
      account: { initial: '自', name: '学籍番号 2403117', detail: 's2403117@minato-univ.example', items: [
        { label: 'アカウント設定', run: () => undefined },
        { label: 'サインアウト', id: 'mail-sign-out', run: () => { session.mail = false; refresh(); nav.reload(); } },
      ] },
    }));
    const main = h('main', 'web-main');
    main.append(h('h1', '', '受信トレイ'));
    for (const [from, subject, text] of [
      ['情報処理演習 担当', '【課題】第2回レポートの提出先', '提出は大学ポータルの課題ページから。締切は金曜 17:00 です。'],
      ['ハル', 'サークルの新歓、来る？', '土曜の昼に部室でやるよ。アオイも来るって！'],
      ['学生支援課', '奨学金の説明会のお知らせ', '来週火曜、1階103室で説明会を行います。'],
    ]) {
      const card = h('div', 'web-card');
      card.append(h('strong', '', subject), h('span', 'web-muted', from), h('p', '', text));
      main.append(card);
    }
    page.append(main);
    return page;
  };

  const snsPage = (nav: BrowserNav) => {
    if (!session.sns) return loginForm('PicDays', SNS_COLOR, 'ログアウトしました。');
    const page = webPage();
    page.append(siteHeader('PicDays', SNS_COLOR, {
      account: { initial: '自', name: '@me_minato', detail: 'ログイン中：このブラウザー', items: [
        { label: 'プロフィール', run: () => undefined },
        { label: '設定', run: () => undefined },
        { label: 'ログアウト', id: 'sns-sign-out', run: () => { session.sns = false; refresh(); nav.reload(); } },
      ] },
    }));
    const main = h('main', 'web-main');
    const post = h('div', 'web-card');
    const box = h('textarea');
    box.placeholder = 'いまどうしてる？';
    box.setAttribute('aria-label', '投稿を書く');
    box.style.minHeight = '54px';
    post.append(box, webButton('投稿', () => { box.value = ''; }));
    main.append(post);
    for (const [who, text] of [['ハル', '新歓の準備中！ 部室のポスター描いた🎨'], ['アオイ', '図書館の窓ぎわの席、静かでおすすめ。']]) {
      const card = h('div', 'web-card');
      card.append(h('strong', '', who), h('p', '', text));
      main.append(card);
    }
    page.append(main);
    return page;
  };

  const portalPage = () => {
    const page = webPage();
    page.append(siteHeader('みなと大学ポータル', '#2d4f6c'));
    const main = h('main', 'web-main');
    main.append(h('h1', '', '共用PC室の利用案内'), h('p', '', 'このPC室のパソコンは、全員が同じ「PC室共用」アカウントで使います。'),
      h('p', '', 'ブラウザーを閉じても、各サイトのログインは残ります。使い終わったら、それぞれのサイトでログアウトしてください。'));
    page.append(main);
    return page;
  };

  const browser = browserApp({
    homeUrl: PORTAL_URL,
    tabs: [SHARED_PC_MAIL_URL, SHARED_PC_SNS_URL],
    page: url => {
      if (url.startsWith('https://mail.minato-univ.example')) return { title: session.mail ? '受信トレイ - Webメール' : 'サインイン - Webメール', color: MAIL_COLOR, render: mailPage };
      if (url.startsWith('https://picdays.example')) return { title: session.sns ? 'ホーム - PicDays' : 'ログイン - PicDays', color: SNS_COLOR, render: snsPage };
      if (url === PORTAL_URL) return { title: '共用PC室の利用案内', color: '#2d4f6c', render: portalPage };
      return undefined;
    },
    // 閉じて開き直したとき、前と同じサイトを開く（ログインが残っているか確かめられる）。
    onTabsChanged: urls => { if (!urls.length) reopen = [SHARED_PC_MAIL_URL, SHARED_PC_SNS_URL]; },
  });
  let reopen: string[] | undefined;

  const files = filesApp({ folders: () => [
    { id: 'docs', name: 'ドキュメント', icon: 'folder', path: 'PC > ドキュメント', files: () => [] },
    { id: 'downloads', name: 'ダウンロード', icon: 'folder', path: 'PC > ダウンロード', files: () => [
      { name: 'レポート資料.pdf', icon: 'pdf', kind: 'PDF', modified: '今日 10:12', size: '412 KB',
        open: () => openDocument(desktop, 'レポート資料.pdf', 'pdf', ['情報処理演習 第2回レポート', '（印刷済み）'], false, 'レポート資料') },
    ] },
  ], start: 'downloads' });

  function refresh() {
    const left = [session.mail ? 'Webメール' : '', session.sns ? 'PicDays' : ''].filter(Boolean);
    desktop.setHint({ goal: '印刷は終わった。次の人が待っている。このPCで使ったものを片付けて席を譲る', how: [
      `ブラウザーの上のタブで、開いているサイトを切り替えられる（ログイン中：${left.length ? left.join('・') : 'なし'}）`,
      'サイトの右上の丸いアイコン（「自」）を押すと、アカウントのメニュー（ログアウトなど）が開く',
      'ブラウザーを閉じても、デスクトップやタスクバーの「ブラウザー」で開き直せる',
      '片付けたら、上の「席を立つ（次の人に譲る）」',
    ] });
  }

  const desktop = new Desktop({
    label: '大学 202共用PC室のパソコン', userName: 'PC室共用', wallpaper: 'campus',
    apps: [browser, files],
    shortcuts: [
      { id: 'browser', label: 'ブラウザー', icon: 'browser', open: d => d.open('browser') },
      { id: 'files', label: 'エクスプローラー', icon: 'explorer', open: d => d.open('files') },
      { id: 'trash', label: 'ごみ箱', icon: 'trash', open: () => undefined },
    ],
    pinned: ['files', 'browser'],
    clock: { time: '10:14', date: '2026/05/12' },
    powerActions: ['lock'],
    onPower: () => undefined,
    gameActions: [{ id: 'leave-seat', label: '席を立つ（次の人に譲る）', run: () => {
      if (finished) return;
      finished = true;
      choose(univSharedPcExitChoice(session.mail, session.sns));
    } }],
  });
  // デスクトップやタスクバーからブラウザーを開き直したときは、前に開いていたサイトを開く。
  const originalOpen = desktop.open.bind(desktop);
  desktop.open = (appId, args, title) => {
    if (appId === 'browser' && reopen && !browser.api.isOpen) { for (const url of reopen) browser.api.tabs.push({ history: [url], index: 0 }); reopen = undefined; }
    return originalOpen(appId, args, title);
  };
  desktop.mount(container);
  refresh();
  desktop.open('browser');
  desktop.toast({ icon: 'printer', app: 'プリンター', title: '印刷が完了しました', body: 'レポート資料.pdf を 2F-PC室プリンターで印刷しました。', timeoutMs: 6000 });
}
