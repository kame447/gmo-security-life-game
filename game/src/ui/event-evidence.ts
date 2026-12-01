/**
 * 選択肢の前に「見て確かめる」ための簡易SNS画面の内容（試作・暫定）。
 * 架空のSNS投稿・プロフィールで、外部通信も外部画像もない。選択肢・採点・後続条件は story/events.ts のまま変えない。
 * 手がかりは、イベント本文（story/events.ts）に書かれている事実だけを絵にする。
 */

/** 写真の中の手がかり。box は絵に対する割合（%）。alt は文章での代替テキスト。 */
export interface EvidenceClue {
  id: string;
  label: string;
  alt: string;
  box: { x: number; y: number; w: number; h: number };
}

export type EvidenceScene = 'inn-room' | 'school-gate' | 'profile';

export interface EventEvidence {
  scene: EvidenceScene;
  /** 画面の見出し（架空のSNS名を含む）。 */
  heading: string;
  /** 投稿者の表示名。 */
  author: string;
  /** 投稿の文面。 */
  caption: string;
  /** 公開範囲の表示（SNSの現在の設定）。 */
  visibility: string;
  /** 位置情報などのタグ。なければ省略。 */
  tag?: string;
  /** 写真全体の代替テキスト。 */
  photoAlt: string;
  clues: EvidenceClue[];
  /** 見た目だけの QR コード（読み取りはできない）。 */
  qr?: boolean;
}

export const EVENT_EVIDENCE: Readonly<Record<string, EventEvidence>> = {
  'story.hs.trip-photo': {
    scene: 'inn-room', heading: 'ひよこSNS（架空）の投稿', author: '友達',
    caption: '修学旅行の夜！ 楽しい旅行の記録だよ',
    visibility: '全体（誰でも見られる）',
    tag: '位置情報：宿の名前つき（暫定）',
    photoAlt: '旅館の和室で布団に寝ている自分の寝顔の写真。壁に宿の看板がかかっている。',
    clues: [
      { id: 'face', label: '寝顔', alt: '自分の寝顔がはっきり写っている。撮影には同意したが、公開は話していない。', box: { x: 38, y: 52, w: 30, h: 28 } },
      { id: 'sign', label: '宿の看板', alt: '壁の看板から、泊まっている宿が分かる。', box: { x: 6, y: 8, w: 40, h: 24 } },
    ],
  },
  'story.hs.photo': {
    scene: 'school-gate', heading: 'ひよこSNS（架空）の投稿画面', author: '自分',
    caption: '文化祭の写真がよく撮れた！ 来られなかった友達にも雰囲気を伝えたい',
    visibility: '全体（初期設定）。友達への限定投稿も選べる',
    photoAlt: '文化祭の日、校門の前に立つ制服の生徒の写真。胸に名札、後ろに学校名の看板が写っている。',
    clues: [
      { id: 'nametag', label: '制服の名札', alt: '制服の胸の名札に、学年・組・名前が読める。', box: { x: 34, y: 56, w: 26, h: 12 } },
      { id: 'gate-sign', label: '校門の看板', alt: '校門の看板に、学校名が読める。', box: { x: 54, y: 10, w: 42, h: 24 } },
    ],
  },
  'story.hs.sns-profile': {
    scene: 'profile', heading: 'ひよこSNS（架空）のプロフィール設定', author: '自分',
    caption: '入力候補：誕生日／ペットの名前／出身中学',
    visibility: '全体（初期設定）。あとから公開範囲を選べる',
    photoAlt: 'プロフィール設定の見本。ニックネームの欄と、誕生日・ペット名・出身中学の入力候補、アカウントのQRコードが並ぶ。',
    qr: true,
    clues: [
      { id: 'candidates', label: '入力候補', alt: '誕生日・ペットの名前・出身中学が入力候補に出ている。', box: { x: 3, y: 33, w: 54, h: 45 } },
      { id: 'qr', label: 'アカウントのQRコード', alt: '友達に渡したアカウントのQRコード。（見た目だけで、読み取りはできない）', box: { x: 58, y: 11, w: 37, h: 59 } },
      { id: 'reset-q', label: '再設定の質問', alt: 'ログインを忘れたときの質問は「ペットの名前」。', box: { x: 4, y: 82, w: 58, h: 12 } },
    ],
  },
};

/** 決まった図柄の見た目だけのQR（21×21）。ファインダーパターン3つと、固定の疑似乱数の点。 */
export function qrPattern(size = 21): boolean[][] {
  const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  let seed = 20261130;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    grid[y][x] = (seed >> 16) % 2 === 0;
  }
  const finder = (ox: number, oy: number): void => {
    for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
      const gx = ox + x, gy = oy + y;
      if (gx < 0 || gy < 0 || gx >= size || gy >= size) continue;
      const ring = x >= 0 && x <= 6 && y >= 0 && y <= 6;
      grid[gy][gx] = ring && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
    }
  };
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7);
  return grid;
}
