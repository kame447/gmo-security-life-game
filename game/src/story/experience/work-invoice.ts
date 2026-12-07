import type { InteractionDef } from '../../core/types';
import type { LifeState } from '../../events/life-state';
import { WORK_INVOICE_MAIL_ID, WORK_INVOICE_VENDOR } from '../../data/work-invoice';
import { narrationLine } from '../../events/dialog';
import type { StoryEventDef } from '../score';
import { matchesExperienceTrigger, type ExperienceScene, type ExperienceSignal } from './scene';

export const WORK_INVOICE_ID = 'story.work.invoice';
const briefingId = WORK_INVOICE_ID + '.briefing';
const office = 'office-interior';
const invoiceRead = 'work.invoice.read';
const recordRead = 'work.invoice.registered-record';
const juniorTrigger = { type: 'interact', eventKey: 'story.work.junior', areaIds: [office] } as const;

export const WORK_INVOICE_ACTOR = {
  id: 'work-office-junior', kind: 'npc', name: '職場の後輩', sprite: 'office-junior',
  x: 13, y: 5, facing: 'down', solid: true, eventKey: juniorTrigger.eventKey,
  lines: ['メールと台帳を確認できます。進め方を相談したくなったら、声をかけてください。'],
} satisfies InteractionDef;

export const WORK_INVOICE_BRIEFING = {
  event: {
    id: briefingId, title: '後輩と月末の支払確認', category: 'security', speaker: '職場の後輩',
    trigger: { eventKey: briefingId },
    intro: [
      narrationLine('後輩と仕事を分担するようになり、月末には発注した品物と請求書を一緒に確かめている。'),
      '今月は、青葉什器の見本棚を担当しています。経理へ支払いを依頼する前に、請求書を一緒に見てもらえませんか？',
      '私たちが発注内容と請求書を確認して、振込は経理の担当者が行います。メールと Web の社内取引先台帳を見て、進め方を相談したいです。',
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
    intro: ['青葉什器の請求書を、経理へどう引き継ぎましょうか？ 確認した内容と、支払いを進めてよいかを伝えます。'],
    prompt: '後輩にどう伝える？',
    choices: [
      { id: 'pay', label: '発注番号と金額が合うので、メールの内容で進める', result: [
        '発注番号と金額を確認し、届いた請求書の振込先で支払うよう、後輩と経理へ依頼を渡した。',
        'その日の承認処理を経て、会社の口座から84,000円が送金され、経理に支払記録が残った。',
        'それから一週間が過ぎた。',
      ], score: { judgment: 'risky', damage: true }, memory: '振込先の変更メールを信じて、会社のお金をだまし取られた。' },
      { id: 'call', label: '支払いは保留し、台帳の窓口から変更を確認する', result: [
        '後輩と資料をつき合わせた。発注番号と金額は同じだが、差出人の綴り、支店、口座名義には違いがあった。',
        '後輩と経理へ保留を伝え、総務を通して、登録済みの青葉什器の窓口に連絡した。',
        '口座は変わっていなかった。先方から再発行された請求書を受け取り、登録先と突き合わせてから経理へ引き継いだ。',
        '「次の変更依頼も、届いたメールとは別の経路で確かめます」と後輩が手順をメモした。',
      ], score: { judgment: 'safe', ties: 1 }, memory: '振込先の変更メールは、アドレスの違いに気づき電話で確かめて防いだ。' },
      { id: 'review', label: 'もう少し資料を見比べる', defer: true, result: ['分かりました。確認が済んだら声をかけてください。'] },
    ],
  },
  trigger: juniorTrigger,
} satisfies ExperienceScene<StoryEventDef>;
