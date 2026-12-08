import { isChatId, isChatTime } from '../chat/codec';
import { cleanMailFilter, cleanMailText, parseMailSave } from './codec';
import type { IncomingMail, MailContent, MailFilter, MailFolder, MailMessage, MailResult, MailSave } from './types';

/** Pure local inbox: no network, global clock, timers or UI selection. */
export class MailModel {
  private state: MailSave;
  /** Pending delays as of the last arrival; saves stay identical between arrivals. */
  private checkpoint: MailSave['pending'];
  private readonly content: MailContent;
  private readonly listeners = new Set<() => void>();
  private readonly arrivals = new Set<(mail: MailMessage) => void>();

  constructor(content: MailContent, saved?: unknown) {
    this.content = structuredClone(content);
    this.state = parseMailSave(saved, this.content);
    this.checkpoint = structuredClone(this.state.pending);
  }
  /** Newest first. */
  list(): MailMessage[] { return structuredClone(this.state.messages).reverse(); }
  get(id: string): MailMessage | null { return structuredClone(this.state.messages.find(mail => mail.id === id) ?? null); }
  get unreadCount(): number { return this.state.messages.filter(mail => !mail.read && !mail.folder).length; }
  get filters(): MailFilter[] { return structuredClone(this.state.filters ?? []); }
  get notifications(): boolean { return this.state.notifications !== false; }
  /** Sender addresses (lower-case) whose future newsletters are stopped. */
  get unsubscribed(): string[] { return [...(this.state.unsubscribed ?? [])]; }
  private stopped(mail: { newsletter?: true; fromAddress: string }): boolean {
    return !!mail.newsletter && !!this.state.unsubscribed?.includes(mail.fromAddress.toLowerCase());
  }
  /** Only for mail marked as a legitimate newsletter. Received mail stays; pending mail from that sender is dropped. */
  unsubscribe(id: string): boolean {
    const mail = this.state.messages.find(item => item.id === id);
    const address = mail?.fromAddress.toLowerCase();
    const list = this.state.unsubscribed ?? [];
    if (!mail?.newsletter || !address || list.includes(address) || list.length >= 30) return false;
    this.state.unsubscribed = [...list, address];
    this.state.pending = this.state.pending.filter(item => !(item.newsletter && item.fromAddress.toLowerCase() === address));
    this.checkpoint = this.checkpoint.filter(item => !(item.newsletter && item.fromAddress.toLowerCase() === address));
    this.changed(); return true;
  }
  resume(address: string): boolean {
    const list = this.state.unsubscribed ?? [];
    if (!list.includes(address)) return false;
    const rest = list.filter(item => item !== address);
    if (rest.length) this.state.unsubscribed = rest; else delete this.state.unsubscribed;
    this.changed(); return true;
  }
  private changed(): void { for (const listener of this.listeners) listener(); }
  setNotifications(enabled: boolean): void {
    if (enabled === this.notifications) return;
    if (enabled) delete this.state.notifications; else this.state.notifications = false;
    this.changed();
  }
  setFilter(index: number | null, raw: MailFilter): boolean {
    const filter = cleanMailFilter(raw);
    const filters = this.state.filters ?? [];
    if (!filter || (index === null ? filters.length >= 30 : !Number.isInteger(index) || index < 0 || index >= filters.length)) return false;
    if (index === null) filters.push(filter); else filters[index] = filter;
    this.state.filters = filters; this.changed(); return true;
  }
  removeFilter(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= (this.state.filters?.length ?? 0)) return false;
    this.state.filters!.splice(index, 1);
    if (!this.state.filters!.length) delete this.state.filters;
    this.changed(); return true;
  }
  setFolder(id: string, folder: MailFolder): boolean {
    const mail = this.state.messages.find(item => item.id === id);
    if (!mail || (mail.folder ?? 'inbox') === folder) return false;
    if (folder === 'inbox') delete mail.folder; else mail.folder = folder;
    this.changed(); return true;
  }
  toggleStar(id: string): boolean {
    const mail = this.state.messages.find(item => item.id === id);
    if (!mail) return false;
    if (mail.starred) delete mail.starred; else mail.starred = true;
    this.changed(); return true;
  }
  private applyFilters(mail: MailMessage): void {
    const normalize = (text: string) => text.normalize('NFKC').toLowerCase();
    const address = normalize(mail.fromAddress), domain = address.split('@')[1] ?? '';
    const filter = this.state.filters?.find(rule => {
      if (rule.field === 'address') return address === rule.value;
      if (rule.field === 'domain') return domain === rule.value || domain.endsWith('.' + rule.value);
      return normalize(rule.field === 'sender' ? mail.from + ' ' + address : mail.subject).includes(rule.value);
    });
    if (filter) mail.folder = filter.folder;
  }
  save(): MailSave { return parseMailSave({ ...this.state, pending: this.checkpoint }, this.content); }
  /** Emitted after delivery and reads, not on every countdown decrement. */
  onChange(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  /** Emitted once per newly received mail, after onChange. */
  onArrive(listener: (mail: MailMessage) => void): () => void { this.arrivals.add(listener); return () => this.arrivals.delete(listener); }
  private bounded(): void { this.state = parseMailSave(this.state, this.content); }
  private received(mails: MailMessage[]): void {
    this.bounded();
    this.checkpoint = structuredClone(this.state.pending);
    for (const listener of this.listeners) listener();
    for (const mail of mails) for (const listener of this.arrivals) listener(structuredClone(mail));
  }

  /** Event entry point. IDs deduplicate retained and pending mail. */
  deliver(incoming: IncomingMail): MailResult {
    if (!incoming || !isChatId(incoming.id) || !isChatTime(incoming.atMs)) return { ok: false, reason: 'invalid-mail' };
    const text = cleanMailText(incoming as unknown as Record<string, unknown>);
    if (!text) return { ok: false, reason: 'empty-text' };
    if (this.state.messages.some(mail => mail.id === incoming.id) || this.state.pending.some(mail => mail.id === incoming.id)) {
      return { ok: false, reason: 'duplicate-id' };
    }
    if (this.stopped(text)) return { ok: false, reason: 'unsubscribed' };
    const mail: MailMessage = { id: incoming.id, ...text, atMs: incoming.atMs, read: false };
    this.applyFilters(mail);
    this.state.messages.push(mail);
    this.received([mail]);
    return { ok: true, mail: structuredClone(mail) };
  }

  /** Count down active play time only; call with 0 while paused or hidden. Mail that comes due waits for deliverDue(). */
  advance(elapsedPlayingMs: number): void {
    if (!Number.isFinite(elapsedPlayingMs) || elapsedPlayingMs < 0) return;
    for (const mail of this.state.pending) mail.remainingMs = Math.max(0, mail.remainingMs - elapsedPlayingMs);
  }

  /**
   * Deliver mail whose play time has run out. Callers use discrete moments (area change, opening the phone),
   * never a frame or save, so a save and the reload after it always see the same inbox.
   */
  deliverDue(atMs: number): number {
    if (!isChatTime(atMs)) return 0;
    const delivered: MailMessage[] = [];
    const pending = this.state.pending;
    this.state.pending = [];
    for (const mail of pending) {
      if (mail.remainingMs > 0) { this.state.pending.push(mail); continue; }
      const { remainingMs: _, ...text } = mail;
      if (this.stopped(text)) continue;
      const message: MailMessage = { ...text, atMs, read: false };
      this.applyFilters(message);
      this.state.messages.push(message);
      delivered.push(message);
    }
    if (delivered.length) this.received(delivered);
    return delivered.length;
  }

  markRead(id: string, read = true): boolean {
    const mail = this.state.messages.find(item => item.id === id);
    if (!mail || mail.read === read) return false;
    mail.read = read;
    for (const listener of this.listeners) listener();
    return true;
  }
}
