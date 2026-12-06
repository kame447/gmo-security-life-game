/**
 * 主人公の名前。新しく始めるときに入力し、母親の台詞や学校・会社からのメールで呼びかけに使う。
 *
 * 入力は信頼しない。表示はすべて textContent で行うが、保存・表示の前に必ず sanitizePlayerName を通し、
 * 制御文字・書式文字（双方向の上書きなど）・HTML/テンプレートの記号を取り除き、長さを制限する。
 */
export const PLAYER_NAME_MAX_LENGTH = 8;
/** 名前が無い旧セーブ・未入力のときの呼びかけ。 */
export const PLAYER_NAME_FALLBACK = 'あなた';
/** 台詞・メールの中で名前に置き換える目印。 */
export const PLAYER_NAME_TOKEN = '{{name}}';

// 制御・書式・未割り当て・私用・サロゲート（\p{C}）と、行・段落の区切りを取り除く。
const INVISIBLE = /[\p{C}\p{Zl}\p{Zp}]/gu;
// HTML として解釈されうる記号と、置き換えの目印に使う波かっこ。
const MARKUP = /[<>&"'`{}\\]/g;

/** 入力された名前を、保存・表示してよい形にする。使えない入力は空文字になる。 */
export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.normalize('NFKC').replace(INVISIBLE, '').replace(MARKUP, '').replace(/\s+/gu, ' ').trim();
  return Array.from(cleaned).slice(0, PLAYER_NAME_MAX_LENGTH).join('').trim();
}

let current = '';

export function setPlayerName(name: unknown): void { current = sanitizePlayerName(name); }
export function playerName(): string { return current; }
/** 呼びかけに使う名前（未設定なら「あなた」）。 */
export function playerCallName(): string { return current || PLAYER_NAME_FALLBACK; }

/**
 * 高校卒業後の進路に合わせた言い換え（大学向けに書かれた文面を、専門学校・就職でも自然に読めるようにする）。
 * 「隣町大学の交流室」のように実際に大学の施設を指す語は置き換えない。
 */
const ROUTE_WORDING: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  vocational: [['大学生', '専門学校生'], ['大学で', '専門学校で'], ['大学に', '専門学校に'], ['大学の共用', '学校の共用'],
    ['大学の窓口', '学校の窓口'], ['大学のサークル', '専門学校の仲間内'], ['大学のころ', '専門学校のころ'], ['大学の新生活', '専門学校の新生活'],
    ['卒業論文', '卒業制作'], ['ゼミの', '実習の']],
  employment: [['大学生', '新社会人'], ['大学で', '職場で'], ['大学に', '職場に'], ['大学の共用', '職場の共用'],
    ['大学の窓口', '職場の窓口'], ['大学のころ', '働き始めたころ'], ['大学の新生活', '新しい職場'], ['卒業論文', '引継ぎ資料']],
};
let route: string | undefined;
/** 高校卒業後の進路（university / vocational / employment）。大学か未定なら言い換えない。 */
export function setPostSchoolRoute(value: string | undefined): void { route = value; }

/** 文中の目印を現在の名前に置き換え、進路に合わせて言い換える。 */
export function personalize(text: string): string {
  let out = text.includes(PLAYER_NAME_TOKEN) ? text.split(PLAYER_NAME_TOKEN).join(playerCallName()) : text;
  for (const [from, to] of (route && ROUTE_WORDING[route]) || []) {
    if (out.includes(from)) out = out.replace(/隣町大学/g, '').split(from).join(to).replace(//g, '隣町大学');
  }
  return out;
}
