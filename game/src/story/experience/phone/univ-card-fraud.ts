/**
 * 「身に覚えのない請求」（story.univ.card-fraud）をスマホで操作する。
 * 明細確定の通知からカードアプリを開き、覚えのない5万円の利用の詳細を確かめる。
 * カード裏面の番号に電話して、利用停止と調査を頼むと call。何もせずにスマホを置くと leave。
 */
import { Handset, hsButton, hsList, hsSection, hsText } from '../../../ui/handset/handset';
import { outgoingCall } from '../../../ui/handset/apps';
import { UNIV_CARD_FIRST_DEBIT_YEN } from '../univ-security';

const CARD_COLOR = '#2d8a6e';
const yen = (value: number) => `${value.toLocaleString('ja-JP')}円`;

export function renderUnivCardFraud(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const rows = [
    { date: '4/20', shop: 'まちのドラッグストア', amount: 1_280, mine: true },
    { date: '4/21', shop: 'となり町スーパー', amount: 3_640, mine: true },
    { date: '4/23', shop: 'ONLINE SHOP KX-STORE', amount: UNIV_CARD_FIRST_DEBIT_YEN, mine: false },
    { date: '4/25', shop: 'こもれび書店', amount: 1_980, mine: true },
  ];

  const detail = (handset: Handset, row: typeof rows[number]) => handset.push({
    title: 'ご利用の詳細',
    guide: { goal: `${row.shop}の利用の詳細を見ている`, how: [
      ...(row.mine ? [] : ['覚えがないと問い合わせるなら、下の「この利用に覚えがない」']),
      'スマホ下の「‹ 戻る」で明細に戻れる。様子を見るなら上の「スマホを置く」',
    ] },
    build: () => {
      const report = hsButton('この利用に覚えがない', () => contact(handset));
      report.dataset.cardReport = '';
      return hsSection('', hsText(`${row.date}　${row.shop}`), hsText(yen(row.amount)),
        hsText(row.mine ? '支払い方法：店頭でのお支払い' : '支払い方法：インターネットでのお支払い（確認メールの案内を使った翌日）', 'is-muted'),
        ...(row.mine ? [] : [hsText('自分で買った覚えがない。', 'is-alert'), report]));
    },
  });

  const contact = (handset: Handset) => handset.push({
    title: 'お問い合わせ',
    guide: { goal: 'カード会社への問い合わせ方を見ている', how: ['電話するなら「カード裏面の番号に電話する」', 'やめるなら「‹ 戻る」。様子を見るなら上の「スマホを置く」'] },
    build: () => {
      const call = hsButton('カード裏面の番号に電話する（0120-xx-2026）', () => callDesk(handset));
      call.dataset.cardCall = '';
      return hsSection('身に覚えのないご利用', hsText('カードの利用停止と、明細の調査を依頼できます。'),
        hsText('電話番号は、カード裏面と会員画面に書かれているものと同じです。', 'is-muted'), call);
    },
  });

  const callDesk = (handset: Handset) => outgoingCall(handset,
    { name: 'こもれびカード デスク', number: '0120-xx-2026' },
    {
      title: '通話中　こもれびカード デスク',
      guide: { goal: 'カード会社の窓口と話している', how: ['窓口の話を読み、返事は画面の下のボタン'] },
      build: () => {
        const stop = hsButton('カードを止めて、調査をお願いします', () => finish('call'));
        stop.dataset.callStop = '';
        return hsSection('', hsText('「お電話ありがとうございます。ご本人確認ができました。」'),
          hsText(`「4/23 の ONLINE SHOP KX-STORE、${yen(UNIV_CARD_FIRST_DEBIT_YEN)}のご利用に覚えがないということですね。」`),
          hsText('「カードの利用を止めて新しいカードをお送りし、このご利用を調査できます。警察にも相談されると、調査に役立ちます。」'), stop);
      },
    });

  const handset = new Handset({
    label: '自分のスマホ', time: '8:15',
    apps: [{
      id: 'card', name: 'こもれびカード', color: CARD_COLOR, glyph: 'card', badge: () => 1,
      screen: phone => ({
        title: 'ご利用明細（5月お支払い分）',
        guide: { goal: 'カードの利用明細を見ている', how: ['行を押すと、その利用の詳細が見られる', '様子を見るなら上の「スマホを置く」'] },
        build: () => {
          const total = rows.reduce((sum, row) => sum + row.amount, 0);
          const list = hsList(rows.map((row, index) => ({
            id: `statement-${index}`, title: row.shop, detail: row.date, meta: yen(row.amount), run: () => detail(phone, row),
          })));
          return hsSection('', hsText(`お支払い予定額　${yen(total)}`), list);
        },
      }),
    }],
    hint: { goal: 'カードの利用明細が確定した。中身を確かめる', how: [
      '「こもれびカード」アプリを開くと明細が見られる。行を押すと詳しく見られる',
      '次の明細まで様子を見るなら、上の「スマホを置く」',
      'スマホ下の「ホーム」でアプリの一覧に、「‹ 戻る」で前の画面に戻れる',
    ] },
    gameActions: [{ id: 'wait-statement', label: 'スマホを置く（次の明細まで様子を見る）', run: () => finish('leave') }],
  });
  handset.mount(container);
  handset.notify({ app: 'こもれびカード', glyph: 'card', color: CARD_COLOR, title: 'ご利用明細が確定しました',
    body: '5月お支払い分の明細をご確認ください。', onOpen: () => handset.open('card') });
}
