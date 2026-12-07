import { describe, expect, it } from 'vitest';
import { InstalledApps } from '../src/phone/installed-apps';

const installed = () => {
  const app = new InstalledApps();
  expect(app.install('class-puzzle')).toBe(true);
  return app;
};
describe('MemoLink ranking privacy', () => {
  it('publishes a completed Haru match by default, even on a loss', () => {
    const app = installed();
    expect(app.memoLinkPrivacy).toEqual({ ranking: true, history: true });
    expect(app.completePuzzle(12, 'lose', {size:24,points:12}, 'haru')).toBe(true);
    expect(app.memoLinkHaruPlayed).toBe(true);
    expect(app.memoLinkHaruExposure).toBe('history');
    expect(app.snapshot().memoLinkPublic).toEqual({bestPoints:12,lastMatch:{points:12,friendId:'haru'}});
    const restored = new InstalledApps(app.snapshot());
    expect(restored.memoLinkHaruExposure).toBe('history');
    expect(restored.snapshot().memoLinkPublic).toEqual(app.snapshot().memoLinkPublic);
    expect(restored.setMemoLinkPrivacy({ranking:false,history:true})).toBe(true);
    expect(restored.snapshot().memoLinkPublic).toBeUndefined();
    expect(restored.memoLinkHaruExposure).toBe('history');
  });
  it('does not publish private rounds or retroactively add them when ranking is re-enabled', () => {
    const app = installed();
    expect(app.setMemoLinkPrivacy({ranking:false,history:true})).toBe(true);
    expect(app.completePuzzle(12,'draw',{size:24,points:16},'haru')).toBe(true);
    expect(app.memoLinkHaruExposure).toBe('private');
    expect(app.snapshot().memoLinkPublic).toBeUndefined();
    const restored = new InstalledApps(app.snapshot());
    expect(restored.memoLinkPrivacy.ranking).toBe(false);
    expect(restored.setMemoLinkPrivacy({ranking:true,history:false})).toBe(true);
    expect(restored.snapshot().memoLinkPublic).toBeUndefined();
    expect(restored.completePuzzle(12,'win',{size:24,points:20},'haru')).toBe(true);
    expect(restored.memoLinkHaruExposure).toBe('rank');
    expect(restored.snapshot().memoLinkPublic).toEqual({bestPoints:20});
  });
  it('does not count a tutorial, random match or invalid result as a Haru match', () => {
    const app = installed();
    app.markMemoLinkTutorialSeen();
    expect(app.completePuzzle(12,'win',{size:24,points:20})).toBe(true);
    expect(app.completePuzzle(1,'win',{size:24,points:20},'haru')).toBe(false);
    expect(app.memoLinkHaruPlayed).toBe(false);
    expect(app.memoLinkHaruExposure).toBeUndefined();
  });
});
