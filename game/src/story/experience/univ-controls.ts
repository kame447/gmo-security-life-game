import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { renderWeb } from '../../ui/phone-web';
import { renderUnivCafeShift } from './univ-daily-controls';
import { renderUnivInfectedPc } from './univ-pc-controls';
import { UNIV_CAREER } from './univ-career';
import { renderUnivFootprint } from './univ-footprint-controls';
import { UNIV_DAILY } from './univ-daily';
import { UNIV_SECURITY, univSharedPcExitChoice } from './univ-security';

const createText = (tag: 'p' | 'strong', text: string): HTMLElement => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

function action(label: string, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'life-choice-option';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

function liveText(text: string): HTMLElement {
  const node = createText('p', text);
  node.setAttribute('role', 'status');
  return node;
}

function renderSharedComputer(container: HTMLElement, choose: (choiceId: string) => void): void {
  const services = ['メール', 'SNS'] as const;
  const signedIn = new Set<string>(services);
  const status = liveText('共用PC：メールとSNSにログイン中');
  const menu = document.createElement('div');
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'サービスのメニュー');
  const toggles = services.map(service => action(`${service}のメニュー`, () => openMenu(service)));
  const close = action('ブラウザを閉じて席を譲る', () => choose(univSharedPcExitChoice(signedIn.has('メール'), signedIn.has('SNS'))));

  function openMenu(service: typeof services[number]): void {
    for (const tab of toggles) {
      tab.setAttribute('aria-pressed', String(tab.textContent === `${service}のメニュー`));
    }
    if (!signedIn.has(service)) {
      menu.replaceChildren(createText('p', `${service}：ログアウト済み`));
      return;
    }
    const logout = action(`${service}からログアウト`, () => {
      signedIn.delete(service);
      status.textContent = signedIn.size ? `共用PC：${[...signedIn].join('と')}にログイン中` : '共用PC：メールとSNSはログアウト済み';
      openMenu(service);
      toggles[services.indexOf(service)].focus();
    });
    menu.replaceChildren(createText('strong', service), logout);
    logout.focus();
  }

  // Closing the window is not a service logout. Keep the session state when reopening.
  const closeWindow = action('ブラウザを閉じる（まだ席を譲らない）', () => {
    const reopen = action('ブラウザをもう一度開く', () => {
      showBrowser();
      toggles[0].focus();
    });
    container.replaceChildren(createText('p', 'デスクトップ：ブラウザは閉じています。'), reopen, close);
    reopen.focus();
  });
  function showBrowser(): void {
    menu.replaceChildren();
    for (const tab of toggles) tab.setAttribute('aria-pressed', 'false');
    container.replaceChildren(status, ...toggles, menu, closeWindow, close);
  }
  showBrowser();
}

export const UNIV_CAFE_NETWORK = 'Komorebi-Guest';

const networkOptions = [
  { name: 'FREE_CAFE_WIFI', address: 'http://balance.tonarimachi-connect.example/' },
  { name: UNIV_CAFE_NETWORK, address: 'https://komorebi-cafe.example/guest' },
] as const;

export const UNIV_CAFE_WEB_PAGES = [
  {
    address: networkOptions[0].address, title: '残高照会',
    summary: '接続先が表示した残高照会の案内。',
    keywords: [], exactQueries: [],
    paragraphs: ['接続先から開いた案内。画面上部に表示されたアドレスを確認できます。'],
    links: [],
  },
  {
    address: networkOptions[1].address, title: 'カフェのご案内',
    summary: 'カフェのゲスト回線から開く店内案内。',
    keywords: [], exactQueries: [],
    paragraphs: ['ご来店ありがとうございます。レジ横の掲示にも接続先の案内があります。'],
    links: [],
  },
];

function renderWifi(container: HTMLElement, choose: (choiceId: string) => void): void {
  const note = liveText('店内の案内や接続先を確かめられます。');
  const networkList = document.createElement('div');
  networkList.setAttribute('role', 'group');
  networkList.setAttribute('aria-label', 'Wi-Fiを選ぶ');
  const readSign = action('店内の掲示を見る', () => { note.textContent = `店内の掲示「お客さま用Wi-Fi：${UNIV_CAFE_NETWORK}」`; });
  const ask = action('マスターに接続名を聞く', () => { note.textContent = `マスター「店のは ${UNIV_CAFE_NETWORK}。つなぐと、うちのお知らせが開くよ」`; });
  const mobile = action('Wi-Fiを切り、いつもの銀行アプリを開く', () => choose('mobile'));
  const back = action('接続先を選び直す', () => {
    showNetworks();
    networkList.querySelector('button')?.focus();
  });

  function showNetworks(): void {
    container.replaceChildren(readSign, ask, note, networkList, mobile);
  }

  function openPreview(index: number, status: HTMLElement): void {
    const page = UNIV_CAFE_WEB_PAGES[index];
    const preview = renderWeb({ kind: 'page', address: page.address, page }, {
      search() {}, lucky() {}, open() {},
    });
    const disclosure = preview.querySelector<HTMLButtonElement>('.phone-web-address');
    const address = preview.querySelector<HTMLElement>('.phone-web-address-details');
    if (disclosure && address) {
      address.id = 'univ-wifi-web-address';
      disclosure.setAttribute('aria-controls', address.id);
    }
    const follow = networkOptions[index].name !== UNIV_CAFE_NETWORK ?
      [action('表示された残高照会を使う', () => choose('login'))] : [];
    container.replaceChildren(status, preview, ...follow, back, mobile);
    disclosure?.focus();
  }

  for (const [index, network] of networkOptions.entries()) {
    networkList.append(action(network.name, () => {
      const status = liveText(`Wi-Fi：${network.name} に接続`);
      const open = action('接続先のウェブ案内を開く', () => openPreview(index, status));
      container.replaceChildren(status, open, back, mobile);
      open.focus();
    }));
  }
  showNetworks();
}

/** The first job uses a short handoff memo rather than an abstract answer list. */
function renderFirstWork(container: HTMLElement, choose: (choiceId: string) => void): void {
  const note = document.createElement('section');
  note.setAttribute('aria-label', '引継ぎメモ');
  const rows = document.createElement('ol');
  const status = liveText('受け取り日と品目の並び方を選ぼう。');
  const dateFirst = action('受け取り日から並べる', () => arrange('read-together'));
  const itemFirst = action('品目の受け取り順から並べる', () => arrange('checklist'));
  const send = action('このメモを先輩に渡す', () => { if (selected) choose(selected); });
  let selected: 'read-together' | 'checklist' | undefined;
  send.disabled = true;
  for (const button of [dateFirst, itemFirst]) button.setAttribute('aria-pressed', 'false');
  function arrange(id: 'read-together' | 'checklist') {
    selected = id;
    const date = '受け取り希望日：金曜日';
    const items = ['品目：紙コップ 40個', '品目：ナプキン 2袋'];
    rows.replaceChildren(...(id === 'read-together' ? [date, ...items] : [...items, date]).map(text => {
      const row = document.createElement('li'); row.textContent = text; return row;
    }));
    dateFirst.setAttribute('aria-pressed', String(id === 'read-together'));
    itemFirst.setAttribute('aria-pressed', String(id === 'checklist'));
    status.textContent = id === 'read-together' ? '日付を先に確認できるメモになった。' : '品目を順に確認できるメモになった。';
    send.dataset.choiceId = id;
    send.disabled = false;
  }
  note.append(createText('strong', '引継ぎメモ'), rows, status);
  container.replaceChildren(createText('p', 'カフェからの依頼：金曜日までに紙コップ40個、ナプキン2袋。'), note, dateFirst, itemFirst, send);
}

/** Local fictional ticket pages. No external browsing, clipboard or OS actions. */
function renderTicketPurchase(container: HTMLElement, choose: (choiceId: string) => void): void {
  const listing = {
    address: 'https://ticket-stock.example/live', title: 'ライブの空席案内',
    summary: '先行受付の空席を案内します。', keywords: [], paragraphs: ['先行受付中。購入前に確認が必要です。'], links: [],
  };
  const source = {
    address: 'https://komorebi-band.example/live', title: 'バンド公式・ライブ情報',
    summary: '公演と販売窓口の案内。', keywords: [], paragraphs: ['先行受付は、こもれびチケットの販売窓口で受け付けます。'], links: [],
  };
  const official = {
    address: 'https://komorebi-ticket.example/live', title: 'こもれびチケット',
    summary: '公演の先行受付。', keywords: [], paragraphs: ['先行受付：1枚から申し込めます。購入内容は次の画面で確認できます。'], links: [],
  };
  const preview = (page: typeof listing) => renderWeb({ kind: 'page', address: page.address, page }, {
    search() {}, lucky() {}, open() {},
  });
  function show(...nodes: HTMLElement[]): void {
    container.replaceChildren(...nodes);
    container.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  const results = () => show(createText('strong', 'ライブのチケットを探す'),
    action('空席案内を開く', showListing), action('販売元を確かめる', showSource));
  function showListing(): void {
    show(preview(listing), action('購入前の確認に進む', showCheck),
      action('販売元を確かめる', showSource), action('検索結果へ戻る', results));
  }
  function showSource(): void {
    show(preview(source), action('公式の販売窓口を開く', showOfficial),
      action('空席案内へ戻る', showListing), action('検索結果へ戻る', results));
  }
  function showOfficial(): void {
    const proceed = action('この窓口で購入へ進む', () => choose('close'));
    proceed.dataset.choiceId = 'close';
    show(preview(official), proceed, action('販売元を確かめる', showSource));
  }
  function showCheck(): void {
    const proceed = action('ゲーム内で確認手順を進める', () => choose('follow'));
    proceed.dataset.choiceId = 'follow';
    show(createText('strong', '購入前の確認'), createText('p', '確認のため、ブラウザの外で操作するよう案内された。'),
      createText('p', 'この操作はゲーム内の再現です。実際の端末は操作しません。'),
      proceed, action('販売元を確かめる', showSource), action('空席案内へ戻る', showListing));
  }
  results();
}

/** Review the fictional statement before deciding whether to contact the issuer. */
function renderCardStatement(container: HTMLElement, choose: (choiceId: string) => void): void {
  function show(...nodes: HTMLElement[]): void {
    container.replaceChildren(...nodes);
    container.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  const back = action('明細へ戻る', showStatement);
  const wait = action('次の明細まで待つ', () => choose('leave'));
  wait.dataset.choiceId = 'leave';
  function showStatement(): void {
    show(createText('strong', 'こもれびカード　利用明細'),
      createText('p', '確認したい利用：50,000円'),
      action('利用明細の詳細を開く', showDetail),
      action('カード裏面の窓口を確認する', showContact), wait);
  }
  function showDetail(): void {
    show(createText('strong', '利用明細の詳細'),
      createText('p', '利用日：確認メールの案内を使った翌日'),
      createText('p', '利用内容：オンラインショッピング'),
      createText('p', '利用金額：50,000円'),
      createText('p', '自分で購入した覚えがない。'),
      action('カード裏面の窓口を確認する', showContact), back, wait);
  }
  function showContact(): void {
    const request = action('利用停止と調査を依頼する', () => choose('call'));
    request.dataset.choiceId = 'call';
    show(createText('strong', 'カード裏面の問い合わせ窓口'),
      createText('p', 'こもれびカード　利用に関するご相談'),
      createText('p', '伝える内容：身に覚えのないオンラインショッピング 50,000円'),
      createText('p', '利用停止と明細の調査を依頼できます。実際の電話や外部通信は行いません。'),
      request, back, wait);
  }
  showStatement();
}

/** Compare the message and independently opened company portal; only a final action records a choice. */
function renderPayrollNotice(container: HTMLElement, choose: (choiceId: string) => void): void {
  function show(...nodes: HTMLElement[]): void {
    container.replaceChildren(...nodes);
    container.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  function home(): void {
    show(createText('strong', '給与口座の手続き'), action('届いたメッセージを開く', message), action('社内ポータルを開く', portal));
  }
  function message(): void {
    show(createText('strong', 'SNSメッセージ'), createText('p', '差出人：人事担当'),
      createText('p', '給与の振込口座をA銀行からB銀行へ変更します。今日中に通帳とキャッシュカードを回収窓口へ発送してください。'),
      createText('p', '案内どおりにするなら「発送内容を確認する」で送るものと宛先を見られる。迷うなら「社内ポータルを開く」で、会社の案内と見比べよう。'),
      action('発送内容を確認する', review), action('社内ポータルを開く', portal), action('一覧へ戻る', home));
  }
  function review(): void {
    const send = action('通帳とカードを発送する', () => choose('send'));
    send.dataset.choiceId = 'send';
    show(createText('strong', '発送内容の確認'), createText('p', '送付物：A銀行の通帳とキャッシュカード'),
      createText('p', '宛先：メッセージに記載された回収窓口'), send,
      action('メッセージへ戻る', message), action('社内ポータルを開く', portal));
  }
  function portal(): void {
    const page = { address: 'https://minato-office.example/payroll', title: '社内ポータル・給与手続き',
      summary: '社員向けの給与手続き案内', keywords: [], links: [], paragraphs: [
        '今月の給与振込日：通常どおり。銀行変更のお知らせはありません。',
        '給与口座の手続きに関するお問い合わせ：総務経由で人事部へ。',
      ] };
    const check = action('登録済みの人事窓口に問い合わせる', () => choose('check'));
    check.dataset.choiceId = 'check';
    show(renderWeb({ kind: 'page', address: page.address, page }, { search() {}, lucky() {}, open() {} }),
      check, action('届いたメッセージを開く', message), action('一覧へ戻る', home));
  }
  home();
}

export const renderUnivChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  switch (pending.event.id) {
    case 'story.work.account-sale': renderPayrollNotice(container, choose); return true;
    case UNIV_DAILY.entrance:
      if (!pending.event.choices?.some(choice => choice.id === 'read-together') || !pending.event.choices.some(choice => choice.id === 'checklist')) return false;
      renderFirstWork(container, choose); return true;
    case UNIV_SECURITY.sharedPc: renderSharedComputer(container, choose); return true;
    case UNIV_SECURITY.captcha: renderTicketPurchase(container, choose); return true;
    case UNIV_SECURITY.cardFraud: renderCardStatement(container, choose); return true;
    case UNIV_SECURITY.wifi: renderWifi(container, choose); return true;
    case UNIV_DAILY.partTime: return renderUnivCafeShift(container, pending, choose);
    case UNIV_SECURITY.pcInfected: renderUnivInfectedPc(container, choose); return true;
    case UNIV_CAREER.footprint: renderUnivFootprint(container, choose); return true;
    default: return false;
  }
};
