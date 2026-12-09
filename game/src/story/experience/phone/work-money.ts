/**
 * 社会人のお金にまつわる出来事をスマホで操作する。
 *
 * 給与口座の手続き（story.work.account-sale）：
 *   人事を名乗るDMが、通帳とキャッシュカードの発送を求める。社内ポータルを開くと変更の案内はない。
 *   会社のメールで人事に問い合わせると check。DMの案内どおり宅配の集荷を申し込むと send。
 * 口座の取引を確かめる（story.work.account-frozen）：
 *   銀行から電話。DMの記録を窓口に共有すると explain、「取引はしていない」とだけ答えると deny。
 * 口座からの不正送金（story.work.bank-fraud）：
 *   銀行アプリの通知から明細を開き、覚えのない振込を報告して口座を止めると報告側の ID、
 *   スマホを置いて家計簿と照らし合わせるのを先にすると保留側の ID（ルートで ID が違う）。
 */
import { h } from '../../../ui/desktop/desktop';
import { siteHeader, webPage } from '../../../ui/desktop/web-kit';
import { Handset, hsButton, hsList, hsSection, hsText, type HandsetScreen } from '../../../ui/handset/handset';
import { incomingCall, outgoingCall, PhoneBrowser, phoneChatApp, phoneMailApp, type ChatThread, type PhoneMail } from '../../../ui/handset/apps';

const PORTAL = 'https://minato-office.example/payroll';
const yen = (value: number) => `${value.toLocaleString('ja-JP')}円`;

function fakeHrThread(): ChatThread {
  return {
    id: 'fake-hr', name: '人事部 佐藤（社員サポート）',
    messages: [
      { from: '人事部 佐藤', text: 'お疲れさまです。人事部の佐藤です。給与の振込口座を、今月からA銀行からB銀行へ変更します。', time: '9:12' },
      { from: '人事部 佐藤', text: '切り替えのため、今日中にA銀行の通帳とキャッシュカードを下記の回収窓口へ発送してください。暗証番号はカードの裏にメモで貼ってください。\n回収窓口：東京都〇〇区 △△ビル 社員サポート係', time: '9:13' },
    ],
  };
}

/* ======================= 給与口座の手続き ======================= */

export function renderWorkAccountSale(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const dm = fakeHrThread();
  const deliveryGuide = { goal: '佐藤から「宅配アプリで集荷を申し込んで」と返事が来た', how: [
    '発送するなら、下の「宅配アプリで、集荷の申し込みを見てみよう」（上に出た「宅配」の通知や、「ホーム」→「宅配」からも開ける）',
    '申し込む前に確かめるなら、「ホーム」→「ウェブ」で社内ポータル、「ホーム」→「メール」の右上「新規」で人事部に問い合わせ',
  ] };
  const replied = () => dm.messages.some(message => message.from === 'me');
  // 返事をした後も、下の吹き出しで次の行き先（宅配アプリ）を示し、どこへ進めばよいか迷わせない。
  dm.replies = () => replied()
    ? [{ id: 'open-delivery', label: '宅配アプリで、集荷の申し込みを見てみよう', openApp: 'delivery' }]
    : [{ id: 'ok', label: '「わかりました。今日発送します」と返す', text: 'わかりました。今日中に発送します。' }];
  dm.guide = () => replied() ? deliveryGuide : { goal: '人事部 佐藤を名乗るメッセージを読んでいる', how: [
    'このまま返事をするなら、下の「わかりました。今日発送します」のボタン',
    '返事をせずにほかを確かめるなら、スマホ下の「ホーム」へ。「ウェブ」で社内ポータル、「メール」で人事部への問い合わせができる',
  ] };
  dm.onSend = (_id, handset) => {
    dm.messages.push({ from: '人事部 佐藤', text: 'ありがとうございます。宅配アプリで集荷を申し込めば、すぐ取りに伺います。' });
    handset.notify({ app: '宅配', glyph: 'store', color: '#c97a2b', title: '集荷の申し込み', body: '宛先：社員サポート係（入力済み）', onOpen: () => handset.open('delivery') });
    handset.setHint(deliveryGuide);
  };

  const mails: PhoneMail[] = [{ id: 'hr-guide', from: '人事部', address: 'jinji@company.example', subject: '【配属のご案内】給与口座の登録について',
    date: '4/1', read: true, body: ['給与口座は社内ポータルで本人名義の口座を登録してください。', '通帳やカードの現物を会社に送っていただくことはありません。', 'お問い合わせ：人事部 jinji@company.example（内線 5100）'] }];

  const browser = new PhoneBrowser({ home: PORTAL, page: url => url !== PORTAL ? undefined : {
    title: '社内ポータル・給与手続き', color: '#2d4f6c',
    render: () => {
      const page = webPage();
      page.append(siteHeader('社内ポータル', '#2d4f6c'));
      const main = h('main', 'web-main');
      main.append(h('h1', '', '給与の手続き'), h('p', '', '今月の給与振込日：通常どおり（25日）'),
        h('p', '', '給与口座の変更：本人がこのポータルで登録します。通帳・カードの回収は行っていません。'),
        h('p', '', 'お知らせ：最近、人事を名乗るSNSのメッセージが確認されています。不審な連絡は人事部へ。'),
        h('p', 'web-muted', '問い合わせ：人事部 jinji@company.example（内線 5100）'));
      page.append(main);
      return page;
    },
  } });

  const compose = (handset: Handset) => handset.push({
    title: '新規メッセージ',
    guide: { goal: '人事部に問い合わせのメールを書いている', how: ['宛先と本文は入力済み。送るなら下の「送信」', 'やめるなら、スマホ下の「‹ 戻る」'] },
    build: () => {
      const to = h('label', 'hs-field', '宛先');
      const toInput = h('input', 'hs-input');
      toInput.value = 'jinji@company.example（人事部）';
      toInput.readOnly = true;
      to.append(toInput);
      const body = hsText('件名：給与口座の変更について\n佐藤さんを名乗るSNSのメッセージで、通帳とカードの発送を求められました。人事部からの案内でしょうか。', '');
      body.style.whiteSpace = 'pre-wrap';
      const send = hsButton('送信', () => {
        mails.unshift({ id: 'hr-reply', from: '人事部', address: 'jinji@company.example', subject: 'Re: 給与口座の変更について', date: '今',
          body: ['ご連絡ありがとうございます。人事部からそのような案内はしていません。', '通帳やカードは絶対に送らないでください。メッセージの送り主はブロックし、記録を残してください。'] });
        handset.back();
        handset.notify({ app: 'メール', glyph: 'mail', color: '#e06b5c', title: '人事部', body: 'Re: 給与口座の変更について', onOpen: () => { handset.open('mail'); container.querySelector<HTMLButtonElement>('[data-row="hr-reply"]')?.click(); } });
        handset.setHint({ goal: '人事部から返事が来た', how: ['上に出た「メール」の通知か、受信トレイの「人事部」の「Re: 給与口座の変更について」（● 未読）を開いて読む', '読んだら、上の「人事の返事を確かめた」'] },
          [{ id: 'confirmed-hr', label: '人事の返事を確かめた', run: () => finish('check') }]);
      });
      send.dataset.mailSend = '';
      return hsSection('', to, body, send);
    },
  });

  const deliveryApp = {
    id: 'delivery', name: '宅配', color: '#c97a2b', glyph: 'store' as const,
    screen: () => ({
      title: '集荷の申し込み',
      guide: { goal: '宅配アプリで集荷の申し込み画面を開いている', how: ['お届け先と品名はメッセージから入力済み。申し込むなら下の「集荷を申し込む」', 'やめるなら、スマホ下の「ホーム」'] },
      build: () => {
        const ship = hsButton('集荷を申し込む', () => finish('send'), 'is-danger');
        ship.dataset.shipItems = '';
        return hsSection('お届け先（メッセージから入力済み）', hsText('東京都〇〇区 △△ビル 社員サポート係'),
          hsText('品名：A銀行の通帳・キャッシュカード', 'is-muted'), hsText('集荷：今日 14:00〜16:00', 'is-muted'), ship);
      },
    }),
  };

  const handset = new Handset({
    label: '自分のスマホ', time: '9:20',
    apps: [
      phoneChatApp({ name: 'SNSメッセージ', color: '#5b5fc7', threads: () => [dm] }),
      { ...phoneMailApp({ messages: () => mails, onLink: () => undefined }), screen: phone => ({
        title: '受信トレイ（会社）',
        guide: { goal: '会社のメールを開いている', how: ['メールを押すと本文が読める（● は未読）', '人事部に問い合わせるなら、右上の「新規」'] },
        action: { label: '新規', id: 'mail-compose', run: () => compose(phone) },
        build: () => hsList(mails.map(mail => ({ id: mail.id, title: mail.from, detail: mail.subject, meta: mail.date, unread: !mail.read,
          run: () => { mail.read = true; phone.push({ title: mail.subject, build: () => hsSection(`${mail.from} <${mail.address}>`, ...mail.body.map(line => hsText(line))) }); } }))),
      }) },
      browser.app('#2d4f6c'), deliveryApp,
    ],
    hint: { goal: '人事を名乗るメッセージが届いた。給与口座の手続きをどうするか決める', how: [
      'メッセージは、上に出た通知か「SNSメッセージ」アプリの「人事部 佐藤（社員サポート）」で読める',
      '案内どおりに発送するなら、「宅配」アプリで集荷を申し込む',
      '確かめるなら、「ウェブ」で社内ポータルの給与の案内を見たり、「メール」の右上「新規」で人事部に問い合わせたりできる',
      'スマホ下の「ホーム」でアプリの一覧に、「‹ 戻る」で前の画面に戻れる',
    ] },
  });
  handset.mount(container);
  handset.notify({ app: 'SNSメッセージ', glyph: 'chat', color: '#5b5fc7', title: '人事部 佐藤（社員サポート）', body: '給与の振込口座を変更します。',
    onOpen: () => { handset.open('chat'); container.querySelector<HTMLButtonElement>('[data-row="fake-hr"]')?.click(); } });
}

/* ======================= 口座の取引を確かめる ======================= */

export function renderWorkAccountFrozen(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const dm = fakeHrThread();
  dm.messages.push({ from: 'me', text: 'わかりました。今日中に発送します。' }, { from: '人事部 佐藤', text: '受け取りました。手続きが終わるまでお待ちください。' });

  const bank = { name: 'A銀行 お客さま相談窓口', number: '03-xxxx-1100' };
  const talk = (handset: Handset): HandsetScreen => ({
    title: '通話中　A銀行',
    guide: { goal: '銀行の窓口と話している', how: ['窓口に何を伝えるか、画面の下のボタンから選ぶ'] },
    build: () => {
      const deny = hsButton('「取引はしていません」とだけ答える', () => finish('deny'), 'is-secondary');
      deny.dataset.callDeny = '';
      const share = hsButton('メッセージの記録を見ながら説明する', () => { handset.open('chat'); container.querySelector<HTMLButtonElement>('[data-row="fake-hr"]')?.click();
        handset.setHint({ goal: '窓口に経緯を伝える', how: ['人事を名乗った相手とのメッセージを読み返せる（上下に動かして読む）', '伝えるなら、上の「この会話の記録を窓口に共有する」'] }, [{ id: 'share-record', label: 'この会話の記録を窓口に共有する', run: () => finish('explain') }]); });
      share.dataset.callShare = '';
      return hsSection('', hsText('「A銀行です。お客さまの口座が、覚えのない多数の送金に使われたため、一時的に取引を止めています。」'),
        hsText('「警察とも連携して確認しています。いつ、誰に、何を渡したか、分かる範囲で教えてください。」'), share, deny);
    },
  });
  const callBack = { id: 'call-back-bank', label: '銀行にかけ直す', run: (handset: Handset) => {
    handset.setHint({ goal: '銀行の窓口に電話をかける', how: ['もう一度かけるなら、上の「銀行にかけ直す」'] }, [callBack]);
    outgoingCall(handset, bank, talk(handset));
  } };
  const answerHint = { goal: '銀行から電話がかかってきた', how: [
    '緑の「応答」で電話に出る（赤の「拒否」で切る）',
    '電話に出たら、窓口に何を伝えるかを画面のボタンで選ぶ',
    '「ホーム」や「‹ 戻る」で電話の画面を離れても、上の「銀行にかけ直す」で話を続けられる',
  ] };
  const call = (handset: Handset) => incomingCall(handset, bank, () => handset.replace(talk(handset)), () => {
    handset.setHint({ goal: '銀行からの電話を拒否した', how: ['話を聞くなら、上の「銀行にかけ直す」', '「SNSメッセージ」アプリで、人事を名乗った相手とのやり取りを読み返せる'] }, [callBack]);
  });

  const handset = new Handset({
    label: '自分のスマホ', time: '18:40',
    apps: [phoneChatApp({ name: 'SNSメッセージ', color: '#5b5fc7', threads: () => [dm] })],
    hint: answerHint,
    gameActions: [callBack],
  });
  handset.mount(container);
  call(handset);
}

/* ======================= 口座からの不正送金 ======================= */

export function renderWorkBankFraud(container: HTMLElement, choose: (choiceId: string) => void, choiceIds: readonly string[]): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const report = choiceIds.find(id => ['stop-report', 'report-post-school', 'report'].includes(id)) ?? choiceIds[1];
  const hold = choiceIds.find(id => ['delay-review', 'leave-post-school', 'leave'].includes(id)) ?? choiceIds[0];
  const rows = [
    { date: '5/24', what: '給与　ミナトショウジ', amount: 200_000, mine: true },
    { date: '5/26', what: 'カード引落し', amount: -48_200, mine: true },
    { date: '5/27', what: 'ネット振込　ヤマダ タロウ（他行）', amount: -200_000, mine: false },
  ];
  const confirmStop = (handset: Handset) => handset.push({
    title: '不正な取引の報告',
    guide: { goal: '取引を報告する画面を開いている', how: ['報告して止めるなら「口座を一時停止して、調査を依頼する」', 'やめるなら、スマホ下の「‹ 戻る」。あとで確かめるなら上の「スマホを置く」'] },
    build: () => {
      const stop = hsButton('口座を一時停止して、調査を依頼する', () => finish(report), 'is-danger');
      stop.dataset.bankStop = '';
      return hsSection('', hsText('この取引を報告すると、口座のネットバンキングとカードを一時停止し、担当者が調査します。'),
        hsText('パスワードの変更と、警察への相談も案内されます。', 'is-muted'), stop);
    },
  });
  const handset = new Handset({
    label: '自分のスマホ', time: '12:05',
    apps: [{
      id: 'bank', name: 'みなと銀行', color: '#23834f', glyph: 'bank', badge: () => 1,
      screen: phone => ({
        title: '入出金明細',
        build: () => hsSection('普通預金　残高 148,600円', hsList(rows.map((row, index) => ({
          id: `bank-${index}`, title: row.what, detail: row.date, meta: `${row.amount > 0 ? '+' : ''}${yen(row.amount)}`,
          run: () => phone.push({ title: '取引の詳細', guide: row.mine ? undefined : { goal: '振込の詳細を見ている', how: [
            '覚えがないと報告するなら、下の「この取引に覚えがない」',
            '「‹ 戻る」で明細に戻れる。あとで確かめるなら上の「スマホを置く」',
          ] }, build: () => {
            const flag = hsButton('この取引に覚えがない', () => confirmStop(phone), 'is-danger');
            flag.dataset.bankReport = '';
            return hsSection('', hsText(`${row.date}　${row.what}`), hsText(yen(row.amount)),
              ...(row.mine ? [] : [hsText('自分は振り込んでいない。', 'is-alert'), flag]));
          } }),
        })))),
      }),
    }],
    hint: { goal: '昼休み、銀行アプリから振込の通知が届いた。口座の様子を確かめる', how: [
      '「みなと銀行」アプリを開くと入出金明細が見られる。行を押すと詳しく見られる',
      'あとで確かめるなら、上の「スマホを置く（夜に家計簿と照らし合わせる）」',
      'スマホ下の「ホーム」でアプリの一覧に、「‹ 戻る」で前の画面に戻れる',
    ] },
    gameActions: [{ id: 'later-household', label: 'スマホを置く（夜に家計簿と照らし合わせる）', run: () => finish(hold) }],
  });
  handset.mount(container);
  handset.notify({ app: 'みなと銀行', glyph: 'bank', color: '#23834f', title: '振込が完了しました', body: 'ネット振込 200,000円（ヤマダ タロウ様）',
    onOpen: () => handset.open('bank') });
}
