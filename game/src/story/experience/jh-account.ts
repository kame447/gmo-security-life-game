import type { PhoneModel } from '../../phone/model';
import { HS_TRIP_CONTACT, HS_TRIP_THREAD } from '../../data/hs-phone';
import type { StoryEventDef } from '../score';
import type { ExperiencePosition, ExperienceRegistration } from './registry';

export const JH_ACCOUNT_ID = 'story.jh.first-account';
export const JH_ACCOUNT_THREAD = HS_TRIP_THREAD;
export const JH_ACCOUNT_MESSAGE = 'jh-first-account-invite';
export const JH_ACCOUNT: StoryEventDef = {
  id: JH_ACCOUNT_ID, title: '初めてのアカウント', category: 'security', speaker: '自分',
  trigger: { eventKey: JH_ACCOUNT_ID },
  intro: ['ハルとゲームで遊ぶことになった。ゲームステーションで自分のアカウントを作ろう。'],
  prompt: 'ゲームステーション：新規登録',
  choices: [
    { id: 'unique', label: '端末が提案する文字列を保存して登録する', result: ['提案された長い文字列を保存し、ハルの対戦部屋に合流した。', '別のサービスの情報だけではログインされにくくなった。'], score: { judgment: 'safe', growth: 1 }, memory: '中学から、サービスごとに別の長いパスワードを使った。' },
    { id: 'reuse', label: '通販と同じ8桁で登録する', result: ['通販と同じ8桁で登録し、ハルの対戦部屋に合流した。', '一つのサービスから漏れた文字列が、別のサービスでも使える状態になった。'], score: { judgment: 'risky' }, memory: '中学で、誕生日のパスワードをいくつものサービスで使い回した。' },
  ],
};
export const JH_ACCOUNT_REGISTRATION: ExperienceRegistration = {
  events: [JH_ACCOUNT],
  scenes: [{ scene: { event: JH_ACCOUNT, trigger: { type: 'chat', target: JH_ACCOUNT_THREAD } },
    mode: 'required', at: { stageId: 'junior-high', stepIds: [JH_ACCOUNT_ID] } }],
};
export function deliverJuniorHighAccountInvite(position: ExperiencePosition, phone: Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>, atMs: number): void {
  if (position.stageId !== 'junior-high' || position.stepId !== JH_ACCOUNT_ID) return;
  if (!phone.ensureChatThread(JH_ACCOUNT_THREAD, HS_TRIP_CONTACT)) return;
  phone.deliverChatMessage(JH_ACCOUNT_THREAD, { id: JH_ACCOUNT_MESSAGE, from: HS_TRIP_CONTACT.id, atMs,
    text: 'ゲームステーションで対戦しない？ アカウントを作ったら、部屋を開いて待ってるよ！ トークを閉じたら登録画面に進めるよ。' });
}
