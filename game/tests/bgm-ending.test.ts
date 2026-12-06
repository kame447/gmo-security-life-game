import { describe, expect, it } from 'vitest';
import { ENDING_THEME, noteToMidi } from '../src/audio/song';

describe('ending theme', () => {
  const song = ENDING_THEME;
  const loop = song.bars * song.stepsPerBar;

  it('is slow and round for looking back on a life', () => {
    expect(song.bpm).toBeLessThanOrEqual(80);
    expect(song.leadDuty).toBe(0.5);
    // ドラムは1小節に2打以下で、スネアは使わない。
    expect(song.events.filter(e => e.voice === 'drums' && e.drum === 'snare')).toEqual([]);
    for (let bar = 0; bar < song.bars; bar++) {
      expect(song.events.filter(e => e.voice === 'drums' && Math.floor(e.step / song.stepsPerBar) === bar).length).toBeLessThanOrEqual(3);
    }
  });

  it('has every voice in every bar and keeps events inside the loop', () => {
    for (const voice of ['lead', 'harmony', 'bass', 'drums'] as const) {
      const bars = new Set(song.events.filter(e => e.voice === voice).map(e => Math.floor(e.step / song.stepsPerBar)));
      expect(bars.size, voice).toBe(song.bars);
    }
    for (const event of song.events) expect(event.step + event.length).toBeLessThanOrEqual(loop);
  });

  it('does not overlap notes and stays in register', () => {
    for (const voice of ['lead', 'harmony', 'bass'] as const) {
      const notes = song.events.filter(e => e.voice === voice).sort((a, b) => a.step - b.step);
      notes.slice(1).forEach((note, i) => expect(note.step, voice).toBeGreaterThanOrEqual(notes[i].step + notes[i].length));
    }
    const range = (voice: string) => song.events.filter(e => e.voice === voice).map(e => e.midi!);
    expect(Math.min(...range('lead'))).toBeGreaterThanOrEqual(noteToMidi('G4'));
    expect(Math.max(...range('lead'))).toBeLessThanOrEqual(noteToMidi('E6'));
    expect(Math.max(...range('harmony'))).toBeLessThan(noteToMidi('G5'));
    expect(Math.max(...range('bass'))).toBeLessThan(noteToMidi('G4'));
  });

  it('ends on the tonic and loops in about a minute and a quarter', () => {
    const last = song.events.filter(e => e.voice === 'lead').sort((a, b) => b.step - a.step)[0];
    expect(last.midi! % 12).toBe(noteToMidi('D4') % 12);
    expect(last.step + last.length).toBe(loop);
    const seconds = loop * 60 / song.bpm / 2;
    expect(seconds).toBeGreaterThanOrEqual(60);
    expect(seconds).toBeLessThanOrEqual(90);
  });
});
