/**
 * 配属初日の午後、貸与されたPCの初回サインイン（story.work.account-setup）。
 * 1. 配属のしおりにある初期パスワードでサインインする。
 * 2. 「パスワードを変更する必要があります」で、社内の基準（10文字以上・英大小文字・数字・記号）を満たす新しいパスワードを自分で決める。
 * 3. 追加の認証（会社指定の認証アプリ）を今設定するか、後回しにするかを選ぶ。設定する場合は、
 *    スマホの認証アプリで二次元コードを読み取り、表示された確認コードを入力する。
 * 4. デスクトップが開いたら、上の帯の「設定を終えて先輩に報告する」で終わる。
 *
 * 入力したパスワードはゲームの外へ送らず、保存もしない。私用のパスワード（手帳のメモ）や、
 * ゲーム内アプリに設定したパスワードと同じかどうかを、その場で照合するだけ（ハッシュで比較）。
 * 結果：専用＋認証あり unique／使い回し＋認証なし reuse／専用＋認証なし unique-later／使い回し＋認証あり reuse-mfa。
 */
import { Desktop, deskButton, gamePasswordInput, h, textInput, type GameGuide, type GameNote } from '../../../ui/desktop/desktop';
import { desktopIcon } from '../../../ui/desktop/icons';
import { authPhone, fakeQr, type AuthPhone } from '../../../ui/desktop/auth-phone';
import { fictionalAccountToken } from '../../../phone/fictional-account-token';
import { pcContext } from './context';

/** 配属のしおりに書かれた初期パスワード（ゲーム内の架空の値）。 */
export const WORK_INITIAL_PASSWORD = 'Mn#4827-Tq';
/** 手帳にメモしてある、私用のSNSやゲームでいつも使っているパスワード（ゲーム内の架空の値）。 */
export const WORK_PRIVATE_PASSWORD = 'Hiyoko2020!';
export const WORK_ACCOUNT_ID = 'e2604018@company.example';
const AUTH_APP = 'みなと認証';

export type WorkAccountOutcome = 'unique' | 'reuse' | 'unique-later' | 'reuse-mfa';
export function workAccountOutcome(reused: boolean, mfa: boolean): WorkAccountOutcome {
  if (reused) return mfa ? 'reuse-mfa' : 'reuse';
  return mfa ? 'unique' : 'unique-later';
}

export interface PasswordRule { id: string; label: string; ok: boolean }
/** 社内の基準。文字の種類はASCIIの英数字と記号だけを数える。 */
export function workPasswordRules(value: string, initial = WORK_INITIAL_PASSWORD): PasswordRule[] {
  return [
    { id: 'length', label: '10文字以上', ok: value.length >= 10 },
    { id: 'upper', label: '英大文字（A〜Z）を含む', ok: /[A-Z]/.test(value) },
    { id: 'lower', label: '英小文字（a〜z）を含む', ok: /[a-z]/.test(value) },
    { id: 'digit', label: '数字（0〜9）を含む', ok: /[0-9]/.test(value) },
    { id: 'symbol', label: '記号（! # $ % & - _ など）を含む', ok: /[!-/:-@[-`{-~]/.test(value) },
    { id: 'ascii', label: '半角の英数字と記号だけを使う', ok: value.length > 0 && /^[!-~]+$/.test(value) },
    { id: 'initial', label: '初期パスワードと違う', ok: value.length > 0 && value !== initial },
  ];
}

export function renderWorkAccountSetup(container: HTMLElement, choose: (choiceId: string) => void): void {
  let reused = false;
  let mfa = false;
  let finished = false;
  let phone: AuthPhone | undefined;
  const name = pcContext().playerName();

  const desktop = new Desktop({
    label: '会社の貸与PC（初回サインイン）', userName: name, wallpaper: 'office',
    apps: [],
    pinned: [],
    clock: { time: '13:05', date: '2026/04/01' },
    powerActions: ['lock'],
    gameActions: [],
  });

  function hint(text: GameGuide, actions: { id: string; label: string; run(): void }[] = []) {
    desktop.setHint(text, actions);
  }
  const shiori: GameNote = { id: 'shiori', title: '配属のしおり（情報システム部）', lines: [`アカウント：${WORK_ACCOUNT_ID}`, `初期パスワード：${WORK_INITIAL_PASSWORD}`, '※初回サインインで変更が必要'] };
  const techo: GameNote = { id: 'techo', title: '自分の手帳のメモ（いつものパスワード）', lines: [`私用（PicDays・メモリンク）でいつも使っている：${WORK_PRIVATE_PASSWORD}`] };

  /* ---- 1. 初期パスワードでサインイン ---- */
  function signIn() {
    desktop.setNotes([shiori]);
    hint({ goal: '貸与されたPCに初めてサインインする', how: [
      `「配属のしおり」の初期パスワード「${WORK_INITIAL_PASSWORD}」を、画面中央のパスワード欄に入力する（大文字・小文字・記号もそのとおりに）`,
      '「サインイン」を押す（Enter キーでもよい）',
    ] });
    const box = h('div', 'desk-signin');
    const user = desktopIcon('user', 110);
    const status = h('p', 'desk-status');
    status.setAttribute('role', 'status');
    const { input } = gamePasswordInput('パスワード');
    input.placeholder = 'パスワード';
    input.setAttribute('aria-label', 'パスワード');
    input.dataset.autofocus = '';
    input.dataset.signinPassword = '';
    const form = h('form');
    form.style.display = 'grid';
    form.style.gap = '10px';
    form.style.width = '100%';
    const submit = h('button', 'desk-btn is-primary', 'サインイン');
    submit.type = 'submit';
    form.append(input, submit, status);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (input.value !== WORK_INITIAL_PASSWORD) {
        status.textContent = 'パスワードが正しくありません。もう一度入力してください。';
        input.value = '';
        input.focus();
        return;
      }
      changePassword();
    });
    box.append(user, h('h2', '', name), h('p', '', WORK_ACCOUNT_ID), form,
      h('p', '', 'このPCは会社の資産です。会社の情報セキュリティ規程に沿って使用してください。'));
    desktop.cover(box, 'is-signin');
  }

  /* ---- 2. 新しいパスワードを決める ---- */
  function changePassword() {
    desktop.setNotes([shiori, techo]);
    hint({ goal: '会社用アカウントの新しいパスワードを決める', how: [
      '「新しいパスワード」に入力すると、下の条件が満たされたものから ✔ になる',
      '「パスワードの確認入力」にもう一度同じものを入れて「変更する」',
      `覚えやすさを優先するなら、手帳にメモした「いつものパスワード」（${WORK_PRIVATE_PASSWORD}）にすることもできる`,
      'ゲーム内の架空の値を使い、実際に使っているパスワードは入力しない',
    ] });
    const box = h('div', 'desk-signin');
    box.style.width = 'min(420px, calc(100% - 32px))';
    const next = gamePasswordInput('新しいパスワード');
    const confirm = gamePasswordInput('パスワードの確認入力');
    next.input.dataset.newPassword = '';
    confirm.input.dataset.confirmPassword = '';
    next.input.dataset.autofocus = '';
    const list = h('ul');
    list.style.margin = '0';
    list.style.paddingLeft = '0';
    list.style.listStyle = 'none';
    list.style.textAlign = 'left';
    list.style.fontSize = '12px';
    list.style.lineHeight = '1.6';
    list.setAttribute('aria-label', 'パスワードの条件');
    const meter = h('p');
    meter.style.margin = '0';
    meter.style.fontSize = '12px';
    const status = h('p', 'desk-status');
    status.setAttribute('role', 'status');
    // 「いつものパスワード」を入れた瞬間に、それが私用と同じだと画面の中で分かるようにする。
    const reuseNotice = h('div');
    reuseNotice.dataset.reuseNotice = '';
    reuseNotice.setAttribute('role', 'status');
    Object.assign(reuseNotice.style, { display: 'none', gap: '4px', padding: '10px 12px', borderRadius: '8px', textAlign: 'left',
      background: '#fff4cc', color: '#4a3500', border: '2px solid #f0b429', fontSize: '13px', lineHeight: '1.5' });
    const reuseDetail = h('span');
    reuseNotice.append(h('strong', '', '🔁 これは「いつものパスワード」です'), reuseDetail,
      h('span', '', 'どちらかのサービスからパスワードが漏れると、同じパスワードを使うほかのサービスにも不正にログインされるおそれがあります。'));
    let checkSeq = 0;
    const showReuse = (on: boolean, fromMemo = true) => {
      reuseDetail.textContent = fromMemo
        ? '手帳にメモしている、私用の PicDays・メモリンクと同じパスワードを、会社のアカウントにも使おうとしています。'
        : 'スマホのアプリに設定したのと同じパスワードを、会社のアカウントにも使おうとしています。';
      reuseNotice.style.display = on ? 'grid' : 'none';
      next.input.style.outline = on ? '3px solid #f0b429' : '';
    };
    const checkReuse = async () => {
      const value = next.input.value;
      const seq = ++checkSeq;
      if (!value) { showReuse(false); return; }
      if (value === WORK_PRIVATE_PASSWORD) { showReuse(true); return; }
      const token = await fictionalAccountToken(value).catch(() => '');
      if (seq === checkSeq) showReuse(!!token && pcContext().passwordTokens().includes(token), false);
    };
    const update = () => {
      void checkReuse();
      const rules = workPasswordRules(next.input.value);
      list.replaceChildren(...rules.map(rule => {
        const item = h('li', '', `${rule.ok ? '✔' : '・'} ${rule.label}`);
        item.style.color = rule.ok ? '#b9f6ca' : '#fff';
        item.dataset.rule = rule.id;
        item.dataset.ok = String(rule.ok);
        return item;
      }));
      const passed = rules.filter(rule => rule.ok).length;
      meter.textContent = next.input.value ? `強さ：${passed >= rules.length ? '強い' : passed >= 5 ? 'ふつう' : '弱い'}` : '';
    };
    next.input.addEventListener('input', update);
    const form = h('form');
    form.style.display = 'grid';
    form.style.gap = '10px';
    form.style.width = '100%';
    const submit = h('button', 'desk-btn is-primary', '変更する');
    submit.type = 'submit';
    submit.dataset.changePassword = '';
    form.append(next.field, reuseNotice, list, meter, confirm.field, submit, status);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const value = next.input.value;
      if (!workPasswordRules(value).every(rule => rule.ok)) { status.textContent = '社内の条件を満たしていません。チェックのついていない条件を確認してください。'; return; }
      if (value !== confirm.input.value) { status.textContent = '確認入力が一致しません。'; confirm.input.value = ''; confirm.input.focus(); return; }
      submit.disabled = true;
      // その場で照合するだけ。入力した文字列はどこにも保存しない。
      const token = await fictionalAccountToken(value).catch(() => '');
      reused = value === WORK_PRIVATE_PASSWORD || (!!token && pcContext().passwordTokens().includes(token));
      next.input.value = '';
      confirm.input.value = '';
      if (reused) reusedPasswordSet(value === WORK_PRIVATE_PASSWORD); else offerMfa();
    });
    box.append(h('h2', '', 'パスワードを変更する必要があります'),
      h('p', '', '初回のサインインです。業務システムを使う前に、自分だけのパスワードに変更してください。'), form);
    desktop.cover(box, 'is-signin');
    update();
  }

  /** いつものパスワードにしたことを、自分の言葉で確かめる一場面。結果の評価はここではしない。 */
  function reusedPasswordSet(fromMemo: boolean) {
    desktop.setNotes([techo]);
    hint({ goal: '会社用アカウントを「いつものパスワード」にした', how: ['画面の内容を読んだら「次へ」'] });
    const box = h('div', 'desk-signin');
    box.style.width = 'min(440px, calc(100% - 32px))';
    const go = deskButton('次へ', () => offerMfa(), 'desk-btn is-primary');
    go.dataset.reuseContinue = '';
    go.dataset.autofocus = '';
    const callout = h('div');
    Object.assign(callout.style, { padding: '12px 14px', borderRadius: '8px', textAlign: 'left', background: '#fff4cc', color: '#4a3500',
      border: '2px solid #f0b429', fontSize: '14px', lineHeight: '1.6' });
    const equation = h('p', '', fromMemo ? `会社のパスワード ＝ PicDays ＝ メモリンク（${WORK_PRIVATE_PASSWORD}）` : '会社のパスワード ＝ スマホのアプリのパスワード');
    equation.style.margin = '0';
    equation.style.fontWeight = '700';
    callout.append(equation);
    box.append(desktopIcon('user', 90), h('h2', '', 'パスワードを変更しました'),
      h('p', '', '覚えやすいように、私用のSNSやアプリでいつも使っているパスワードと同じにした。'),
      callout,
      h('p', '', '会社のアカウントも、私用のサービスと同じパスワードで開くようになった。'), go);
    desktop.cover(box, 'is-signin');
  }

  /* ---- 3. 追加の認証 ---- */
  function offerMfa() {
    desktop.setNotes([]);
    hint({ goal: 'アカウントの保護（追加の認証）をどうするか決める', how: [
      '今すぐ設定するなら「次へ（今すぐ設定する）」',
      '後回しにするなら「後で設定する」（あとでデスクトップの「設定」からも設定できる）',
    ] });
    const box = h('div', 'desk-signin');
    box.style.width = 'min(440px, calc(100% - 32px))';
    const now = deskButton('次へ（今すぐ設定する）', () => setupMfa(), 'desk-btn is-primary');
    now.dataset.mfaStart = '';
    const later = deskButton('後で設定する（あと14日間スキップできます）', () => openDesktop(), 'desk-btn');
    later.dataset.mfaSkip = '';
    box.append(desktopIcon('shield', 90), h('h2', '', 'アカウントを保護しましょう'),
      h('p', '', '会社の方針により、パスワードに加えて追加の認証（認証アプリの確認コード）を設定してください。'),
      h('p', '', 'パスワードが他で漏れても、確認コードがなければサインインできなくなります。スマホを失くしたときは、情報システム部の窓口（内線 6100）で復旧できます。'),
      now, later);
    desktop.cover(box, 'is-signin');
  }

  function setupMfa(onDone: () => void = () => openDesktop()) {
    hint({ goal: `スマホの認証アプリ「${AUTH_APP}」を登録する`, how: [
      '右下のスマホの「＋ 二次元コードを読み取る」を押す（パソコンの二次元コードを読み取る）',
      'スマホに出た6桁の数字を、パソコンの「確認コード」に入力して「確認」',
    ] });
    let qrShown = false;
    phone?.destroy();
    phone = authPhone({ app: AUTH_APP, account: WORK_ACCOUNT_ID, canScan: () => qrShown && desktop.covered, onScanned: () => {
      hint({ goal: 'スマホの確認コードをパソコンに入力する', how: [
        '右下のスマホに出ている6桁の数字を、パソコンの「確認コード」に入力して「確認」',
        'コードは30秒ごとに変わる。変わったら新しい数字を入れる',
      ] });
    } });
    desktop.root.append(phone.root);
    const box = h('div', 'desk-signin');
    box.style.width = 'min(440px, calc(100% - 32px))';
    const steps = h('ol');
    steps.style.textAlign = 'left';
    steps.style.margin = '0';
    steps.style.paddingLeft = '1.3em';
    steps.style.lineHeight = '1.6';
    steps.append(h('li', '', `スマホで「${AUTH_APP}」を開き、「二次元コードを読み取る」を押す`), h('li', '', '下の二次元コードを読み取る'),
      h('li', '', 'スマホに表示された6桁のコードを入力する'));
    qrShown = true;
    const code = textInput('確認コード（6桁）', '', 'text');
    code.input.inputMode = 'numeric';
    code.input.maxLength = 7;
    code.input.dataset.mfaCode = '';
    code.field.style.color = '#fff';
    code.field.style.width = '100%';
    const status = h('p', 'desk-status');
    status.setAttribute('role', 'status');
    const form = h('form');
    form.style.display = 'grid';
    form.style.gap = '8px';
    form.style.width = '100%';
    const verify = h('button', 'desk-btn is-primary', '確認');
    verify.type = 'submit';
    verify.dataset.mfaVerify = '';
    form.append(code.field, verify, status);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!phone?.registered) { status.textContent = 'まだスマホでアカウントを追加していません。'; return; }
      if (!phone.accepts(code.input.value)) { status.textContent = 'コードが正しくありません。スマホに今表示されているコードを入力してください。'; code.input.value = ''; return; }
      mfa = true;
      phone.destroy();
      phone = undefined;
      onDone();
    });
    box.append(h('h2', '', '認証アプリを設定する'), steps, fakeQr(WORK_ACCOUNT_ID), form,
      deskButton('キャンセル', () => { phone?.destroy(); phone = undefined; onDone(); }, 'desk-btn'));
    desktop.cover(box, 'is-signin');
  }

  /* ---- 4. デスクトップ ---- */
  function settingsApp() {
    return {
      id: 'settings', name: '設定', icon: 'settings' as const, singleton: true, width: 560, height: 380,
      render: () => {
        const root = h('div', 'doc-view');
        const draw = () => {
          const start = deskButton('設定する', () => setupMfa(() => { desktop.uncover(); draw(); openedDesktopHint(); }), 'desk-btn is-primary');
          start.dataset.settingsMfa = '';
          root.replaceChildren(h('h1', '', 'アカウント ＞ サインイン オプション'),
            h('p', '', `アカウント：${WORK_ACCOUNT_ID}`),
            h('p', '', `パスワード：設定済み（今日 変更）`),
            h('p', '', `追加の認証（認証アプリ）：${mfa ? '設定済み' : '未設定（あと14日で設定が必要になります）'}`),
            ...(mfa ? [] : [start]));
        };
        draw();
        return root;
      },
    };
  }
  function openedDesktopHint() {
    hint(mfa ? { goal: '初期設定が終わった。先輩に報告する', how: ['上の「設定を終えて先輩に報告する」を押す'] }
      : { goal: '初期設定が終わった。先輩に報告する', how: ['追加の認証は未設定。設定するなら、下のタスクバーの歯車「設定」から', '終えるなら上の「設定を終えて先輩に報告する」'] }, [{
      id: 'finish-setup', label: '設定を終えて先輩に報告する', run: () => {
        if (finished) return;
        finished = true;
        phone?.destroy();
        choose(workAccountOutcome(reused, mfa));
      },
    }]);
  }

  function openDesktop() {
    phone?.destroy();
    phone = undefined;
    const loading = h('div', 'desk-signin');
    loading.append(h('h2', '', 'ようこそ'), h('p', '', 'デスクトップを準備しています…'));
    desktop.cover(loading, 'is-signin');
    window.setTimeout(() => {
      desktop.uncover();
      desktop.registerApp(settingsApp());
      desktop.registerApp({ id: 'portal', name: '社内ポータル', icon: 'browser', singleton: true, width: 560, height: 360, render: () => {
        const view = h('div', 'doc-view');
        view.append(h('h1', '', '社内ポータル'), h('p', '', 'パスワードの再設定・認証アプリの復旧：情報システム部（6階）／内線 6100'),
          h('p', '', '社内のパスワードを、私用のサービスと同じにしないでください。'));
        return view;
      } });
      desktop.setPinned(['portal', 'settings']);
      desktop.toast({ icon: 'shield', app: '情報システム部', title: '初期設定が完了しました',
        body: mfa ? '追加の認証が有効です。' : '追加の認証が未設定です。14日以内に設定してください。', timeoutMs: 8000 });
      openedDesktopHint();
    }, 900);
  }

  desktop.mount(container);
  signIn();
}
