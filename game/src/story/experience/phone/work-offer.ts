/**
 * 「配属5年・次の職場を選ぶ」（story.work.job-offer）をスマホで操作する。
 * 採用担当からの内定メールに、勤務条件の書面（現職と同じ項目で比べられる表）が添付されている。
 * 返信の画面で「承諾します」を送ると move、「辞退します」を送ると stay。
 */
import { h } from '../../../ui/desktop/desktop';
import { Handset, hsButton, hsSection, hsText } from '../../../ui/handset/handset';
import { WORK_JOB_CONDITIONS } from '../work-followups';

/** 書面の比較表（現職・内定先）。 */
export const WORK_OFFER_ROWS: readonly (readonly [string, string, string])[] = [
  ['担当する仕事', WORK_JOB_CONDITIONS.current.role, WORK_JOB_CONDITIONS.offered.role],
  ['勤務時間', WORK_JOB_CONDITIONS.current.hours, WORK_JOB_CONDITIONS.offered.hours],
  ['忙しい時期', WORK_JOB_CONDITIONS.current.busyPeriod, WORK_JOB_CONDITIONS.offered.busyPeriod],
  ['毎月の給与', WORK_JOB_CONDITIONS.current.monthlyPay, WORK_JOB_CONDITIONS.offered.monthlyPay],
  ['入社時の支度金', 'なし', `${WORK_JOB_CONDITIONS.offered.startGrantYen.toLocaleString('ja-JP')}円（一度のみ）`],
  ['職場と仕事の進め方', `同じビル${WORK_JOB_CONDITIONS.current.officeFloor}階。${WORK_JOB_CONDITIONS.current.onboarding}`,
    `同じビル${WORK_JOB_CONDITIONS.offered.officeFloor}階。${WORK_JOB_CONDITIONS.offered.onboarding}`],
];

export function renderWorkOffer(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };

  const conditions = (handset: Handset) => handset.push({
    title: '勤務条件のご案内.pdf',
    guide: { goal: '勤務条件の書面を読んでいる', how: ['表は今の会社（現職）と内定先を同じ項目で並べている', 'スマホ下の「‹ 戻る」でメールに戻り、右上の「返信」で返事を書ける'] },
    build: () => {
      const table = h('table', 'web-table');
      table.innerHTML = '<thead><tr><th>項目</th><th>現職</th><th>内定先</th></tr></thead>';
      const body = h('tbody');
      for (const row of WORK_OFFER_ROWS) {
        const tr = h('tr');
        for (const cell of row) tr.append(h('td', '', cell));
        body.append(tr);
      }
      table.append(body);
      const wrap = h('div');
      wrap.style.background = '#fff';
      wrap.style.padding = '10px';
      wrap.append(hsText('勤務条件のご案内（内定先）と、今の会社の条件を同じ項目で並べた。', 'is-muted'), table,
        hsText('支度金は一度だけで、毎月の給与には加わらない。', 'is-muted'));
      return wrap;
    },
  });

  const reply = (handset: Handset) => handset.push({
    title: '返信',
    guide: { goal: '内定の返事を送る', how: ['送る返事を、下の2つのボタンから選ぶ（押すと送信される）', 'まだ送らないなら、スマホ下の「‹ 戻る」でメールに戻れる'] },
    build: () => {
      const accept = hsButton('「内定を承諾します。入社日の手続きをお願いします」と送る', () => finish('move'));
      accept.dataset.offerAccept = '';
      const decline = hsButton('「今回は辞退します。今の会社で仕事を続けます」と送る', () => finish('stay'), 'is-secondary');
      decline.dataset.offerDecline = '';
      return hsSection('宛先：採用担当 <recruit@company-third.example>', hsText('件名：Re: 面談後の内定と勤務条件のご案内'),
        hsText('先輩と比べた内容をもとに、返事を決めよう。', 'is-muted'), accept, decline);
    },
  });

  const handset: Handset = new Handset({
    label: '自分のスマホ', time: '19:10',
    apps: [{
      id: 'mail', name: 'メール', color: '#e06b5c', glyph: 'mail', badge: () => 1,
      screen: phone => ({
        title: '面談後の内定と勤務条件のご案内',
        action: { label: '返信', id: 'offer-reply', run: () => reply(phone) },
        build: () => {
          const attachment = hsButton('📎 勤務条件のご案内.pdf', () => conditions(phone), 'is-secondary');
          attachment.dataset.offerConditions = '';
          return hsSection('採用担当 <recruit@company-third.example>',
            hsText('面談で確認した勤務条件をお送りします。添付の書面をご確認ください。'),
            hsText('返答期限までに、確認したい点を採用窓口へご連絡ください。先輩にも相談してからお返事いただけます。'), attachment);
        },
      }),
    }],
    hint: { goal: '内定の返事を決める', how: [
      'メールの「📎 勤務条件のご案内.pdf」で、今の会社と同じ項目で条件を比べられる',
      '返事は、メール画面の右上「返信」から',
    ] },
  });
  handset.mount(container);
  handset.open('mail');
}
