/**
 * NPC のドット絵。主人公（player-sprite.ts）と同じく、1 文字 = 1 ドットの図案をコードで持つ。
 *
 * 子ども（ともだち・クラスのともだち）は主人公の頭・胴の図案を、主人公が選べない色で使う。
 * 大人は頭を 12×12 と小さくし、胴 9 行・脚 5 行で背を高く見せる。ねこは別の図案。
 * 大きさは主人公と同じ 18×26、足元が下端。左向きは右向きの図案を左右反転して描く。
 */
import type { Facing } from '../core/coords';
import { agedHairColors } from './family-aging';
import type { C2D } from './draw';
import { BODIES, HEADS, PLAYER_H, PLAYER_W, paint, viewOf, type Grid, type Palette, type View } from './player-sprite';

export const NPC_W = PLAYER_W;
export const NPC_H = PLAYER_H;

type Views = Record<View, Grid>;

/** 大人の頭：幅 12 × 12 行。キャンバスの x=3 から置く。 */
export const ADULT_HEADS: Record<string, Views> = {
  short: {
    front: [
      '...oooooo...',
      '.oohhhHhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohsshhhsssdo',
      'osssssssssso',
      'ossessssesso',
      'ossessssesso',
      'oSssssssssSo',
      '.osssmmssso.',
      '..osssssso..',
      '...ooSSoo...',
    ],
    back: [
      '...oooooo...',
      '.oohhhHhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohhhhhHhhhdo',
      'ohdhhhhhhddo',
      'ohddhhhhdddo',
      'oSddddddddSo',
      '.osssssssso.',
      '..osssssso..',
      '...ooSSoo...',
    ],
    side: [
      '..oooooo....',
      '.ohhhHhhoo..',
      'ohhHHhhhhho.',
      'ohhhhhhhhhho',
      'ohdhhhhhssho',
      'ohdhhhssssso',
      'ohdhhSssseso',
      'ohddhSssseso',
      'oddhhsssssso',
      '.oddossssmo.',
      '..oooossso..',
      '.....oSSo...',
    ],
  },
  long: {
    front: [
      '...oooooo...',
      '.oohhHhhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohhssshhhhdo',
      'ohssssssshdo',
      'ohsessssesdo',
      'ohsessssesdo',
      'ohbssssssbdo',
      'ohdssmmsssdo',
      'ohdosssssodo',
      'oddooSSooddo',
    ],
    back: [
      '...oooooo...',
      '.oohhHhhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohhhhhHhhhdo',
      'ohhhhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohdhhhhhhddo',
      'ohdhhhhhhddo',
      'ohddhhhhdddo',
      'ohdddddddddo',
      'oooooooooooo',
    ],
    side: [
      '..oooooo....',
      '.ohhhHhhoo..',
      'ohhHHhhhhho.',
      'ohhhhhhhhhho',
      'ohhhhhhsssho',
      'ohhhhhssssso',
      'ohhhhSssseso',
      'ohhhhSssseso',
      'ohhhhssssbso',
      'ohdhhosssmso',
      'ohddhhossso.',
      'oddddooSSo..',
    ],
  },
  bun: {
    front: [
      '....oooo....',
      '...ohHhho...',
      '.oohhhhhhoo.',
      'ohhHhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohssssssssdo',
      'ohseesseesdo',
      'ohssssssssdo',
      'ohbssssssbdo',
      'oSsssmmsssSo',
      '.osssssssso.',
      '..oooSSooo..',
    ],
    back: [
      '....oooo....',
      '...ohHhho...',
      '.oohdhhdhoo.',
      'ohhHhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohhhhhhhhhdo',
      'ohdhhhhhhddo',
      'oSddddddddSo',
      'oSssssssssSo',
      '.osssssssso.',
      '..oooSSooo..',
    ],
    side: [
      '.oooo.......',
      'ohHhhoooo...',
      'ohhhohhhhoo.',
      '.ohhhhHhhhho',
      'ohhhhhhhhsso',
      'ohhhhhssssso',
      'ohhhhSssseeo',
      'ohhhhsssssso',
      'ohhhhssssbso',
      'odhhhosssmso',
      '.oddhhossso.',
      '..oooooSSo..',
    ],
  },
  ponytail: {
    front: [
      '...oooooo...',
      '.oohhHhhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohhssshhssdo',
      'ohssssssssdo',
      'ohsessssesdo',
      'ohsessssesdo',
      'ohbssssssbdo',
      '.osssmmssso.',
      '..osssssso..',
      '...ooSSoo...',
    ],
    back: [
      '...oooooo...',
      '.oohhHhhhoo.',
      'ohhHHhhhhhho',
      'ohhhhhhhhhdo',
      'ohhhhrrhhhdo',
      'ohhhhhhhhhdo',
      'ohdhhhhhhddo',
      'oSddhhhhddSo',
      'oSssohhossSo',
      '.ossohhosso.',
      '..osohhoso..',
      '...ooddoo...',
    ],
    side: [
      '..oooooo....',
      '.ohhhHhhoo..',
      'ohhHHhhhhho.',
      'ohhhhhhhhhho',
      'orhhhhhsssho',
      'hohhhhssssso',
      'hohhhSssseso',
      'hdohhSssseso',
      'do.ohssssbso',
      '...ohosssmso',
      '....oosssso.',
      '......oSSo..',
    ],
  },
};

/** 頭の上に重ねる帽子の図案。'.' は下の絵を残す。 */
const HATS: Record<string, Views> = {
  // 大人の帽子：幅 14。キャンバスの x=2 から置き、つばを頭より 1 ドット広くする。
  cap: {
    front: [
      '....oooooo....',
      '...ouuYYuuo...',
      '..ouuuuuuuuo..',
      '.oUUUUUUUUUUo.',
    ],
    back: [
      '....oooooo....',
      '...ouuuuuuo...',
      '..ouuuuuuuuo..',
      '.oUUUUUUUUUUo.',
    ],
    side: [
      '...oooooo.....',
      '..ouuuuYuo....',
      '.ouuuuuuuuo...',
      '.oUUUUUUUUUUo.',
    ],
  },
  // 子どもの帽子：幅 16。主人公の頭と同じ x=1 から置く。
  'kid-cap': {
    front: [
      '....oooooooo....',
      '...ouuuuuuuuo...',
      '..ouuuuYYuuuuo..',
      '..oUUUUUUUUUUo..',
      '.oUUUUUUUUUUUUo.',
    ],
    back: [
      '....oooooooo....',
      '...ouuuuuuuuo...',
      '..ouuuuuuuuuuo..',
      '..ouuuuuuuuuuo..',
      '.oUUUUUUUUUUUUo.',
    ],
    side: [
      '...oooooooo.....',
      '..ouuuuuuuuo....',
      '.ouuuuuuuYuuo...',
      '.ouuuuuuuuuuUo..',
      '.oUUUUUUUUUUUUUo',
    ],
  },
};

/** 大人の胴：幅 18 × 9 行。キャンバスの y=12 から置く。 */
export const ADULT_BODIES: Record<string, Views> = {
  // 上着とシャツ（えきいんさんはネクタイ、てんいんさんは胸の帯と名札を重ねる）
  coat: {
    front: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    back: [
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
    side: [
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
  },
  tie: {
    front: [
      '....oowwsswwoo....',
      '...occwwrrwwcco...',
      '..occoccrrccocco..',
      '..occocWrrWcocco..',
      '..oCcoccrrccocCo..',
      '..oCcocWccWcocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    back: [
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
    side: [
      '......oowwwro.....',
      '......occwwro.....',
      '......occCccro....',
      '......ocoCcoWo....',
      '......ocoCcoco....',
      '......oCoCcoWo....',
      '......oCosocco....',
      '......oposoppo....',
      '......oppppPPo....',
    ],
  },
  stripe: {
    front: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occoLLLLLLocco..',
      '..occoccccccocco..',
      '..oCcoccccnnocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    back: [
      '....ooccccccoo....',
      '...occcccccccco...',
      '..occoLLLLLLocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcoccccccocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    side: [
      '......oowwsso.....',
      '......occwwco.....',
      '......oLLLLLLo....',
      '......ocoCcoco....',
      '......ocoCcono....',
      '......oCoCcoco....',
      '......oCosocco....',
      '......oposoppo....',
      '......oppppPPo....',
    ],
  },
  // 前かけ（だがしやさん）
  apron: {
    front: [
      '....oowwsswwoo....',
      '...occwaaaawcco...',
      '..occoaaaaaaocco..',
      '..occoaaAAaaocco..',
      '..oCcoaaAAaaocCo..',
      '..oCcoaaaaaaocCo..',
      '..osooaaaaaaooso..',
      '..ossoaaaaaaosso..',
      '....oAaaaaaaAo....',
    ],
    back: [
      '....ooccccccoo....',
      '...occaccccacco...',
      '..occocaccacocco..',
      '..occoccaaccocco..',
      '..oCcoccaaccocCo..',
      '..oCcocaccacocCo..',
      '..osooaAaaAaooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    side: [
      '......oowwsso.....',
      '......occwaao.....',
      '......occCcaao....',
      '......ocoCcaao....',
      '......ocoCcaao....',
      '......oCoCcaao....',
      '......oCosoaao....',
      '......oposoaao....',
      '......oppppAAo....',
    ],
  },
  // 反射材の帯がついたベスト（みまもりのひと）
  vest: {
    front: [
      '....oowwsswwoo....',
      '...ocvvwsswvvco...',
      '..occovvvvvvocco..',
      '..occoVVVVVVocco..',
      '..oCcovvvvvvocCo..',
      '..oCcoVVVVVVocCo..',
      '..osoovvvvvvooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    back: [
      '....oovvvvvvoo....',
      '...ocvvvvvvvvco...',
      '..occovvvvvvocco..',
      '..occoVVVVVVocco..',
      '..oCcovvvvvvocCo..',
      '..oCcoVVVVVVocCo..',
      '..osoovvvvvvooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    side: [
      '......oowwvvo.....',
      '......ocvvvvo.....',
      '......ocvCcvvo....',
      '......ocoCcVVo....',
      '......ocoCcvvo....',
      '......oCoCcVVo....',
      '......oCosovvo....',
      '......oposoppo....',
      '......oppppPPo....',
    ],
  },
  // 上着とスカート（おかあさん）
  skirt: {
    front: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcozzzzzzocCo..',
      '..osoozzzzzzooso..',
      '..ossozzzzzzosso..',
      '...ozzZzzzzZzzo...',
    ],
    back: [
      '....ooccccccoo....',
      '...occcccccccco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcozzzzzzocCo..',
      '..osoozzzzzzooso..',
      '..ossozzzzzzosso..',
      '...ozzZzzzzZzzo...',
    ],
    side: [
      '......oowwsso.....',
      '......occwwco.....',
      '......occCccco....',
      '......ocoCcoco....',
      '......ocoCcoco....',
      '......ozoCcozo....',
      '......ozosozzo....',
      '.....ozzzzzzzo....',
      '.....ozzzzzZZo....',
    ],
  },
  // カーディガンと長いスカート（おばあさん・せんせいは上だけ同じ形）
  cardigan: {
    front: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occocwttwcocco..',
      '..occocttttcocco..',
      '..oCcocttttcocCo..',
      '..oCcocttttcocCo..',
      '..osooCCCCCCooso..',
      '..ossopppppposso..',
      '....oppPPppppo....',
    ],
    back: [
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
    side: [
      '......oowwsso.....',
      '......occwwto.....',
      '......occCccto....',
      '......ocoCcoto....',
      '......ocoCcoto....',
      '......oCoCcoto....',
      '......oCosocco....',
      '......oposoppo....',
      '......oppppPPo....',
    ],
  },
  'cardigan-skirt': {
    front: [
      '....oowwsswwoo....',
      '...occwwsswwcco...',
      '..occocwttwcocco..',
      '..occocttttcocco..',
      '..oCcocttttcocCo..',
      '..oCcozzzzzzocCo..',
      '..osoozzzzzzooso..',
      '..ossozzzzzzosso..',
      '...ozzZzzzzZzzo...',
    ],
    back: [
      '....ooccccccoo....',
      '...occcccccccco...',
      '..occoccccccocco..',
      '..occoccccccocco..',
      '..oCcoccccccocCo..',
      '..oCcozzzzzzocCo..',
      '..osoozzzzzzooso..',
      '..ossozzzzzzosso..',
      '...ozzZzzzzZzzo...',
    ],
    side: [
      '......oowwsso.....',
      '......occwwto.....',
      '......occCccto....',
      '......ocoCcoto....',
      '......ocoCcoto....',
      '......ozoCcozo....',
      '......ozosozzo....',
      '.....ozzzzzzzo....',
      '.....ozzzzzZZo....',
    ],
  },
};

/** 長いスカートのすそ：幅 18 × 3 行。脚の上から y=21 に重ね、靴だけを見せる（おかあさん）。 */
export const LONG_HEM: Views = {
  front: ['...ozzzzzzzzzzo...', '..ozzZzzzzzzZzzo..', '..oooooooooooooo..'],
  back: ['...ozzzzzzzzzzo...', '..ozzZzzzzzzZzzo..', '..oooooooooooooo..'],
  side: ['.....ozzzzzzzo....', '....ozzzzzzZZzo...', '....ooooooooooo...'],
};

/**
 * ねこ：茶トラと白。散歩中の犬（横 14 × 縦 7）と並んで不自然でない大きさにする。
 * 正面・背面は幅 13 × 11 行で、座ってしっぽを横に巻き上げた姿（利用者の参考画像 cat_36x36.png の配色と特徴：
 * ピンクの耳、白い顔と胸、しま模様）。横向きは幅 15 × 8 行の体に 4 本の脚を足し、しっぽを立てて歩く。
 * 目は光を入れない黒い点だけにする。
 */
export const CAT: Views = {
  front: [
    '.o.....o.....',
    'opo...opo....',
    'ohdhhhdho....',
    'ohhhdhhho....',
    'oheLhLeho....',
    'oLLLnLLLo.oo.',
    '.oLLLLLo.oLo.',
    '.ohLLLho.oho.',
    'ohhLLLhho.odo',
    'ohdLLLdhhhdo.',
    'oLLoLoLLoooo.',
  ],
  back: [
    '.o.....o.....',
    'oho...oho....',
    'ohdhhhdho....',
    'ohhdhdhho....',
    'ohhhhhhho....',
    '.ohhdhho..oo.',
    '.ohhhhho.oLo.',
    'ohdhhhdho.oho',
    'ohhdhdhhoodo.',
    'ohhhhhhhhhdo.',
    'ooooooooooo..',
  ],
  side: [
    '...........o.o.',
    'oo........opoho',
    'odo.......ohdho',
    '.oho......oheLn',
    '..ooooooooLLLLo',
    '..ohdhhdhhhLLo.',
    '..ohhdhhdhLLLo.',
    '..oooooooooooo.',
  ],
};

/** 横向きの脚（2 × 3）。上の 1 行は体の下の輪郭に重なる。 */
const CAT_LEG: Grid = ['ho', 'ho', 'oo'];

interface Recipe {
  adult: boolean;
  head: Views;
  body: Views;
  hats?: readonly string[];
  /** 脚の上に重ねる長いすそ。 */
  hem?: Views;
  /** 脚の上の部分の色の記号（ズボン 'p'、素足 's'、ストッキング 'q'）。 */
  legs: string;
  colors: Palette;
}

/** 輪郭・肌・目などは主人公と同じ色にそろえる。 */
const BASE: Palette = {
  o: '#3b2318',
  s: '#f7c99e', S: '#dfa47a', b: '#ef9d88',
  e: '#2b1a14', w: '#fbf8f0', m: '#c0574d',
  t: '#f6f2e6', T: '#d9d3c2', y: '#f0b134', W: '#f1e3a6',
  x: '#f6f4ee', k: '#4a3a33', K: '#f2f2ee',
  r: '#e2566a', R: '#b33a4c',
};

/** 主人公の外見で選べない色だけを使う（主人公と同じ見た目にしない）。 */
const RECIPES: Record<string, Recipe> = {
  mother: {
    adult: true, head: ADULT_HEADS.long, body: ADULT_BODIES.skirt, hem: LONG_HEM, legs: 's',
    colors: { h: '#5d4438', H: '#86685a', d: '#3f2d25', c: '#e59a8c', C: '#c27466', z: '#6c7f91', Z: '#55667a' },
  },
  father: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.coat, legs: 'p',
    colors: { h: '#333644', H: '#535568', d: '#242632', c: '#bd8051', C: '#925934', p: '#4f5c64', P: '#38454f' },
  },
  grandma: {
    adult: true, head: ADULT_HEADS.bun, body: ADULT_BODIES['cardigan-skirt'], legs: 'q',
    colors: { h: '#b9b7aa', H: '#dddbd0', d: '#8e8c80', c: '#9986a2', C: '#776683', z: '#6b697b', Z: '#55536a', q: '#8a7f78' },
  },
  guard: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.vest, hats: ['cap'], legs: 'p',
    colors: {
      h: '#7c7770', H: '#a29d95', d: '#5b5650', c: '#5b6b7a', C: '#44525f', v: '#efc23a', V: '#f4f1e2',
      u: '#e9c74a', U: '#c19f2c', Y: '#f4f1e2', p: '#4f5a66', P: '#3c4550',
    },
  },
  shopkeeper: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.apron, legs: 'p',
    colors: {
      h: '#51453d', H: '#76695f', d: '#382f29', c: '#e1ddbe', C: '#bdb894', a: '#5f9a7e', A: '#477a62',
      p: '#7b6a5c', P: '#5f5146',
    },
  },
  staff: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.tie, hats: ['cap'], legs: 'p',
    colors: {
      h: '#47423d', H: '#6a645d', d: '#302c28', c: '#566a86', C: '#43546c', r: '#c4454b', W: '#e8c55c',
      u: '#4b617c', U: '#364860', Y: '#e8c55c', p: '#485b74', P: '#36465a',
    },
  },
  teacher: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.cardigan, legs: 'p',
    colors: { h: '#605044', H: '#857263', d: '#433730', c: '#b69e78', C: '#957f5c', p: '#687781', P: '#525f68' },
  },
  clerk: {
    adult: true, head: ADULT_HEADS.ponytail, body: ADULT_BODIES.stripe, legs: 'p',
    colors: {
      h: '#615046', H: '#86736a', d: '#443730', r: '#e9e6cd', c: '#70a28d', C: '#57836f', L: '#e9e6cd',
      n: '#f6f2e6', p: '#627580', P: '#4d5d66',
    },
  },
  friend: {
    adult: false, head: { front: HEADS.front.short, back: HEADS.back.short, side: HEADS.side.short },
    body: { front: BODIES.front.jacket, back: BODIES.back.jacket, side: BODIES.side.jacket },
    hats: ['kid-cap'], legs: 'p',
    colors: {
      h: '#4e3a2c', H: '#6f5646', d: '#33251c', c: '#e07b39', C: '#b85e25', L: '#eda06e',
      g: '#2f8f8a', G: '#23706c', u: '#2f8f8a', U: '#23706c', Y: '#f4f1e2', p: '#5b6f8a', P: '#46566d',
    },
  },
  classmate: {
    adult: false, head: { front: HEADS.front.tied, back: HEADS.back.tied, side: HEADS.side.tied },
    body: { front: BODIES.front.shirt, back: BODIES.back.shirt, side: BODIES.side.shirt },
    legs: 's',
    colors: {
      h: '#2e2c3f', H: '#4b4862', d: '#1e1c2b', r: '#f2a93b', R: '#c9832a', c: '#e889a6', C: '#c76b88',
      W: '#fbe6ee', p: '#3d4f7a', P: '#2f3d60',
    },
  },
  'school-student-short': {
    adult: false, head: { front: HEADS.front.short, back: HEADS.back.short, side: HEADS.side.short },
    body: { front: BODIES.front.jacket, back: BODIES.back.jacket, side: BODIES.side.jacket },
    legs: 'p',
    colors: { h: '#342823', H: '#574234', d: '#201a17', c: '#5b6b91', C: '#3e4b6a', L: '#dad8be', p: '#454b5a', P: '#303543',
      g: '#516285', G: '#3e4b6a', u: '#516285', U: '#3e4b6a', Y: '#f1e9dc' },
  },
  'school-student-bob': {
    adult: false, head: { front: HEADS.front.bob, back: HEADS.back.bob, side: HEADS.side.bob },
    body: { front: BODIES.front.jacket, back: BODIES.back.jacket, side: BODIES.side.jacket },
    legs: 'p',
    colors: { h: '#573c2b', H: '#7b5c46', d: '#3f2c25', c: '#797688', C: '#565463', L: '#dedacb', p: '#514a61', P: '#393549',
      g: '#6c687f', G: '#565463', u: '#6c687f', U: '#565463', Y: '#f1e9dc' },
  },
  'school-student-tied': {
    adult: false, head: { front: HEADS.front.tied, back: HEADS.back.tied, side: HEADS.side.tied },
    body: { front: BODIES.front.shirt, back: BODIES.back.shirt, side: BODIES.side.shirt },
    legs: 's',
    colors: { h: '#292b3b', H: '#46495d', d: '#1d202c', r: '#a58e79', R: '#806656', c: '#64778c', C: '#4b5b6f', W: '#eee9db', p: '#41475a', P: '#303445' },
  },
  // 高校・大学・会社の人物。子どもの図案を使い回さず、大人の背丈で場所に合う服を着せる。
  'hs-student': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.tie, legs: 'p',
    colors: { h: '#26232c', H: '#45404d', d: '#17151b', c: '#28365a', C: '#1d2843', r: '#b8343f', W: '#d9b54c', p: '#6e7179', P: '#56585f' },
  },
  'hs-student-girl': {
    adult: true, head: ADULT_HEADS.long, body: ADULT_BODIES.skirt, legs: 's',
    colors: { h: '#3a2a26', H: '#5b4640', d: '#271c19', c: '#28365a', C: '#1d2843', z: '#5d6176', Z: '#474a5c' },
  },
  'hs-teacher': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.tie, legs: 'p',
    colors: { h: '#4a4038', H: '#6c6057', d: '#332c26', c: '#7c7466', C: '#615a4e', r: '#3f6b5a', W: '#ece6d6', p: '#575a60', P: '#43464b' },
  },
  'univ-student': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.stripe, legs: 'p',
    colors: { h: '#6a4a33', H: '#8d6a50', d: '#4a3322', c: '#4f8072', C: '#3d6559', L: '#ece8d8', n: '#ece8d8', p: '#40587c', P: '#31455f' },
  },
  'univ-student-girl': {
    adult: true, head: ADULT_HEADS.bun, body: ADULT_BODIES.cardigan, legs: 'p',
    colors: { h: '#3f2f2a', H: '#625049', d: '#2a1f1b', c: '#cf9a4f', C: '#a9793a', p: '#5f6a52', P: '#4a5340' },
  },
  professor: {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.coat, legs: 'p',
    colors: { h: '#aaa79d', H: '#cfccc3', d: '#7f7c73', c: '#7a5f49', C: '#5d4836', p: '#4d5157', P: '#3b3e43' },
  },
  'office-worker': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.tie, legs: 'p',
    colors: { h: '#2b2a30', H: '#4a4952', d: '#1c1b20', c: '#555b66', C: '#42474f', r: '#3d69a6', W: '#e9e6dc', p: '#4f545d', P: '#3d4148' },
  },
  'office-worker-2': {
    adult: true, head: ADULT_HEADS.long, body: ADULT_BODIES.skirt, legs: 'q',
    colors: { h: '#4b3b35', H: '#6e5b54', d: '#332824', c: '#5a5560', C: '#46424b', z: '#3e3a44', Z: '#2f2c34', q: '#5c524d' },
  },
  'office-junior': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.cardigan, legs: 'p',
    colors: { h: '#5a3f30', H: '#7d5f4e', d: '#3e2b20', c: '#33415c', C: '#273247', p: '#8a7d68', P: '#6d6252' },
  },
  // 一生を通して登場する友人。子どものころは classmate / friend と同じ図案で、大人になると背丈と服を変える。
  'aoi-adult': {
    adult: true, head: ADULT_HEADS.long, body: ADULT_BODIES.skirt, hem: LONG_HEM, legs: 's',
    colors: { h: '#2e2c3f', H: '#4b4862', d: '#1e1c2b', c: '#e889a6', C: '#c76b88', z: '#3d4f7a', Z: '#2f3d60' },
  },
  'aoi-senior': {
    adult: true, head: ADULT_HEADS.bun, body: ADULT_BODIES['cardigan-skirt'], legs: 'q',
    colors: { h: '#2e2c3f', H: '#4b4862', d: '#1e1c2b', c: '#d98aa2', C: '#b56e84', z: '#5d5f78', Z: '#474a5c', q: '#7a6f6a' },
  },
  'haru-adult': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.coat, legs: 'p',
    colors: { h: '#4e3a2c', H: '#6f5646', d: '#33251c', c: '#e07b39', C: '#b85e25', p: '#5b6f8a', P: '#46566d' },
  },
  'haru-senior': {
    adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.cardigan, legs: 'p',
    colors: { h: '#4e3a2c', H: '#6f5646', d: '#33251c', c: '#c9874f', C: '#a46a38', p: '#5b6f8a', P: '#46566d' },
  },
  'office-senior': {
    adult: true, head: ADULT_HEADS.ponytail, body: ADULT_BODIES.tie, legs: 'p',
    colors: { h: '#3b2d2b', H: '#5d4a47', d: '#28201e', c: '#30394a', C: '#242b39', r: '#8c3d58', W: '#e9e6dc', p: '#30394a', P: '#242b39' },
  },
};

// 年代を渡さずに描くとき（エディタ・単体の描画）は子どものころの姿。年代ごとの姿は family-aging.ts で選ぶ。
RECIPES.aoi = RECIPES.classmate;
RECIPES.haru = RECIPES.friend;

/** 配置データに知らない名前があっても描けるように、特徴の少ない大人を使う。 */
const FALLBACK: Recipe = {
  adult: true, head: ADULT_HEADS.short, body: ADULT_BODIES.coat, legs: 'p',
  colors: { h: '#777466', H: '#9a978a', d: '#57554a', c: '#8d9885', C: '#6f7968', p: '#6b766b', P: '#545d54' },
};

/** ポーズも既存の sprite ID として扱い、マップや保存の形式は変えない。 */
export const SEATED_NPC_SPRITES: Readonly<Record<string, { base: string; reading: boolean }>> = {
  'grandma-reading-seated': { base: 'grandma', reading: true },
  'friend-seated': { base: 'friend', reading: false },
  'classmate-seated': { base: 'classmate', reading: false },
  'aoi-seated': { base: 'aoi', reading: false },
  'haru-seated': { base: 'haru', reading: false },
  'aoi-adult-seated': { base: 'aoi-adult', reading: false },
  'aoi-senior-seated': { base: 'aoi-senior', reading: false },
  'haru-adult-seated': { base: 'haru-adult', reading: false },
  'haru-senior-seated': { base: 'haru-senior', reading: false },
  'school-student-short-seated': { base: 'school-student-short', reading: false },
  'school-student-bob-seated': { base: 'school-student-bob', reading: false },
  'school-student-tied-seated': { base: 'school-student-tied', reading: false },
  'hs-student-seated': { base: 'hs-student', reading: false },
  'hs-student-girl-seated': { base: 'hs-student-girl', reading: false },
  'teacher-seated': { base: 'teacher', reading: false },
  'hs-teacher-seated': { base: 'hs-teacher', reading: false },
  'office-worker-seated': { base: 'office-worker', reading: false },
  'office-worker-2-seated': { base: 'office-worker-2', reading: false },
  'office-junior-seated': { base: 'office-junior', reading: false },
  'office-senior-seated': { base: 'office-senior', reading: false },
};

/** 図案を持つ NPC の ID（ねこと着席ポーズを含む）。 */
export const NPC_IDS: readonly string[] = [...Object.keys(RECIPES), 'cat', ...Object.keys(SEATED_NPC_SPRITES)];

function recipeFor(name: string): Recipe {
  const [id, tone] = name.split('@');
  const base = Object.hasOwn(SEATED_NPC_SPRITES, id) ? SEATED_NPC_SPRITES[id].base : id;
  const recipe = Object.hasOwn(RECIPES, base) ? RECIPES[base] : FALLBACK;
  return tone ? { ...recipe, colors: agedHairColors(recipe.colors, tone) } : recipe;
}

/** NPC の色と図案。テストで記号の定義漏れや主人公との重なりを確かめるために使う。 */
export function npcParts(name: string): { colors: Palette; grids: Grid[] } {
  if (name === 'cat') return { colors: CAT_COLORS, grids: [...Object.values(CAT), CAT_LEG] };
  const recipe = recipeFor(name);
  const grids = [recipe.head, recipe.body, ...(recipe.hem ? [recipe.hem] : []), ...(recipe.hats ?? []).map(hat => HATS[hat])].flatMap(views => Object.values(views));
  return { colors: { ...BASE, ...recipe.colors, p: recipe.colors.p ?? recipe.colors.z, P: recipe.colors.P ?? recipe.colors.Z }, grids };
}

const CAT_COLORS: Palette = {
  o: '#5a2e1a', h: '#f2a04e', d: '#d4702c', L: '#fbf0e2', n: '#ec8f8f', e: '#2b1a14', p: '#f4a6a6',
};

/**
 * 脚。step は歩行の位相（-1・0・1）。上がった足は 1 ドット短く描く（主人公と同じ）。
 * length は足の行数（子ども 4・大人 5）。下から 3 行は靴下・靴・靴底。
 */
function legs(c: C2D, view: View, step: number, colors: Palette, token: string, length: number): void {
  const top = NPC_H - length;
  const leg = (x: number, lift: number) => {
    const rows = [...Array<string>(length - 3).fill(`o${token}${token}o`), 'oxxo', 'okkko', 'ooooo'];
    paint(c, lift > 0 ? rows.slice(1) : rows, colors, x, top);
  };
  if (view === 'side') {
    leg(step === 0 ? 7 : 6 - step, step === 0 ? 0 : 1);
    leg(step === 0 ? 9 : 9 + step, 0);
  } else {
    leg(5, step < 0 ? 1 : 0);
    leg(9, step > 0 ? 1 : 0);
  }
}

function drawCat(c: C2D, view: View, step: number): void {
  if (view === 'side') {
    const top = NPC_H - CAT.side.length - 2;
    // 後ろ足と前足を 1 本ずつ組にして、歩くときは組ごとに交互に 1 ドット上げる。
    for (const [x, pair] of [[2, 0], [4, 1], [9, 1], [11, 0]] as const) {
      const lift = step !== 0 && (pair === 0) === (step > 0) ? 1 : 0;
      paint(c, CAT_LEG.slice(lift), CAT_COLORS, 2 + x, top + CAT.side.length - 1);
    }
    paint(c, CAT.side, CAT_COLORS, 2, top);
    return;
  }
  paint(c, CAT[view], CAT_COLORS, 4, NPC_H - CAT[view].length);
}

function drawSeated(c: C2D, recipe: Recipe, view: View, reading: boolean): void {
  const colors = { ...BASE, ...recipe.colors, p: recipe.colors.p ?? recipe.colors.z, P: recipe.colors.P ?? recipe.colors.Z };
  // 上体を下げ、伸びた脚ではなく膝を曲げた横向きのシルエットを使う。
  paint(c, recipe.head[view], colors, recipe.adult ? 3 : 1, 4);
  paint(c, recipe.body[view].slice(0, recipe.adult ? 6 : 5), colors, 0, recipe.adult ? 16 : 17);
  for (const hat of recipe.hats ?? []) paint(c, HATS[hat][view], colors, hat === 'cap' ? 2 : 1, 4);
  if (view === 'side') {
    paint(c, ['ooooooo', 'oppPPpo', 'ooooopo', '....oso', '....okko', '....oooo'], colors, 7, 20);
    if (reading) paint(c, ['..o...o.', '.owwowwo', 'owwwowwo', '.owwowwo', '..oSSo..'], colors, 10, 16);
    else paint(c, ['oSSSo', '.ooo.'], colors, 10, 19);
  } else {
    paint(c, ['oooooooooo', 'oppPPPPppo', 'ooppooppoo', '.oxx..xxo.', '.okkookko.', '.oooooooo.'], colors, 4, 20);
    if (reading) paint(c, ['.ooo.ooo.', 'owwwowwwo', '.owwowwo.', '..oSSSo..'], colors, 5, 17);
  }
}

export function drawNpc(c: C2D, name: string, facing: Facing, frame: 0 | 1 | 2): void {
  const view = viewOf(facing);
  const step = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  if (facing === 'left') { c.translate(NPC_W, 0); c.scale(-1, 1); }
  if (name === 'cat') { drawCat(c, view, step); return; }
  const recipe = recipeFor(name);
  const seated = Object.hasOwn(SEATED_NPC_SPRITES, name) ? SEATED_NPC_SPRITES[name] : undefined;
  if (seated) { drawSeated(c, recipe, view, seated.reading); return; }
  const colors = { ...BASE, ...recipe.colors };
  const headX = recipe.adult ? 3 : 1;
  legs(c, view, step, colors, recipe.legs, recipe.adult ? 5 : 4);
  if (recipe.hem) paint(c, recipe.hem[view], colors, 0, 21);
  paint(c, recipe.body[view], colors, 0, recipe.adult ? 12 : 13);
  paint(c, recipe.head[view], colors, headX, 0);
  for (const hat of recipe.hats ?? []) {
    paint(c, HATS[hat][view], colors, hat === 'cap' ? 2 : 1, 0);
  }
}
