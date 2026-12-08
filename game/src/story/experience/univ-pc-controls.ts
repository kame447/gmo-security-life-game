/**
 * 「開けなくなったファイル」の操作画面。端末の表示・共有の保存先・情報窓口・支払い画面を
 * 自分で開いて見比べてから決める。すべてゲーム内の架空画面で、実際の支払いや通信はしない。
 * 結果の ID は従来の選択肢（pay / ask）のまま。
 */
function node(tag: 'p' | 'strong', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function action(label: string, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'life-choice-option';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

export function renderUnivInfectedPc(container: HTMLElement, choose: (choiceId: string) => void): void {
  let storageSeen = false;

  function show(...nodes: HTMLElement[]): void {
    container.replaceChildren(...nodes);
    container.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  const menu = (): HTMLElement[] => [
    action('パソコンの画面を見る', desktop),
    action('共有の保存先を開く', storage),
    action('情報窓口の案内を開く', desk),
    action('支払いの案内を開く', payment),
  ];

  function home(): void {
    show(node('strong', '作業用パソコン'), node('p', 'レポート資料が開けない。画面に案内が出ている。'), ...menu());
  }
  function desktop(): void {
    show(node('strong', 'デスクトップ'), node('p', 'レポート資料.docx：開けません'),
      node('p', '「復元には5万円」と表示されている。'), ...menu());
  }
  function storage(): void {
    storageSeen = true;
    show(node('strong', '共有の保存先'),
      node('p', 'レポート資料.docx　昨日 18:02 の版：開ける'),
      node('p', 'レポート資料.docx　今日の版：開けません'), ...menu());
  }
  function desk(): void {
    const ask = action('保存先と端末の状況を伝えて相談する', () => choose('ask'));
    ask.dataset.choiceId = 'ask';
    ask.disabled = !storageSeen;
    show(node('strong', '情報窓口'),
      node('p', '端末の状況と、資料の保存先を伝えると、端末の確認を進められます。'),
      node('p', storageSeen ? '伝える保存先：共有の保存先（昨日 18:02 の版あり）' : '伝える保存先：まだ確かめていない'),
      ask, ...menu());
  }
  function payment(): void {
    const pay = action('表示された5万円の支払いを進める', () => choose('pay'));
    pay.dataset.choiceId = 'pay';
    show(node('strong', '支払いの案内'), node('p', '指定の口座へ5万円。支払うとファイルを復元すると書かれている。'),
      node('p', 'この操作はゲーム内の再現で、実際の支払いは行いません。'), pay, ...menu());
  }
  home();
}
