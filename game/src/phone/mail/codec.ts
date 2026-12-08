import { MAIL_PROTOTYPE } from '../../data/mail-prototype';
import { cleanChatText, isChatId, isChatTime } from '../chat/codec';
import { MAIL_LIMITS } from './limits';
import type { MailContent, MailFilter, MailLink, MailMessage, MailSave, MailText, PendingMail } from './types';

const record = (raw: unknown): Record<string, unknown> | undefined =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : undefined;
const list = (raw: unknown): unknown[] => Array.isArray(raw) ? raw : [];

/** Keep text literal (including '<' and '>'); DOM consumers must use textContent. Line breaks survive in the body. */
export function cleanMailBody(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let left = MAIL_LIMITS.bodyCodePoints;
  const lines: string[] = [];
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    if (left <= 0) break;
    const clean = cleanChatText(line, left);
    lines.push(clean);
    left -= [...clean].length;
  }
  return lines.join('\n').trim();
}

export function mailSaveBytes(save: MailSave): number {
  return new TextEncoder().encode(JSON.stringify(save)).length;
}

function defaultRaw(content: MailContent): MailSave {
  return { v: 1, ...(content.catalogVersion ? { catalogVersion: content.catalogVersion } : {}), messages: content.initialMessages as MailMessage[], pending: content.scheduled.map(({ delayMs, ...mail }) => ({
    ...mail, remainingMs: delayMs,
  })) as PendingMail[] };
}

/** Reserved names (RFC 2606) only, so game data can never point at a real mailbox or site. */
const reservedHost = /(^|\.)(example|test|invalid)$/i;

export function cleanMailAddress(raw: unknown): string {
  const value = cleanChatText(raw, MAIL_LIMITS.addressCodePoints + 1).trim();
  if ([...value].length > MAIL_LIMITS.addressCodePoints) return '';
  const match = /^[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/.exec(value);
  return match && reservedHost.test(match[1]) ? value : '';
}

export function cleanMailHref(raw: unknown): string {
  const value = cleanChatText(raw, MAIL_LIMITS.hrefCodePoints + 1).trim();
  if (!value || [...value].length > MAIL_LIMITS.hrefCodePoints || !URL.canParse(value)) return '';
  const url = new URL(value);
  return (url.protocol === 'https:' || url.protocol === 'http:') && reservedHost.test(url.hostname) ? url.href : '';
}

function cleanLinks(raw: unknown): MailLink[] {
  const links: MailLink[] = [];
  for (const candidate of list(raw)) {
    const value = record(candidate);
    const label = value ? cleanChatText(value.label, MAIL_LIMITS.linkLabelCodePoints).trim() : '';
    const href = value ? cleanMailHref(value.href) : '';
    if (label && href) links.push({ label, href });
    if (links.length >= MAIL_LIMITS.links) break;
  }
  return links;
}

/** Shared by saves, content and event delivery. Invalid addresses and links are dropped, not rejected. */
export function cleanMailText(value: Record<string, unknown>): MailText | undefined {
  const from = cleanChatText(value.from, MAIL_LIMITS.fromCodePoints).trim();
  const subject = cleanChatText(value.subject, MAIL_LIMITS.subjectCodePoints).trim();
  const body = cleanMailBody(value.body);
  if (!from || !body) return undefined;
  return { from, fromAddress: cleanMailAddress(value.fromAddress), to: cleanChatText(value.to, MAIL_LIMITS.toCodePoints).trim(),
    subject, body, links: cleanLinks(value.links),
    ...(value.authentication === 'pass' || value.authentication === 'fail' ? { authentication: value.authentication } : {}),
    ...(value.newsletter === true && value.authentication === 'pass' ? { newsletter: true as const } : {}) };
}

export function cleanMailFilter(raw: unknown): MailFilter | undefined {
  const input = record(raw);
  if (!input || (input.field !== 'sender' && input.field !== 'subject' && input.field !== 'domain' && input.field !== 'address') ||
      (input.folder !== 'archive' && input.folder !== 'spam' && input.folder !== 'trash')) return undefined;
  const value = cleanChatText(input.value, 72).trim().normalize('NFKC').toLowerCase();
  if (!value || (input.field === 'address' && !cleanMailAddress(value)) ||
      (input.field === 'domain' && !/^[a-z0-9.-]+$/.test(value))) return undefined;
  return { field: input.field, value, folder: input.folder };
}

/** Clock-free repair. Missing or broken saves start from the content's initial and scheduled mail. */
export function parseMailSave(raw: unknown, content: MailContent = MAIL_PROTOTYPE): MailSave {
  let source = record(raw);
  if (source?.v !== 1 || !Array.isArray(source.messages) || !Array.isArray(source.pending)) {
    source = defaultRaw(content) as unknown as Record<string, unknown>;
  }
  // Catalog v2 improves fictional ambient copy. Preserve IDs, dates, read state,
  // stars, folders and remaining delay; never rewrite event mail or import old mail again.
  const updates = content.catalogVersion === 2 && source.catalogVersion === 1
    ? new Map(content.scheduled.filter(mail => mail.id.startsWith('ambient-')).map(mail => [mail.id, mail]))
    : new Map<string, MailContent['scheduled'][number]>();
  // Saves from before the newsletter mark: take it from the catalog entry with the same ID and sender.
  const newsletters = new Map(content.scheduled.filter(mail => mail.newsletter).map(mail => [mail.id, mail.fromAddress]));
  const migrate = (value: Record<string, unknown> | undefined) => {
    const update = typeof value?.id === 'string' ? updates.get(value.id) : undefined;
    const migrated = update && update.fromAddress === value?.fromAddress
      ? { ...value, subject: update.subject, body: update.body } : value;
    return migrated && typeof migrated.id === 'string' && migrated.newsletter === undefined && newsletters.get(migrated.id) === migrated.fromAddress
      ? { ...migrated, newsletter: true } : migrated;
  };
  const ids = new Set<string>();
  const messages: MailMessage[] = [];
  for (const candidate of list(source.messages).slice(-MAIL_LIMITS.messages * 4)) {
    const value = migrate(record(candidate));
    const parts = value && cleanMailText(value);
    if (!value || !parts || !isChatId(value.id) || ids.has(value.id) || !isChatTime(value.atMs)) continue;
    messages.push({ id: value.id, ...parts, atMs: value.atMs, read: value.read === true,
      ...(value.folder === 'archive' || value.folder === 'spam' || value.folder === 'trash' ? { folder: value.folder } : {}),
      ...(value.starred === true ? { starred: true } : {}) });
    ids.add(value.id);
  }
  const pending: PendingMail[] = [];
  const pendingSource = [...list(source.pending)];
  if (content.catalogVersion && !source.catalogVersion) {
    for (const { delayMs, ...mail } of content.scheduled.filter(mail => mail.id.startsWith('ambient-'))) {
      pendingSource.push({ ...mail, remainingMs: delayMs });
    }
  }
  for (const candidate of pendingSource.slice(0, MAIL_LIMITS.pending)) {
    const value = migrate(record(candidate));
    const parts = value && cleanMailText(value);
    if (!value || !parts || !isChatId(value.id) || ids.has(value.id) ||
        typeof value.remainingMs !== 'number' || !Number.isFinite(value.remainingMs)) continue;
    pending.push({ id: value.id, ...parts, remainingMs: Math.min(MAIL_LIMITS.delayMs, Math.max(0, value.remainingMs)) });
    ids.add(value.id);
  }
  // Pending mail is small and fixed in number; drop the oldest received mail first to fit the byte budget.
  const filters = list(source.filters).slice(0, 30).map(cleanMailFilter).filter((filter): filter is MailFilter => !!filter);
  const unsubscribed = [...new Set(list(source.unsubscribed).slice(0, 30).map(address => cleanMailAddress(address).toLowerCase()).filter(Boolean))];
  const result: MailSave = { v: 1, messages, pending, ...(content.catalogVersion ? { catalogVersion: content.catalogVersion } : {}),
    ...(filters.length ? { filters } : {}), ...(unsubscribed.length ? { unsubscribed } : {}), ...(source.notifications === false ? { notifications: false } : {}) };
  while (result.messages.length && (result.messages.length > MAIL_LIMITS.messages || mailSaveBytes(result) > MAIL_LIMITS.saveBytes)) {
    const ambient = result.messages.findIndex(mail => mail.id.startsWith('ambient-') && !mail.starred);
    result.messages.splice(ambient >= 0 ? ambient : 0, 1);
  }
  while (result.pending.length && mailSaveBytes(result) > MAIL_LIMITS.saveBytes) result.pending.pop();
  return result;
}
