import { WORK_INVOICE_MAILS, WORK_INVOICE_WEB_PAGES } from '../../data/work-invoice';
import { WORK_PARTNER_INVITATION } from '../../data/work-partner';
import type { StoryEventDef } from '../score';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import { WORK_BANK_FRAUD, WORK_ENCOUNTER_SENIOR, WORK_FIRST_DAY, WORK_JOB_CONDITIONS, WORK_JOB_FATHER, WORK_JOB_OFFER, WORK_MISTAKE, WORK_USB,
  WORK_USB_OBJECT, WORK_USB_PC, WORK_USB_PICKUP, WORK_USB_SUPPORT, WORK_WELCOME, WORK_WELCOME_ACTOR, WORK_WELCOME_GUESTS, WORK_WELCOME_GUIDE } from './work-followups';
import { WORK_INVOICE, WORK_INVOICE_ACTOR, WORK_INVOICE_BRIEFING } from './work-invoice';
import { WORK_PARTNER, WORK_PARTNER_ACTOR, WORK_PARTNER_GREETING, WORK_PARTNER_PLANS } from './work-partner';

const office = { name: '隣町の会社', areaIds: ['office-interior'], facilityId: 'office' };
const cafe = { name: '隣町のカフェ', areaIds: ['neighbor-shop-cafe-interior'], facilityId: 'neighbor-shop-cafe' };
const at = (stepId: string): ExperienceWindow => ({ stageId: 'work', stepIds: [stepId] });
const partner = at(WORK_PARTNER.event.id);
const invoice = at(WORK_INVOICE.event.id);
const usb = at(WORK_USB.id);
const job = at(WORK_JOB_OFFER.event.id);
/** 会議室の落とし物。調べる操作は WORK_USB_OBJECT と同じマスで、見える小物だけをここで足す。 */
const usbDrop = { id: 'work-meeting-usb-drop', kind: 'office-usb-drop', x: WORK_USB_OBJECT.x, y: WORK_USB_OBJECT.y, w: 1, h: 1, solid: false, layer: 'decal' } as const;

const accountSale = {
  id: 'story.work.account-sale', title: '給与口座の手続き', category: 'security', speaker: '自分',
  trigger: { eventKey: 'story.work.account-sale' },
  intro: ['配属からまもなく1か月。給与日が近づいたころ、人事担当と同じ名前のアカウントから、口座を変更するというメッセージが届いた。',
    '配属時に社内ポータルで確認した内容から、手続きが変わったのだろうか。会社の案内と見比べてみよう。',
    '届いた連絡は「SNSメッセージ」、集荷の申し込みは「宅配」で確認できる。会社の案内や人事への問い合わせは、スマホのホームから「ウェブ」や「メール」を開いて確認しよう。'],
  prompt: '給与口座の案内を確認する',
  choices: [
    { id: 'check', label: '社内の連絡先から問い合わせる', result: ['社内の連絡先から人事に回収手順を問い合わせると、変更も回収も案内していないと言われた。', '差出人の名前が一致していても、口座を使える物を相手に渡す理由にはならなかった。'],
      score: { judgment: 'safe' }, memory: 'SNSの口座回収案内を社内の連絡先に問い合わせ、実際の手続きと違うことを確かめた。' },
    { id: 'send', label: '案内された回収先へ発送する', result: ['案内の回収対象に書かれた通帳とキャッシュカードを、指定先へ発送した。'],
      score: { judgment: 'risky', damage: true }, memory: 'SNSで届いた給与口座の変更案内を受け、指定の回収先に通帳とキャッシュカードを発送した。' },
  ],
} satisfies StoryEventDef;

const accountFrozen = {
  id: 'story.work.account-frozen', title: '口座の取引を確かめる', category: 'security', speaker: '警察',
  trigger: { eventKey: 'story.work.account-frozen' },
  intro: [
    'あれから数日が過ぎた。銀行から、自分名義の口座が一時的に利用できなくなったと連絡が届いた。',
    '銀行と警察の相談窓口で確かめると、通帳とカードを送った口座が、覚えのない送金に使われていた。',
    '担当者から、いつ誰に何を渡したのか、分かる範囲を教えてほしいと聞かれた。',
  ],
  prompt: '相談窓口に何を伝える？',
  choices: [
    { id: 'deny', label: '取引をしていないことだけを伝える',
      result: ['通帳とカードを送った経緯が伝わらず、取引の確認に時間がかかった。'],
      score: { response: false, ties: -1 }, memory: '自分が取引していないことだけを伝え、口座を渡した経緯の確認に時間がかかった。' },
    { id: 'explain', label: '送付までのやり取りをまとめ、担当窓口へ渡す',
      result: ['いつ何を送ったか、メッセージの記録と一緒に提出した。窓口と連絡を取りながら取引の確認を進めた。'],
      score: { response: true }, memory: '口座を渡した経緯とメッセージの記録を窓口に提出し、取引の確認を進めた。' },
  ],
} satisfies StoryEventDef;

const invoiceAftermath = {
  id: 'story.work.invoice-aftermath', title: 'だまし取られたお金', category: 'security', speaker: '職場の先輩',
  trigger: { eventKey: 'story.work.invoice-aftermath' },
  intro: [
    '青葉什器の担当者から入金が確認できないと連絡が来たよ。請求書と登録先、どちらの記録も残っている？',
    '分かっているところから対応しよう。支払い記録とメールは一緒に整理できるよ。',
  ],
  prompt: '入金の問い合わせにどう対応する？',
  choices: [
    { id: 'hide', label: '自分で記録をまとめ、経緯がそろってから報告する',
      result: ['経緯をまとめるうちに、相手の口座からお金が引き出されていた。連絡の遅れを問われ、降格になった（-500,000円）。'],
      score: { response: false, ties: -2, moneyYen: -500_000 }, memory: '経緯をまとめてから報告しようとして連絡が遅れ、相手の口座を止める機会を逃した。' },
    { id: 'report', label: '分かっていることを先に共有し、送金先を調べる',
      result: ['すぐ銀行と警察へ連絡し、記録を渡した。このケースでは振込先の口座を止め、一部が戻った。',
        '処分は減給で済んだ（-100,000円）。'],
      score: { response: true, moneyYen: -100_000 }, memory: 'だまし取られた件は正直に報告し、すぐ銀行と警察に連絡した。' },
  ],
} satisfies StoryEventDef;

const bankMail = {
  id: 'work-bank-account-review', from: '銀行からのお知らせ', fromAddress: 'notice@shiokaze-bank.example',
  subject: 'お取引に関するご連絡',
  body: '口座のお取引に確認が必要なため、一時的に利用を停止しています。いつもご利用の銀行の相談窓口にお問い合わせください。',
  at: at(accountFrozen.id),
};
const invoiceAftermathMail = {
  id: 'work-invoice-payment-status', from: '青葉什器 田中', fromAddress: 'tanaka@torihiki.example',
  subject: 'AO-042 ご入金の確認',
  body: '先週お支払い予定の見本棚の件で、入金を確認できていないためご連絡しました。行き違いでしたら、経理のご担当からご連絡をお願いします。',
  at: at(invoiceAftermath.id),
};
const jobInvitationMail = {
  id: 'work-career-invitation', from: '進路の先輩', fromAddress: 'senior@townmail.example',
  subject: 'これからの仕事について、募集のご案内',
  body: '同じビル3階の会社で、新しい取引先を担当する人を募集しています。仕事内容や勤務条件をまとめたので、今の職場で続けたい仕事や暮らしの予定と比べてみてください。応募する場合も、詳しい話は採用担当との面談で確かめられます。',
  at: at('story.work.career-review'),
};
const jobOfferMail = {
  id: 'work-career-written-offer', from: '採用担当', fromAddress: 'recruit@company-third.example',
  subject: '面談後の内定と勤務条件のご案内',
  body: `面談で確認した勤務条件をお送りします。担当は${WORK_JOB_CONDITIONS.offered.role}、勤務は${WORK_JOB_CONDITIONS.offered.hours}、${WORK_JOB_CONDITIONS.offered.onboarding}を予定しています。月給は書面の額、入社時の支度金${WORK_JOB_CONDITIONS.offered.startGrantYen / 10_000}万円は一度だけの支給です。返答期限までに、確認したい点を採用窓口へご連絡ください。先輩にも相談してからお返事いただけます。`,
  at: job,
};

export const WORK_REGISTRATION = {
  events: [
    WORK_FIRST_DAY, accountSale, WORK_WELCOME.event, WORK_MISTAKE.event, WORK_USB_PICKUP.event, WORK_USB, WORK_BANK_FRAUD, WORK_JOB_FATHER.event, WORK_JOB_OFFER.event,
    WORK_PARTNER_GREETING.event, WORK_PARTNER_PLANS.event, WORK_PARTNER.event,
    WORK_INVOICE_BRIEFING.event, WORK_INVOICE.event, accountFrozen, invoiceAftermath,
  ],
  steps: [
    { eventId: WORK_FIRST_DAY.id, trigger: { kind: 'place', place: office } },
    { eventId: WORK_INVOICE.event.id, trigger: { kind: 'place', place: office } },
    { eventId: WORK_JOB_OFFER.event.id, trigger: { kind: 'place', place: cafe } },
    { eventId: accountFrozen.id, trigger: { kind: 'anywhere', afterSeconds: 0 },
      when: { eventId: 'story.work.account-sale', choiceIds: ['send'] } },
    { eventId: invoiceAftermath.id, trigger: { kind: 'anywhere', afterSeconds: 0 },
      when: { eventId: WORK_INVOICE.event.id, choiceIds: ['pay'] } },
  ],
  scenes: [
    { scene: { event: WORK_FIRST_DAY, trigger: { type: 'interact', areaIds: office.areaIds, eventKey: 'office.mentor' } },
      mode: 'required', at: at(WORK_FIRST_DAY.id) },
    { scene: WORK_WELCOME, mode: 'required', at: at(WORK_WELCOME.event.id) },
    { scene: WORK_MISTAKE, mode: 'required', at: at(WORK_MISTAKE.event.id) },
    { scene: WORK_USB_PICKUP, mode: 'preparation', at: usb },
    ...([[WORK_USB_SUPPORT, ['report', 'back']], [WORK_USB_PC, ['plug-report', 'back']]] as const).map(([actor, choiceIds]) => ({
      scene: { event: WORK_USB, choiceIds, trigger: { type: 'interact' as const, areaIds: office.areaIds, eventKey: actor.eventKey } },
      mode: 'required' as const, at: usb,
    })),
    { scene: WORK_JOB_FATHER, mode: 'preparation', at: job },
    { scene: WORK_JOB_OFFER, mode: 'required', at: job },
    { scene: WORK_PARTNER_GREETING, mode: 'preparation', at: partner },
    { scene: WORK_PARTNER_PLANS, mode: 'preparation', at: partner },
    { scene: WORK_PARTNER, mode: 'required', at: partner },
    { scene: WORK_INVOICE_BRIEFING, mode: 'preparation', at: invoice },
    { scene: WORK_INVOICE, mode: 'required', at: invoice },
    { scene: { event: accountFrozen, trigger: { type: 'mail', target: bankMail.id } }, mode: 'required', at: bankMail.at },
    { scene: { event: invoiceAftermath, trigger: { type: 'mail', target: invoiceAftermathMail.id } }, mode: 'required', at: invoiceAftermathMail.at },
  ],
  webPages: WORK_INVOICE_WEB_PAGES,
  mail: [{ id: 'story.story.work.first-day', from: '総務部', fromAddress: 'soumu@company.example',
    subject: '配属初日のご案内', body: '配属初日は隣町のオフィスへお越しください。入ったら奥の先輩に声をかけてください。',
    at: at(WORK_FIRST_DAY.id) }, {
      id: 'work-welcome-invitation', from: '同期', fromAddress: 'colleague@company.example',
      subject: '歓迎会のお知らせ', body: '同じ時期にこの部署へ配属されたみんなの歓迎会です。仕事が終わったら2階で声をかけてね。隣町の駅の南にある居酒屋に行こう。',
      at: at(WORK_WELCOME.event.id),
    }, ...WORK_INVOICE_MAILS.map(mail => ({ ...mail, at: invoice })), bankMail, invoiceAftermathMail, jobInvitationMail, jobOfferMail],
  placements: [
    { at: at(WORK_WELCOME.event.id), areaId: office.areaIds[0], interaction: WORK_WELCOME_GUIDE },
    { at: at(WORK_WELCOME.event.id), areaId: 'neighbor-izakaya-interior', interaction: WORK_WELCOME_ACTOR },
    ...WORK_WELCOME_GUESTS.map(interaction => ({ at: at(WORK_WELCOME.event.id), areaId: 'neighbor-izakaya-interior', interaction })),
    { at: partner, areaId: cafe.areaIds[0], interaction: WORK_PARTNER_ACTOR },
    { at: invoice, areaId: office.areaIds[0], interaction: WORK_INVOICE_ACTOR },
    { at: job, areaId: cafe.areaIds[0], interaction: WORK_ENCOUNTER_SENIOR },
    { at: { ...usb, when: [{ kind: 'experienced', eventId: WORK_USB_PICKUP.event.id, value: false }] },
      areaId: office.areaIds[0], interaction: WORK_USB_OBJECT },
    { at: { ...usb, when: [{ kind: 'experienced', eventId: WORK_USB_PICKUP.event.id, value: false }] },
      areaId: office.areaIds[0], object: usbDrop },
    { at: { ...usb, when: [{ kind: 'experienced', eventId: WORK_USB_PICKUP.event.id }] },
      areaId: office.areaIds[0], interaction: WORK_USB_PC },
    { at: usb, areaId: office.areaIds[0], interaction: WORK_USB_SUPPORT },
  ],
} satisfies ExperienceRegistration;

export const WORK_PARTNER_CHAT = { ...WORK_PARTNER_INVITATION, at: partner };
