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

/** 文中の目印を現在の名前に置き換える。目印が無い文はそのまま返す。 */
export function personalize(text: string): string {
  return text.includes(PLAYER_NAME_TOKEN) ? text.split(PLAYER_NAME_TOKEN).join(playerCallName()) : text;
}
