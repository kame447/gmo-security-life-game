import { describe, expect, it } from 'vitest';
import { DialogController, characterLine, dialogReply, innerLine, narrationLine, systemLine } from '../src/events/dialog';
import { DialogLog } from '../src/events/dialog-log';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { HS_FATHER_CAREER_ID } from '../src/story/experience/hs-father';
import { JH_FATHER_BIKE_ID } from '../src/story/experience/jh-father';
import { UNIV_CAREER } from '../src/story/experience/univ-career';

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

  it.each([
    [JH_FATHER_BIKE_ID, 'check-tires', ['結果', 'お父さん']],
    [JH_FATHER_BIKE_ID, 'check-light', ['結果', 'お父さん']],
    [JH_FATHER_BIKE_ID, 'later', ['お父さん']],
    [HS_FATHER_CAREER_ID, 'compare-weekdays', ['お父さん', 'お父さん']],
    [HS_FATHER_CAREER_ID, 'rehearse-first-day', ['お父さん', 'お父さん']],
    [HS_FATHER_CAREER_ID, 'later', ['お父さん']],
    [UNIV_CAREER.rehearsal, 'example', ['進路の先輩']],
    [UNIV_CAREER.rehearsal, 'order', ['進路の先輩']],
  ] as const)('logs the result speakers for %s / %s', (eventId, choiceId, speakers) => {
    const life = LifeState.fresh();
    if (eventId === UNIV_CAREER.rehearsal) life.record(UNIV_CAREER.briefing, null);
    const events = new LifeEventDirector(storyExperienceEvents(life), life);
    const areaId = eventId === UNIV_CAREER.rehearsal ? 'university-interior' : 'home-family-interior';
    expect(events.begin(eventId, { areaId })).toBeTruthy();
    const outcome = events.choose(choiceId)!;
    const log = new DialogLog();
    const dialogs = new DialogController();
    dialogs.open(outcome.event.speaker ?? '', outcome.lines, outcome.sources);
    for (const _line of outcome.lines) { log.observe(dialogs.current); dialogs.advance(); }
    expect(log.entries.map(entry => entry.speaker)).toEqual(speakers);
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
