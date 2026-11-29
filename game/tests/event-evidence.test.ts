import { describe, expect, it } from 'vitest';
import { EVENT_EVIDENCE, qrPattern } from '../src/ui/event-evidence';
import { STORY_EVENTS } from '../src/story/events';

describe('見て確かめる簡易SNS画面（試作）', () => {
  it('対象は存在する選択肢つきイベントで、写真と各手がかりに代替テキストがある', () => {
    for (const [id, evidence] of Object.entries(EVENT_EVIDENCE)) {
      expect(STORY_EVENTS.find(event => event.id === id)?.choices?.length, id).toBeGreaterThan(0);
      expect(evidence.photoAlt.length, id).toBeGreaterThan(0);
      expect(evidence.clues.length, id).toBeGreaterThan(0);
      for (const clue of evidence.clues) {
        expect(clue.label && clue.alt, `${id}/${clue.id}`).toBeTruthy();
        expect(clue.box.x + clue.box.w).toBeLessThanOrEqual(100);
        expect(clue.box.y + clue.box.h).toBeLessThanOrEqual(100);
      }
    }
  });

  it('修学旅行の写真と文化祭の写真は、本文にある手がかりを示す', () => {
    expect(EVENT_EVIDENCE['story.hs.trip-photo'].clues.map(c => c.id)).toEqual(['face', 'sign']);
    expect(EVENT_EVIDENCE['story.hs.photo'].clues.map(c => c.id)).toEqual(['nametag', 'gate-sign']);
  });

  it('QRは決まった図柄で、三隅に目印がある（見た目だけ）', () => {
    const grid = qrPattern();
    expect(grid).toEqual(qrPattern());
    expect(grid.length).toBe(21);
    expect(grid[0][0] && grid[0][20] && grid[20][0]).toBe(true);
  });
});
