import { describe, expect, it } from 'vitest';
import { DialogController, characterLine, dialogReply, innerLine, narrationLine, systemLine } from '../src/events/dialog';
import { DialogLog } from '../src/events/dialog-log';

describe('dialog log', () => {
  it('uses each displayed line’s source in the log', () => {
    const log = new DialogLog();
    const dialogs = new DialogController();
    const reply = dialogReply('アオイ', [
      characterLine('ありがとう。'), innerLine('よかった。'), narrationLine('カードを渡した。'), systemLine('持ち物を更新しました。'),
    ]);
    dialogs.open(reply.speaker!, reply.lines, reply.sources);
    for (let i = 0; i < reply.lines.length; i++) { log.observe(dialogs.current); dialogs.advance(); }
    expect(log.entries.map(entry => entry.speaker)).toEqual(['アオイ', '自分', '結果', 'お知らせ']);
  });

  it('records only the lines that were shown, in order, across dialogs', () => {
    const log = new DialogLog();
    const dialogs = new DialogController();
    dialogs.open('おかあさん', ['おはよう。', 'おつかいを たのめる？', 'いってらっしゃい！']);
    log.observe(dialogs.current);
    log.observe(dialogs.current); // the same line on the next frame is not recorded twice
    expect(log.entries.map(e => e.text)).toEqual(['おはよう。']);
    dialogs.advance();
    dialogs.advance(); // two lines read within one frame
    log.observe(dialogs.current);
    dialogs.advance();
    log.observe(dialogs.current);
    log.choice('A：はやて サイクル');
    dialogs.open('てんいんさん', ['いらっしゃいませ。']);
    log.observe(dialogs.current);
    expect(log.entries).toEqual([
      { speaker: 'おかあさん', text: 'おはよう。', kind: 'line' },
      { speaker: 'おかあさん', text: 'おつかいを たのめる？', kind: 'line' },
      { speaker: 'おかあさん', text: 'いってらっしゃい！', kind: 'line' },
      { speaker: '', text: 'A：はやて サイクル', kind: 'choice' },
      { speaker: 'てんいんさん', text: 'いらっしゃいませ。', kind: 'line' },
    ]);
  });

  it('records the same words again when a new dialog repeats them', () => {
    const log = new DialogLog();
    const dialogs = new DialogController();
    for (let i = 0; i < 2; i++) { dialogs.open('せんせい', ['こんにちは。']); log.observe(dialogs.current); dialogs.advance(); log.observe(dialogs.current); }
    expect(log.entries).toHaveLength(2);
  });

  it('keeps only the newest entries up to the limit', () => {
    const log = new DialogLog(3);
    for (let i = 0; i < 5; i++) log.choice(`c${i}`);
    expect(log.entries.map(e => e.text)).toEqual(['c2', 'c3', 'c4']);
  });
});
