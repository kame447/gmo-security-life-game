import type { ViewHeading } from '../../core/projection';
import { bodyGrid, head, stageLook, type Grid, type View } from '../player-sprite';
import { npcParts } from '../npc-sprite';
import type { PersonProfile, PixelPoint } from './types';
import type { PixelArt } from './pixels';

type Avatar = NonNullable<PersonProfile['legacyAvatar']>;

/** Keep the original 16x13 head, eyes, fringe and hair highlights. The quarter
 *  views use the original frontal/rear face and the side hair/ear pixels.
 *  Only the lower face is turned; never skew the entire person or change their identity. */
export function avatarHeadGrid(avatar: Avatar, heading: ViewHeading): Grid {
  const { appearance: a, stage } = avatar, look = stageLook(stage);
  return turnHead({ front: head('front', a.hairStyle, look), back: head('back', a.hairStyle, look),
    side: head('side', a.hairStyle, look) }, heading);
}

function viewFor(heading: ViewHeading): View {
  return heading === 'n' ? 'back' : heading === 's' ? 'front' :
    heading === 'e' || heading === 'w' ? 'side' : heading === 'se' || heading === 'sw' ? 'front' : 'back';
}

function turnHead(views: Record<View, Grid>, heading: ViewHeading): Grid {
  const view = viewFor(heading), base = views[view], side = views.side;
  const quarter = heading.length === 2, mirror = heading.includes('w');
  const w = base[0].length, h = base.length, faceStart = h - 7;
  return base.map((row, y) => {
    if (!quarter) return mirror ? [...row].reverse().join('') : row;
    // Retain the original hair silhouette. Move the far cheek toward the near eye.
    const cols = [...row];
    if (view === 'front' && y >= faceStart && y <= h - 2) {
      const start = Math.floor(w / 3), end = w - 2;
      for (let x = start; x < end; x++) cols[x] = row[x - 1];
      for (let x = 0; x < Math.floor(w / 4); x++) if (side[y][x] !== '.') cols[x] = side[y][x];
    }
    if (view === 'back' && y >= faceStart + 2 && y <= h - 3) {
      // Only the near cheek is visible from behind: one column, three rows. A wider block read as a flat pale patch.
      for (let x = w - 3; x < w - 2; x++) {
        const token = side[y][x];
        if ('sS'.includes(token) && row[x] !== '.') cols[x] = 'S';
      }
    }
    return (mirror ? cols.reverse() : cols).join('');
  });
}

function originalHead(profile: PersonProfile, heading: ViewHeading): Grid | undefined {
  if (profile.legacyAvatar) return avatarHeadGrid(profile.legacyAvatar, heading);
  if (!profile.legacyNpcHead) return undefined;
  const [front, back, side] = npcParts(profile.legacyNpcHead.spriteId).grids;
  return turnHead({ front, back, side }, heading);
}

export function drawAvatarHead(art: PixelArt, profile: PersonProfile, heading: ViewHeading, neck: PixelPoint): void {
  const grid = originalHead(profile, heading)!;
  const x0 = neck.x - Math.floor(grid[0].length / 2), y0 = neck.y - grid.length + 1;
  grid.forEach((row, y) => [...row].forEach((token, x) => {
    const color = profile.colors[token];
    if (color) art.dot(x0 + x, y0 + y, color);
  }));
  if (profile.legacyNpcHead?.cap) {
    const grids = npcParts(profile.legacyNpcHead.spriteId).grids;
    const cap = grids[6 + ['front', 'back', 'side'].indexOf(viewFor(heading))];
    if (cap) cap.forEach((row, y) => {
      const tokens = heading.includes('w') ? [...row].reverse() : [...row];
      tokens.forEach((token, x) => {
        const color = profile.colors[token];
        if (color) art.dot(x0 + x, y0 + y, color);
      });
    });
  }
}

export function avatarMouth(profile: PersonProfile, heading: ViewHeading, neck: PixelPoint, fallback: PixelPoint): PixelPoint {
  const grid = originalHead(profile, heading);
  if (!grid) return fallback;
  const row = grid.findIndex(line => line.includes('m'));
  if (row < 0) return fallback;
  const xs = [...grid[row]].flatMap((token, x) => token === 'm' ? [x] : []);
  return { x: neck.x - Math.floor(grid[0].length / 2) + Math.round(xs.reduce((a, b) => a + b, 0) / xs.length), y: neck.y - grid.length + 1 + row };
}

/** Preserve the original clothing accents, including the green jacket trim,
 * white T-shirt, school tie and suit lapels, on the visible front of the torso. */
export function drawAvatarCloth(art: PixelArt, profile: PersonProfile,
  point: (x: number, z: number) => PixelPoint, width: number, hipZ: number, shoulderZ: number): void {
  const avatar = profile.legacyAvatar!, look = stageLook(avatar.stage);
  const grid = bodyGrid('front', avatar.appearance, look);
  for (let y = 0; y <= 6; y++) {
    const z = shoulderZ - 1 - y * (shoulderZ - hipZ - 2) / 6;
    for (let x = 5; x <= 12; x++) {
      const token = grid[y][x], color = profile.colors[token];
      if (!color || 'osSbpP'.includes(token)) continue;
      const at = point((x - 8.5) / 3.5 * (width - 1), z);
      art.dot(at.x, at.y, color);
    }
  }
}
