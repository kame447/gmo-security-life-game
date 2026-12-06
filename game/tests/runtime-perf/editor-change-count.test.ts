import { expect, it, vi } from 'vitest';
import prototype from '../../data/editor-prototype.json';
import { EditorSession } from '../../src/editor/history';

function moveNpc(session: EditorSession, x: number): void {
  const npc = session.document.interactions.find(item => item.id === 'demo-npc')!;
  session.commit([{ type: 'move', table: 'interactions', id: npc.id, before: npc, after: { ...npc, x } }]);
}

it('counts a newly loaded or fully undone snapshot without generating a save payload', () => {
  const session = new EditorSession(prototype);
  const exportChanges = vi.spyOn(session, 'exportChanges');
  expect(session.changeCount).toBe(0);
  expect(exportChanges).not.toHaveBeenCalled();

  moveNpc(session, 5);
  expect(session.changeCount).toBe(1);
  expect(exportChanges).toHaveBeenCalledTimes(1);

  session.undo();
  expect(session.changeCount).toBe(0);
  expect(exportChanges).toHaveBeenCalledTimes(1);
  session.redo();
  expect(session.changeCount).toBe(1);
});

it('counts changes when the undo limit no longer covers the loaded snapshot', () => {
  const session = new EditorSession(prototype, 1);
  moveNpc(session, 5);
  moveNpc(session, 6);
  session.undo();
  expect(session.canUndo).toBe(false);
  expect(session.changeCount).toBe(1);
});
