import { afterEach, describe, expect, it } from 'vitest';
import { CHAT_LIFE_CONTENT, CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { AOI_TOPICS, FATHER_TOPICS, HARU_TOPICS, MOTHER_TOPICS } from '../src/data/chat-topics';
import { CHAT_LIMITS } from '../src/phone/chat/limits';
import { ChatModel, chooseChatReply, setChatReplyStage } from '../src/phone/chat/model';
import type { ChatThreadContent, ChatTopic } from '../src/phone/chat/types';

const STAGES = ['junior-high', 'high-school', 'university', 'work', 'later'];
const PEOPLE = [
  { name: 'ハル', contact: { id: 'review-friend', name: 'ハル', icon: 'friend' }, topics: HARU_TOPICS },
  { name: 'アオイ', contact: { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' }, topics: AOI_TOPICS },
  { name: 'お父さん', contact: { id: 'home.father', name: 'お父さん', icon: 'father' }, topics: FATHER_TOPICS },
  { name: 'お母さん', contact: { id: 'review-family', name: 'お母さん', icon: 'family' }, topics: MOTHER_TOPICS },
];
const threadOf = (contactId: string) => CHAT_LIFE_CONTENT.threads.find(thread => thread.contactId === contactId)!;
/** The topic a text should hit at a stage: the first one for that stage whose keyword appears. */
const expected = (topics: ChatTopic[], text: string, stage?: string) => topics.find(topic =>
  (!topic.stages || (stage !== undefined && topic.stages.includes(stage))) && topic.keywords.some(keyword => text.normalize('NFKC').toLowerCase().includes(keyword.normalize('NFKC').toLowerCase())));

/** Sends each text to the person and returns their replies in order. */
function talk(person: (typeof PEOPLE)[number], ...texts: string[]): string[] {
  const chat = new ChatModel(CHAT_LIFE_CONTENT);
  const thread = threadOf(person.contact.id);
  chat.ensureThread(thread.id, person.contact);
  // 家族には最初から届いているメッセージがあるので、送る前からある分は返事に数えない。
  const before = new Set(chat.messages(thread.id).map(message => message.id));
  let at = 1000;
  for (const text of texts) {
    expect(chat.sendMessage(thread.id, text, at).ok, text).toBe(true);
    chat.advance(CHAT_LIMITS.replyDelayMs, at += 1000);
  }
  return chat.messages(thread.id).filter(message => message.from === person.contact.id && !before.has(message.id)).map(message => message.text);
}

afterEach(() => setChatReplyStage(undefined));

describe('トーク：送った言葉と年代で返事を選ぶ（ハル・アオイ・家族）', () => {
  it.each(PEOPLE)('answers $name by topic instead of one fixed sequence', person => {
    setChatReplyStage('high-school');
    const texts = ['明日テストなんだ', 'ちょっと疲れた', 'パスワード忘れた'];
    const replies = talk(person, ...texts);
    texts.forEach((text, index) => expect(expected(person.topics, text, 'high-school')!.replies, `${person.name}/${text}`).toContain(replies[index]));
  });

  it.each(PEOPLE)('changes $name\'s answer about study with the life stage', person => {
    const thread = threadOf(person.contact.id);
    const byStage = STAGES.map(stage => { setChatReplyStage(stage); return chooseChatReply(thread, 'テストがある', 0)!.text; });
    expect(byStage[0], person.name).not.toBe(byStage[3]);
    STAGES.forEach((stage, index) => expect(expected(person.topics, 'テスト', stage)!.replies).toContain(byStage[index]));
  });

  it('uses only topics without stages outside the story', () => {
    for (const person of PEOPLE) {
      const reply = chooseChatReply(threadOf(person.contact.id), 'ありがとう', 0)!;
      expect(person.topics.filter(topic => !topic.stages).flatMap(topic => topic.replies), person.name).toContain(reply.text);
    }
  });

  it('explains what the class puzzle is when Haru is asked about it', () => {
    const haru = threadOf('review-friend');
    const explain = HARU_TOPICS.find(topic => topic.keywords.includes('メモリンク'))!.replies;
    expect(explain[0]).toContain('同じ絵柄を2枚そろえる');
    expect(explain).not.toContain(chooseChatReply(haru, 'メモリンクの怪しいSMSが届いた', 0)!.text);
    for (const [cursor, text] of ['メモリンクってなに？', 'めもりんくって何', 'ねえ、メモリンクのゲームって？', 'クラスパズルって何？', 'ＭｅｍｏＬｉｎｋって？'].entries()) {
      expect(explain, text).toContain(chooseChatReply(haru, text, cursor)!.text);
    }
  });

  it('matches full-width, half-width and capital letters alike', () => {
    const haru = threadOf('review-friend');
    const pin = HARU_TOPICS.find(topic => topic.keywords.includes('pin'))!.replies;
    expect(pin).toContain(chooseChatReply(haru, 'ＰＩＮって何桁？', 0)!.text);
    expect(pin).toContain(chooseChatReply(haru, 'PIN忘れた', 1)!.text);
  });

  it('prefers the earlier topic when a text has several keywords', () => {
    setChatReplyStage('junior-high');
    expect(expected(HARU_TOPICS, 'テスト', 'junior-high')!.replies).toContain(chooseChatReply(threadOf('review-friend'), 'おはよう、テストどうだった？', 0)!.text);
  });

  it('varies repeated topics and keeps replying with the fixed and stage replies (#180) for anything else', () => {
    setChatReplyStage('university');
    const haru = PEOPLE[0], thread = threadOf(haru.contact.id);
    const replies = talk(haru, ...Array.from({ length: 12 }, (_, index) => index % 2 ? 'ゲームしよう' : 'うーん'));
    expect(replies).toHaveLength(12);
    expect(replies[1]).not.toBe(replies[3]);
    const others = [...thread.replies, ...(thread.fallbackReplies ?? [])].map(reply => reply.text);
    for (const reply of replies.filter((_, index) => index % 2 === 0)) expect(others).toContain(reply);
  });

  it('keeps every line within the chat limits, every stage known and a security answer for everyone', () => {
    for (const person of PEOPLE) {
      for (const topic of person.topics) {
        expect(topic.replies.length, `${person.name}/${topic.keywords[0]}`).toBeGreaterThan(0);
        for (const line of topic.replies) expect([...line].length, line).toBeLessThanOrEqual(CHAT_LIMITS.textCodePoints);
        for (const stage of topic.stages ?? []) expect(STAGES, `${person.name}/${topic.keywords[0]}`).toContain(stage);
      }
      for (const stage of [undefined, ...STAGES]) {
        expect(expected(person.topics, 'パスワード', stage), `${person.name}/${stage}`).toBeDefined();
        expect(expected(person.topics, 'このリンク、当選だって', stage), `${person.name}/${stage}`).toBeDefined();
      }
    }
    expect(HARU_TOPICS.flatMap(topic => topic.replies).join('')).not.toMatch(/わたし|私|俺/);
  });

  it('leaves threads without topics on their ordered fixed replies', () => {
    const fixed: ChatThreadContent = CHAT_PROTOTYPE.threads[0];
    expect(chooseChatReply(fixed, 'テスト', 0)?.text).toBe(fixed.replies[0].text);
    expect(chooseChatReply(fixed, 'テスト', fixed.replies.length)).toBeUndefined();
  });
});
