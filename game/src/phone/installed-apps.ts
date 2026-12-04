export const STORE_APP_IDS = ['picdays', 'class-puzzle'] as const;
export type StoreAppId = typeof STORE_APP_IDS[number];
export const isStoreApp = (id: unknown): id is StoreAppId => STORE_APP_IDS.some(app => app === id);

export const SOCIAL_TOPICS = [
  { id: 'park', title: '公園でひと休み', caption: '今日は公園でのんびりした。' },
  { id: 'town', title: '街を散歩', caption: '街を歩いてきたよ！' },
  { id: 'study', title: '勉強の記録', caption: '今日の勉強、ひと区切り。' },
] as const;
export type TopicId = typeof SOCIAL_TOPICS[number]['id'];
export type Audience = 'public' | 'friends' | 'private';
const isTopic = (id: unknown): id is TopicId => SOCIAL_TOPICS.some(topic => topic.id === id);
export const isAudience = (value: unknown): value is Audience => value === 'public' || value === 'friends' || value === 'private';
export const FEED = [
  { id: 'town-park', author: '町の広報', avatar: '町', topic: 'park', caption: '公園の花壇がきれいに咲きました。散歩にどうぞ。', likes: 24 },
  { id: 'town-walk', author: 'まち歩き日記', avatar: '歩', topic: 'town', caption: '商店街でお気に入りのお店を発見！', likes: 16 },
  { id: 'study-club', author: '勉強ノート', avatar: '学', topic: 'study', caption: '少しずつ続けるのが目標。', likes: 8 },
] as const;
type FeedId = typeof FEED[number]['id'];
const isFeedId = (value: unknown): value is FeedId => FEED.some(post => post.id === value);
export interface SocialPost { id: number; topic: TopicId; audience: Audience }
export interface InstalledAppsSave {
  v: 1;
  installed: StoreAppId[];
  likes: FeedId[];
  following: FeedId[];
  posts: SocialPost[];
  puzzle: { completed: number; bestMoves: number | null };
}
const empty = (): InstalledAppsSave => ({ v: 1, installed: [], likes: [], following: [], posts: [], puzzle: { completed: 0, bestMoves: null } });
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const unique = <T>(value: unknown, isValid: (item: unknown) => item is T): T[] =>
  Array.isArray(value) ? [...new Set(value.filter(isValid))] : [];
const boundedInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function parseInstalledApps(raw: unknown): InstalledAppsSave | undefined {
  const value = record(raw);
  if (value.v !== 1) return undefined;
  const state = empty();
  state.installed = unique(value.installed, isStoreApp);
  if (state.installed.includes('picdays')) {
    state.likes = unique(value.likes, isFeedId);
    state.following = unique(value.following, isFeedId);
    const ids = new Set<number>();
    if (Array.isArray(value.posts)) for (const rawPost of value.posts.slice(0, 40)) {
      const p = record(rawPost);
      if (!boundedInt(p.id, 1, Number.MAX_SAFE_INTEGER - 1) || ids.has(p.id) || !isTopic(p.topic) || !isAudience(p.audience)) continue;
      ids.add(p.id); state.posts.push({ id: p.id, topic: p.topic, audience: p.audience });
    }
  }
  if (state.installed.includes('class-puzzle')) {
    const puzzle = record(value.puzzle);
    if (boundedInt(puzzle.completed, 0, 1_000_000)) state.puzzle.completed = puzzle.completed;
    if (state.puzzle.completed && boundedInt(puzzle.bestMoves, 6, 10_000)) state.puzzle.bestMoves = puzzle.bestMoves;
  }
  return state;
}

/** Game-local state; no real accounts, arbitrary personal information or passwords. */
export class InstalledApps {
  private state: InstalledAppsSave;
  constructor(saved?: InstalledAppsSave) { this.state = parseInstalledApps(saved) ?? empty(); }
  snapshot(): InstalledAppsSave { return structuredClone(this.state); }
  save(): InstalledAppsSave | undefined { return this.state.installed.length ? this.snapshot() : undefined; }
  has(id: StoreAppId): boolean { return this.state.installed.includes(id); }
  install(id: unknown): boolean {
    if (!isStoreApp(id) || this.has(id)) return false;
    this.state.installed.push(id); return true;
  }
  toggleLike(id: unknown): boolean {
    if (!this.has('picdays') || !isFeedId(id)) return false;
    this.state.likes = this.state.likes.includes(id) ? this.state.likes.filter(like => like !== id) : [...this.state.likes, id];
    return true;
  }
  toggleFollow(id: unknown): boolean {
    if (!this.has('picdays') || !isFeedId(id)) return false;
    this.state.following = this.state.following.includes(id) ? this.state.following.filter(follow => follow !== id) : [...this.state.following, id];
    return true;
  }
  publish(topic: unknown, audience: unknown): boolean {
    if (!this.has('picdays') || !isTopic(topic) || !isAudience(audience)) return false;
    const id = Math.max(0, ...this.state.posts.map(post => post.id)) + 1;
    if (id >= Number.MAX_SAFE_INTEGER) return false;
    this.state.posts = [{ id, topic, audience }, ...this.state.posts].slice(0, 40);
    return true;
  }
  changeAudience(id: number, audience: unknown): boolean {
    if (!this.has('picdays') || !isAudience(audience)) return false;
    const post = this.state.posts.find(p => p.id === id);
    if (!post || post.audience === audience) return false;
    post.audience = audience; return true;
  }
  deletePost(id: number): boolean {
    if (!this.has('picdays') || !this.state.posts.some(p => p.id === id)) return false;
    this.state.posts = this.state.posts.filter(p => p.id !== id); return true;
  }
  completePuzzle(moves: number): boolean {
    if (!this.has('class-puzzle') || !boundedInt(moves, 6, 10_000)) return false;
    const record = this.state.puzzle;
    record.completed = Math.min(1_000_000, record.completed + 1);
    record.bestMoves = record.bestMoves === null ? moves : Math.min(record.bestMoves, moves);
    return true;
  }
}

/** Local matching game. A round counts once, and mismatched cards stay visible until the next turn. */
export class PairPuzzle {
  readonly tiles: readonly number[];
  private first?: number;
  private mismatch: number[] = [];
  private matches = new Set<number>();
  private turns = 0;
  constructor(random: () => number = Math.random) {
    const tiles = Array.from({ length: 12 }, (_, i) => i % 6);
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.max(0, Math.min(i, Math.floor(random() * (i + 1))));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    this.tiles = Object.freeze(tiles);
  }
  get moves(): number { return this.turns; }
  get pairs(): number { return this.matches.size / 2; }
  get completed(): boolean { return this.matches.size === this.tiles.length; }
  visible(i: number): boolean { return this.matches.has(i) || this.first === i || this.mismatch.includes(i); }
  matched(i: number): boolean { return this.matches.has(i); }
  flip(i: number): boolean {
    if (!boundedInt(i, 0, this.tiles.length - 1) || this.completed || this.matches.has(i) || this.first === i) return false;
    this.mismatch = [];
    if (this.first === undefined) { this.first = i; return true; }
    const first = this.first; this.first = undefined; this.turns++;
    if (this.tiles[i] === this.tiles[first]) { this.matches.add(first); this.matches.add(i); }
    else this.mismatch = [first, i];
    return true;
  }
}
