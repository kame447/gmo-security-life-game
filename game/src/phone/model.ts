import { profileChoice, festivalPhotoChoice, type PicDaysProfile, type PicDaysFestivalPhoto, type PicDaysProgress,
  type PicDaysSafetyAction } from './picdays-story';
import { mixFriendPosts } from './picdays-catalog';
import type { PhoneApp, PhoneContent, PhoneNotification, PhoneScreen } from './content';
import { PHONE_BUDGET_PROTOTYPE, type PhoneBudgetConfig } from './budget-config';
import { PhoneDataBudget, type PhoneUsageContext } from './budget';
import { parsePhoneSave, type PhoneSave } from './save';
import { InstalledApps, isStoreApp, type StoreAppId, type InstalledAppsSave, type SocialPrivacy, type PuzzleOutcome, type MemoLinkResult, type MemoLinkPrivacy, type Audience, isAccountToken, FRIEND_ACCOUNTS, FRIEND_POSTS, FEED, STORY_FEED, type FriendAccount } from './installed-apps';
import { EmailLoginCodes, GAME_MAIL_ADDRESS, reusedPasswordServices, type AppLoginResult, type CodeResult } from './account-auth';
import { isScreenPinId, pinDisplay, screenPinStrength, SCREEN_LOCK_IDLE_MS, type ScreenPinSave, type ScreenPinStrength } from './screen-pin';
import { legacySoftwareUpdate, SOFTWARE_UPDATE_MAIL_ID, SOFTWARE_UPDATE_SCREEN, type SoftwareUpdateSave } from './software-update';
import { isPuzzlePermissionChoice, type PuzzlePermissionChoice } from './puzzle-permissions';
import { CHAT_LIFE_CONTENT, migrateLifeChat } from '../data/chat-prototype';
import { ChatModel } from './chat/model';
import { CHAT_LIMITS } from './chat/limits';
import type { ChatMessage, ChatResult, ChatThreadSummary, Contact, IncomingMessage } from './chat/types';
import { chatWebLinks } from './chat/links';
import { MAIL_PROTOTYPE } from '../data/mail-prototype';
import { MailModel } from './mail/model';
import type { IncomingMail, MailFilter, MailFolder, MailMessage, MailResult } from './mail/types';
import { WEB_PROTOTYPE } from '../data/web-prototype';
import { WebModel } from './web/model';
import type { WebPage, WebView } from './web/types';
import type { WebCommercePort, WebOrderQuote, WebOrderResult } from './web/commerce';

export { parsePhoneSave } from './save';
export type { PhoneSave } from './save';

type PhoneEnvironment = Omit<PhoneUsageContext, 'owned' | 'open'>;
export type PhoneChatResult = ChatResult | { ok: false; reason: 'network-unavailable' | 'not-open' };
/** 固定の ID。同じお知らせは、保存・復元をしても一度しか届かない。 */
export const MEMO_LINK_RANKING_NOTICE_ID = 'memolink-ranking-notice';

export class PhoneModel {
  private owned: boolean;
  private readonly downloaded: InstalledApps;
  private opened = false;
  private justInstalled?: StoreAppId;
  private readonly emailLoginCodes = new EmailLoginCodes<StoreAppId>();
  private readonly registrationTokens = new Map<StoreAppId, string>();
  private readonly registrationScreens = new Set<StoreAppId>();
  private screenPin?: ScreenPinSave;
  private updateState?: SoftwareUpdateSave;
  private locked = false;
  private closedAt?: number;
  private app: PhoneApp | null = null;
  private history: string[] = [];
  private readonly listeners = new Set<() => void>();
  private data: PhoneContent;
  private readonly usage: PhoneDataBudget;
  private chatModel: ChatModel;
  private chatThread: string | null = null;
  private chatLastTick: number | null = null;
  private chatWasActive = false;
  private chatChangedInProgress = false;
  private includeChatInSave: boolean;
  private readonly mailModel: MailModel;
  private mailOpen: string | null = null;
  private includeMailInSave: boolean;
  private readonly webModel: WebModel;
  private webReturn: { kind: 'mail' | 'chat'; id: string } | null = null;
  private webCommerce?: WebCommercePort;
  private readonly clock: () => number;
  private readonly epochClock: () => number;
  private environment: PhoneEnvironment;
  private storeListing?: (id: StoreAppId) => boolean;

  constructor(content: PhoneContent, opts: { initialOwned: boolean; saved?: unknown; environment?: PhoneEnvironment;
    clock?: () => number; epochClock?: () => number; budgetConfig?: Readonly<PhoneBudgetConfig>; webPages?: readonly WebPage[] }) {
    this.data = structuredClone(content);
    const config = opts.budgetConfig ?? PHONE_BUDGET_PROTOTYPE;
    const saved = parsePhoneSave(opts.saved, opts.initialOwned, config);
    this.owned = saved.owned;
    this.downloaded = new InstalledApps(saved.installedApps);
    this.screenPin = saved.screenPin;
    this.updateState = saved.softwareUpdate;
    this.locked = isScreenPinId(saved.screenPin);
    this.environment = opts.environment ?? { areaId: '', areaKind: 'outdoor', paused: false, visible: true };
    this.clock = opts.clock ?? (() => performance.now());
    this.epochClock = opts.epochClock ?? (() => Date.now());
    this.webModel = new WebModel({ pages: [...WEB_PROTOTYPE.pages, ...(opts.webPages ?? [])] });
    this.usage = new PhoneDataBudget(config, saved.dataBudget, this.epochClock());
    this.chatModel = new ChatModel(CHAT_LIFE_CONTENT, this.owned ? migrateLifeChat(saved.chat) : saved.chat);
    // An unowned phone may hold an opaque legacy chat payload. Do not migrate or add contacts until acquisition.
    if (this.owned) this.ensureParentContacts();
    this.includeChatInSave = saved.chat !== undefined;
    this.chatModel.onChange(() => this.onChatChange());
    this.mailModel = new MailModel(MAIL_PROTOTYPE, saved.mail);
    this.includeMailInSave = saved.mail !== undefined;
    this.mailModel.onChange(() => { this.includeMailInSave = true; this.changed(); });
    this.syncUsage();
  }
  private appAvailable(app: PhoneApp): boolean {
    return !app.downloadable || (isStoreApp(app.id) && this.downloaded.has(app.id));
  }
  get content(): PhoneContent {
    return structuredClone({ ...this.data, apps: this.data.apps.filter(app => this.appAvailable(app)) });
  }
  /** ストーリー進行で掲載を絞る判定。未設定（自由プレイ等）はすべて掲載。入手済みのアプリは常に掲載を保つ。 */
  setStoreListing(listed: ((id: StoreAppId) => boolean) | undefined): void { this.storeListing = listed; }
  private storeListed(app: PhoneApp): boolean {
    return app.downloadable === true && isStoreApp(app.id) && (!this.storeListing || this.downloaded.has(app.id) || this.storeListing(app.id));
  }
  get storeCatalog(): readonly PhoneApp[] {
    return structuredClone(this.data.apps.filter(app => this.storeListed(app)));
  }
  get installedAppState(): InstalledAppsSave { return this.downloaded.snapshot(); }
  installApp(id: StoreAppId): boolean {
    this.syncUsage();
    if (!this.opened || this.locked || this.app?.id !== 'store' || !this.networkAllowed ||
        !this.storeCatalog.some(app => app.id === id) || !this.downloaded.install(id)) return false;
    this.justInstalled = id; this.home(); return true;
  }
  takeInstalledApp(): StoreAppId | undefined { const id = this.justInstalled; this.justInstalled = undefined; return id; }
  private appAction(app: StoreAppId, action: () => boolean): boolean {
    this.syncUsage();
    if (!this.opened || this.locked || this.app?.id !== app || !this.downloaded.has(app) || this.appNeedsLogin(app) ||
        (this.app.requiresNetwork && !this.networkAllowed) || !action()) return false;
    this.changed(); return true;
  }
  /** いいね・フォロー・投稿は PicDays のアカウントを作ってから。見るだけならアカウントは要らない。 */
  private socialAction(action: () => boolean): boolean { return this.appHasAccount('picdays') && this.appAction('picdays', action); }
  get picDaysProgress(): PicDaysProgress {
    const profile = this.downloaded.picDaysProfile;
    const photo = this.downloaded.picDaysFestivalPhoto;
    const installed = this.downloaded.has('picdays');
    const signedIn = installed && this.appHasAccount('picdays') && !this.appNeedsLogin('picdays');
    return {
      installed, signedIn,
      profileChoice: profile && profileChoice(this.socialPrivacy.privateAccount ? 'friends' : profile.audience, profile),
      followedAoi: this.friendAccounts.some(friend => friend.id === 'aoi') &&
        FRIEND_POSTS.some(post => post.authorId === 'aoi' && this.downloaded.isFollowing(post.id)),
      // Record the audience at publication, not the privacy setting of a later day.
      festivalChoice: photo && festivalPhotoChoice(photo.audience, new Set(photo.covered)),
    };
  }
  savePicDaysProfile(profile: PicDaysProfile): boolean {
    return this.socialAction(() => this.downloaded.setPicDaysProfile(profile));
  }
  publishPicDaysFestivalPhoto(photo: PicDaysFestivalPhoto): boolean {
    return this.socialAction(() => this.downloaded.publishPicDaysFestivalPhoto(photo));
  }
  removePicDaysFestivalPhoto(): boolean {
    return this.socialAction(() => this.downloaded.removePicDaysFestivalPhoto());
  }
  get picDaysSafety() { return this.downloaded.picDaysSafety; }
  takePicDaysSafetyAction(action: PicDaysSafetyAction): boolean {
    return this.socialAction(() => this.downloaded.takePicDaysSafetyAction(action));
  }
  likeSocialPost(id: string): boolean { if (!this.socialFeed.some(post=>post.id===id)) return false; return this.socialAction(() => this.downloaded.toggleLike(id)); }
  followSocialAuthor(id: string): boolean { if (!this.socialFeed.some(post=>post.id===id)) return false; return this.socialAction(() => this.downloaded.toggleFollow(id)); }
  publishSocialPost(topic: string, audience: string): boolean { return this.socialAction(() => this.downloaded.publish(topic, audience)); }
  changeSocialAudience(id: number, audience: string): boolean { return this.appAction('picdays', () => this.downloaded.changeAudience(id, audience)); }
  deleteSocialPost(id: number): boolean { return this.appAction('picdays', () => this.downloaded.deletePost(id)); }
  markMemoLinkTutorialSeen(): boolean {
    return this.appHasAccount('class-puzzle') && this.currentScreen?.id === 'play' &&
      this.appAction('class-puzzle', () => this.downloaded.markMemoLinkTutorialSeen());
  }
  get memoLinkProgress() {
    return { installed: this.downloaded.has('class-puzzle'), signedIn: this.appHasAccount('class-puzzle') && !this.appNeedsLogin('class-puzzle'),
      playedWithHaru: this.downloaded.memoLinkHaruPlayed, haruExposure: this.downloaded.memoLinkHaruExposure };
  }
  recordPuzzle(moves: number, outcome?: PuzzleOutcome, result?: MemoLinkResult, friendId?: FriendAccount['id']): boolean {
    if (friendId && !this.friendAccounts.some(friend => friend.id === friendId)) return false;
    const recorded = this.appHasAccount('class-puzzle') && this.currentScreen?.id === 'play' &&
      this.appAction('class-puzzle', () => this.downloaded.completePuzzle(moves, outcome, result, friendId));
    if (recorded && friendId === 'haru') this.deliverMemoLinkRankingNotice();
    return recorded;
  }
  /** ハルとの対戦を終えて、名前と得点（rank）や対戦の履歴まで（history）が公開されたときだけ、掲載のお知らせを一度だけ届ける。 */
  private deliverMemoLinkRankingNotice(): void {
    const exposure = this.downloaded.memoLinkHaruExposure;
    if (exposure !== 'rank' && exposure !== 'history') return;
    const published = exposure === 'history' ? '名前、得点、対戦相手、対戦の履歴' : '名前、得点';
    this.mailModel.deliver({ id: MEMO_LINK_RANKING_NOTICE_ID, atMs: this.epochClock(), from: 'メモリンク運営', fromAddress: 'notice@class-puzzle.example',
      to: GAME_MAIL_ADDRESS, authentication: 'pass', subject: 'ランキング掲載のお知らせ',
      body: 'フレンドマッチの結果が、メモリンクのランキングに掲載されました。\n掲載された内容：' + published +
        '\n公開する範囲は、メモリンクのアプリ内の設定から確認できます。' });
  }
  get memoLinkPrivacy(): MemoLinkPrivacy { return this.downloaded.memoLinkPrivacy; }
  setMemoLinkPrivacy(privacy: MemoLinkPrivacy): boolean {
    if (!this.isAppPreferences('class-puzzle') || !this.appHasAccount('class-puzzle') ||
        !this.downloaded.setMemoLinkPrivacy(privacy)) return false;
    this.changed();
    return true;
  }
  get friendAccounts(): readonly FriendAccount[] {
    const contacts = this.chatThreads.map(thread => thread.contact);
    return FRIEND_ACCOUNTS.filter(friend => contacts.some(contact => contact.id === friend.contactId && contact.name === friend.name));
  }
  get socialFeed() { const ids = new Set<string>(this.friendAccounts.map(friend=>friend.id)); return mixFriendPosts(FEED,FRIEND_POSTS.filter(post=>post.authorId!==undefined&&ids.has(post.authorId))); }
  get socialStoryFeed() {
    return [...this.friendAccounts.flatMap(friend=>FRIEND_POSTS.filter(post=>post.authorId===friend.id).slice(0,1)),...STORY_FEED];
  }
  private isAppPreferences(id: StoreAppId): boolean {
    return this.opened && !this.locked && this.app?.id===id && this.currentScreen?.id==='preferences' && !this.appNeedsLogin(id);
  }
  get puzzlePermissions(): PuzzlePermissionChoice | undefined { return this.downloaded.puzzlePermissions; }
  restoreLegacyPuzzlePermissions(choice: unknown): void {
    if (!this.puzzlePermissions && isPuzzlePermissionChoice(choice)) this.downloaded.setPuzzlePermissions(choice);
  }
  setPuzzlePermissions(choice: PuzzlePermissionChoice): boolean {
    if (!this.isAppPreferences('class-puzzle') || !this.downloaded.setPuzzlePermissions(choice)) return false;
    this.changed();
    return true;
  }
  get socialPrivacy(): SocialPrivacy { return this.downloaded.privacy; }
  setSocialPrivacy(privacy: SocialPrivacy): boolean {
    if (!this.isAppPreferences('picdays') || !this.downloaded.setPrivacy(privacy)) return false;
    this.changed(); return true;
  }
  socialAudience(audience: Audience): Audience { return this.downloaded.effectiveAudience(audience); }
  publishDefaultSocialPost(topic: string): boolean { return this.publishSocialPost(topic,this.socialPrivacy.posts); }
  publishSocialStory(topic: string): boolean { return this.socialAction(()=>this.downloaded.publishStory(topic,this.epochClock())); }
  get socialStories() { return this.downloaded.activeStories(this.epochClock()); }
  appHasAccount(id: StoreAppId): boolean { return !!this.downloaded.accountToken(id); }
  get gameMailAddress(): string { return GAME_MAIL_ADDRESS; }
  appNeedsLogin(id: StoreAppId): boolean { return this.appHasAccount(id) && this.downloaded.account(id)?.signedIn !== true; }
  appTwoStepEnabled(id: StoreAppId): boolean { return this.downloaded.account(id)?.twoStep === true; }
  appLoginCodePending(id: StoreAppId): boolean { return this.appNeedsLogin(id) && this.emailLoginCodes.has(id); }
  /** ゲーム内アプリに設定したパスワードの照合用の値（ハッシュ）。会社のPCで同じものを使ったかの判定にだけ使う。 */
  get savedPasswordTokens(): string[] {
    return Object.values(this.downloaded.snapshot().accounts ?? {}).flatMap(account => account?.token ? [account.token] : []);
  }
  get appsWithReusedPasswords(): StoreAppId[] { return reusedPasswordServices<StoreAppId>(this.downloaded.snapshot().accounts ?? {}); }
  setAppTwoStep(id: StoreAppId, enabled: boolean): boolean {
    if (!this.isAppPreferences(id) || !this.downloaded.setAccountTwoStep(id,enabled)) return false;
    this.emailLoginCodes.cancel(id); this.changed(); return true;
  }
  appRegistrationOpen(id: StoreAppId): boolean { return !this.appHasAccount(id) && this.registrationScreens.has(id); }
  appRegistrationCodePending(id: StoreAppId): boolean { return this.registrationTokens.has(id) && this.emailLoginCodes.has(id); }
  private canRegisterApp(id: StoreAppId): boolean {
    return this.opened && !this.locked && this.app?.id === id && this.downloaded.has(id) && !this.appHasAccount(id) &&
      (id === 'class-puzzle' ? this.currentScreen?.id === 'play' :
        this.currentScreen?.id === 'feed' || this.currentScreen?.id === 'preferences');
  }
  openAppRegistration(id: StoreAppId): boolean {
    if (!this.canRegisterApp(id)) return false;
    this.registrationScreens.add(id);
    return true;
  }
  startAppRegistration(id: StoreAppId, token: string, email: string): AppLoginResult {
    this.syncUsage();
    if (!this.canRegisterApp(id) || !this.networkAllowed) return 'unavailable';
    if (email.trim().toLowerCase() !== GAME_MAIL_ADDRESS || !isAccountToken(token)) return 'invalid';
    this.registrationScreens.add(id);
    this.registrationTokens.set(id, token);
    if (!this.sendAppCode(id, true)) {
      this.registrationTokens.delete(id);
      return 'unavailable';
    }
    return 'code-sent';
  }
  verifyAppRegistrationCode(id: StoreAppId, code: string): CodeResult {
    this.syncUsage();
    const token = this.registrationTokens.get(id);
    if (!token || !this.canRegisterApp(id) || !this.networkAllowed) return 'restart';
    const result = this.emailLoginCodes.verify(id, code, this.epochClock());
    if (result === 'verified') {
      this.registrationTokens.delete(id);
      this.registrationScreens.delete(id);
      if (!this.downloaded.setAccount(id, token, true)) return 'restart';
      this.changed();
    } else if (result === 'restart') this.registrationTokens.delete(id);
    return result;
  }
  cancelAppRegistration(id: StoreAppId): void {
    this.registrationTokens.delete(id);
    this.registrationScreens.delete(id);
    this.emailLoginCodes.cancel(id);
  }
  setAppPassword(id: StoreAppId, token: string, previous?: string): boolean {
    const old = this.downloaded.accountToken(id);
    if (!this.isAppPreferences(id) || !old || old !== previous || !isAccountToken(token)) return false;
    if (!this.downloaded.setAccount(id, token)) return false;
    this.emailLoginCodes.cancel(id); this.changed(); return true;
  }
  private sendAppCode(id: StoreAppId, registering: boolean): boolean {
    const now = this.epochClock(), challenge = this.emailLoginCodes.issue(id, now);
    const name = id === 'picdays' ? 'PicDays' : 'メモリンク';
    const result = this.mailModel.deliver({id:challenge.mailId, atMs:now, from:name,
      fromAddress:'security@'+id+'.example', to:GAME_MAIL_ADDRESS, authentication:'pass',
      subject:registering ? 'アカウント登録認証コード' : 'ログイン認証コード',
      body:'認証コード：'+challenge.code+'\n有効期限は5分です。心当たりがない場合はコードを共有しないでください。'});
    if (!result.ok) { this.emailLoginCodes.cancel(id); this.changed(); return false; }
    return true;
  }
  signInApp(id: StoreAppId, token: string, email: string): AppLoginResult {
    this.syncUsage();
    if (!this.opened || this.locked || this.app?.id !== id || !this.networkAllowed || !this.appNeedsLogin(id)) return 'unavailable';
    if (email.trim().toLowerCase()!==GAME_MAIL_ADDRESS || !isAccountToken(token) || this.downloaded.accountToken(id)!==token) return 'invalid';
    if (!this.appTwoStepEnabled(id)) {
      this.downloaded.setAccountSession(id,true); this.changed(); return 'authenticated';
    }
    return this.sendAppCode(id, false) ? 'code-sent' : 'unavailable';
  }
  verifyAppLoginCode(id: StoreAppId, code: string): CodeResult {
    this.syncUsage();
    if (!this.opened || this.locked || this.app?.id!==id || !this.networkAllowed || !this.appNeedsLogin(id) || !this.appTwoStepEnabled(id)) return 'restart';
    const result=this.emailLoginCodes.verify(id,code,this.epochClock());
    if (result==='verified') { this.downloaded.setAccountSession(id,true); this.changed(); }
    return result;
  }
  cancelAppLogin(id: StoreAppId): void { this.emailLoginCodes.cancel(id); }
  signOutApp(id: StoreAppId): boolean {
    if (!this.isAppPreferences(id) || !this.downloaded.setAccountSession(id,false)) return false;
    this.emailLoginCodes.cancel(id); this.changed(); return true;
  }
  get isOwned(): boolean { return this.owned; }
  get isOpen(): boolean { return this.opened; }
  get softwareUpdate(): SoftwareUpdateSave | undefined { return this.updateState && { ...this.updateState }; }
  restoreLegacySoftwareUpdate(choice: string | undefined): void {
    if (this.owned && !this.updateState) this.updateState = legacySoftwareUpdate(choice);
  }
  deferSoftwareUpdate(): boolean { return this.changeSoftwareUpdate('deferred'); }
  installSoftwareUpdate(): boolean { return this.changeSoftwareUpdate('installed'); }
  private changeSoftwareUpdate(status: 'deferred' | 'installed'): boolean {
    this.syncUsage();
    if (!this.opened || this.locked || this.app?.id !== 'settings' || this.history.at(-1) !== SOFTWARE_UPDATE_SCREEN ||
        !this.updateState || this.updateState.status === 'installed' || this.updateState.status === status ||
        (status === 'installed' && !this.networkAllowed)) return false;
    this.updateState = { status, checked: true };
    this.changed();
    return true;
  }
  get screenPinStatus(): 'unavailable' | 'setup' | 'deferred' | 'configured' | 'locked' {
    if (!this.screenPin) return 'unavailable';
    if (this.screenPin === 'setup' || this.screenPin === 'deferred') return this.screenPin;
    return this.locked ? 'locked' : 'configured';
  }
  /** 今の暗証番号の強さだけ（値は返さない）。出来事の時点の最新の番号で判定するために使う。 */
  get screenPinStrength(): ScreenPinStrength { return screenPinStrength(this.screenPin); }
  configureScreenPin(id: unknown): boolean {
    if (!this.owned || !this.opened || this.locked || (this.app && this.app.id !== 'settings') || !isScreenPinId(id)) return false;
    this.screenPin = id; this.changed(); return true;
  }
  deferScreenPin(): boolean {
    if (!this.opened || this.screenPin !== 'setup') return false;
    this.screenPin = 'deferred'; this.changed(); return true;
  }
  lockScreen(): boolean {
    if (!this.opened || (this.app && this.app.id !== 'settings') || !isScreenPinId(this.screenPin) || this.locked) return false;
    this.app = null; this.history = []; this.locked = true; this.changed(); return true;
  }
  unlockScreen(id: unknown): boolean {
    if (!this.opened || !this.locked || !isScreenPinId(id) || !isScreenPinId(this.screenPin) || pinDisplay(id) !== pinDisplay(this.screenPin)) return false;
    this.locked = false; this.changed(); return true;
  }
  /** Game-only reminder so a forgotten fictional PIN never blocks the story. */
  screenPinReminder(): string | undefined {
    return this.opened && this.locked && isScreenPinId(this.screenPin) ? pinDisplay(this.screenPin) : undefined;
  }
  get currentApp(): PhoneApp | null { return this.app && structuredClone(this.app); }
  get currentScreen(): PhoneScreen | null {
    const screen = this.app?.screens.find(item => item.id === this.history.at(-1));
    return screen ? structuredClone(screen) : null;
  }
  get notifications(): readonly PhoneNotification[] { return structuredClone(this.data.notifications); }
  get remainingDataMb(): number { return this.usage.remainingMb; }
  get dataCapacityMb(): number { return this.usage.capacityMb; }
  get networkAllowed(): boolean { return this.usage.networkAllowed; }
  get chatThreads(): readonly ChatThreadSummary[] { return this.chatModel.listThreads(); }
  get currentChatThread(): string | null { return this.chatThread; }
  get chatUnreadCount(): number { return this.chatThreads.reduce((sum, thread) => sum + thread.unreadCount, 0); }
  get chatTextLimit(): number { return CHAT_LIMITS.textCodePoints; }
  chatMessages(threadId: string): readonly ChatMessage[] { return this.chatModel.messages(threadId); }
  /** Newest first. */
  get mails(): readonly MailMessage[] { return this.mailModel.list(); }
  get currentMail(): MailMessage | null { return this.mailOpen ? this.mailModel.get(this.mailOpen) : null; }
  get mailUnreadCount(): number { return this.mailModel.unreadCount; }
  get mailFilters(): MailFilter[] { return this.mailModel.filters; }
  get mailNotifications(): boolean { return this.mailModel.notifications; }
  setMailNotifications(enabled: boolean): void { this.mailModel.setNotifications(enabled); }
  setMailFilter(index: number | null, filter: MailFilter): boolean { return this.mailModel.setFilter(index, filter); }
  removeMailFilter(index: number): boolean { return this.mailModel.removeFilter(index); }
  setMailFolder(id: string, folder: MailFolder): boolean { return this.mailModel.setFolder(id, folder); }
  toggleMailStar(id: string): boolean { return this.mailModel.toggleStar(id); }
  get mailUnsubscribed(): string[] { return this.mailModel.unsubscribed; }
  unsubscribeMail(id: string): boolean { return this.mailModel.unsubscribe(id); }
  resumeMail(address: string): boolean { return this.mailModel.resume(address); }
  markMailUnread(id: string): boolean { return this.mailModel.markRead(id, false); }
  /** The web app's current search box, results or page. Reset whenever the app is left. */
  get webView(): WebView { return this.webModel.view; }
  get webOrderQuote(): WebOrderQuote | null {
    const view = this.webView;
    return this.app?.id === 'web' && view.kind === 'page' ? this.webCommerce?.quote(view.address) ?? null : null;
  }
  setWebCommerce(port: WebCommercePort): void { this.webCommerce = port; }
  save(): PhoneSave {
    this.syncUsage();
    const epoch = this.usage.config.offlineUsage === 'consume-if-active' ? this.epochClock() : undefined;
    const installedApps = this.downloaded.save();
    return { v: 1, owned: this.owned, ...(this.screenPin ? { screenPin: this.screenPin } : {}), ...(installedApps ? { installedApps } : {}), dataBudget: this.usage.save(epoch),
      ...(this.updateState ? { softwareUpdate: { ...this.updateState } } : {}),
      ...(this.includeChatInSave ? { chat: this.chatModel.save() } : {}),
      ...(this.includeMailInSave ? { mail: this.mailModel.save() } : {}) };
  }
  onChange(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  /** Fires once per received mail, after the change signal, whether or not the phone is open. */
  onMailArrive(listener: (mail: MailMessage) => void): () => void { return this.mailModel.onArrive(listener); }
  private changed(): void { for (const listener of this.listeners) listener(); }
  private onChatChange(): void {
    this.includeChatInSave = true;
    if (this.chatChangedInProgress) return;
    this.chatChangedInProgress = true;
    try {
      if (this.opened && this.app?.id === 'messages' && this.chatThread) this.chatModel.markRead(this.chatThread);
    } finally { this.chatChangedInProgress = false; }
    this.changed();
  }
  private syncUsage(): void {
    const now = this.clock();
    this.usage.update(now, { ...this.environment, owned: this.owned, open: this.opened });
    if (!Number.isFinite(now) || now < 0 || (this.chatLastTick !== null && now < this.chatLastTick)) return;
    const elapsed = this.chatLastTick !== null && this.chatWasActive ? now - this.chatLastTick : 0;
    // Set the anchor before callbacks: a save listener can re-enter syncUsage().
    this.chatLastTick = now;
    this.chatWasActive = this.environment.visible && !this.environment.paused;
    if (elapsed > 0) {
      this.chatModel.advance(elapsed, this.epochClock());
      this.mailModel.advance(elapsed);
    }
  }
  /** The clock, rather than frame count or capped simulation dt, determines usage. */
  tick(environment: Partial<PhoneEnvironment> = {}): void {
    const previousArea = this.environment.areaId;
    this.environment = { ...this.environment, ...environment };
    this.syncUsage();
    // Scheduled mail arrives on an area change, not mid-frame, so it never lands between a save and a reload.
    if (previousArea && this.environment.areaId !== previousArea) this.mailModel.deliverDue(this.epochClock());
  }
  setVisible(visible: boolean): void { this.tick({ visible }); }
  setPaused(paused: boolean): void { this.tick({ paused }); }
  /** A future progression event may call this; no recharge event is chosen here. */
  replenishData(amountMb?: number): void {
    this.usage.replenish(this.clock(), { ...this.environment, owned: this.owned, open: this.opened }, amountMb);
    this.changed();
  }

  /** Future events can replace local display data without changing navigation or ownership. */
  setContent(content: PhoneContent): void {
    const activeId = this.app?.id;
    this.data = structuredClone(content);
    if (activeId) {
      const next = this.data.apps.find(item => item.id === activeId);
      if (!next || !this.appAvailable(next) || !this.history.every(id => next.screens.some(screen => screen.id === id))) {
        this.app = null; this.history = []; this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null;
      } else this.app = next;
    }
    this.changed();
  }

  private ensureParentContacts(): void {
    for (const contact of CHAT_LIFE_CONTENT.contacts.slice(0, 2)) {
      const template = CHAT_LIFE_CONTENT.threads.find(thread => thread.contactId === contact.id)!;
      if (!this.chatModel.listThreads().some(thread => thread.contact.id === contact.id))
        this.chatModel.ensureThread(template.id, contact);
    }
  }

  /** Future progression can award or revoke ownership without changing the UI. */
  setOwned(owned: boolean, offerScreenPin = false): void {
    if (typeof owned !== 'boolean' || this.owned === owned) return;
    this.owned = owned;
    if (owned) {
      // Apply the same migration on acquisition as on loading an owned device.
      this.chatModel = new ChatModel(CHAT_LIFE_CONTENT, migrateLifeChat(this.chatModel.save()));
      this.chatModel.onChange(() => this.onChatChange());
      this.ensureParentContacts();
    }
    if (owned && offerScreenPin && !this.screenPin) this.screenPin = 'setup';
    if (!owned) { this.opened = false; this.app = null; this.history = []; this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null; }
    this.syncUsage();
    this.changed();
  }
  open(): boolean {
    if (!this.owned || this.opened) return false;
    if (isScreenPinId(this.screenPin) && this.closedAt !== undefined && this.clock() - this.closedAt >= SCREEN_LOCK_IDLE_MS) this.locked = true;
    this.opened = true;
    this.syncUsage();
    this.mailModel.deliverDue(this.epochClock());
    this.app = null;
    this.history = [];
    this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null;
    this.changed();
    return true;
  }
  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.closedAt = this.clock();
    this.syncUsage();
    this.app = null;
    this.history = [];
    this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null;
    this.changed();
  }
  home(): void {
    if (!this.opened || !this.app) return;
    this.app = null; this.history = []; this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null; this.changed();
  }
  launch(appId: string): boolean {
    const app = this.data.apps.find(item => item.id === appId);
    this.syncUsage();
    if (!this.opened || this.locked || !app || !this.appAvailable(app) || (app.requiresNetwork && !this.networkAllowed) ||
        !app.screens.some(screen => screen.id === app.startScreenId)) return false;
    this.app = app;
    this.history = [app.startScreenId];
    this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null;
    this.changed();
    return true;
  }
  navigate(screenId: string): boolean {
    this.syncUsage();
    const current = this.currentScreen;
    if (!this.opened || !this.app || (this.app.requiresNetwork && !this.networkAllowed) ||
        (this.app.id === 'class-puzzle' && !this.appHasAccount('class-puzzle')) ||
        !current?.links.some(link => link.screenId === screenId) ||
        !this.app.screens.some(screen => screen.id === screenId)) return false;
    this.history.push(screenId);
    if (this.app.id === 'settings' && screenId === SOFTWARE_UPDATE_SCREEN && this.updateState) this.updateState.checked = true;
    this.changed();
    return true;
  }
  openNotification(id: string): boolean {
    const notice = this.notifications.find(item => item.id === id);
    const app = this.data.apps.find(item => item.id === notice?.appId);
    this.syncUsage();
    if (!this.opened || this.locked || !notice || !app || !this.appAvailable(app) || (app.requiresNetwork && !this.networkAllowed) ||
        !app.screens.some(screen => screen.id === app.startScreenId) ||
        !app.screens.some(screen => screen.id === notice.screenId)) return false;
    this.app = app;
    this.chatThread = null; this.mailOpen = null; this.webModel.reset(); this.webReturn = null;
    this.history = notice.screenId === app.startScreenId ? [app.startScreenId] : [app.startScreenId, notice.screenId];
    this.changed();
    return true;
  }
  back(): void {
    if (!this.opened) return;
    if (!this.app) { this.close(); return; }
    if (this.app.id === 'messages' && this.chatThread) { this.chatThread = null; this.changed(); return; }
    if (this.app.id === 'mail' && this.mailOpen) { this.mailOpen = null; this.changed(); return; }
    if (this.app.id === 'web') {
      if (this.webReturn && this.webModel.historyDepth <= 2) {
        const target = this.webReturn;
        if (this.launch(target.kind === 'chat' ? 'messages' : 'mail')) {
          if (target.kind === 'chat') this.openChatThread(target.id); else this.openMail(target.id);
        } else this.home();
        return;
      }
      if (this.webModel.back()) { this.changed(); return; }
    }
    if (this.history.length > 1) this.history.pop();
    else { this.app = null; this.history = []; }
    this.changed();
  }

  openChatThread(id: string): boolean {
    if (!this.opened || this.app?.id !== 'messages' || !this.chatThreads.some(thread => thread.id === id)) return false;
    this.chatThread = id;
    if (this.chatModel.markRead(id) === 0) this.changed();
    return true;
  }

  sendChat(text: string, options: { defaultReply?: boolean } = {}): PhoneChatResult {
    if (!this.opened || this.app?.id !== 'messages' || !this.chatThread) return { ok: false, reason: 'not-open' };
    this.syncUsage();
    if (!this.networkAllowed) return { ok: false, reason: 'network-unavailable' };
    return this.chatModel.sendMessage(this.chatThread, text, this.epochClock(), options.defaultReply);
  }

  openMail(id: string): boolean {
    if (!this.opened || this.app?.id !== 'mail' || !this.mailModel.get(id)) return false;
    this.mailOpen = id;
    if (!this.mailModel.markRead(id)) this.changed();
    return true;
  }

  /** 実際の受信メールにあるリンクだけを、ゲーム内Webで開く。戻ると元のメールへ戻る。 */
  openMailLink(href: string): boolean {
    this.syncUsage();
    const mail = this.currentMail;
    const web = this.data.apps.find(app => app.id === 'web');
    if (!this.opened || this.app?.id !== 'mail' || !mail?.links.some(link => link.href === href) ||
        !web || !this.networkAllowed || !web.screens.some(screen => screen.id === web.startScreenId)) return false;
    this.webModel.reset(); this.webReturn = null;
    if (!this.webModel.open(href)) return false;
    this.webReturn = { kind: 'mail', id: mail.id };
    this.app = web;
    this.history = [web.startScreenId];
    this.mailOpen = null;
    this.changed();
    return true;
  }

  openChatLink(messageId: string, href: string): boolean {
    this.syncUsage();
    const threadId = this.chatThread;
    const message = threadId && this.chatModel.messages(threadId).find(item => item.id === messageId);
    const web = this.data.apps.find(app => app.id === 'web');
    if (!this.opened || this.app?.id !== 'messages' || !threadId || !message ||
        !chatWebLinks(message).some(link => link.href === href) || !web || !this.networkAllowed ||
        !web.screens.some(screen => screen.id === web.startScreenId)) return false;
    this.webModel.reset();
    if (!this.webModel.open(href)) return false;
    this.webReturn = { kind: 'chat', id: threadId };
    this.app = web;
    this.history = [web.startScreenId];
    this.chatThread = null;
    this.changed();
    return true;
  }

  /** Story-only contact exchange after a face-to-face interaction. */
  exchangeFriendContact(id: 'haru' | 'aoi'): boolean {
    if (!this.owned) return false;
    const friend = FRIEND_ACCOUNTS.find(item => item.id === id)!;
    const threadId = id === 'haru' ? 'friend' : 'aoi';
    if (this.chatThreads.some(thread => thread.id === threadId && thread.contact.id === friend.contactId && thread.contact.name === friend.name)) return false;
    if (!this.ensureChatThread(threadId, { id: friend.contactId, name: friend.name, icon: 'friend' })) return false;
    this.deliverChatMessage(threadId, {
      id: 'contact-exchanged-' + id, from: friend.contactId, atMs: this.epochClock(),
      text: id === 'haru' ? '追加できたね！ 今度の待ち合わせはトークで決めよう！' : '連絡先ありがとう！ また学校で話そうね。',
    });
    return true;
  }

  ensureChatThread(id: string, contact: Contact): boolean {
    return this.chatModel.ensureThread(id, contact);
  }

  webPurchase(address: string): WebOrderResult {
    this.syncUsage();
    const view = this.webView;
    if (!this.opened || this.app?.id !== 'web' || view.kind !== 'page' || view.address !== address || !this.webCommerce) {
      return { ok: false, message: '商品ページから注文してください。' };
    }
    if (!this.networkAllowed) return { ok: false, message: '通信残量がありません。' };
    return this.webCommerce.purchase(address);
  }

  /** Search the in-game pages. Refused without data, like opening the web app. */
  webSearch(query: string): boolean {
    this.syncUsage();
    if (!this.opened || this.app?.id !== 'web' || !this.networkAllowed || !this.webModel.search(query)) return false;
    this.changed();
    return true;
  }

  /** Follow a search result or page link to an in-game address. Never leaves the game. */
  webOpen(href: string): boolean {
    this.syncUsage();
    if (!this.opened || this.app?.id !== 'web' || !this.networkAllowed || !this.webModel.open(href)) return false;
    this.changed();
    return true;
  }

  /** Future in-game events can deliver mail; it arrives even while the phone is closed. */
  deliverMail(mail: IncomingMail): MailResult {
    const isNewOffer = this.owned && mail.id === SOFTWARE_UPDATE_MAIL_ID && !this.updateState;
    if (isNewOffer) this.updateState = { status: 'available', checked: false };
    const result = this.mailModel.deliver(mail);
    if (isNewOffer && !result.ok) {
      if (result.reason === 'duplicate-id') this.changed();
      else this.updateState = undefined;
    }
    return result;
  }

  /** Future in-game events can deliver local data without exposing mutable state. */
  deliverChatMessage(threadId: string, message: IncomingMessage): ChatResult {
    return this.chatModel.deliverMessage(threadId, message);
  }
}
