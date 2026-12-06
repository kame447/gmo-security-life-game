import { cleanChatText, isChatId, isChatTime, parseChatSave } from './codec';
import { CHAT_LIMITS } from './limits';
import { CHAT_SELF, type ChatApi, type ChatContent, type ChatMessage, type ChatReply, type ChatResult,
  type ChatSave, type ChatThreadContent, type ChatThreadSave, type ChatThreadSummary, type Contact, type IncomingMessage } from './types';

/** Pure local model: no network, global clock, timers, UI selection or input draft. */
export class ChatModel implements ChatApi {
  private state: ChatSave;
  private readonly content: ChatContent;
  private readonly listeners = new Set<() => void>();

  constructor(content: ChatContent, saved?: unknown) {
    this.content = structuredClone(content);
    this.state = parseChatSave(saved, this.content);
  }
  listThreads(): ChatThreadSummary[] {
    return this.state.threads.map(thread => ({
      id: thread.id,
      contact: structuredClone(this.state.contacts.find(contact => contact.id === thread.contactId)!),
      lastMessage: structuredClone(thread.messages.at(-1) ?? null),
      unreadCount: thread.messages.filter(message => message.from !== CHAT_SELF && !message.read).length,
    }));
  }
  messages(threadId: string): ChatMessage[] { return structuredClone(this.thread(threadId)?.messages ?? []); }
  // Fractional countdowns can grow the JSON number representation between visible
  // changes, so enforce the byte budget at export as well as message mutations.
  save(): ChatSave { return parseChatSave(this.state, this.content); }
  onChange(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { for (const listener of this.listeners) listener(); }
  private thread(id: string): ChatThreadSave | undefined { return this.state.threads.find(thread => thread.id === id); }
  private bounded(): void { this.state = parseChatSave(this.state, this.content); }

  /** Story contacts are added without replacing the player's existing conversations. */
  ensureThread(id: string, contact: Contact): boolean {
    const name = cleanChatText(contact.name, CHAT_LIMITS.nameCodePoints).trim();
    if (!isChatId(id) || !isChatId(contact.id) || contact.id === CHAT_SELF || !name) return false;
    const existing = this.thread(id);
    if (existing && existing.contactId !== contact.id) return false;
    const known = this.state.contacts.find(item => item.id === contact.id);
    const icon = isChatId(contact.icon) ? contact.icon : 'person';
    if (existing && known) {
      if (known.name !== name || known.icon !== icon) {
        Object.assign(known, { name, icon });
        this.changed();
      }
      return true;
    }
    if (this.state.threads.length >= CHAT_LIMITS.threads || (!known && this.state.contacts.length >= CHAT_LIMITS.contacts)) return false;
    if (!known) this.state.contacts.push({ id: contact.id, name, icon });
    this.state.threads.push({ id, contactId: contact.id, messages: [], pending: [], nextSequence: 1, replyCursor: 0 });
    this.bounded();
    this.changed();
    return !!this.thread(id);
  }

  sendMessage(threadId: string, text: string, atMs: number, defaultReply = true): ChatResult {
    const thread = this.thread(threadId);
    if (!thread) return { ok: false, reason: 'unknown-thread' };
    if (!isChatTime(atMs)) return { ok: false, reason: 'invalid-message' };
    const cleaned = cleanChatText(text);
    if (!cleaned.trim()) return { ok: false, reason: 'empty-text' };
    const content = this.content.threads.find(item => item.id === threadId && item.contactId === thread.contactId);
    const reply = defaultReply && content ? chooseChatReply(content, cleaned, thread.replyCursor) : undefined;
    const replyText = reply && cleanChatText(reply.text);
    const willReply = !!replyText?.trim();
    if (willReply && thread.pending.length >= CHAT_LIMITS.pendingPerThread) return { ok: false, reason: 'queue-full' };
    const needed = willReply ? 2 : 1;
    if (thread.nextSequence > Number.MAX_SAFE_INTEGER - needed) return { ok: false, reason: 'id-exhausted' };
    const message: ChatMessage = { id: `local-${thread.nextSequence++}`, from: CHAT_SELF, text: cleaned, atMs, read: true };
    thread.messages.push(message);
    if (willReply) {
      thread.pending.push({ id: `local-${thread.nextSequence++}`, from: thread.contactId, text: replyText!,
        remainingMs: typeof reply!.delayMs === 'number' && Number.isFinite(reply!.delayMs)
          ? Math.min(CHAT_LIMITS.replyDelayMs, Math.max(0, reply!.delayMs)) : 0 });
      thread.replyCursor++;
    }
    this.bounded();
    this.changed();
    return { ok: true, message: structuredClone(message) };
  }

  deliverMessage(threadId: string, incoming: IncomingMessage): ChatResult {
    const thread = this.thread(threadId);
    if (!thread) return { ok: false, reason: 'unknown-thread' };
    if (!incoming || !isChatId(incoming.id) || incoming.from !== thread.contactId || !isChatTime(incoming.atMs)) {
      return { ok: false, reason: 'invalid-message' };
    }
    const text = cleanChatText(incoming.text);
    if (!text.trim()) return { ok: false, reason: 'empty-text' };
    if (thread.messages.some(message => message.id === incoming.id) || thread.pending.some(reply => reply.id === incoming.id)) {
      return { ok: false, reason: 'duplicate-id' };
    }
    const message: ChatMessage = { id: incoming.id, from: incoming.from, text, atMs: incoming.atMs, read: false };
    thread.messages.push(message);
    this.bounded();
    this.changed();
    return { ok: true, message: structuredClone(message) };
  }

  advance(elapsedPlayingMs: number, atMs: number): number {
    if (!Number.isFinite(elapsedPlayingMs) || elapsedPlayingMs < 0 || !isChatTime(atMs)) return 0;
    let delivered = 0;
    for (const thread of this.state.threads) {
      const pending = thread.pending;
      thread.pending = [];
      for (const reply of pending) {
        reply.remainingMs = Math.max(0, reply.remainingMs - elapsedPlayingMs);
        if (reply.remainingMs > 0) thread.pending.push(reply);
        else {
          thread.messages.push({ id: reply.id, from: reply.from, text: reply.text, atMs, read: false });
          delivered++;
        }
      }
    }
    if (delivered) { this.bounded(); this.changed(); }
    return delivered;
  }

  markRead(threadId: string): number {
    const thread = this.thread(threadId);
    if (!thread) return 0;
    let count = 0;
    for (const message of thread.messages) {
      if (message.from !== CHAT_SELF && !message.read) { message.read = true; count++; }
    }
    if (count) this.changed();
    return count;
  }
}

const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

/**
 * Picks the reply for a sent text. Topic threads match keywords in priority order and fall back to general lines,
 * rotating with the saved reply cursor; other threads consume their ordered fixed replies.
 */
export function chooseChatReply(content: ChatThreadContent, text: string, cursor: number): ChatReply | undefined {
  if (!content.topics) return content.replies[cursor];
  const sent = normalize(text);
  const lines = content.topics.find(topic => topic.keywords.some(keyword => sent.includes(normalize(keyword))))?.replies
    ?? content.fallback ?? [];
  return lines.length ? { text: lines[cursor % lines.length], delayMs: content.topicDelayMs ?? 900 } : undefined;
}
