import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { UNIV_SECURITY } from './univ-security';

const createText = (tag: 'p' | 'strong' | 'code', text: string): HTMLElement => {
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
  const close = action('ブラウザを閉じて席を譲る', () => choose(signedIn.size ? 'leave' : 'logout'));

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

  for (const tab of toggles) tab.setAttribute('aria-pressed', 'false');
  container.replaceChildren(status, ...toggles, menu, close);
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
    address: networkOptions[1].address, title: '喫茶店のご案内',
    summary: '喫茶店のゲスト回線から開く店内案内。',
    keywords: [], exactQueries: [],
    paragraphs: ['ご来店ありがとうございます。レジ横の掲示にも接続先の案内があります。'],
    links: [],
  },
];

function renderWifi(container: HTMLElement, choose: (choiceId: string) => void): void {
  const note = liveText('店内の案内や接続先を確かめられます。');
  const status = liveText('Wi-Fi：未接続');
  const networkList = document.createElement('div');
  networkList.setAttribute('role', 'group');
  networkList.setAttribute('aria-label', 'Wi-Fiを選ぶ');
  const web = document.createElement('div');
  web.setAttribute('role', 'group');
  web.setAttribute('aria-label', 'ウェブの接続先');

  const networkButtons = networkOptions.map(network => action(network.name, () => {
    status.textContent = `Wi-Fi：${network.name} に接続`;
    for (const button of networkButtons) button.setAttribute('aria-pressed', String(button.textContent === network.name));
    web.replaceChildren(action('接続先のウェブ案内を開く', () => {
      web.replaceChildren(
        createText('strong', network.name === UNIV_CAFE_NETWORK ? '喫茶店のご案内' : '残高照会'),
        createText('code', network.address),
      );
      if (network.name !== UNIV_CAFE_NETWORK) web.append(action('表示された残高照会を使う', () => choose('login')));
      (web.querySelector('button') ?? networkButtons[networkOptions.indexOf(network)]).focus();
    }));
    web.querySelector('button')?.focus();
  }));
  for (const button of networkButtons) button.setAttribute('aria-pressed', 'false');
  networkList.append(...networkButtons);

  const readSign = action('店内の掲示を見る', () => { note.textContent = `店内の掲示「お客さま用Wi-Fi：${UNIV_CAFE_NETWORK}」`; });
  const ask = action('マスターに接続名を聞く', () => { note.textContent = `マスター「店のは ${UNIV_CAFE_NETWORK}。つなぐと、うちのお知らせが開くよ」`; });
  const mobile = action('Wi-Fiを切り、いつもの銀行アプリを開く', () => choose('mobile'));
  container.replaceChildren(readSign, ask, note, status, networkList, web, mobile);
}

export const renderUnivChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  switch (pending.event.id) {
    case UNIV_SECURITY.sharedPc: renderSharedComputer(container, choose); return true;
    case UNIV_SECURITY.wifi: renderWifi(container, choose); return true;
    default: return false;
  }
};
