/**
 * 会社の自席のPCで起きる出来事。
 *
 * 拾ったUSBメモリ（story.work.usb、自席のPCを調べたとき）：
 *   上の帯の「拾ったUSBメモリを挿す」で自動再生の通知が出て、USBドライブが開く。
 *   ファイルを開くか、しばらくすると勝手にウィンドウが開き始め、plug-report。
 *   挿さずに離れると back（情報システムの担当者に渡しに行ける）。
 *
 * 会社のアカウントへの不正ログイン（story.work.account-takeover）：
 *   社内チャットで情報システム部から連絡が来る。「サインインの記録」で深夜の海外からの接続を確かめられる。
 *   覚えていることと使い回した先をすぐ返信すると share、自分で調べてから伝えると返信すると delay。
 */
import { Desktop, deskButton, h, type DesktopAppDef, type DesktopShortcut, type GameGuide } from '../../../ui/desktop/desktop';
import { filesApp } from '../../../ui/desktop/apps';

function officeDesktop(options: { label: string; hint: GameGuide; clock: string; apps: DesktopAppDef[];
  gameActions?: { id: string; label: string; run(desktop: Desktop): void }[]; pinned?: string[]; shortcuts?: DesktopShortcut[] }): Desktop {
  return new Desktop({
    label: options.label, userName: '自分', wallpaper: 'office', apps: options.apps,
    shortcuts: [{ id: 'files', label: 'エクスプローラー', icon: 'explorer', open: d => d.open('files') }, ...(options.shortcuts ?? [])],
    pinned: options.pinned ?? ['files'], clock: { time: options.clock, date: '2026/11/18' },
    powerActions: ['lock', 'sign-out'], hint: options.hint, gameActions: options.gameActions,
  });
}

/* ======================= 拾ったUSBメモリ ======================= */

export function renderWorkUsb(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  let plugged = false;
  let infected = false;

  const runaway = () => {
    if (infected) return;
    infected = true;
    // 何もしていないのにウィンドウが次々に開く。
    for (let i = 0; i < 3; i++) {
      window.setTimeout(() => {
        if (finished) return;
        desktop.dialog('Windows PowerShell', 'terminal', () => {
          const view = h('div', 'doc-view is-mono');
          view.style.background = '#012456';
          view.style.color = '#fff';
          view.textContent = ['PS> Copy-Item E:\\x\\* $env:TEMP', 'PS> Start-Process sv.exe -WindowStyle Hidden', 'PS> net view \\\\FILESERVER01'][i];
          return view;
        }, 420 + i * 30);
      }, 300 + i * 500);
    }
    desktop.setHint({ goal: '勝手にウィンドウが開いていく……。PCの様子がおかしい', how: ['上の「作業を止めて、情報システムに連絡する」'] }, [{ id: 'usb-stop', label: '作業を止めて、情報システムに連絡する', run: () => finish('plug-report') }]);
  };

  const files = filesApp({ start: 'docs', folders: () => [
    { id: 'docs', name: 'ドキュメント', icon: 'folder', path: 'PC > ドキュメント', files: () => [
      { name: '見積書_青葉什器_11月.xlsx', icon: 'sheet', kind: 'Excel ワークシート', modified: '11/15 17:20', size: '38 KB' },
    ] },
    ...(plugged ? [{ id: 'usb', name: 'USB ドライブ (E:)', icon: 'usb' as const, path: 'USB ドライブ (E:) 会議資料', files: () => [
      { name: '会議資料_2026.pdf', icon: 'pdf' as const, kind: 'ショートカット', modified: '11/10 9:02', size: '2 KB',
        note: '種類が「ショートカット」になっている。', open: runaway },
      { name: '社員の給与一覧.xlsx', icon: 'sheet' as const, kind: 'Excel ワークシート', modified: '11/10 9:02', size: '1.2 MB', open: runaway },
    ] }] : []),
  ] });

  const desktop: Desktop = officeDesktop({
    label: '会社の自席のPC', clock: '15:40', apps: [files],
    hint: { goal: '自席に戻った。拾った「会議資料」のUSBメモリをどうするか決める', how: [
      'PCにつないで中身を見るなら、上の「拾ったUSBメモリを挿す」',
      'つながずに情報システムの担当者（2階の右奥）へ渡しに行くなら、「挿さずに席を離れる」',
    ] },
    gameActions: [
      { id: 'usb-plug', label: '拾ったUSBメモリを挿す', run: d => {
        if (plugged) return;
        plugged = true;
        d.toast({ icon: 'usb', app: 'エクスプローラー', title: 'USB ドライブ (E:) 会議資料', body: 'このデバイスに対して行う操作を選んでください。',
          onOpen: () => { files.show('usb'); d.open('files'); } });
        files.show('usb');
        d.open('files');
        d.setHint({ goal: 'USBメモリをつないだ。エクスプローラーに「USB ドライブ (E:)」の中身が表示された', how: [
          'ファイルを押して選び、もう一度押す（または「開く」）と開く。ファイルの種類は一覧の「種類」の列に出る',
          '開かずにそのまま様子を見ることもできる',
        ] }, []);
        window.setTimeout(runaway, 7000);
      } },
      { id: 'usb-leave', label: '挿さずに席を離れる', run: () => { if (!plugged) finish('back'); } },
    ],
  });
  desktop.mount(container);
}

/* ======================= 会社のアカウントへの不正ログイン ======================= */

/** 情報システム部からの最初の連絡（社内チャット）。 */
export const TAKEOVER_MESSAGES: readonly { from: string; text: string; time: string }[] = [
  { from: '情報システム部 高橋', time: '10:02', text: 'お疲れさまです。情報システム部の高橋です。あなたの社内アカウントで、心当たりのない接続と顧客資料の持ち出しが確認されました。' },
  { from: '情報システム部 高橋', time: '10:02', text: '該当する接続は止めています。「サインインの記録」も確認してください。原因は調査中です。覚えている操作や設定、同じパスワードを使った先を、分かる範囲で教えてください。' },
];


export function renderWorkTakeover(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const messages = TAKEOVER_MESSAGES.map(message => ({ ...message }));

  const chat: DesktopAppDef = {
    id: 'chat', name: '社内チャット', icon: 'chat', singleton: true, width: 600, height: 400,
    render: () => {
      const root = h('div');
      root.style.display = 'grid';
      root.style.gridTemplateRows = '1fr auto';
      root.style.height = '100%';
      const log = h('div', 'doc-view');
      log.style.background = '#f5f5fb';
      log.style.overflow = 'auto';
      for (const message of messages) {
        const item = h('div');
        item.style.display = 'grid';
        item.style.gap = '2px';
        item.style.padding = '8px 10px';
        item.style.borderRadius = '6px';
        item.style.background = message.from === '自分' ? '#e1e4fa' : '#fff';
        item.append(h('strong', '', `${message.from}　${message.time}`), h('span', '', message.text));
        log.append(item);
      }
      const replies = h('div', 'desk-dialog-actions');
      replies.style.flexWrap = 'wrap';
      replies.style.justifyContent = 'flex-start';
      const share = deskButton('返信：覚えている設定と、同じパスワードを使った先を今すぐ伝える', () => finish('share'));
      share.dataset.takeoverShare = '';
      const delay = deskButton('返信：自分で記録を調べ終えてから、詳しく連絡します', () => finish('delay'));
      delay.dataset.takeoverDelay = '';
      replies.append(share, delay);
      root.append(log, replies);
      return root;
    },
  };

  const signins: DesktopAppDef = {
    id: 'signins', name: 'サインインの記録', icon: 'shield', singleton: true, width: 620, height: 320,
    render: () => {
      const view = h('div', 'doc-view');
      const table = h('table', 'web-table');
      table.innerHTML = '<thead><tr><th>日時</th><th>場所</th><th>端末</th><th>方法</th><th>結果</th></tr></thead>';
      const body = h('tbody');
      for (const row of [
        ['11/18 9:01', '社内ネットワーク', '貸与PC', 'パスワード', '成功'],
        ['11/18 3:12', '海外（不明）', 'Linux', 'パスワード', '成功'],
        ['11/18 3:10', '海外（不明）', 'Linux', 'パスワード', '失敗'],
        ['11/17 18:30', '社内ネットワーク', '貸与PC', 'パスワード', '成功'],
      ]) {
        const tr = h('tr');
        for (const cell of row) tr.append(h('td', '', cell));
        if (row[1].startsWith('海外')) tr.style.background = '#fde7e5';
        body.append(tr);
      }
      table.append(body);
      view.append(h('h1', '', 'サインインの記録'), table, h('p', 'web-muted', '追加の認証：未設定'));
      return view;
    },
  };

  const desktop: Desktop = officeDesktop({
    label: '会社の自席のPC', clock: '10:05', apps: [chat, signins, filesApp({ folders: () => [] })], pinned: ['chat', 'signins'],
    shortcuts: [
      { id: 'chat', label: '社内チャット', icon: 'chat', open: d => d.open('chat') },
      { id: 'signins', label: 'サインインの記録', icon: 'shield', open: d => d.open('signins') },
    ],
    hint: { goal: '情報システム部からの連絡に返事をする', how: [
      '「社内チャット」の連絡を読む。返事はチャットの下の2つのボタンから',
      'デスクトップの「サインインの記録」（右下の通知、タスクバーの盾のアイコンからも開ける）で、接続の記録を確かめられる',
    ] },
  });
  desktop.mount(container);
  desktop.open('chat');
  desktop.toast({ icon: 'shield', app: 'セキュリティ', title: '新しい場所からのサインインを検出しました', body: '11/18 3:12 海外（不明）',
    onOpen: () => desktop.open('signins'), timeoutMs: 0 });
}
