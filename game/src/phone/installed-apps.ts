import { parsePicDaysProfile, parsePicDaysFestivalPhoto, parsePicDaysSafety, PICDAYS_SAFETY_ACTIONS,
  type PicDaysProfile, type PicDaysFestivalPhoto, type PicDaysSafety, type PicDaysSafetyAction } from './picdays-story';
import { FEATURED_POSTS, insertFeaturedPosts } from './picdays-catalog';
import { GAME_MAIL_ADDRESS } from './account-auth';
import { isPuzzlePermissionChoice, type PuzzlePermissionChoice } from './puzzle-permissions';

export const STORE_APP_IDS = ['picdays', 'class-puzzle'] as const;
export type StoreAppId = typeof STORE_APP_IDS[number];
export const isStoreApp = (id: unknown): id is StoreAppId => STORE_APP_IDS.some(app => app === id);

export const SOCIAL_TOPICS = [
  { id: 'park', title: '公園', caption: '公園でひと休み。' },
  { id: 'town', title: '街並み', caption: '街を歩いてきたよ！' },
  { id: 'study', title: '勉強', caption: '今日の勉強、ひと区切り。' },
  { id: 'food', title: 'ごはん', caption: '今日のお昼ごはん。' },
  { id: 'cafe', title: 'カフェ', caption: 'お気に入りのカフェで休憩。' },
  { id: 'sky', title: '空', caption: 'きれいな空だった。' },
  { id: 'train', title: '電車', caption: '電車でお出かけ。' },
  { id: 'sports', title: '運動', caption: '体を動かしてきた！' },
  { id: 'pet', title: 'ペット', caption: '今日も元気。' },
  { id: 'books', title: '本', caption: 'ゆっくり読書。' },
  { id: 'sea', title: '海', caption: '海を見に行った。' },
  { id: 'flowers', title: '花', caption: '道ばたの花を見つけた。' },
] as const;
export type TopicId = typeof SOCIAL_TOPICS[number]['id'];
export type Audience = 'public' | 'friends' | 'private';
const isTopic = (id: unknown): id is TopicId => SOCIAL_TOPICS.some(topic => topic.id === id);
export const isAudience = (value: unknown): value is Audience => value === 'public' || value === 'friends' || value === 'private';
export interface FeedPost { id: string; authorId?: string; author: string; avatar: string; topic: TopicId; caption: string; likes: number; seed: number; time: string }
const authors = ['そらの日記','まち歩き日記','ことり','放課後ノート','ミナ','ひなた','さくら写真部','たくみ','ゆうの散歩','まどか','おやつ時間','青空便り','りく','なつき','小さな旅','アキ','もも','晴れの日'] as const;
const captions: Record<TopicId, readonly string[]> = {
  park: ['ベンチでぼーっとしていたら日が暮れた','散歩の途中でいつもの公園へ','ブランコの音が懐かしい','木陰が気持ちよかった','公園で新しい道を見つけた','芝生でお昼を食べた'],
  town: ['商店街で気になるお店を発見','帰り道を少し遠回り','今日の街角、好きな色','小さなお店の看板がかわいい','通りの向こうまで歩いた','休日の街はにぎやか'],
  study: ['ノートを新しくした','問題集を少しだけ進めた','机を片付けたら集中できた','難しいところがやっと分かった','明日の準備が終わった','勉強の合間にひと休み'],
  food: ['今日のお弁当はお気に入り','初めて作ったら意外とおいしい','お腹がすいてあっという間に完食','盛り付けを変えてみた','あたたかいうちにいただきます','家でゆっくりごはん'],
  cafe: ['窓際の席が空いていた','気になっていた飲み物を注文','香りに癒やされた','ケーキを一切れだけ','読書しながら休憩','また来たいお店を見つけた'],
  sky: ['雲の形が面白かった','夕焼けがきれいで立ち止まった','空を見上げると気分が変わる','雲の間から光が差した','今日の空の色を残しておく','風が気持ちいい'],
  train: ['窓から見える景色が好き','いつもと違う駅までお出かけ','ホームで電車を待つ時間','帰りの電車で一息','乗り換えがうまくいった','次はどこへ行こうかな'],
  sports: ['久しぶりに走ったら気分爽快','少しずつ上達してきた','みんなで体を動かすのは楽しい','練習の後の水がおいしい','今日は無理せず軽めに','新しいシューズで運動'],
  pet: ['ひなたで眠っていた','散歩が待ちきれないみたい','おもちゃを持ってきた','今日もよく食べてよく寝る','いつもの場所でくつろいでいる','かわいい表情が撮れた'],
  books: ['本屋で偶然見つけた一冊','続きが気になって夜まで読んだ','しおりを新しくした','静かな時間を過ごせた','また読み返したい話','図書館で借りてきた'],
  sea: ['波の音を聞いていた','水平線がきれいに見えた','砂浜をゆっくり歩いた','海風が気持ちよかった','貝殻を見つけた','帰りたくなくなる景色'],
  flowers: ['小さな花が咲いていた','色の組み合わせが好き','季節が変わってきたね','花壇が満開だった','散歩中に一枚','つぼみもたくさん見つけた'],
};
const contexts = ['朝のひとこま。','放課後の記録。','休日の思い出。','夕方のひとこま。','今日の写真。'];
const generated: FeedPost[] = [];
for (let round = 0; round < 30; round++) for (let index = 0; index < SOCIAL_TOPICS.length; index++) {
  const topic = SOCIAL_TOPICS[(index * 5 + round) % SOCIAL_TOPICS.length];
  const seed = round * SOCIAL_TOPICS.length + index + 1;
  const author = authors[(round * 3 + index * 7) % authors.length];
  generated.push({id: 'feed-' + seed, author, avatar: author[0], topic: topic.id,
    caption: contexts[Math.floor(round / 6)] + captions[topic.id][round % 6] + '。',
    likes: 2 + (seed * 37 % 147), seed, time: round < 4 ? (index + 1) + '時間前' : (round + 1) + '日前'});
}
export const FRIEND_ACCOUNTS = [
  { id:'haru', contactId:'review-friend', name:'ハル', handle:'haru_days', bio:'公園とゲームが好き。気軽に遊ぼう！', avatar:'ハ', puzzleMemory:5, puzzleTuning:{recall:0.52,charge:0.25} },
  { id:'aoi', contactId:'school.junior-high.classmate', name:'アオイ', handle:'aoi_notes', bio:'本と写真が好き。日々の記録。', avatar:'ア', puzzleMemory:3 },
] as const;
export type FriendAccount = typeof FRIEND_ACCOUNTS[number];
export const RANDOM_OPPONENTS = [
  {id:'random-sora',name:'そら',handle:'sora_22',avatar:'そ',puzzleMemory:5},
  {id:'random-riku',name:'りく',handle:'riku_play',avatar:'り',puzzleMemory:7},
  {id:'random-mikan',name:'みかん',handle:'mikan88',avatar:'み',puzzleMemory:4},
  {id:'random-nagi',name:'なぎ',handle:'nagi_cards',avatar:'な',puzzleMemory:8},
] as const;
export type PuzzleOpponent = FriendAccount | typeof RANDOM_OPPONENTS[number];
export const FRIEND_POSTS: readonly FeedPost[] = [
  {id:'haru-park',authorId:'haru',author:'ハル',avatar:'ハ',topic:'park',caption:'いつもの公園で遊んできた！',likes:8,seed:371,time:'1時間前'},
  {id:'haru-sports',authorId:'haru',author:'ハル',avatar:'ハ',topic:'sports',caption:'今日は思い切り体を動かした。',likes:5,seed:372,time:'2日前'},
  {id:'haru-town',authorId:'haru',author:'ハル',avatar:'ハ',topic:'town',caption:'帰り道に気になる店を見つけた。',likes:6,seed:373,time:'4日前'},
  {id:'aoi-books',authorId:'aoi',author:'アオイ',avatar:'ア',topic:'books',caption:'本屋で見つけた一冊。本と一緒に写真を撮ってもらったよ。',likes:9,seed:374,time:'2時間前'},
  {id:'aoi-flowers',authorId:'aoi',author:'アオイ',avatar:'ア',topic:'flowers',caption:'道ばたの花を撮ってみた。',likes:12,seed:375,time:'2日前'},
  {id:'aoi-sky',authorId:'aoi',author:'アオイ',avatar:'ア',topic:'sky',caption:'夕方の空が好き。',likes:7,seed:376,time:'5日前'},
];
export const FEED: readonly FeedPost[] = insertFeaturedPosts([
  { id: 'town-park', author: '町の広報', avatar: '町', topic: 'park', caption: '公園の花壇がきれいに咲きました。散歩にどうぞ。', likes: 24, seed: 361, time: '1時間前' },
  { id: 'town-walk', author: 'まち歩き日記', avatar: '歩', topic: 'town', caption: '商店街でお気に入りのお店を発見！', likes: 16, seed: 362, time: '2時間前' },
  { id: 'study-club', author: '勉強ノート', avatar: '学', topic: 'study', caption: '少しずつ続けるのが目標。', likes: 8, seed: 363, time: '3時間前' },
  ...generated,
]);
export const STORY_FEED = [...new Map([...FEATURED_POSTS.slice(0, 4), ...generated.slice(0, 90)].reverse().map(post => [post.author, post])).values()].reverse().slice(0, 18);
type FeedId = string;
const feedIds = new Set([...FEED,...FRIEND_POSTS].map(post => post.id));
const isFeedId = (value: unknown): value is FeedId => typeof value === 'string' && feedIds.has(value);
export interface SocialPrivacy { privateAccount: boolean; posts: Audience; stories: Audience }
export const DEFAULT_PRIVACY: Readonly<SocialPrivacy> = Object.freeze({privateAccount:false,posts:'public',stories:'public'});
export interface SocialStory { id: number; topic: TopicId; audience: Audience; at: number }
export type PuzzleOutcome = 'win' | 'lose' | 'draw';
export const PUZZLE_SIZES = [12, 16, 24, 30, 36, 48] as const;
export type PuzzleSize = typeof PUZZLE_SIZES[number];
export interface NpcPuzzleTuning { recall: number; charge: number }
export interface PuzzleLevel extends NpcPuzzleTuning {
  id: string; label: string; size: PuzzleSize; memory: number;
}
export const RANDOM_PUZZLE_LEVELS = [
  {id:'easy',label:'初級',size:24,memory:4,recall:0.48,charge:0.2},
  {id:'normal',label:'中級',size:30,memory:7,recall:0.64,charge:0.45},
  {id:'hard',label:'上級',size:36,memory:11,recall:0.78,charge:0.65},
  {id:'expert',label:'達人',size:48,memory:16,recall:1,charge:0.8},
] as const satisfies readonly PuzzleLevel[];
export const FRIEND_PUZZLE_SIZE: PuzzleSize = 24;
export const FRIEND_PUZZLE_TUNING: NpcPuzzleTuning = {recall:0.36,charge:0.12};
/** 友達戦の強さ。友達が自分の puzzleTuning を持てばそれを、持たなければ共通の FRIEND_PUZZLE_TUNING を使う。 */
export function friendPuzzleTuning(opponent: PuzzleOpponent): NpcPuzzleTuning {
  return 'puzzleTuning' in opponent ? opponent.puzzleTuning : FRIEND_PUZZLE_TUNING;
}

export interface MemoLinkPrivacy { ranking: boolean; history: boolean }
export type MemoLinkHaruExposure = 'private' | 'rank' | 'history';
export interface MemoLinkPublicRecord {
  bestPoints: number;
  lastMatch?: { points: number; friendId?: 'haru' | 'aoi' };
}
export const MEMO_LINK_DEFAULT_PRIVACY: Readonly<MemoLinkPrivacy> = { ranking: true, history: true };
export interface MemoLinkResult { size: PuzzleSize; points: number }
export interface MemoLinkRecord { streak: number; bestStreak: number; bestPoints: Partial<Record<PuzzleSize,number>> }

export interface AppAccount { token: string; email?: string; twoStep?: boolean; signedIn?: boolean }
export const isAccountToken = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export interface SocialPost { id: number; topic: TopicId; audience: Audience }
export interface InstalledAppsSave {
  v: 1;
  installed: StoreAppId[];
  likes: FeedId[];
  following: FeedId[];
  posts: SocialPost[];
  puzzle: { completed: number; bestMoves: number | null };
  privacy?: SocialPrivacy;
  picDaysProfile?: PicDaysProfile;
  picDaysFestivalPhoto?: PicDaysFestivalPhoto;
  picDaysSafety?: PicDaysSafety;
  stories?: SocialStory[];
  accounts?: Partial<Record<StoreAppId, AppAccount>>;
  puzzlePermissions?: PuzzlePermissionChoice;
  matches?: { win: number; lose: number; draw: number };
  memoLink?: MemoLinkRecord;
  memoLinkTutorialSeen?: true;
  memoLinkHaruPlayed?: true;
  memoLinkPrivacy?: MemoLinkPrivacy;
  memoLinkPublic?: MemoLinkPublicRecord;
  /** Retain the most revealing disclosure from actual Haru matches, even after removal. */
  memoLinkHaruExposure?: MemoLinkHaruExposure;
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
  if (state.installed.includes('picdays')) {
    const profile = parsePicDaysProfile(value.picDaysProfile);
    if (profile) state.picDaysProfile = profile;
    const festival = parsePicDaysFestivalPhoto(value.picDaysFestivalPhoto);
    if (festival) state.picDaysFestivalPhoto = festival;
    const safety = parsePicDaysSafety(value.picDaysSafety);
    if (safety) state.picDaysSafety = safety;
    const privacy = record(value.privacy);
    if (typeof privacy.privateAccount === 'boolean' && isAudience(privacy.posts) && isAudience(privacy.stories))
      state.privacy = {privateAccount:privacy.privateAccount,posts:privacy.posts,stories:privacy.stories};
    const stories: SocialStory[] = [];
    const storyIds = new Set<number>();
    if (Array.isArray(value.stories)) for (const rawStory of value.stories.slice(0, 40)) {
      const story = record(rawStory);
      if (!boundedInt(story.id,1,Number.MAX_SAFE_INTEGER-1) || storyIds.has(story.id) || !isTopic(story.topic) ||
          !isAudience(story.audience) || !boundedInt(story.at,0,Number.MAX_SAFE_INTEGER)) continue;
      storyIds.add(story.id); stories.push({id:story.id,topic:story.topic,audience:story.audience,at:story.at});
    }
    if (stories.length) state.stories = stories;
  }
  const accounts = record(value.accounts);
  for (const id of state.installed) {
    const account = record(accounts[id]);
    if (isAccountToken(account.token)) {
      const validEmail = account.email === GAME_MAIL_ADDRESS;
      const legacyRemembered = id === 'class-puzzle' && account.email === undefined && account.rememberSignIn === true;
      (state.accounts ??= {})[id] = {token:account.token,
        ...(validEmail ? {email:GAME_MAIL_ADDRESS, twoStep:account.twoStep===true, signedIn:account.signedIn===true}
          : legacyRemembered ? {email:GAME_MAIL_ADDRESS,twoStep:false,signedIn:true} : {})};
    }
  }
  if (state.installed.includes('class-puzzle')) {
    if (value.memoLinkTutorialSeen === true) state.memoLinkTutorialSeen = true;
    if (isPuzzlePermissionChoice(value.puzzlePermissions)) state.puzzlePermissions = value.puzzlePermissions;
    const puzzle = record(value.puzzle);
    if (boundedInt(puzzle.completed, 0, 1_000_000)) state.puzzle.completed = puzzle.completed;
    if (state.puzzle.completed && boundedInt(puzzle.bestMoves, 6, 10_000)) state.puzzle.bestMoves = puzzle.bestMoves;
    if (state.puzzle.completed && value.memoLinkHaruPlayed === true) state.memoLinkHaruPlayed = true;
    const privacy = record(value.memoLinkPrivacy);
    if (typeof privacy.ranking === 'boolean' && typeof privacy.history === 'boolean')
      state.memoLinkPrivacy = { ranking: privacy.ranking, history: privacy.history };
    const publication = record(value.memoLinkPublic);
    const settings = state.memoLinkPrivacy ?? MEMO_LINK_DEFAULT_PRIVACY;
    if (settings.ranking && state.puzzle.completed && boundedInt(publication.bestPoints, 0, 100)) {
      state.memoLinkPublic = { bestPoints: publication.bestPoints };
      const match = record(publication.lastMatch);
      if (settings.history && boundedInt(match.points, 0, publication.bestPoints)) {
        state.memoLinkPublic.lastMatch = { points: match.points,
          ...(match.friendId === 'haru' || match.friendId === 'aoi' ? { friendId: match.friendId } : {}) };
      }
    }
    const exposure = value.memoLinkHaruExposure;
    if (state.memoLinkHaruPlayed && (exposure === 'private' || exposure === 'rank' || exposure === 'history'))
      state.memoLinkHaruExposure = exposure;
    const matches = record(value.matches);
    if (boundedInt(matches.win,0,1_000_000) && boundedInt(matches.lose,0,1_000_000) && boundedInt(matches.draw,0,1_000_000))
      state.matches = {win:matches.win,lose:matches.lose,draw:matches.draw};
    const memo = record(value.memoLink);
    if (boundedInt(memo.streak,0,1_000_000) && boundedInt(memo.bestStreak,memo.streak,1_000_000)) {
      const bestPoints: MemoLinkRecord['bestPoints'] = {};
      const best = record(memo.bestPoints);
      for (const size of PUZZLE_SIZES) if (boundedInt(best[size],0,100)) bestPoints[size]=best[size];
      state.memoLink = {streak:memo.streak,bestStreak:memo.bestStreak,bestPoints};
    }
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
  get picDaysProfile(): Readonly<PicDaysProfile> | undefined { return this.state.picDaysProfile; }
  get picDaysFestivalPhoto(): Readonly<PicDaysFestivalPhoto> | undefined { return this.state.picDaysFestivalPhoto; }
  isFollowing(id: string): boolean { return this.state.following.includes(id); }
  setPicDaysProfile(raw: PicDaysProfile): boolean {
    const profile = parsePicDaysProfile(raw);
    if (!this.has('picdays') || !profile) return false;
    this.state.picDaysProfile = { ...profile, audience: this.privacy.privateAccount ? 'friends' : profile.audience };
    return true;
  }
  publishPicDaysFestivalPhoto(raw: PicDaysFestivalPhoto): boolean {
    const photo = parsePicDaysFestivalPhoto(raw);
    if (!this.has('picdays') || !photo || this.state.picDaysFestivalPhoto) return false;
    this.state.picDaysFestivalPhoto = { ...photo, audience: this.privacy.privateAccount ? 'friends' : photo.audience };
    return true;
  }
  removePicDaysFestivalPhoto(): boolean {
    if (!this.state.picDaysFestivalPhoto) return false;
    delete this.state.picDaysFestivalPhoto;
    return true;
  }
  get picDaysSafety(): Readonly<PicDaysSafety> | undefined {
    return this.state.picDaysSafety && structuredClone(this.state.picDaysSafety);
  }
  takePicDaysSafetyAction(action: PicDaysSafetyAction): boolean {
    if (!this.has('picdays')) return false;
    const current = this.state.picDaysSafety ?? { completed: [] };
    if (PICDAYS_SAFETY_ACTIONS[current.completed.length] !== action) return false;
    const next: PicDaysSafety = { ...current, completed: [...current.completed, action] };
    if (action === 'save-message' && this.state.picDaysFestivalPhoto)
      next.savedPhoto = structuredClone(this.state.picDaysFestivalPhoto);
    if (action === 'remove-photo') delete this.state.picDaysFestivalPhoto;
    this.state.picDaysSafety = next;
    return true;
  }
  get privacy(): SocialPrivacy { return {...DEFAULT_PRIVACY, ...this.state.privacy}; }
  setPrivacy(privacy: SocialPrivacy): boolean {
    if (!this.has('picdays') || typeof privacy.privateAccount !== 'boolean' || !isAudience(privacy.posts) || !isAudience(privacy.stories)) return false;
    this.state.privacy = {...privacy}; return true;
  }
  effectiveAudience(audience: Audience): Audience { return this.privacy.privateAccount && audience === 'public' ? 'friends' : audience; }
  publishStory(topic: unknown, at: number): boolean {
    if (!this.has('picdays') || !isTopic(topic) || !boundedInt(at,0,Number.MAX_SAFE_INTEGER)) return false;
    const current = this.activeStories(at);
    const id = Math.max(0,...current.map(story=>story.id)) + 1;
    if (!boundedInt(id,1,Number.MAX_SAFE_INTEGER-1)) return false;
    this.state.stories = [{id,topic,audience:this.privacy.stories,at},...current].slice(0,40); return true;
  }
  activeStories(at: number): SocialStory[] { return (this.state.stories ?? []).filter(story=>at >= story.at && at-story.at < 86_400_000).map(story=>({...story})); }
  get puzzlePermissions(): PuzzlePermissionChoice | undefined { return this.state.puzzlePermissions; }
  setPuzzlePermissions(choice: PuzzlePermissionChoice): boolean {
    if (!this.has('class-puzzle') || !isPuzzlePermissionChoice(choice)) return false;
    this.state.puzzlePermissions = choice;
    return true;
  }
  account(id: StoreAppId): Readonly<AppAccount> | undefined { return this.state.accounts?.[id]; }
  accountToken(id: StoreAppId): string | undefined { return this.account(id)?.token; }
  setAccount(id: StoreAppId, token: string, twoStep = this.account(id)?.twoStep === true): boolean {
    if (!this.has(id) || !isAccountToken(token)) return false;
    (this.state.accounts ??= {})[id] = {token, email:GAME_MAIL_ADDRESS, twoStep, signedIn:true};
    return true;
  }
  setAccountSession(id: StoreAppId, signedIn: boolean): boolean {
    const account=this.state.accounts?.[id]; if(!account)return false;
    this.state.accounts![id]={...account,email:GAME_MAIL_ADDRESS,twoStep:account.twoStep===true,signedIn}; return true;
  }
  setAccountTwoStep(id: StoreAppId, twoStep: boolean): boolean {
    const account=this.state.accounts?.[id]; if(!account || account.signedIn!==true)return false;
    this.state.accounts![id]={...account,twoStep}; return true;
  }
  markMemoLinkTutorialSeen(): boolean {
    if (!this.has('class-puzzle')) return false;
    this.state.memoLinkTutorialSeen = true;
    return true;
  }
  get memoLinkHaruPlayed(): boolean { return this.state.memoLinkHaruPlayed === true; }
  get memoLinkPrivacy(): MemoLinkPrivacy { return { ...(this.state.memoLinkPrivacy ?? MEMO_LINK_DEFAULT_PRIVACY) }; }
  get memoLinkHaruExposure(): MemoLinkHaruExposure | undefined { return this.state.memoLinkHaruExposure; }
  setMemoLinkPrivacy(privacy: MemoLinkPrivacy): boolean {
    if (!this.has('class-puzzle') || typeof privacy.ranking !== 'boolean' || typeof privacy.history !== 'boolean') return false;
    this.state.memoLinkPrivacy = { ...privacy };
    if (!privacy.ranking) delete this.state.memoLinkPublic;
    else if (!privacy.history && this.state.memoLinkPublic) delete this.state.memoLinkPublic.lastMatch;
    return true;
  }
  completePuzzle(moves: number, outcome?: PuzzleOutcome, result?: MemoLinkResult, friendId?: FriendAccount['id']): boolean {
    if (!this.has('class-puzzle') || !boundedInt(moves, 6, 10_000)) return false;
    if (result && (!PUZZLE_SIZES.includes(result.size) || moves < result.size/2 || !boundedInt(result.points,0,100) ||
        (outcome !== 'win' && outcome !== 'lose' && outcome !== 'draw'))) return false;
    if (result?.size === FRIEND_PUZZLE_SIZE) {
      const privacy = this.memoLinkPrivacy;
      if (privacy.ranking) {
        const published = this.state.memoLinkPublic ??= { bestPoints: 0 };
        published.bestPoints = Math.max(published.bestPoints, result.points);
        if (privacy.history) published.lastMatch = { points: result.points, ...(friendId ? { friendId } : {}) };
      }
      if (friendId === 'haru') {
        this.state.memoLinkHaruPlayed = true;
        const exposure: MemoLinkHaruExposure = !privacy.ranking ? 'private' : privacy.history ? 'history' : 'rank';
        const previous = this.state.memoLinkHaruExposure;
        if (!previous || previous === 'private' || exposure === 'history') this.state.memoLinkHaruExposure = exposure;
      }
    }
    const record = this.state.puzzle;
    record.completed = Math.min(1_000_000, record.completed + 1);
    if (!result || result.size === 12) record.bestMoves = record.bestMoves === null ? moves : Math.min(record.bestMoves, moves);
    if (outcome === 'win' || outcome === 'lose' || outcome === 'draw') {
      const matches = this.state.matches ??= {win:0,lose:0,draw:0};
      matches[outcome] = Math.min(1_000_000,matches[outcome]+1);
      if (result) {
        const memo = this.state.memoLink ??= {streak:0,bestStreak:0,bestPoints:{}};
        memo.streak = outcome === 'win' ? Math.min(1_000_000,memo.streak+1) : 0;
        memo.bestStreak = Math.max(memo.bestStreak,memo.streak);
        memo.bestPoints[result.size] = Math.max(memo.bestPoints[result.size] ?? 0,result.points);
      }
    }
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
  constructor(random: () => number = Math.random, size: PuzzleSize = 12) {
    const tiles = Array.from({ length: size }, (_, i) => i % (size/2));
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


export type PuzzleTurn = 'player' | 'npc';
export const puzzlePairPoints = (value:number):number => value === 0 ? 3 : 2;
/** A local opponent only remembers exposed cards. Charges are consumed on the next attempt. */
export class OpponentPuzzle {
  readonly tiles: readonly number[];
  private owners = new Map<number,PuzzleTurn>();
  private memory = new Map<number,number>();
  private first?: number;
  private shown: number[] = [];
  private current: PuzzleTurn = 'player';
  private turns = 0;
  private points = {player:0,npc:0};
  private combos = {player:0,npc:0};
  private charges = {player:false,npc:false};
  private charged?: PuzzleTurn;
  private last?: {actor:PuzzleTurn; text:string};
  constructor(private readonly random:()=>number = Math.random, private readonly memoryLimit=8, readonly size:PuzzleSize=12,
    private readonly tuning:NpcPuzzleTuning={recall:0.72,charge:0.55}) {
    this.tiles = new PairPuzzle(random,size).tiles;
  }
  get turn(): PuzzleTurn { return this.current; }
  get moves(): number { return this.turns; }
  get completed(): boolean { return this.owners.size === this.tiles.length; }
  get playerScore(): number { return [...this.owners.values()].filter(owner=>owner==='player').length/2; }
  get npcScore(): number { return [...this.owners.values()].filter(owner=>owner==='npc').length/2; }
  get playerPoints():number { return this.points.player; }
  get npcPoints():number { return this.points.npc; }
  get outcome(): PuzzleOutcome { return this.playerPoints===this.npcPoints?'draw':this.playerPoints>this.npcPoints?'win':'lose'; }
  get firstCard(): number | undefined { return this.first; }
  get hasMismatch(): boolean { return this.shown.length > 0; }
  get feedback() { return this.last; }
  get chargeActor():PuzzleTurn|undefined { return this.charged; }
  combo(actor:PuzzleTurn):number { return this.combos[actor]; }
  chargeAvailable(actor:PuzzleTurn):boolean { return !this.charges[actor]; }
  canCharge(actor:PuzzleTurn):boolean {
    return this.current===actor && this.first===undefined && !this.hasMismatch && !this.completed && this.chargeAvailable(actor);
  }
  charge(actor:PuzzleTurn):boolean {
    if (!this.canCharge(actor)) return false;
    this.charges[actor]=true; this.charged=actor; return true;
  }
  hideMismatch(): void { this.shown = []; }
  visible(i:number):boolean { return this.owners.has(i)||this.first===i||this.shown.includes(i); }
  owner(i:number):PuzzleTurn|undefined { return this.owners.get(i); }
  private knownPairs(available:number[]):number[] {
    const known=available.filter(i=>this.memory.has(i));
    return known.filter(i=>known.some(j=>j!==i&&this.memory.get(j)===this.memory.get(i)));
  }
  shouldNpcCharge():boolean {
    if(!this.canCharge('npc')) return false;
    const available=this.tiles.map((_,i)=>i).filter(i=>!this.owners.has(i));
    return (this.knownPairs(available).length>0 || available.length===2) && this.random()<this.tuning.charge;
  }
  flip(i:number, actor:PuzzleTurn):boolean {
    if (!boundedInt(i,0,this.tiles.length-1)||this.completed||actor!==this.current||this.owners.has(i)||this.first===i) return false;
    this.shown = [];
    const value = this.tiles[i];
    this.memory.delete(i); this.memory.set(i,value);
    if (this.memory.size>Math.max(2,Math.min(this.tiles.length,this.memoryLimit))) this.memory.delete(this.memory.keys().next().value!);
    if (this.first===undefined) { this.first=i; return true; }
    const first=this.first; this.first=undefined; this.turns++;
    const charged=this.charged===actor; this.charged=undefined;
    const other:PuzzleTurn=actor==='player'?'npc':'player';
    if (this.tiles[first]===value) {
      this.owners.set(first,actor); this.owners.set(i,actor); this.memory.delete(first); this.memory.delete(i);
      this.combos[actor]++;
      const comboBonus=this.combos[actor]>=2?1:0;
      const earned=puzzlePairPoints(value)+comboBonus+(charged?3:0);
      this.points[actor]+=earned;
      this.last={actor,text:'+'+earned+' pt'+(value===0?' ・ゴールド':'')+(comboBonus?' ・'+this.combos[actor]+'連コンボ':'')+(charged?' ・チャージ成功':'')};
    } else {
      this.shown=[first,i]; this.current=other; this.combos[actor]=0;
      if(charged)this.points[other]+=2;
      this.last={actor,text:charged?'チャージ失敗：相手に +2 pt':'ミス：交代'};
    }
    return true;
  }
  chooseNpcCard():number|undefined {
    if(this.current!=='npc'||this.completed)return;
    const available=this.tiles.map((_,i)=>i).filter(i=>!this.owners.has(i)&&i!==this.first);
    const pick=(values:number[])=>values[Math.min(values.length-1,Math.max(0,Math.floor(this.random()*values.length)))];
    // A failed recall is a genuine guess, not a look at the hidden board.
    if(this.random()>=this.tuning.recall)return pick(available);
    if(this.first!==undefined){
      const value=this.memory.get(this.first);
      const matching=available.filter(i=>this.memory.has(i)&&this.memory.get(i)===value);
      if(matching.length)return pick(matching);
    } else {
      const pairs=this.knownPairs(available);
      if(pairs.length){
        // Strong opponents prioritize known gold pairs; weaker ones take any known pair.
        const gold=pairs.filter(i=>this.memory.get(i)===0);
        return pick(this.memoryLimit>=7&&gold.length?gold:pairs);
      }
    }
    const unknown=available.filter(i=>!this.memory.has(i));
    return pick(unknown.length?unknown:available);
  }
}
