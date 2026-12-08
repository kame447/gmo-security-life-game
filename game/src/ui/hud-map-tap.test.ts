import { describe, expect, it } from 'vitest';
import { advancesDialogOnMapTap } from './hud';

const stage = (...names: string[]) => ({ contains: (name: string) => names.includes(name) });

describe('スマホで会話中にマップをタップ', () => {
  it('会話の表示中に吹き出しの外をタップすると進む', () => {
    expect(advancesDialogOnMapTap('touch', false, stage('dialog-open'))).toBe(true);
  });
  it('会話が出ていない・マウス操作では進めない', () => {
    expect(advancesDialogOnMapTap('touch', true, stage())).toBe(false);
    expect(advancesDialogOnMapTap('mouse', false, stage())).toBe(false);
  });
  it('選択肢・パネル・モーダルの表示中は進めない', () => {
    expect(advancesDialogOnMapTap('touch', false, stage('life-choosing'))).toBe(false);
    expect(advancesDialogOnMapTap('touch', false, stage('modal-open'))).toBe(false);
  });
});
