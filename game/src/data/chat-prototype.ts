import type { ChatContent } from '../phone/chat/types';
import { AOI_TOPICS, FATHER_TOPICS, HARU_TOPICS, MOTHER_TOPICS } from './chat-topics';

/** Review-only people, lines and display times. No adopted NPC/event storyline. */
export const CHAT_PROTOTYPE: ChatContent = {
  contacts: [
    { id: 'review-friend', name: '友だち', icon: 'friend' },
    { id: 'review-family', name: '家族', icon: 'family' },
    { id: 'review-neighbor', name: '知り合い', icon: 'neighbor' },
  ],
  threads: [
    { id: 'friend', contactId: 'review-friend', initialMessages: [
      { id: 'friend-1', from: 'review-friend', text: 'こんにちは。今、何してる？', atMs: 0, read: false },
    ], replies: [
      { text: 'そうなんだ。また話そう！', delayMs: 500 },
      { text: 'うん、ありがとう。', delayMs: 500 },
      { text: 'またね！', delayMs: 500 },
    ] },
    { id: 'family', contactId: 'review-family', initialMessages: [
      { id: 'family-1', from: 'review-family', text: '気をつけて行ってきてね。', atMs: 60_000, read: false },
    ], replies: [
      { text: 'いってらっしゃい。', delayMs: 500 },
      { text: 'わかったよ。', delayMs: 500 },
    ] },
    { id: 'neighbor', contactId: 'review-neighbor', initialMessages: [
      { id: 'neighbor-1', from: 'review-neighbor', text: '今日はいい天気だね。', atMs: 120_000, read: true },
    ], replies: [
      { text: 'そうだね。よい一日を。', delayMs: 500 },
      { text: 'また話そうね。', delayMs: 500 },
    ] },
  ],
};

// 決まった返信を使い切ったあとも、年代に合わせて返事が続くようにする（試遊の指摘：中学以降は友達の返信がなくなる）。
const school = ['junior-high', 'high-school'];
const HARU_FALLBACK = [
  { text: '部活おつかれ！ 今度の休み、公園でボール蹴らない？', delayMs: 800, stages: school },
  { text: 'テスト範囲、どこまでだっけ？ 一緒に勉強しようよ。', delayMs: 800, stages: school },
  { text: '大学の授業どう？ こっちは課題に追われてるよ〜', delayMs: 800, stages: ['university'] },
  { text: '今度の連休、久しぶりに地元で集まろう！', delayMs: 800, stages: ['university', 'work'] },
  { text: '仕事おつかれ！ 週末ご飯でもどう？', delayMs: 800, stages: ['work'] },
  { text: '最近腰が痛くてさ（笑）。お互い体に気をつけようね。', delayMs: 800, stages: ['later'] },
  { text: 'へえ、そうなんだ！ また聞かせて。', delayMs: 800 },
  { text: 'いいね！ 今度会ったとき話そう。', delayMs: 800 },
];
const AOI_FALLBACK = [
  { text: '今日の授業、ノート見せてくれてありがとう！', delayMs: 800, stages: school },
  { text: '本屋で面白そうな本見つけたよ。今度貸すね。', delayMs: 800, stages: school },
  { text: 'レポート終わった？ わたしはまだ半分……。', delayMs: 800, stages: ['university'] },
  { text: '仕事は慣れてきた？ 無理しないでね。', delayMs: 800, stages: ['work'] },
  { text: '読書会の新しい本、もう読んだ？ 感想聞きたいな。', delayMs: 800, stages: ['work', 'later'] },
  { text: '庭の花が咲いたよ。今度見に来てね。', delayMs: 800, stages: ['later'] },
  { text: 'そうなんだ！ 教えてくれてありがとう。', delayMs: 800 },
  { text: 'ふふ、楽しそう。また話そうね。', delayMs: 800 },
];
const FAMILY_FALLBACK = [
  { text: '晩ごはん何がいい？ 早めに帰ってきてね。', delayMs: 800, stages: school },
  { text: 'ちゃんと食べてる？ たまには顔を見せてね。', delayMs: 800, stages: ['university', 'work'] },
  { text: '体に気をつけてね。こっちは元気にしてるよ。', delayMs: 800, stages: ['work', 'later'] },
  { text: 'わかったよ。連絡ありがとう。', delayMs: 800 },
  { text: 'いつでも話してね。', delayMs: 800 },
];

/** Actual life-game contacts. Friends have reply templates but are not registered initially. */
export const CHAT_LIFE_CONTENT: ChatContent = {
  contacts: [
    { id: 'home.father', name: 'お父さん', icon: 'father' },
    { id: 'review-family', name: 'お母さん', icon: 'family' },
    { id: 'review-friend', name: 'ハル', icon: 'friend' },
    { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' },
  ],
  threads: [
    { id: 'father', contactId: 'home.father', initialMessages: [
      { id: 'father-welcome', from: 'home.father', text: 'スマホの使い方で困ったら聞いてね。', atMs: 0, read: false },
    ], replies: [
      { text: 'うん、わかったよ。', delayMs: 500 },
      { text: '困ったことがあればいつでも相談してね。', delayMs: 500 },
      { text: '気をつけてね。', delayMs: 500 },
    ], fallbackReplies: FAMILY_FALLBACK, topics: FATHER_TOPICS },
    { ...CHAT_PROTOTYPE.threads[1], fallbackReplies: FAMILY_FALLBACK, topics: MOTHER_TOPICS },
    { ...CHAT_PROTOTYPE.threads[0], initiallyPresent: false, initialMessages: [], fallbackReplies: HARU_FALLBACK, topics: HARU_TOPICS },
    { id: 'aoi', contactId: 'school.junior-high.classmate', initiallyPresent: false, initialMessages: [], replies: [
      { text: 'また話そうね！', delayMs: 500 },
      { text: 'うん、ありがとう。', delayMs: 500 },
    ], fallbackReplies: AOI_FALLBACK, topics: AOI_TOPICS },
  ],
};

/** Preserve used conversations; remove only the untouched old review placeholders. */
export function migrateLifeChat(saved: import('../phone/chat/types').ChatSave | undefined): import('../phone/chat/types').ChatSave | undefined {
  if (!saved) return undefined;
  const next = structuredClone(saved);
  for (const oldId of ['friend', 'neighbor']) {
    const template = CHAT_PROTOTYPE.threads.find(thread => thread.id === oldId)!;
    const seed = CHAT_PROTOTYPE.contacts.find(contact => contact.id === template.contactId)!;
    const thread = next.threads.find(item => item.id === oldId && item.contactId === seed.id);
    const contact = next.contacts.find(item => item.id === seed.id);
    if (!thread || contact?.name !== seed.name || thread.nextSequence !== 1 || thread.replyCursor !== 0 ||
      thread.pending.length || thread.messages.length !== template.initialMessages.length ||
      next.threads.some(item => item.id !== oldId && item.contactId === seed.id)) continue;
    const pristine = thread.messages.every((message, index) => {
      const original = template.initialMessages[index];
      return message.id === original.id && message.from === original.from && message.text === original.text && message.atMs === original.atMs;
    });
    if (pristine) {
      next.threads = next.threads.filter(item => item !== thread);
      next.contacts = next.contacts.filter(item => item !== contact);
    }
  }
  const mother = next.contacts.find(contact => contact.id === 'review-family' && contact.name === '家族');
  if (mother) mother.name = 'お母さん';
  return next;
}
