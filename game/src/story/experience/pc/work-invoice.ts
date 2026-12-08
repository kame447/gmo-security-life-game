/**
 * 「振込先の変更」（story.work.invoice）を自席のPCで操作する。
 * メールには青葉什器を名乗る請求書（差出人 torihlki.example、振込先が「港支店・アオバショウジ」に変わった）が届いている。
 * 社内ポータルの取引先台帳には、登録済みの口座（青葉支店・アオバジュウキ）と連絡先がある。
 * - 「支払依頼」アプリで請求書の内容を読み込み、経理へ依頼を送ると pay。
 * - 上の帯の「台帳の連絡先に確認する」で総務経由で青葉什器の代表窓口に電話し、変更していないと確かめると call。
 * - 「席を立つ」で review（あとで後輩に声をかけられる）。
 */
import { Desktop, deskButton, h, type DesktopAppDef } from '../../../ui/desktop/desktop';
import { browserApp, type WebPageDef } from '../../../ui/desktop/browser';
import { mailApp, type DeskMail } from '../../../ui/desktop/apps';
import { siteHeader, webPage } from '../../../ui/desktop/web-kit';
import { WORK_INVOICE_DIRECTORY, WORK_INVOICE_MAILS, WORK_INVOICE_WEB_PAGES } from '../../../data/work-invoice';

export function renderWorkInvoice(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };

  const mails: DeskMail[] = WORK_INVOICE_MAILS.map((mail, index) => ({
    id: mail.id, from: mail.from, address: mail.fromAddress, subject: mail.subject, date: ['11/25 9:00', '11/25 11:20', '11/25 14:05'][index] ?? '',
    body: mail.body.split('\n'), read: index !== 2,
  })).reverse();

  const portalPage = (address: string): WebPageDef | undefined => {
    const page = WORK_INVOICE_WEB_PAGES.find(item => item.address === address);
    if (!page) return undefined;
    return {
      title: page.title, color: '#2d4f6c',
      render: nav => {
        const view = webPage();
        view.append(siteHeader('社内ポータル', '#2d4f6c'));
        const main = h('main', 'web-main');
        main.append(h('h1', '', page.title), ...page.paragraphs.map(text => h('p', '', text)), ...page.links.map(link => nav.link(link.label, link.href)));
        view.append(main);
        return view;
      },
    };
  };

  const browser = browserApp({ homeUrl: WORK_INVOICE_DIRECTORY, tabs: [WORK_INVOICE_DIRECTORY], page: portalPage });

  const payment: DesktopAppDef = {
    id: 'payment', name: '支払依頼', icon: 'bank', singleton: true, width: 560, height: 420,
    render: () => {
      const view = h('div', 'doc-view');
      const form = h('div');
      form.style.display = 'grid';
      form.style.gap = '6px';
      const fields = ['取引先', '発注番号', '金額', '振込先', '口座名義'].map(label => {
        const row = h('label', 'desk-field');
        row.append(h('span', 'desk-field-label', label));
        const input = h('input', 'desk-input');
        input.readOnly = true;
        input.placeholder = '未入力';
        input.dataset.paymentField = label;
        row.append(input);
        form.append(row);
        return input;
      });
      const load = deskButton('メールの請求書から読み込む', () => {
        ['青葉什器', 'AO-042', '84,000円', 'しおかぜ銀行　港支店', 'アオバショウジ'].forEach((value, index) => { fields[index].value = value; });
        send.disabled = false;
        desktop.setHint({ goal: '支払依頼に、メールの請求書の内容を読み込んだ', how: [
          '送るなら「経理へ支払依頼を送る」。送らずに閉じるなら、ウィンドウ右上の「×」',
          '取引先に確かめるなら上の「台帳の連絡先に確認する」。まだ決めないなら「席を立つ」',
        ] });
      });
      load.dataset.paymentLoad = '';
      const send = deskButton('経理へ支払依頼を送る', () => finish('pay'), 'desk-btn is-primary');
      send.disabled = true;
      send.dataset.paymentSend = '';
      view.append(h('h1', '', '支払依頼（経理あて）'), h('p', 'web-muted', '承認後、経理の担当者が振込を行います。'), form, load, send);
      return view;
    },
  };

  const callVendor = (d: Desktop) => d.dialog('内線電話', 'chat', close => {
    const body = h('div');
    const inner = h('div', 'desk-dialog-body');
    inner.append(h('p', '', '総務「青葉什器さんの代表窓口ですね。台帳に登録している番号におつなぎします。」'),
      h('p', '', '青葉什器「お世話になっております。振込先ですか？ 当社は口座を変更しておりませんし、そのようなメールもお送りしていません。」'),
      h('p', '', '青葉什器「念のため、請求書を正式な窓口から再発行いたします。」'));
    const actions = h('div', 'desk-dialog-actions');
    const ok = deskButton('お礼を言い、経理に保留を伝える', () => { close(); finish('call'); }, 'desk-btn is-primary');
    ok.dataset.vendorConfirmed = '';
    actions.append(ok);
    body.append(inner, actions);
    return body;
  }, 480);

  const desktop: Desktop = new Desktop({
    label: '会社の自席のPC', userName: '自分', wallpaper: 'office',
    apps: [mailApp({ account: 'me@minato-office.example', messages: () => mails, onLink: () => undefined }), browser, payment],
    shortcuts: [{ id: 'payment', label: '支払依頼', icon: 'bank', open: d => d.open('payment') }],
    pinned: ['mail', 'browser', 'payment'],
    clock: { time: '15:30', date: '2026/11/25' }, powerActions: ['lock', 'sign-out'],
    hint: { goal: '月末の締め。青葉什器の請求書を確かめて、支払いをどう進めるか決める', how: [
      'メールの受信トレイで「青葉什器 田中」の「AO-042 見本棚のご請求」（● 未読）を押すと、右に本文が出る（差出人の名前とアドレスの両方が見られる）',
      '下のタスクバーのブラウザーで、社内ポータルの「取引先台帳」と見比べられる',
      '支払うなら、デスクトップの「支払依頼」で請求書を読み込んで経理へ送る',
      '取引先に確かめるなら上の「台帳の連絡先に確認する」。まだ決めないなら「席を立つ」',
    ] },
    gameActions: [
      { id: 'invoice-call', label: '台帳の連絡先に確認する（総務経由）', run: d => callVendor(d) },
      { id: 'invoice-later', label: '席を立つ（あとで見比べる）', run: () => finish('review') },
    ],
  });
  desktop.mount(container);
  desktop.open('mail');
}

/**
 * 「だまし取られたお金」（story.work.invoice-aftermath）を自席のPCで操作する。
 * 青葉什器から「入金が確認できない。振込先の変更は頼んでいない」というメールが届き、社内チャットで先輩が分担を持ちかける。
 * 分かっている記録をすぐ共有すると share（旧 report）、自分で記録をそろえてからにすると delay（旧 hide）。
 */
export function renderWorkInvoiceAftermath(container: HTMLElement, choose: (choiceId: string) => void, choiceIds: readonly string[]): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const share = choiceIds.find(id => id === 'share' || id === 'report') ?? 'share';
  const delay = choiceIds.find(id => id === 'delay' || id === 'hide') ?? 'delay';
  const mails: DeskMail[] = [
    { id: 'aoba-unpaid', from: '青葉什器 経理', address: 'keiri@aoba-juki.example', subject: 'AO-042 ご入金の確認について', date: '12/2 10:15',
      body: ['先日ご請求した AO-042（84,000円）ですが、当社の口座ではまだご入金を確認できておりません。',
        '振込先の変更はお願いしておりません。登録のとおり、しおかぜ銀行 青葉支店（アオバジュウキ）です。'], read: false },
    { id: 'fake-invoice', from: '青葉什器 田中', address: 'tanaka@torihlki.example', subject: 'AO-042 見本棚のご請求', date: '11/25 14:05',
      body: ['今月から振込先が変わりました。', '振込先　しおかぜ銀行　港支店', '口座名義　アオバショウジ'], read: true },
  ];
  const chat: DesktopAppDef = {
    id: 'chat', name: '社内チャット', icon: 'chat', singleton: true, width: 560, height: 360,
    render: () => {
      const root = h('div', 'doc-view');
      root.append(h('strong', '', '職場の先輩　12/2 10:20'),
        h('p', '', '青葉什器さんから入金が確認できないと連絡が来たよ。受信した請求書と、実際に送金した記録を確認しよう。'),
        h('p', '', 'まだ原因は決めつけられない。経理から銀行へ相談してもらう準備と、取引の経緯の確認を手分けしよう。'));
      const now = deskButton('返信：分かっている記録（請求メール・支払依頼）をすぐ共有し、経理の連絡と調査を分担する', () => finish(share));
      now.dataset.aftermathShare = '';
      const later = deskButton('返信：記録を自分でそろえてから、経理へ連絡します', () => finish(delay));
      later.dataset.aftermathDelay = '';
      root.append(now, later);
      return root;
    },
  };
  const desktop: Desktop = new Desktop({
    label: '会社の自席のPC', userName: '自分', wallpaper: 'office',
    apps: [mailApp({ account: 'me@minato-office.example', messages: () => mails, onLink: () => undefined }), chat],
    pinned: ['mail', 'chat'], clock: { time: '10:22', date: '2026/12/02' }, powerActions: ['lock', 'sign-out'],
    hint: { goal: '一週間後。取引先と先輩からの連絡を読んで、どう対応するか決める', how: [
      '「メール」の受信トレイで「青葉什器 経理」の「AO-042 ご入金の確認について」（● 未読）を押して読む。ウィンドウは下のタスクバーで切り替えられる',
      '「社内チャット」の下の2つのボタンから、先輩への返信を選ぶ',
    ] },
  });
  desktop.mount(container);
  desktop.open('mail');
  desktop.open('chat');
}
