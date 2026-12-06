import { describe, expect, it } from 'vitest';
import { CHAT_LIFE_CONTENT, CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { HARU_TOPICS } from '../src/data/haru-chat';
import { CHAT_LIMITS } from '../src/phone/chat/limits';
import { ChatModel, chooseChatReply } from '../src/phone/chat/model';
import type { ChatThreadContent } from '../src/phone/chat/types';

const haruThread = CHAT_LIFE_CONTENT.threads.find(thread => thread.contactId === 'review-friend')!;

/** Sends each text to ハル and returns the replies in order. */
function talk(...texts: string[]): string[] {
  const chat = new ChatModel(CHAT_LIFE_CONTENT);
  chat.ensureThread(haruThread.id, { id: 'review-friend', name: 'ハル', icon: 'friend' });
  let at = 1000;
  for (const text of texts) {
    expect(chat.sendMessage(haruThread.id, text, at).ok, text).toBe(true);
    chat.advance(CHAT_LIMITS.replyDelayMs, at += 1000);
  }
  return chat.messages(haruThread.id).filter(message => message.from === 'review-friend').map(message => message.text);
}

describe('ハルのトーク：送った言葉で返事を選ぶ', () => {
  it('answers each topic with its own lines instead of one fixed sequence', () => {
    const [test, game, tired] = talk('明日テストなんだ', '新しいゲーム買った', 'ちょっと疲れた');
    expect(HARU_TOPICS.find(topic => topic.keywords.includes('テスト'))!.replies).toContain(test);
    expect(HARU_TOPICS.find(topic => topic.keywords.includes('ゲーム'))!.replies).toContain(game);
    expect(HARU_TOPICS.find(topic => topic.keywords.includes('疲れ'))!.replies).toContain(tired);
  });

  it('matches full-width, half-width and capital letters alike', () => {
    const pin = HARU_TOPICS.find(topic => topic.keywords.includes('pin'))!.replies;
    expect(pin).toContain(chooseChatReply(haruThread, 'ＰＩＮって何桁？', 0)!.text);
    expect(pin).toContain(chooseChatReply(haruThread, 'PIN忘れた', 1)!.text);
  });

  it('prefers the earlier topic when a text has several keywords', () => {
    const study = HARU_TOPICS.find(topic => topic.keywords.includes('テスト'))!.replies;
    expect(study).toContain(chooseChatReply(haruThread, 'こんにちは、テストどうだった？', 0)!.text);
  });

  it('varies repeated topics and keeps replying with the fixed and stage replies (#180) for anything else', () => {
    const replies = talk(...Array.from({ length: 12 }, (_, index) => index % 2 ? 'ゲームしよう' : 'うーん'));
    expect(replies).toHaveLength(12);
    expect(replies[1]).not.toBe(replies[3]);
    const others = [...haruThread.replies, ...(haruThread.fallbackReplies ?? [])].map(reply => reply.text);
    for (const reply of replies.filter((_, index) => index % 2 === 0)) expect(others).toContain(reply);
  });

  it('keeps every line within the chat limits', () => {
    for (const line of HARU_TOPICS.flatMap(topic => topic.replies)) {
      expect([...line].length, line).toBeLessThanOrEqual(CHAT_LIMITS.textCodePoints);
    }
    for (const topic of HARU_TOPICS) expect(topic.replies.length, topic.keywords[0]).toBeGreaterThan(0);
  });

  it('leaves threads without topics on their ordered fixed replies', () => {
    const fixed: ChatThreadContent = CHAT_PROTOTYPE.threads[0];
    expect(chooseChatReply(fixed, 'テスト', 0)?.text).toBe(fixed.replies[0].text);
    expect(chooseChatReply(fixed, 'テスト', fixed.replies.length)).toBeUndefined();
  });
});
