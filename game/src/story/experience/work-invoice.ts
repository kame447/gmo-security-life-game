import type { InteractionDef } from '../../core/types';
import type { LifeState } from '../../events/life-state';
import { WORK_INVOICE_MAIL_ID, WORK_INVOICE_VENDOR } from '../../data/work-invoice';
import type { StoryEventDef } from '../score';
import { matchesExperienceTrigger, type ExperienceScene, type ExperienceSignal } from './scene';

export const WORK_INVOICE_ID = 'story.work.invoice';
const briefingId = WORK_INVOICE_ID + '.briefing';
const office = 'office-interior';
const invoiceRead = 'work.invoice.read';
const recordRead = 'work.invoice.registered-record';
const juniorTrigger = { type: 'interact', eventKey: 'story.work.junior', areaIds: [office] } as const;

export const WORK_INVOICE_ACTOR = {
  id: 'work-office-junior', kind: 'npc', name: '職場の後輩', sprite: 'friend',
  x: 13, y: 5, facing: 'down', solid: true, eventKey: juniorTrigger.eventKey,
  lines: ['メールと台帳を確認できます。進め方を相談したくなったら、声をかけてください。'],
} satisfies InteractionDef;

export const WORK_INVOICE_BRIEFING = {
  event: {
    id: briefingId, title: '後輩から頼まれた確認', category: 'security', speaker: '職場の後輩',
    trigger: { eventKey: briefingId },
    intro: [
      '今月の支払一覧のうち、青葉什器の見本棚を担当しています。締める前に、請求書を一緒に見てもらえませんか？',
      'メールに請求書が届いています。社内の取引先台帳は Web で探せます。進め方が決まったら教えてください。',
    ],
  },
  trigger: juniorTrigger,
} satisfies ExperienceScene;

/** An inbox row or search result alone never counts as having seen the document. */
export function markWorkInvoiceEvidence(life: Pick<LifeState, 'flag' | 'apply'>, signal: ExperienceSignal): boolean {
  const flag = matchesExperienceTrigger({ type: 'mail', target: WORK_INVOICE_MAIL_ID }, signal) ? invoiceRead
    : matchesExperienceTrigger({ type: 'web', target: WORK_INVOICE_VENDOR }, signal) ? recordRead : undefined;
  if (!flag || life.flag(flag)) return false;
  life.apply([{ kind: 'flag', flag }]);
  return true;
}

export function workInvoiceReviewed(life: Pick<LifeState, 'flag'>): boolean {
  return life.flag(invoiceRead) && life.flag(recordRead);
}

export const WORK_INVOICE = {
  event: {
    id: WORK_INVOICE_ID, title: '振込先の変更', category: 'security', speaker: '職場の後輩',
    trigger: { eventKey: WORK_INVOICE_ID }, when: [{ kind: 'experienced', eventId: briefingId }],
    intro: ['青葉什器の支払い、どう進めましょうか？ 支払い処理に入る前に、指示を聞かせてください。'],
    prompt: '後輩にどう伝える？',
    choices: [
      { id: 'pay', label: '発注番号と金額が合うので、メールの内容で進める', result: [
        '後輩に、今回届いた請求書の内容で支払いを進めてもらった。',
        '発注番号と金額を確認したつもりで、その日の経理の処理を終えた。',
        'それから一週間が過ぎた。',
      ], score: { judgment: 'risky', damage: true }, memory: '振込先の変更メールを信じて、会社のお金をだまし取られた。' },
      { id: 'call', label: '支払いは保留し、台帳の窓口から変更を確認する', result: [
        '後輩と支払いを止め、総務を通して、登録済みの青葉什器の窓口に連絡した。',
        '口座は変わっていなかった。先方から再発行された請求書を受け取り、登録先と突き合わせた。',
        '「次の変更依頼も、届いたメールとは別の経路で確かめます」と後輩が手順をメモした。',
      ], score: { judgment: 'safe', ties: 1 }, memory: '振込先の変更メールは、アドレスの違いに気づき電話で確かめて防いだ。' },
      { id: 'review', label: 'もう少し資料を見比べる', defer: true, result: ['分かりました。確認が済んだら声をかけてください。'] },
    ],
  },
  trigger: juniorTrigger,
} satisfies ExperienceScene<StoryEventDef>;

export const WORK_INVOICE_REVIEWED_LINE = '請求の金額と発注番号は一致していました。支店と名義、差出人の綴りは台帳と違いましたね。';
