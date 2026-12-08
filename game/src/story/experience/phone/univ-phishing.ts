/**
 * 「カード会社からのメール」（story.univ.phishing）をスマホで操作する。
 * 受信トレイには本物の明細のお知らせと、カード会社を名乗る確認メールが並ぶ。
 * - メールのリンクを開くと、行き先（card-review.example）の確認シートが出る。開いた先のページで
 *   カード情報（ゲーム内の財布から自動入力）を送信すると link。
 * - 「こもれびカード」アプリ（会員画面）や、ウェブで検索した公式のお知らせ、カード裏面の番号への電話で
 *   確かめると official。
 * - 何もせずにスマホを置くと ignore。
 * 実際のカード番号・暗証番号は入力させない。
 */
import { h } from '../../../ui/desktop/desktop';
import type { WebPageDef } from '../../../ui/desktop/browser';
import { searchResults, siteHeader, webButton, webPage } from '../../../ui/desktop/web-kit';
import { Handset, hsButton, hsSection, hsText } from '../../../ui/handset/handset';
import { outgoingCall, PhoneBrowser, phoneMailApp, type PhoneMail } from '../../../ui/handset/apps';
import { UNIV_CARD_HOME, UNIV_CARD_MAIL, UNIV_CARD_SEARCH, UNIV_CARD_STATUS, UNIV_CARD_WEB_PAGES } from '../../../data/univ-card-mail';

const FAKE_URL = 'https://card-review.example/account';
const SEARCH = (query: string) => `https://search.example/?q=${encodeURIComponent(query)}`;
const CARD_COLOR = '#2d8a6e';

export function renderUnivPhishing(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };

  const mails: PhoneMail[] = UNIV_CARD_MAIL.map((mail, index) => ({
    id: mail.id, from: mail.from ?? '', address: mail.fromAddress ?? '', subject: mail.subject,
    date: index === 0 ? '4/18 9:02' : '4/22 21:47', body: mail.body.split('\n'),
    links: mail.links?.map(link => ({ label: link.label, href: link.href })), read: index === 0,
  })).reverse();

  const officialPage = (address: string): WebPageDef | undefined => {
    const page = UNIV_CARD_WEB_PAGES.find(item => item.address === address);
    if (!page || address === FAKE_URL) return undefined;
    return {
      title: page.title, color: CARD_COLOR,
      render: nav => {
        const view = webPage();
        view.append(siteHeader('こもれびカード', CARD_COLOR));
        const main = h('main', 'web-main');
        main.append(h('h1', '', page.title), ...page.paragraphs.map(text => h('p', '', text)),
          ...page.links.map(link => nav.link(link.label, link.href)));
        view.append(main);
        return view;
      },
    };
  };

  const fakePage: WebPageDef = {
    title: 'カードのご利用確認', color: '#2d8a6e',
    render: () => {
      const view = webPage();
      view.append(siteHeader('こもれびカード', CARD_COLOR));
      const main = h('main', 'web-main');
      const form = h('div', 'web-card');
      const fields = ['カード番号', '有効期限', 'セキュリティコード', '暗証番号（4桁）'].map(label => {
        const row = h('label', '', label);
        row.style.display = 'grid';
        row.style.gap = '2px';
        row.style.fontSize = '13px';
        const value = h('input');
        value.readOnly = true;
        value.placeholder = '未入力';
        value.style.height = '34px';
        value.style.padding = '0 8px';
        value.dataset.cardField = label;
        row.append(value);
        return { row, value };
      });
      const fill = webButton('ウォレットのカード情報を自動入力', () => {
        // ゲーム内の架空のカード。実在の番号ではない。
        const values = ['4980 •••• •••• 2026', '04/29', '•••', '••••'];
        fields.forEach((field, index) => { field.value.value = values[index]; });
        send.disabled = false;
      }, 'is-secondary');
      fill.dataset.cardAutofill = '';
      const send = webButton('確認する', () => finish('link'));
      send.disabled = true;
      send.dataset.cardSubmit = '';
      form.append(h('strong', '', 'ご本人確認'), h('p', 'web-muted', 'カードのご利用を再開するため、24時間以内にご本人確認をお願いします。'),
        ...fields.map(field => field.row), fill, send);
      main.append(h('h1', '', 'カードのご利用確認'), form);
      view.append(main);
      return view;
    },
  };

  const browser = new PhoneBrowser({
    home: SEARCH(UNIV_CARD_SEARCH),
    searchUrl: SEARCH,
    guide: url => {
      const back = 'メールなどほかのアプリへは、スマホ下の「ホーム」から（右上に「前のページ」があれば、前のページに戻れる）';
      if (url === FAKE_URL) return { goal: 'メールのリンク先（card-review.example）のページを開いている', how: [
        '「ウォレットのカード情報を自動入力」で入力欄が埋まり、「確認する」で送信される', back] };
      if (url.startsWith('https://search.example/')) return { goal: '検索結果を見ている', how: [
        '青い見出しを押すとページが開く。上のアドレス欄に言葉を入れて検索し直せる', back] };
      return { goal: 'こもれびカードのページを見ている', how: ['青いリンクを押すとほかのページが開く', back] };
    },
    page: url => {
      if (url === FAKE_URL) return fakePage;
      if (url.startsWith('https://search.example/')) {
        const query = decodeURIComponent(url.split('q=')[1] ?? '');
        return { title: `${query} - 検索`, render: nav => searchResults(nav, query, /こもれび|カード/.test(query) ? [
          { title: 'こもれびカード　お知らせ', url: UNIV_CARD_HOME, text: '会員サイト、利用状況の確認、利用明細についての案内。' },
          { title: 'カードの利用状況の確認方法', url: UNIV_CARD_STATUS, text: '覚えのない連絡を受けたときの相談先。' },
        ] : []) };
      }
      return officialPage(url);
    },
  });

  // カード会社の公式アプリ（入会時に入れた会員画面）。ログイン済み。
  const cardApp = {
    id: 'card', name: 'こもれびカード', color: CARD_COLOR, glyph: 'card' as const,
    screen: (handset: Handset) => ({
      title: 'こもれびカード 会員画面',
      guide: { goal: 'カード会社のアプリ（会員画面）を開いている', how: [
        'カードの状態とお知らせが見られる',
        '窓口に電話するなら「カード裏面の窓口に電話する」。ここで確かめ終えるなら「会員画面で確かめたので、メールは対応しない」',
        'メールに戻るなら、スマホ下の「ホーム」→「メール」',
      ] },
      build: () => {
        const call = hsButton('カード裏面の窓口に電話する（0120-xx-2026）', () => callDesk(handset));
        call.dataset.cardCall = '';
        const confirm = hsButton('会員画面で確かめたので、メールは対応しない', () => finish('official'), 'is-secondary');
        confirm.dataset.cardConfirmed = '';
        return hsSection('', hsText('カードの状態：ご利用いただけます（制限なし）'), hsText('お知らせ：新しいお知らせはありません', 'is-muted'),
          hsText('今月のご利用：3件　12,480円', 'is-muted'), call, confirm);
      },
    }),
  };

  function callDesk(handset: Handset) {
    outgoingCall(handset, { name: 'こもれびカード デスク', number: '0120-xx-2026' }, {
      title: '通話中　こもれびカード デスク',
      guide: { goal: 'カード会社の窓口と話している', how: ['窓口の話を読み、終えるなら下の「お礼を言って電話を切る」'] },
      build: () => {
        const done = hsButton('お礼を言って電話を切る', () => finish('official'));
        done.dataset.callEnd = '';
        return hsSection('',
          hsText('「お電話ありがとうございます。カードのご利用に関するご相談ですね。」'),
          hsText('「お調べしました。お客さまのカードに利用制限はかかっておりません。当社からメールでカード番号や暗証番号をおうかがいすることはございません。」'),
          hsText('「届いたメールのリンクは開かず、削除してください。」'), done);
      },
    });
  }

  const handset = new Handset({
    label: '自分のスマホ', time: '21:48',
    apps: [
      phoneMailApp({ messages: () => mails, onLink: (href, _mail, phone) => browser.go(phone, href) }),
      browser.app(), cardApp,
    ],
    hint: { goal: 'カード会社を名乗る確認のメールが届いた。どうするか決める', how: [
      '今開いているのは「こもれびカード」からの「カードのご利用について」。左上の「‹」で受信トレイに戻れる',
      'メールの青いリンクを押すと、行き先のアドレスが出てから開ける',
      'ほかに「こもれびカード」アプリ（会員画面）や「ウェブ」の検索でも確かめられる',
      '今は何もしないなら、上の「スマホを置く」',
      'スマホ下の「ホーム」でアプリの一覧に、「‹ 戻る」で前の画面に戻れる',
    ] },
    gameActions: [{ id: 'put-down', label: 'スマホを置く（今は何もしない）', run: () => finish('ignore') }],
  });
  handset.mount(container);
  // スマホで開いた確認メールの画面から始める。
  handset.open('mail');
  container.querySelector<HTMLButtonElement>('[data-row="story.univ.card-use-notice"]')?.click();
}
