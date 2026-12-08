import type { PhoneModel } from '../../phone/model';
import type { LifeState } from '../../events/life-state';
import { HS_TRIP_ANSWERS, HS_TRIP_CONTACT, HS_TRIP_MESSAGE, HS_TRIP_THREAD, type HighSchoolTripChoice } from '../../data/hs-phone';
import type { StoryChoiceDef, StoryEventDef } from '../score';

export const HS_FESTIVAL_PHOTO_ID = 'story.hs.photo';
export const HS_TRIP_PHOTO_ID = 'story.hs.trip-photo';
export const HS_PHOTO_FOLLOWUP_ID = 'story.hs.photo-followup';
export const HS_SNS_PROFILE_ID = 'story.hs.sns-profile';
export const HS_PROFILE_PET_NAME = 'コムギ';
export const HS_LEAK_NOTICE_ID = 'story.hs.leak-notice';

export const HS_FESTIVAL_PHOTO: StoryEventDef = {
  id: HS_FESTIVAL_PHOTO_ID, title: '文化祭の写真', category: 'security',
  trigger: { eventKey: HS_FESTIVAL_PHOTO_ID }, speaker: 'アオイ',
  intro: ['来られなかった子にも、この一枚を送りたいね。写ってる子には聞いてきたよ。'],
  prompt: '写真を整えて投稿しよう',
  choices: [
    { id: 'public', label: 'そのまま全体へ投稿', result: ['写真を投稿した。公開範囲は全体。知らない人も写真を見られ、名札や背景から名前や学校が分かることがある。'],
      score: { judgment: 'risky' }, memory: '名札と校門が写った文化祭の写真を全体に公開した。' },
    { id: 'friends', label: '写り込みを隠して友達へ投稿', result: ['写り込みを隠し、つながっている友達に投稿した。アオイから「写真ありがとう」と返信が来た。'],
      score: { judgment: 'safe', ties: 1 }, memory: '写真は公開範囲を友達だけにし、名札を隠して載せた。' },
    { id: 'public-covered', label: '写り込みを隠して全体へ投稿', result: ['写り込んだ名前や学校を隠して全体に投稿した。写真そのものは誰でも見られ、保存もできる。'],
      score: { judgment: 'normal' }, memory: '文化祭の写真を編集してから、全体に公開した。' },
    { id: 'public-partial', label: '一部だけ隠して全体へ投稿', result: ['一か所を隠して写真を投稿した。公開範囲は全体。隠さなかった部分から名前や学校が分かることがある。'],
      score: { judgment: 'risky' }, memory: '文化祭の写真の写り込みを一か所隠して全体に公開した。' },
    { id: 'friends-visible', label: 'そのまま友達へ投稿', result: ['写真は友達だけに届いた。友達が保存して共有すれば、写り込んだ名前や学校も伝わる。'],
      score: { judgment: 'normal' }, memory: '文化祭の写真を友達に絞って共有した。' },
  ],
};

export const HS_TRIP_PHOTO: StoryEventDef = {
  id: HS_TRIP_PHOTO_ID, title: '修学旅行のアルバム', category: 'security',
  trigger: { eventKey: HS_TRIP_PHOTO_ID }, speaker: 'ハル',
  intro: ['修学旅行楽しかったね！ 写真いっぱい撮ったから、PicDaysにまとめたよ。ほら、これ。'],
  prompt: 'ハルに何と返す？',
  // 結果の最後の一文が説明。結果のあとにだけ出す（選ぶ前に正解を示さない）。
  choices: [
    { id: 'leave', label: HS_TRIP_ANSWERS.leave.outgoing,
      result: ['旅行の話で盛り上がった。アルバムは全員に公開されたまま残った。',
        '寝る前の記念写真には撮影の確認があったが、寝顔の撮影や投稿は聞かれていなかった。全員に公開した写真は、知らない人も保存や共有ができ、旅館の名前から泊まった場所も分かる。'],
      score: { judgment: 'risky' }, memory: '友達に無断で載せられた写真を、そのままにした。' },
    { id: 'ask', label: HS_TRIP_ANSWERS.ask.outgoing,
      result: ['ハルが寝顔の写真をアルバムから消した。記念写真を撮ることへの了承と、別の写真の撮影・投稿への了承は同じではないと話し合った。次からはそれぞれ相手に聞くと約束した。',
        '自分が写った写真で困ったときは、載せた人に削除を頼める。載せる側も、写っている人に先に確かめる。'],
      score: { judgment: 'safe', ties: 1 }, memory: '無断で載せられた写真は、友達に頼んで消してもらった。' },
    { id: 'limit', label: HS_TRIP_ANSWERS.limit.outgoing,
      result: ['ハルがアルバムを友達だけに見える設定にした。知らない人からは見えなくなった。',
        'ただ、寝顔の写真はアルバムに残っている。友達が保存したり、ほかの人に見せたりすることはできる。撮る前と載せる前に本人の了承を取ることは、公開範囲を変えても代わりにならない。'],
      score: { judgment: 'normal', ties: 1 }, memory: '無断で載せられた写真を、友達だけに見える設定にしてもらった。' },
  ],
};

export const HS_PHOTO_FOLLOWUP: StoryEventDef = {
  id: HS_PHOTO_FOLLOWUP_ID, title: '知らない人からのメッセージ', category: 'security',
  trigger: { eventKey: HS_PHOTO_FOLLOWUP_ID }, speaker: '自分',
  intro: ['文化祭の写真を投稿して数日後、知らないアカウントからメッセージが届いた。', '「文化祭の写真を見たよ。写り込んでいたものを手がかりに、このアカウントを見つけたよ。今度会えない？」'],
  prompt: '届いたメッセージをどうする？',
  choices: [
    { id: 'ignore', label: '返信せず、追加の連絡が来るか様子を見る',
      result: ['しばらく、友達と出かけるのが怖くなった。'],
      score: { damage: true, response: false, ties: -1 }, memory: '公開した文化祭の写真を見た知らない人から誘われ、誰にも言えず、しばらく出かけるのが怖くなった。' },
    { id: 'consult', label: 'メッセージを残し、担任と家族に見せる',
      result: ['担任と家族に相談し、投稿を下げてアカウントをブロックし、SNSに報告した。'],
      score: { damage: true, response: true, ties: 1 }, memory: '公開した文化祭の写真を見た知らない人からの誘いを、先生と家族に相談して止められた。' },
  ],
};

export const HS_SNS_PROFILE: StoryEventDef = {
  id: HS_SNS_PROFILE_ID, title: 'SNSのプロフィール', category: 'security',
  trigger: { eventKey: HS_SNS_PROFILE_ID }, speaker: 'アオイ',
  intro: ['PicDaysのプロフィールを作れたら、アカウント名を直接教えてね。「友達」から私を探せるよ。公開する項目も自分で選べるから、使いやすい形にしよう。'],
  prompt: 'プロフィールを作ろう',
  choices: [
    { id: 'all', label: '誕生日とペットの名前を全体に公開', result: ['入力欄の内容を全体に公開した。再設定の質問の答えも、誰でも読める状態になった。'],
      score: { judgment: 'risky' }, memory: 'SNSに誕生日やペットの名前まで全部公開した。' },
    { id: 'public-pet', label: 'ペットの名前を全体に公開', result: ['入力欄の内容を全体に公開した。再設定の質問の答えも、誰でも読める状態になった。'],
      score: { judgment: 'risky' }, memory: 'SNSでパスワード再設定に使う情報を全体に公開した。' },
    { id: 'minimal', label: 'ニックネームを友達に公開', result: ['ニックネームだけのプロフィールにした。友達には、会ったときにアカウント名を伝えられる。'],
      score: { judgment: 'safe' }, memory: 'SNSのプロフィールは最低限にして、友達だけに公開した。' },
    { id: 'friends-extra', label: '追加の項目を友達に公開', result: ['プロフィールを友達に公開した。友達から内容を聞いたり、画面を見せてもらったりする人もいる。'],
      score: { judgment: 'normal' }, memory: 'SNSのプロフィールに追加欄を使い、友達に公開した。' },
    { id: 'public-basic', label: 'ペット名を伏せて全体に公開', result: ['入力欄の内容を全体に公開した。ほかの人が見られるのは、選んで保存した欄だけだ。'],
      score: { judgment: 'normal' }, memory: 'SNSのプロフィールを一部だけ入力して全体に公開した。' },
  ],
};

const FIRST_ACCOUNT = 'story.jh.first-account';
const LEAK_IGNORE: StoryChoiceDef = {
  id: 'ignore', label: '今のまま、続報を待つ', result: ['ゲームにはログインできたので、パスワードはそのままにした。'],
  score: { judgment: 'risky' }, memory: 'パスワード流出のお知らせを読んでも、パスワードを変えなかった。',
};
export const HS_LEAK_CHANGE_SHARED: StoryChoiceDef = {
  id: 'change', label: '公式アプリの設定を開いて、同じパスワードを使った先も変更する',
  result: ['公式アプリの設定からゲームのパスワードを変えた。同じものを使ったサービスも、それぞれ別々のパスワードに設定し直した。'],
  score: { judgment: 'safe', growth: 1 }, memory: 'パスワード流出のお知らせが来て、すぐ全部のパスワードを変えた。',
};
const LEAK_CHANGE_AFFECTED: StoryChoiceDef = {
  id: 'change-affected', label: '公式アプリの設定からゲームのパスワードを変える',
  result: ['ゲーム用のパスワードを変え、ほかのサービスで同じものを使っていないか確認した。'],
  score: { judgment: 'safe', growth: 1 }, memory: 'ゲームの流出通知を確認し、ゲーム用のパスワードを変えた。',
};

export const HS_LEAK_NOTICE: StoryEventDef = {
  id: HS_LEAK_NOTICE_ID, title: 'ゲームステーションからのお知らせ', category: 'security',
  trigger: { eventKey: HS_LEAK_NOTICE_ID }, speaker: '自分',
  intro: ['いつも遊ぶゲームから連絡が来た。登録したときは、どんなパスワードを使ったかな。'],
  prompt: 'アカウントをどうする？',
  choices: [LEAK_IGNORE, LEAK_CHANGE_AFFECTED],
};

/** Read the middle-school history when the event starts, including choices made during this session. */
export function highSchoolLeakNoticeFor(life: Pick<LifeState, 'chose'>): StoryEventDef {
  return {
    ...HS_LEAK_NOTICE,
    get intro() {
      if (life.chose(FIRST_ACCOUNT, 'reuse')) return ['いつも遊ぶゲームから連絡が来た。このゲームには、通販で使っていたパスワードで登録した。'];
      if (life.chose(FIRST_ACCOUNT, 'unique')) return ['いつも遊ぶゲームから連絡が来た。このゲームを始めたときは、専用のパスワードを作って保存した。'];
      return HS_LEAK_NOTICE.intro;
    },
    get choices() {
      if (life.chose(FIRST_ACCOUNT, 'reuse')) {
        return [
          { ...LEAK_IGNORE, result: ['ゲームにはログインできたので、同じパスワードを使った先もそのままにした。'] },
          HS_LEAK_CHANGE_SHARED,
        ];
      }
      if (life.chose(FIRST_ACCOUNT, 'unique')) {
        return [LEAK_IGNORE, { ...LEAK_CHANGE_AFFECTED,
          result: ['公式アプリの設定からゲーム用のパスワードを変えた。別のパスワードを使っていたサービスはそのままにした。'] }];
      }
      return HS_LEAK_NOTICE.choices;
    },
  };
}

type TripPhone = Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>;

/** Reopening the game visits the same thread. Stable incoming IDs prevent repeat notices. */
export function deliverHighSchoolTripPhoto(phone: TripPhone, atMs: number): void {
  if (!phone.ensureChatThread(HS_TRIP_THREAD, HS_TRIP_CONTACT)) return;
  phone.deliverChatMessage(HS_TRIP_THREAD, { ...HS_TRIP_MESSAGE, from: HS_TRIP_CONTACT.id, atMs });
}

export function highSchoolTripChoice(text: string): HighSchoolTripChoice | undefined {
  return (Object.keys(HS_TRIP_ANSWERS) as HighSchoolTripChoice[]).find(id => HS_TRIP_ANSWERS[id].outgoing === text);
}

export function deliverHighSchoolTripReply(phone: TripPhone, choice: HighSchoolTripChoice, atMs: number): void {
  if (!phone.ensureChatThread(HS_TRIP_THREAD, HS_TRIP_CONTACT)) return;
  phone.deliverChatMessage(HS_TRIP_THREAD, {
    id: `hs-trip-reply-${choice}`, from: HS_TRIP_CONTACT.id, text: HS_TRIP_ANSWERS[choice].reply, atMs,
  });
}
