/**
 * 主人公のドット絵。assets/images/characters/player/base/ の立ち絵（約24×47ドット）を
 * 探索用の 18×26 ドットに描き直したもの。画像は読み込まず、ドット単位の図案をコードで持つ。
 *
 * 図案は 1 文字 = 1 ドット。'.' は透明で、それ以外は palette() の記号に対応する。
 * 頭（13 行）・胴（9 行）・脚（4 行）を重ねて組み立て、髪型・服・色は外見の設定で差し替える。
 * 立ち絵の肩の緑の帯は服の一部として扱い、リュックは描かない（横向き・背面は背中を平らにする）。
 */
import type { Facing } from '../core/coords';
import type { PlayerAppearance } from '../core/appearance';
import type { C2D } from './draw';
import { drawStageProp, STAGE_OUTFIT_FRONT, stageOutfitColors, type StageOutfit } from './stage-outfits';

export const PLAYER_W = 18;
export const PLAYER_H = 26;

export type View = 'front' | 'back' | 'side';
export type Grid = readonly string[];

const HEAD_X = 1;
const BODY_Y = 13;
const LEGS_Y = 22;

/** 頭：幅 16 × 13 行。キャンバスの x=1 から置く。 */
export const HEADS: Record<View, Record<string, Grid>> = {
  front: {
    short: [
      '......oo.oo.....',
      '....oohhohhoo...',
      '...ohhHhhhHhho..',
      '..ohHHhhhhHHhho.',
      '.ohhHhhhhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhshhhshhshdo.',
      '.ohssssssssssho.',
      '.ohssewssewssho.',
      '.ohsbeesseebsho.',
      '..ossssmmsssso..',
      '...osssssssso...',
      '....oooSSooo....',
    ],
    bob: [
      '................',
      '.....oooooo.....',
      '...oohhHhhhhoo..',
      '..ohhHHhhhhhhho.',
      '.ohHhhhhhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhsssssssshdo.',
      '.ohhsewssewshdo.',
      '.ohhbeesseebhdo.',
      '.ohhsssmmssshdo.',
      '.ohhossssssohdo.',
      '..oooooSSooooo..',
    ],
    tied: [
      '...........oo...',
      '.....oooooorRo..',
      '...oohhHhhhorrRo',
      '..ohhHHhhhhhoRo.',
      '.ohHhhhhhhhhhdoo',
      '.ohhhhhhhhhhhdhd',
      '.ohhshhhhhshhdhd',
      '.ohssssssssssohd',
      '.ohssewssewssohd',
      '.ohsbeesseebsodo',
      '..ossssmmsssso.o',
      '...osssssssso...',
      '....oooSSooo....',
    ],
  },
  back: {
    short: [
      '......oo.oo.....',
      '....oohhohhoo...',
      '...ohhHhhhHhho..',
      '..ohHHhhhhHHhho.',
      '.ohhHhhhhhhhhdo.',
      '.ohhhhhhHhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohdhhhhhhhhddo.',
      '.ohdhhhhhhhhddo.',
      '..odhdhhdhhddo..',
      '..oSssssssssSo..',
      '...oSSssssSSo...',
      '....oooSSooo....',
    ],
    bob: [
      '................',
      '.....oooooo.....',
      '...oohhHhhhhoo..',
      '..ohhHHhhhhhhho.',
      '.ohHhhhhhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhhhhHhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohdhhhhhhhhddo.',
      '.ohdhhhhhhhhddo.',
      '.ohdddhhhhdddho.',
      '.oooooSSSSooooo.',
      '....oooSSooo....',
    ],
    tied: [
      '......oo........',
      '....oorRoooo....',
      '...orrRohhHhoo..',
      '..ohoRoHHhhhhho.',
      '.ohHhoohhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhhhhhHhhhhdo.',
      '.ohdhhhhhhhhddo.',
      '.ohdhhhhhhhhddo.',
      '..odhdhhdhhddo..',
      '..oSsssohossSo..',
      '...oSSsohoSSo...',
      '....oooodooo....',
    ],
  },
  side: {
    short: [
      '......oo.oo.....',
      '...oohhohhoo....',
      '..ohhhHhhhHho...',
      '.ohhHHhhhhhHho..',
      '.ohhhhhhhhhhhho.',
      '.ohhhhhhhhhhhho.',
      '.ohdhhhhhshhsho.',
      '.ohdhhhSsssssso.',
      '.ohddhSssssewso.',
      '.ohddhssssbeesso',
      '..odhhssssssmso.',
      '...oddosssssso..',
      '......ooSSoo....',
    ],
    bob: [
      '................',
      '....oooooo......',
      '..oohhHhhhoo....',
      '.ohhHHhhhhhHho..',
      '.ohhhhhhhhhhhho.',
      '.ohhhhhhhhhhhho.',
      '.ohdhhhhhhhhhho.',
      '.ohdhhhhSssssso.',
      '.ohddhhhsssewso.',
      '.ohddhhhssbeesso',
      '.ohddhhhssssmso.',
      '.oddddhooossso..',
      '..ooooooSSoo....',
    ],
    tied: [
      '.oo.............',
      'orRooooooo......',
      'oRrohhHhhhoo....',
      '.oohHHhhhhhHho..',
      '.ohhhhhhhhhhhho.',
      '.ohhhhhhhhhhhho.',
      'ohdhhhhhhshhsho.',
      'hdhdhhhSsssssso.',
      'hdoddhSssssewso.',
      'hdoddhssssbeesso',
      'doodhhssssssmso.',
      'o..oddosssssso..',
      '......ooSSoo....',
    ],
  },
};

/** 胴：幅 18 × 9 行。キャンバスの y=13 から置く。 */
export const BODIES: Record<View, Record<string, Grid>> = {
  front: {
    jacket: [
      '....oowwttwwoo....',
      '...ocgcwttwcgco...',
      '..occgcwyywcgcco..',
      '..occgcttttcgcco..',
      '..oCcgcyyyycgcCo..',
      '..oCcocttttcocCo..',
      '..osoCcttttcCoso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    shirt: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occoccWcccocco..',
      '..occoccccccocco..',
      '..oCcoccWcccocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    overalls: [
      '....oottttttoo....',
      '...otctttttctto...',
      '..ottcttttttctto..',
      '..ottccccccccto...',
      '..oTtccWccWcctTo..',
      '..oTtccccccccTto..',
      '..osoccccccccoso..',
      '..ossoccccccosso..',
      '....occcCCccco....',
    ],
  },
  back: {
    jacket: [
      '....oocwwwwcoo....',
      '...occcwwwwccco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    shirt: [
      '....ooccccccoo....',
      '...occcccccccco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    overalls: [
      '....oottttttoo....',
      '...ottctttcttto...',
      '..otttctttcttto...',
      '..ottccccccccto...',
      '..oTtccccccccTto..',
      '..oTtccccccccTto..',
      '..osoccccccccoso..',
      '..ossoccccccosso..',
      '....occcCCccco....',
    ],
  },
  side: {
    jacket: [
      '......oowwtto.....',
      '......ocwwttco....',
      '......occCcyco....',
      '......ocoCcoto....',
      '......ocoCcoyo....',
      '......oCoCcoto....',
      '......oCosoctto...',
      '......oposoppo....',
      '......oppppPPo....',
    ],
    shirt: [
      '......oowwsso.....',
      '......occwwco.....',
      '......occCccco....',
      '......ocoCcoco....',
      '......ocoCcoco....',
      '......oCoCcoco....',
      '......oCosocco....',
      '......oposoppo....',
      '......oppppPPo....',
    ],
    overalls: [
      '......oottto......',
      '......ottcto......',
      '......ocoTtco.....',
      '......ocoTtco.....',
      '......ocoTtco.....',
      '......ocoTtco.....',
      '......ocosocco....',
      '......occscco.....',
      '......occccCCo....',
    ],
  },
};

export interface Palette { [token: string]: string }

const HAIR: Record<string, string> = {
  brown: '#8a4f2c', black: '#35302f', 'dark-brown': '#5c3a25', gold: '#d2a24c', auburn: '#a5472e',
};
const OUTFIT: Record<string, string> = {
  blue: '#3e64b0', red: '#c4554b', green: '#4f8f58', yellow: '#d6a73a', purple: '#8a64a8',
};

function shade(hex: string, factor: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(factor >= 0 ? v + (255 - v) * factor : v * (1 + factor));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function palette(a: PlayerAppearance): Palette {
  const hair = HAIR[a.hairColor] ?? HAIR.brown;
  const coat = OUTFIT[a.outfitColor] ?? OUTFIT.blue;
  const pants = a.outfit === 'overalls' ? coat : '#c9a062';
  return {
    o: '#3b2318',
    h: hair, H: shade(hair, 0.28), d: shade(hair, -0.3),
    s: '#f7c99e', S: '#dfa47a', b: '#ef9d88',
    e: '#2b1a14', w: '#fbf8f0', m: '#c0574d',
    c: coat, C: shade(coat, -0.28), L: shade(coat, 0.35),
    W: '#f1e3a6',
    t: '#f6f2e6', T: '#d9d3c2', y: '#f0b134',
    g: '#76a548', G: '#5a8a3a',
    p: pants, P: shade(pants, -0.22),
    r: '#e2566a', R: '#b33a4c',
    x: '#f6f4ee', k: shade(coat, -0.1), K: '#f2f2ee',
  };
}

function mix(hex: string, target: string, t: number): string {
  const a = Number.parseInt(hex.slice(1), 16), b = Number.parseInt(target.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** 人生の段階ごとの見た目。髪型・かたち（タイプ）は変えず、背・顔つき・頬の赤み・服・白髪としわを変える。 */
export interface StageLook {
  /** 脚を伸ばすドット数。歩きの絵の高さは PLAYER_H + tall になる（自転車は座っているので変えない）。 */
  readonly tall: number;
  /**
   * 顔つき。0 は子どもの丸い目（2×2 に白い光）と赤く開いた口。
   * 1 は目を子どものまま（小さくすると怖く見えたり、光が見えなくなったりした）にして、口を閉じかける。2 は光を消して目を縦長の 1 列にし、口を閉じる。
   */
  readonly face: 0 | 1 | 2;
  /** 頬の赤みの濃さ。1 で子どものまま、0 で肌の色。 */
  readonly blush: number;
  /** 半ズボンをやめて長ズボンにする（上下つなぎの服は、もとから長い）。 */
  readonly longPants: boolean;
  /** 段階で着替える服（stage-outfits.ts）。ないときは利用者の選んだ服のまま。 */
  readonly outfit?: StageOutfit;
  /** 白髪としわ。 */
  readonly aged: boolean;
}

/** 中学生の見た目。段階がないとき（ストーリーを使わない遊び方・「みため」の見本）もこれ。 */
export const YOUNG_LOOK: StageLook = { tall: 0, face: 0, blush: 1, longPants: false, aged: false };

/**
 * story/config.ts の STORY_STAGES の id ごとの見た目（assets/images/characters/player/age-variants/ の立ち絵が参考）。
 * 高校で背が伸び始めてブレザーの制服、大学からは大人の背で私服と肩かけかばん、社会人はスーツ、
 * 中年・老後はカーディガンと杖、白髪としわ。中学生だけは利用者の選んだ服のまま。
 */
const STAGE_LOOKS: Readonly<Record<string, StageLook>> = {
  'high-school': { tall: 1, face: 1, blush: 0, longPants: true, outfit: 'blazer', aged: false },
  university: { tall: 2, face: 2, blush: 0, longPants: true, outfit: 'casual', aged: false },
  work: { tall: 2, face: 2, blush: 0, longPants: true, outfit: 'suit', aged: false },
  later: { tall: 2, face: 2, blush: 0.5, longPants: true, outfit: 'cardigan', aged: true },
};

/** 胴の図案（細くする前）。着替えた服は正面だけ専用で、背面・横向きは無地のシャツを服の色で塗る。 */
export function bodyGrid(view: View, a: PlayerAppearance, look: StageLook): Grid {
  if (look.outfit) return view === 'front' ? STAGE_OUTFIT_FRONT[look.outfit] : BODIES[view].shirt;
  return BODIES[view][a.outfit] ?? BODIES[view].jacket;
}

/** 脚を肌のまま描くか（半ズボン）。上下つなぎの服と、長ズボンの段階はズボンの色で描く。 */
export function bareLegs(a: PlayerAppearance, look: StageLook): boolean {
  return a.outfit !== 'overalls' && !look.longPants;
}

export function stageLook(stageId?: string): StageLook {
  return (stageId !== undefined && STAGE_LOOKS[stageId]) || YOUNG_LOOK;
}

/**
 * 段階の見た目に合わせた色。頬の赤み（b）を肌の色へ、口（m）を顔つきに合わせて肌の影の色へ寄せ、
 * 着替えた服の色を重ね、白髪は髪の色（h・H・d）を灰色へ寄せる。
 * 白髪は元の色を少し残して、髪の色の設定が分かるようにする。
 */
export function lookPalette(colors: Palette, look: StageLook): Palette {
  const out = { ...colors, b: mix(colors.b, colors.s, 1 - look.blush), m: mix(colors.m, colors.S, look.face * 0.3) };
  if (look.outfit) Object.assign(out, stageOutfitColors(look.outfit, colors));
  if (!look.aged) return out;
  return { ...out, h: mix(colors.h, '#c4c2bb', 0.8), H: mix(colors.H, '#e8e6df', 0.8), d: mix(colors.d, '#94928a', 0.8) };
}

/** しわ。頬の下を、頭の図案の座標で持つ。肌の点だけを影の色にし、背面は顔がないので描かない。 */
const WRINKLES: Record<View, readonly (readonly [number, number])[]> = {
  front: [[4, 10], [11, 10]],
  side: [[9, 9], [10, 10]],
  back: [],
};

/**
 * 大人びた顔つきで肌に戻す目の点（頭の図案の座標）。目はどの髪型でも同じ位置
 * （正面は 8・9 行の 5・6 列と 9・10 列、横向きは 8・9 行の 11・12 列）。
 */
const FACE: Record<View, Record<1 | 2, readonly (readonly [number, number])[]>> = {
  front: { 1: [], 2: [[6, 8], [6, 9], [9, 8], [9, 9]] },
  side: { 1: [], 2: [[12, 8], [12, 9]] },
  back: { 1: [], 2: [] },
};

/** 頭の図案。顔つき（face）に合わせて目を描き直し、aged のときは、どの髪型でも同じ位置の顔の肌にしわを足す。 */
export function head(view: View, hairStyle: string, look: Pick<StageLook, 'face' | 'aged'> = YOUNG_LOOK): Grid {
  const grid = HEADS[view][hairStyle] ?? HEADS[view].short;
  if (!look.aged && look.face === 0) return grid;
  const rows = grid.map(row => [...row]);
  if (look.face !== 0) {
    for (const [x, y] of FACE[view][look.face]) if (rows[y][x] === 'e' || rows[y][x] === 'w') rows[y][x] = 's';
    // 大人の目は光（w）を消して黒目にする（頭の図案の w は目の光だけ）。高校生は子どもの目のまま。
    if (look.face === 2) rows[8] = rows[8].map(ch => (ch === 'w' ? 'e' : ch));
  }
  if (look.aged) for (const [x, y] of WRINKLES[view]) if (rows[y][x] === 's') rows[y][x] = 'S';
  return rows.map(row => row.join(''));
}

export function viewOf(facing: Facing): View {
  return facing === 'up' ? 'back' : facing === 'down' ? 'front' : 'side';
}

/** タイプB は正面・背面で胴の中央 2 列を詰め、肩幅を 2 ドット細くする。横向きは厚みを保つ。 */
export function slim(grid: Grid): Grid {
  return grid.map(row => `.${row.slice(0, 8)}${row.slice(10)}.`);
}

export function paint(c: C2D, grid: Grid, colors: Palette, x0: number, y0: number): void {
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = colors[row[x]];
      if (!color) continue;
      c.fillStyle = color;
      c.fillRect(x0 + x, y0 + y, 1, 1);
    }
  });
}

/** 0 は立ち、1・2 は歩き、3〜5 は走り（3・5 は左右の足の踏み出し、4 は宙に浮いたところ）。 */
export type PlayerFrame = 0 | 1 | 2 | 3 | 4 | 5;
/** 走りのコマの順番：踏み出し → 浮く → 逆の足で踏み出し → 浮く。 */
export const RUN_CYCLE: readonly PlayerFrame[] = [3, 4, 5, 4];

/**
 * 脚。step は歩行の位相（-1・0・1）。上がった足は lift ドット短く描き、脚の行が足りなければ上へずらす。
 * 正面・背面は左右の脚、横向きは前後の脚として並べる。tall の分だけ脚（肌かズボン）の行を足す。
 * 走り（frame 3〜5）は歩幅を広げ、足を 2 ドット高く上げる。
 */
function legs(c: C2D, view: View, step: number, colors: Palette, bareLegs: boolean, tall: number, frame: PlayerFrame = 0): void {
  const skin = bareLegs ? 's' : 'p';
  const leg = (x: number, lift: number, w = 4) => {
    const inner = `o${skin.repeat(w - 2)}o`, sock = 'x'.repeat(w - 2);
    const rows = [...Array<string>(Math.max(0, tall + 1 - lift)).fill(inner),
      `o${sock}o`, `o${'k'.repeat(w - 1)}o`.slice(0, w + 1), 'o'.repeat(w + 1)];
    paint(c, rows, colors, x, LEGS_Y - Math.max(0, lift - tall - 1));
  };
  if (frame >= 3) {
    if (view === 'side') {
      // 踏み出しは前後の足を大きく開いて両方を着く。間のコマは片足を体の真下に着き、もう片足を後ろで上げる。
      if (frame === 4) { leg(5, 2); leg(7, 0); } else { leg(3, 0); leg(11, 0); }
    } else {
      leg(5, frame === 3 ? 2 : 0);
      leg(9, frame === 5 ? 2 : 0);
    }
    return;
  }
  if (view === 'side') {
    const back = step === 0 ? 7 : 6 - step, front = step === 0 ? 9 : 9 + step;
    leg(back, step === 0 ? 0 : 1);
    leg(front, 0);
  } else {
    leg(5, step < 0 ? 1 : 0);
    leg(9, step > 0 ? 1 : 0);
  }
}

/** 横向きで走るときに振った手（こぶし）。前の手は胸の前、後ろの手は腰の後ろに少しだけ見せる。 */
const RUN_FIST: Grid = ['ooo', 'oso', 'ooo'];

/**
 * 横向きの胴から、体の横に下ろした腕（列 8〜11、行 3〜6）と、その下に見える手の先（行 7）を消す。
 * 手のように見える右下のシャツのはみ出し（行 6 の列 12 から右）も胴の輪郭に戻す。腕を前後に振るコマで使う。
 */
function withoutSideArm(grid: Grid): Grid {
  return grid.map((row, y) => {
    if (y < 3 || y > 7) return row;
    if (y === 7) return row.slice(0, 8) + 'pppp' + row.slice(12);
    const fill = row[7] === 'o' || row[7] === '.' ? 'c' : row[7];
    if (y === 6) return (row.slice(0, 8) + fill.repeat(4) + 'co').padEnd(row.length, '.');
    return row.slice(0, 8) + fill.repeat(4) + row.slice(12);
  });
}

/** 正面・背面で腕を振る。right が 1 なら右の腕（列 13〜15）を 1 ドット上げて前へ、左の腕（列 2〜4）を下げて後ろへ。 */
function swingArms(grid: Grid, right: 1 | -1): Grid {
  const rows = grid.map(row => [...row]);
  const shift = (columns: readonly number[], dy: number) => {
    for (let y = 0; y < rows.length; y++) for (const x of columns) rows[y][x] = grid[y + dy]?.[x] ?? '.';
  };
  shift([13, 14, 15], right);
  shift([2, 3, 4], -right);
  return rows.map(row => row.join(''));
}

/** look は人生の段階の見た目（stageLook）。キャンバスの高さは PLAYER_H + look.tall にする。 */
export function drawPlayer(c: C2D, a: PlayerAppearance, facing: Facing, frame: PlayerFrame, look = YOUNG_LOOK): void {
  const view = viewOf(facing);
  const colors = lookPalette(palette(a), look);
  const step = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  // 走りは踏み出しで体を 1 ドット沈めて上下に弾ませ、腕を振る。横向きは頭を 1 ドット前に出して少し前傾させる。
  const run = frame >= 3, stride = frame === 3 || frame === 5;
  const bob = stride ? 1 : 0, lean = run && view === 'side' ? 1 : 0;
  if (facing === 'left') { c.translate(PLAYER_W, 0); c.scale(-1, 1); }
  legs(c, view, step, colors, bareLegs(a, look), look.tall, frame);
  const thin = a.silhouette === 'type-b' && view !== 'side';
  let body = bodyGrid(view, a, look);
  if (stride && view !== 'side') body = swingArms(body, frame === 3 ? 1 : -1);
  if (stride && view === 'side') {
    body = withoutSideArm(body);
    paint(c, RUN_FIST, colors, 4, BODY_Y + bob + 5);
  }
  paint(c, thin ? slim(body) : body, colors, 0, BODY_Y + bob);
  if (stride && view === 'side') paint(c, RUN_FIST, colors, 13, BODY_Y + bob + 3);
  paint(c, head(view, a.hairStyle, look), colors, HEAD_X + lean, bob);
  // 手は胴の 7 行目の両端。細いかたちは中央を詰めるので、右の手が 1 ドット内側になる。
  if (look.outfit) drawStageProp((grid, x, y) => paint(c, grid, colors, x, y), look.outfit, view, thin ? [4, 13] : [3, 14], PLAYER_H + look.tall - 1);
}
