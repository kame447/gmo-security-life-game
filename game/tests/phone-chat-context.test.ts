import { afterEach, describe, expect, it } from 'vitest';
import { CHAT_LIFE_CONTENT } from '../src/data/chat-prototype';
import { chooseChatReply, setChatReplyStage } from '../src/phone/chat/model';

const threads = CHAT_LIFE_CONTENT.threads;
const reply = (id: string, message: string, cursor = 0) => {
  const thread = threads.find(item => item.id === id)!;
  return chooseChatReply(thread, message, cursor)?.text ?? '';
};
afterEach(() => setChatReplyStage(undefined));

describe('chat replies respect the context of the message', () => {
  it.each(threads.map(thread => thread.id))('responds to a failed exam instead of celebrating (%s)', id => {
    setChatReplyStage('high-school');
    for (const message of ['合格できなかった', '不合格だった', '受験に落ちた']) {
      expect(reply(id, message)).not.toMatch(/よかった(?:ね|よ|！|。|$)|おめでとう|うれしい|すごい/);
      expect(reply(id, message)).toMatch(/残念|つらい|話|結果/);
    }
    expect(reply(id, '合格したよ')).toMatch(/よかった/);
  });

  it('does not confuse everyday words containing 本 with a book topic', () => {
    setChatReplyStage('junior-high');
    for (const message of ['本当に？', '日本の話', '本日の予定']) {
      expect(reply('aoi', message)).not.toMatch(/本屋|貸す|読んだ本/);
    }
    expect(reply('aoi', '本を読んだ')).toMatch(/本屋|本/);
  });

  it.each(threads.map(thread => thread.id))('distinguishes a birthday gift from a suspicious offer (%s)', id => {
    expect(reply(id, '誕生日プレゼントを選びたい')).toMatch(/贈り物|プレゼント/);
    expect(reply(id, '知らない人から当選の連絡が来た')).not.toBe(reply(id, '誕生日プレゼントを選びたい'));
  });

  it('does not infer club membership from fatigue', () => {
    setChatReplyStage('high-school');
    expect(reply('friend', '疲れた')).not.toContain('部活');
  });

  it('avoids university-specific assumptions in the shared post-school save stage', () => {
    setChatReplyStage('university');
    for (const thread of threads) {
      for (const text of ['疲れた', '勉強してる', '仕事の話', '会おう']) {
        expect(reply(thread.id, text)).not.toMatch(/大学の授業|大学とバイト|レポートの締め切り|レポート終わった/);
      }
      const count = thread.replies.length + (thread.fallbackReplies?.length ?? 0);
      for (let cursor = thread.replies.length; cursor < count; cursor++) {
        expect(reply(thread.id, 'ふむ', cursor)).not.toMatch(/大学の授業|レポート終わった|ノート見せてくれて/);
      }
    }
  });

  it('keeps family replies consistent with where the family lives at each stage', () => {
    setChatReplyStage('work');
    expect(reply('father', 'ごはん食べた')).not.toContain('待ってる');
    expect(reply('family', '帰るよ', 0) + reply('family', '帰るよ', 1)).toContain('顔を見せて');
    setChatReplyStage('junior-high');
    expect(reply('father', 'ごはん食べた')).toContain('お母さんが晩ごはん');
    for (const cursor of [0, 1]) expect(reply('family', '帰るよ', cursor)).not.toContain('顔を見せて');
  });

  it('does not invite as a close friend in the university stage, where the relationship may be thin', () => {
    setChatReplyStage('university');
    for (const cursor of [0, 1]) expect(reply('aoi', '会おうよ', cursor)).not.toMatch(/会いたい|カフェ/);
    setChatReplyStage('work');
    expect(reply('aoi', '会おうよ')).toContain('会いたい');
  });
});
