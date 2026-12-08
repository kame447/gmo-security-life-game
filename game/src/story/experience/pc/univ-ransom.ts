/**
 * 「開けなくなったファイル」（story.univ.pc-infected）をノートPCで操作する。
 * 起動すると身代金の要求画面が出ている。ドキュメントのファイルは「.locked」になって開けない。
 * エクスプローラーの「大学クラウド（共有の保存先）」には昨日 18:02 の版が残っていて開ける。
 * 要求画面から支払いページへ進んで支払うと pay。
 * 上の帯の「PCをネットから外して、情報窓口に相談する」で ask。
 * 支払いはゲーム内の再現で、実際には行わない。
 */
import { Desktop, deskButton, h } from '../../../ui/desktop/desktop';
import { filesApp, openDocument } from '../../../ui/desktop/apps';

const LOCKED = [
  { name: 'レポート資料.docx.locked', kind: 'LOCKED ファイル', modified: '今日 0:12', size: '1.2 MB' },
  { name: 'ゼミ発表.pptx.locked', kind: 'LOCKED ファイル', modified: '今日 0:12', size: '3.4 MB' },
  { name: '写真_旅行.zip.locked', kind: 'LOCKED ファイル', modified: '今日 0:12', size: '48 MB' },
];

export function renderUnivRansom(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };

  const note = () => {
    const root = h('div', 'doc-view');
    root.style.background = '#2a0b0b';
    root.style.color = '#ffd7d2';
    root.style.minHeight = '100%';
    root.append(h('h1', '', 'あなたのファイルは暗号化されました'),
      h('p', '', 'ドキュメント・写真・資料はすべて暗号化されました。元に戻せるのは私たちだけです。'),
      h('p', '', '48時間以内に電子マネー 50,000円 を支払えば、復元用のキーを送ります。期限を過ぎるとファイルは削除されます。'),
      h('p', '', '残り時間：47:12:09'));
    const pay = deskButton('支払いの方法を見る', () => desktop.open('pay'), 'desk-btn is-danger');
    pay.dataset.ransomPay = '';
    root.append(pay);
    return root;
  };

  const payPage = () => {
    const root = h('div', 'doc-view');
    root.append(h('h1', '', 'お支払い'), h('p', '', '電子マネーのコード（50,000円分）を入力してください。確認後、復元用のキーを送ります。'),
      h('p', 'web-muted', 'この操作はゲーム内の再現で、実際の支払いは行いません。'));
    const code = h('input', 'desk-input');
    code.readOnly = true;
    code.value = 'ゲーム内のギフトコード（50,000円分）';
    const send = deskButton('支払う', () => finish('pay'), 'desk-btn is-danger');
    send.dataset.ransomConfirm = '';
    root.append(code, send);
    return root;
  };

  const files = filesApp({ start: 'docs', folders: () => [
    { id: 'docs', name: 'ドキュメント', icon: 'folder', path: 'PC > ドキュメント', files: () => LOCKED.map(file => ({
      ...file, icon: 'locked' as const,
      open: () => desktop.toast({ icon: 'warning', app: 'エクスプローラー', title: 'ファイルを開けません', body: `${file.name} を開くアプリがありません。`, timeoutMs: 4000 }),
    })) },
    { id: 'cloud', name: '大学クラウド', icon: 'cloud', path: '大学クラウド（共有の保存先） > ゼミ', files: () => [
      { name: 'レポート資料.docx', icon: 'doc', kind: 'Word 文書', modified: '昨日 18:02', size: '1.1 MB', note: '昨日 18:02 に保存した版。クラウド上にあり、開けます。',
        open: () => openDocument(desktop, 'レポート資料.docx', 'doc', ['第2章　地域のお店の聞き取り調査', '（昨日 18:02 までの内容が残っている）'], false, 'レポート資料') },
      { name: 'ゼミ発表.pptx', icon: 'doc', kind: 'PowerPoint', modified: '昨日 17:40', size: '3.3 MB', note: '昨日 17:40 に保存した版。クラウド上にあり、開けます。' },
    ] },
  ] });

  const desktop: Desktop = new Desktop({
    label: '自分のノートPC（翌日）', userName: 'じぶん', wallpaper: 'dark',
    apps: [
      { id: 'note', name: '復元のご案内', icon: 'warning', singleton: true, width: 520, height: 330, render: note },
      { id: 'pay', name: 'お支払い', icon: 'warning', singleton: true, hidden: true, width: 460, height: 300, render: payPage },
      files,
    ],
    shortcuts: [
      { id: 'readme', label: '復元方法を読んで.txt', icon: 'note', open: d => d.open('note') },
      { id: 'files', label: 'エクスプローラー', icon: 'explorer', open: d => d.open('files') },
    ],
    pinned: ['files'],
    clock: { time: '9:05', date: '2026/04/27' },
    powerActions: ['lock', 'shutdown'],
    hint: { goal: '翌朝、ノートPCの様子がおかしい。資料が開けない。どうするか決める', how: [
      '画面の「復元のご案内」を読む。支払うなら、案内の「支払いの方法を見る」から',
      '開いたウィンドウは、右上の「×」で閉じられる（デスクトップの「復元方法を読んで.txt」で開き直せる）',
      'デスクトップや下のタスクバーの「エクスプローラー」で、ファイルの様子や「大学クラウド」を確かめられる',
      '情報窓口に相談するなら、上の「PCをネットから外して、情報窓口に相談する」',
    ] },
    gameActions: [{ id: 'ask-helpdesk', label: 'PCをネットから外して、情報窓口に相談する', run: () => finish('ask') }],
  });
  desktop.mount(container);
  desktop.open('note');
  desktop.toast({ icon: 'cloud', app: '大学クラウド', title: '同期を一時停止しました', body: '変更されたファイルが多数見つかりました。クラウドの以前の版は保持されています。', timeoutMs: 0 });
}
