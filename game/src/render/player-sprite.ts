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

/**
 * 頭：幅 16 × 13 行。キャンバスの x=1 から置く。
 * 顔は参考の立ち絵（assets/images/characters/player/base/）に合わせ、どの髪型でも同じ位置に置く。
 * 前髪は 6 行目まで、顔は 7〜11 行目。目は 2×2 で 4 ドット離し（正面は 4・5 列と 10・11 列、光は内側）、
 * 頬は目の下（10 行目）、口は頬の下（11 行目）。目・頬・口を同じ行や隣の行に詰めない（詰めると寄り目や不気味な顔に見えた）。
 * 横顔は鼻を顔の外へ出さない。背面はうなじを首の幅だけにし、髪の下に肌の帯を出さない（顔のない顔に見えた）。
 */
export const HEADS: Record<View, Record<string, Grid>> = {
  front: {
    short: [
      '......oo.oo.....',
      '....oohhohhoo...',
      '...ohhHhhhHhho..',
      '..ohHHhhhhHHhho.',
      '.ohhHhhhhhhhhdo.',
      '.ohhhhhhhhhhhdo.',
      '.ohhhshhhhshhdo.',
      '.ohssssssssssho.',
      '.ohsewsssswesho.',
      '.ohseesssseesho.',
      '.ohsbssssssbsho.',
      '..ossssmmsssso..',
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
      '.ohssssssssssdo.',
      '.ohsewsssswesdo.',
      '.ohseesssseesdo.',
      '.ohsbssssssbsdo.',
      '.ohhsssmmssshdo.',
      '..oooooSSooooo..',
    ],
    tied: [
      '...........oo...',
      '.....oooooorRo..',
      '...oohhHhhhorrRo',
      '..ohhHHhhhhhoRo.',
      '.ohHhhhhhhhhhdoo',
      '.ohhhhhhhhhhhdhd',
      '.ohhhshhhhshhdhd',
      '.ohssssssssssohd',
      '.ohsewsssswesohd',
      '.ohseesssseesodo',
      '.ohsbssssssbso.o',
      '..ossssmmsssso..',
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
      '.ohdhdhhdhhddho.',
      '..odhhhhhhhddo..',
      '...oodhhhhdoo...',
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
      '.ooooodSSdooooo.',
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
      '.ohdhdhhdhhddho.',
      '..odhhdohodhdo..',
      '....oSSohoSSo...',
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
      '.ohdhhhhhhshhho.',
      '.ohdhhhSsssssso.',
      '.ohddhSsssewsso.',
      '.ohddhsssseesso.',
      '.odhhhsssssbsso.',
      '..odddosssssmo..',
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
      '.ohdhhhhsssssso.',
      '.ohddhhhssewsso.',
      '.ohddhhhsseesso.',
      '.ohddhhhsssbsso.',
      '.oddddhosssssmo.',
      '..ooooooSSoo....',
    ],
    tied: [
      '.oo.............',
      'orRooooooo......',
      'oRrohhHhhhoo....',
      '.oohHHhhhhhHho..',
      '.ohhhhhhhhhhhho.',
      '.ohhhhhhhhhhhho.',
      'ohdhhhhhhhshhho.',
      'hdhdhhhssssssso.',
      'hdoddhSsssewsso.',
      'hdoddhsssseesso.',
      'doodhhsssssbsso.',
      'o..oddosssssmo..',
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
  // 中学は背丈・顔つきは子どものまま、中学校の生徒と同じ制服（長ズボン）を着る。
  'junior-high': { tall: 0, face: 0, blush: 1, longPants: true, outfit: 'jh-uniform', aged: false },
  'high-school': { tall: 1, face: 1, blush: 0, longPants: true, outfit: 'blazer', aged: false },
  /** 高校生が学校の外にいるとき。背丈・顔つきは高校のまま、大学と同じ私服。 */
  'high-school-casual': { tall: 1, face: 1, blush: 0, longPants: true, outfit: 'casual', aged: false },
  university: { tall: 2, face: 2, blush: 0, longPants: true, outfit: 'casual', aged: false },
  work: { tall: 2, face: 2, blush: 0, longPants: true, outfit: 'suit', aged: false },
  later: { tall: 2, face: 2, blush: 0.5, longPants: true, outfit: 'cardigan', aged: true },
  /** 中年・老後のうち、定年前でまだ働いている間。白髪まじりのスーツで、杖は持たない。 */
  'later-working': { tall: 2, face: 2, blush: 0.25, longPants: true, outfit: 'suit', aged: true },
};

/** 胴の図案（細くする前）。着替えた服は正面だけ専用で、背面・横向きは無地のシャツを服の色で塗る。 */
export function bodyGrid(view: View, a: PlayerAppearance, look: StageLook): Grid {
  if (look.outfit) return view === 'front' ? STAGE_OUTFIT_FRONT[look.outfit] : BODIES[view].shirt;
  return BODIES[view][a.outfit] ?? BODIES[view].jacket;
}

/** 脚を肌のまま描くか（半ズボン）。上下つなぎの服と、長ズボンの段階はズボンの色で描く。 */
export function bareLegs(a: PlayerAppearance, look: StageLook): boolean {
  return wearsSkirt(a, look) || (a.outfit !== 'overalls' && !look.longPants);
}

/**
 * 中学・高校の制服は、女の子ならスカート（脚は素足）。体の形は 1 つだけで、保存の `silhouette` は
 * 主人公作成の性別を表す印としてだけ残す（女の子は 'type-b'。main.ts で性別に合わせる）。
 * 高校のブレザーも 2026-12-08 のテストプレイの指示でスカートにした。
 */
export function wearsSkirt(a: PlayerAppearance, look: StageLook): boolean {
  return (look.outfit === 'jh-uniform' || look.outfit === 'blazer') && a.silhouette === 'type-b';
}

/** 胴の下 2 行（ズボン）をスカートにする。最後の行は 1 ドットずつ外へ広げ、3 ドットおきにひだを入れる。 */
export function withSkirt(grid: Grid): Grid {
  return grid.map((row, y) => {
    if (y < grid.length - 2) return row;
    const cloth = row.replace(/p/g, 'z').replace(/P/g, 'Z');
    if (y < grid.length - 1) return cloth;
    const left = cloth.indexOf('o'), right = cloth.lastIndexOf('o');
    const inner = Array.from({ length: right - left + 1 }, (_, i) => (i % 3 === 2 ? 'Z' : 'z')).join('');
    return (cloth.slice(0, left - 1) + 'o' + inner + 'o' + cloth.slice(right + 2)).slice(0, row.length);
  });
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
  const out = { ...colors, b: mix(colors.b, colors.s, 1 - look.blush), m: mix(colors.m, colors.S, look.face * 0.2) };
  if (look.outfit) Object.assign(out, stageOutfitColors(look.outfit, colors));
  if (!look.aged) return out;
  return { ...out, h: mix(colors.h, '#c4c2bb', 0.8), H: mix(colors.H, '#e8e6df', 0.8), d: mix(colors.d, '#94928a', 0.8) };
}

/** しわ。頬の下を、頭の図案の座標で持つ。肌の点だけを影の色にし、背面は顔がないので描かない。 */
const WRINKLES: Record<View, readonly (readonly [number, number])[]> = {
  front: [[3, 10], [12, 10]],
  side: [[9, 9], [10, 10]],
  back: [],
};

/**
 * 大人びた顔つきで肌に戻す目の点（頭の図案の座標）。目はどの髪型でも同じ位置
 * （正面は 8・9 行の 4・5 列と 10・11 列、横向きは 8・9 行の 10・11 列）。外側の列を消して、内側の 1 列を残す。
 */
const FACE: Record<View, Record<1 | 2, readonly (readonly [number, number])[]>> = {
  front: { 1: [], 2: [[4, 8], [4, 9], [11, 8], [11, 9]] },
  side: { 1: [], 2: [[11, 8], [11, 9]] },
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
      // 踏み出しは後ろの足を蹴り上げるか前の膝を上げ、浮いたところは両足を寄せて少し上げる。
      if (frame === 4) { leg(6, 1); leg(9, 1); } else { leg(4, frame === 3 ? 2 : 0); leg(11, frame === 5 ? 2 : 0); }
    } else {
      leg(5, frame === 3 ? 2 : frame === 4 ? 1 : 0);
      leg(9, frame === 5 ? 2 : frame === 4 ? 1 : 0);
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

/** Same appearance as the standing player, with a lowered torso and bent knees. */
export function drawSeatedPlayer(c: C2D, a: PlayerAppearance, facing: Facing, look = YOUNG_LOOK): void {
  const view = viewOf(facing), colors = lookPalette(palette(a), look);
  const bottom = PLAYER_H + look.tall, shift = 4 + look.tall;
  if (facing === 'left') { c.translate(PLAYER_W, 0); c.scale(-1, 1); }
  const body = bodyGrid(view, a, look);
  paint(c, head(view, a.hairStyle, look), colors, HEAD_X, shift);
  paint(c, body.slice(0, 5), colors, 0, BODY_Y + shift);
  const leg = bareLegs(a, look) ? 's' : 'p';
  const lap = wearsSkirt(a, look) ? 'z' : 'p';
  if (view === 'side') {
    paint(c, ['ooooooo', 'o' + lap.repeat(5) + 'o', 'ooooo' + leg + 'o', '....oxo', '....okko', '....oooo'], colors, 7, bottom - 6);
    paint(c, ['oSSSo', '.ooo.'], colors, 10, bottom - 7);
  } else {
    paint(c, ['oooooooooo', 'o' + lap.repeat(8) + 'o', 'oo' + leg.repeat(2) + 'oo' + leg.repeat(2) + 'oo',
      '.oxx..xxo.', '.okkookko.', '.oooooooo.'], colors, 4, bottom - 6);
  }
}

/** look は人生の段階の見た目（stageLook）。キャンバスの高さは PLAYER_H + look.tall にする。 */
export function drawPlayer(c: C2D, a: PlayerAppearance, facing: Facing, frame: PlayerFrame, look = YOUNG_LOOK): void {
  const view = viewOf(facing);
  const colors = lookPalette(palette(a), look);
  const step = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  // 走りは踏み出しで体を 1 ドット沈めて上下に弾ませ、横向きは頭を 1 ドット前に出して前傾させる。
  const bob = frame === 3 || frame === 5 ? 1 : 0, lean = frame >= 3 && view === 'side' ? 1 : 0;
  if (facing === 'left') { c.translate(PLAYER_W, 0); c.scale(-1, 1); }
  legs(c, view, step, colors, bareLegs(a, look), look.tall, frame);
  const body = wearsSkirt(a, look) ? withSkirt(bodyGrid(view, a, look)) : bodyGrid(view, a, look);
  paint(c, body, colors, 0, BODY_Y + bob);
  paint(c, head(view, a.hairStyle, look), colors, HEAD_X + lean, bob);
  // 手は胴の 7 行目の両端。
  if (look.outfit) drawStageProp((grid, x, y) => paint(c, grid, colors, x, y), look.outfit, view, [3, 14], PLAYER_H + look.tall - 1);
}
