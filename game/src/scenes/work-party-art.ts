/**
 * 部署の歓迎会（駅前の居酒屋の座敷）のカットシーン。
 * 0：座敷にそろい、部長が乾杯の挨拶をする／1：「乾杯！」でグラスを上げる／2：新人の自己紹介。
 */
import type { C2D } from '../render/draw';
import { R } from '../render/draw';
import { Scene, type SceneFrame } from './isometric-art';

type Over = (c: C2D, x: number, y: number) => void;

/** 手元のジョッキ（上げているときは頭の横）。 */
function mug(raised: boolean, drink = '#f2b632'): Over {
  return (c, x, y) => {
    const mx = x + 5, my = raised ? y - 30 : y - 16;
    R(c, '#f7f3e8', mx, my, 5, 2);
    R(c, drink, mx, my + 2, 5, 5);
    R(c, '#d79a1e', mx + 5, my + 3, 1, 3);
  };
}

function lantern(s: Scene, x: number): void {
  s.art(`izakaya-lantern-${x}`, x, -2, 8, 2, 26, p => {
    p.front(0, 2, 12, 8, 11, '#c9482f', '#7a2a1c');
    p.line([4, 2, 23], [4, 2, 25], '#39464a');
  }, -200);
}

function menuBoard(s: Scene, x: number): void {
  s.art('izakaya-menu', x, -2, 30, 2, 24, p => {
    p.front(0, 2, 10, 30, 12, '#7a5532', '#4a3420');
    for (let i = 0; i < 4; i++) p.line([4 + i * 7, 2, 20], [4 + i * 7, 2, 13], '#f4eddb');
  }, -200);
}

export function welcomeParty(c: C2D, f: SceneFrame): void {
  const s = new Scene(c, { ...f, stage: 'work' }, 'tatami', '#d8c7a5');
  lantern(s, 10); lantern(s, 100); menuBoard(s, 40);
  s.furniture('izakaya-table', 24, 40, 80, 16);
  for (const x of [32, 56, 80]) s.furniture('izakaya-zabuton', x - 8, 24, 16, 16, 'down');
  for (const x of [32, 80]) s.furniture('izakaya-zabuton', x - 8, 60, 16, 16, 'up');
  const toast = f.shot === 1;
  const raise = toast && f.progress > 0.25;
  // 奥の列：先輩・部長・同期。手前の列：同僚と自分。
  s.npc('office-senior', 'work-welcome-mentor', 32, 36, 'down', 'seated', 0, raise ? mug(true) : mug(false));
  if (f.shot === 0) s.npc('office-worker', 'work-welcome-manager', 56, 34, 'down', 'idle', 0, mug(f.progress > 0.6));
  else s.npc('office-worker', 'work-welcome-manager', 56, 36, 'down', 'seated', 0, mug(raise));
  s.npc('office-worker-2', 'work-welcome-colleague', 80, 36, 'down', 'seated', 0, mug(raise, '#e86a5a'));
  s.npc('office-colleague', 'office-colleague', 32, 72, 'up', 'seated', 0, mug(raise));
  if (f.shot === 2) s.player(80, 70, 'up', 'idle');
  else s.player(80, 72, 'up', 'seated', 0, mug(raise));
  // 料理（自己紹介のころには並んでいる）。
  if (f.shot >= 1) {
    s.art('izakaya-dishes', 34, 44, 60, 8, 8, p => {
      p.box(0, 0, 10, 6, 5, 1, '#f4eddb'); p.box(2, 1, 6, 4, 6, 1, '#d7643f');
      p.box(24, 1, 12, 6, 5, 1, '#f4eddb'); p.box(26, 2, 8, 4, 6, 1, '#7fae4f');
      p.box(48, 0, 10, 6, 5, 1, '#f4eddb'); p.box(50, 1, 6, 4, 6, 1, '#e8c15a');
    }, 200);
  }
  s.finish();
  if (toast && f.progress > 0.35) {
    // 「カンパイ！」の吹き出し。
    R(c, '#fff8e6', 98, 14, 60, 16);
    R(c, '#39464a', 98, 14, 60, 1); R(c, '#39464a', 98, 29, 60, 1); R(c, '#39464a', 98, 14, 1, 16); R(c, '#39464a', 157, 14, 1, 16);
    c.fillStyle = '#c9482f';
    c.font = 'bold 10px sans-serif';
    c.fillText('かんぱい！', 104, 26);
  }
}
