import { describe, expect, it } from 'vitest';
import { noteToMidi, OPENING_THEME, parseDrums, SONGS } from '../src/audio/song';

describe('drum parser', () => {
  it('places hits by bar and step, including the explosion', () => {
    expect(parseDrums('b..k | ..s.', 4).map(e => [e.step, e.drum])).toEqual([[0, 'boom'], [3, 'kick'], [6, 'snare']]);
  });
  it('rejects a bar that does not fill its length or an unknown hit', () => {
    expect(() => parseDrums('k.s', 4)).toThrow(/drum bar 1/);
    expect(() => parseDrums('k.x.', 4)).toThrow(/invalid drum/);
  });
});

describe('opening theme', () => {
  const song = OPENING_THEME;
  const loopFrom = song.loopFromBar!;
  const barSeconds = song.stepsPerBar * 60 / song.bpm / 2;
  const at = (seconds: number) => Math.round(seconds / barSeconds * song.stepsPerBar);

  it('is kept apart from the town candidates', () => {
    expect(SONGS).not.toContain(song);
  });

  it('starts with the explosion and nothing else', () => {
    const first = song.events.filter(e => e.step < song.stepsPerBar);
    expect(first).toEqual([{ voice: 'drums', step: 0, length: 1, drum: 'boom' }]);
    expect(song.events.filter(e => e.drum === 'boom')).toHaveLength(1);
  });

  // Times of scene C (game/src/opening/scene-c.ts): rising from the pit ends at 4.8 s, 「回避！」 is stamped from 6.3 s,
  // the scene ends at 8.3 s.
  it('lines up with scene C', () => {
    const leadAt = (step: number) => song.events.find(e => e.voice === 'lead' && e.step === step);
    expect(leadAt(at(4.8))?.midi).toBe(noteToMidi('D6'));
    expect(song.events.filter(e => e.drum === 'kick' && e.step >= at(6.4) && e.step < at(6.4) + 3)).toHaveLength(3);
    expect(loopFrom * barSeconds).toBeGreaterThanOrEqual(8.3);
  });

  it('repeats a title loop of whole bars with every voice in it', () => {
    expect(loopFrom).toBeGreaterThan(0);
    expect(loopFrom).toBeLessThan(song.bars);
    for (const voice of ['lead', 'harmony', 'bass', 'drums'] as const) {
      const bars = new Set(song.events.filter(e => e.voice === voice && e.step >= loopFrom * song.stepsPerBar)
        .map(e => Math.floor(e.step / song.stepsPerBar)));
      expect(bars.size, voice).toBe(song.bars - loopFrom);
    }
  });

  it('keeps every event inside the song without overlaps', () => {
    const end = song.bars * song.stepsPerBar;
    for (const event of song.events) expect(event.step + event.length).toBeLessThanOrEqual(end);
    for (const voice of ['lead', 'harmony', 'bass'] as const) {
      const notes = song.events.filter(e => e.voice === voice).sort((a, b) => a.step - b.step);
      notes.slice(1).forEach((note, i) => expect(note.step, voice).toBeGreaterThanOrEqual(notes[i].step + notes[i].length));
    }
  });

  it('keeps each voice in the same register as the town songs', () => {
    const range = (voice: string) => song.events.filter(e => e.voice === voice).map(e => e.midi!);
    expect(Math.min(...range('lead'))).toBeGreaterThanOrEqual(noteToMidi('G4'));
    expect(Math.max(...range('lead'))).toBeLessThanOrEqual(noteToMidi('E6'));
    expect(Math.min(...range('harmony'))).toBeGreaterThanOrEqual(noteToMidi('G3'));
    expect(Math.max(...range('harmony'))).toBeLessThan(noteToMidi('G5'));
    expect(Math.min(...range('bass'))).toBeGreaterThanOrEqual(noteToMidi('E2'));
    expect(Math.max(...range('bass'))).toBeLessThan(noteToMidi('G4'));
  });
});
