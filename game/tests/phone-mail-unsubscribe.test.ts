import { describe, expect, it } from 'vitest';
import { AMBIENT_MAIL } from '../src/data/mail-ambient';
import { MailModel } from '../src/phone/mail/model';
import { parseMailSave } from '../src/phone/mail/codec';
import type { MailContent } from '../src/phone/mail/types';

const notice = (id: string, delayMs: number, extra = {}) => ({ id, from: 'まちの本屋', fromAddress: 'news@town-books.example', subject: 'お知らせ', body: '本文', authentication: 'pass' as const, newsletter: true as const, delayMs, ...extra });
const content: MailContent = { initialMessages: [], scheduled: [
  notice('n-1', 0), notice('n-2', 1000), notice('n-other', 0, { from: '本町役場', fromAddress: 'news@honmachi.example' }),
  { id: 'story-1', from: 'まちの本屋', fromAddress: 'news@town-books.example', subject: 'ストーリー', body: '本文', authentication: 'pass', delayMs: 1000 },
  { id: 'spam-1', from: '特典', fromAddress: 'offer@life-prize.invalid', subject: '特典', body: '本文', authentication: 'fail', newsletter: true, delayMs: 0 },
] };
const fresh = () => { const mail = new MailModel(content); mail.advance(0); mail.deliverDue(10); return mail; };

describe('mail unsubscribe', () => {
  it('marks only legitimate notices and campaigns in the catalog', () => {
    const marked = AMBIENT_MAIL.filter(mail => mail.newsletter);
    expect(marked.length).toBeGreaterThan(0);
    for (const mail of marked) expect(mail.authentication).toBe('pass');
    for (const mail of AMBIENT_MAIL.filter(item => item.authentication !== 'pass')) expect(mail.newsletter).toBeUndefined();
  });

  it('never keeps the mark on mail whose authentication is not pass', () => {
    const mail = fresh();
    expect(mail.get('spam-1')?.newsletter).toBeUndefined();
    expect(mail.unsubscribe('spam-1')).toBe(false);
    expect(mail.get('story-1')?.newsletter).toBeUndefined();
    expect(mail.unsubscribe('story-1')).toBe(false);
    expect(mail.unsubscribed).toEqual([]);
  });

  it('stops future mail from that sender only, keeps what already arrived and read state', () => {
    const mail = fresh();
    mail.markRead('n-1'); mail.toggleStar('n-1');
    expect(mail.list().map(item => item.id).sort()).toEqual(['n-1', 'n-other', 'spam-1']);
    expect(mail.unsubscribe('n-1')).toBe(true);
    expect(mail.unsubscribed).toEqual(['news@town-books.example']);
    expect(mail.get('n-1')).toMatchObject({ read: true, starred: true });
    mail.advance(5000); mail.deliverDue(20);
    // n-2 (same sender, newsletter) is dropped; the story mail from the same address still arrives.
    expect(mail.list().map(item => item.id).sort()).toEqual(['n-1', 'n-other', 'spam-1', 'story-1']);
    expect(mail.deliver({ id: 'n-3', from: 'まちの本屋', fromAddress: 'news@town-books.example', subject: 's', body: 'b', authentication: 'pass', newsletter: true, atMs: 30 }))
      .toEqual({ ok: false, reason: 'unsubscribed' });
    expect(mail.deliver({ id: 'n-4', from: 'まちの本屋', fromAddress: 'news@town-books.example', subject: 's', body: 'b', atMs: 30 }).ok).toBe(true);
  });

  it('resumes delivery and persists across save and load, tolerating old saves', () => {
    const mail = fresh();
    mail.unsubscribe('n-1');
    const loaded = new MailModel(content, JSON.parse(JSON.stringify(mail.save())));
    expect(loaded.unsubscribed).toEqual(['news@town-books.example']);
    expect(loaded.resume('news@town-books.example')).toBe(true);
    expect(loaded.unsubscribed).toEqual([]);
    expect(loaded.save().unsubscribed).toBeUndefined();
    expect(loaded.resume('news@town-books.example')).toBe(false);
    const old = parseMailSave({ v: 1, messages: [], pending: [] }, content);
    expect(old.unsubscribed).toBeUndefined();
  });

  it('restores the mark on mail saved before it existed, without touching state', () => {
    const old = { v: 1, messages: [{ id: 'n-1', from: 'まちの本屋', fromAddress: 'news@town-books.example', to: '', subject: 'お知らせ', body: '本文', links: [], authentication: 'pass', atMs: 5, read: true, starred: true, folder: 'archive' }], pending: [] };
    const save = parseMailSave(old, content);
    expect(save.messages[0]).toMatchObject({ newsletter: true, read: true, starred: true, folder: 'archive', atMs: 5 });
  });
});
