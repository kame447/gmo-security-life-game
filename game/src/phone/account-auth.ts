/** In-game identity only. No actual mail account, service, network or biometric data. */
export const GAME_MAIL_ADDRESS = 'player@life-mail.example';
export const EMAIL_CODE_TTL_MS = 5 * 60_000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

export type AppLoginResult = 'authenticated' | 'code-sent' | 'invalid' | 'unavailable';
export type CodeResult = 'verified' | 'invalid' | 'restart';
type Challenge = { code: string; expiresAt: number; attempts: number; mailId: string };

/** Runtime-only challenges. Reloading invalidates unfinished sign-ins; retained mail cannot authenticate by itself. */
export class EmailLoginCodes<Service extends string> {
  private readonly pending = new Map<Service, Challenge>();
  private sequence = 0;
  constructor(private readonly random: () => number = Math.random) {}
  has(service: Service): boolean { return this.pending.has(service); }
  cancel(service: Service): void { this.pending.delete(service); }

  issue(service: Service, now: number): { code: string; mailId: string } {
    const code = String(Math.floor(this.random() * 1_000_000)).padStart(6, '0');
    const mailId = `login-code-${service}-${now.toString(36)}-${++this.sequence}-${Math.floor(this.random() * 2 ** 32).toString(36)}`;
    this.pending.set(service, { code, expiresAt: now + EMAIL_CODE_TTL_MS, attempts: 0, mailId });
    return { code, mailId };
  }

  verify(service: Service, code: string, now: number): CodeResult {
    const challenge = this.pending.get(service);
    if (!challenge || now >= challenge.expiresAt) {
      this.cancel(service);
      return 'restart';
    }
    if (code === challenge.code) {
      this.cancel(service);
      return 'verified';
    }
    if (++challenge.attempts >= EMAIL_CODE_MAX_ATTEMPTS) {
      this.cancel(service);
      return 'restart';
    }
    return 'invalid';
  }
}

/** Comparison of game-only password tokens across services, not real password security. */
export function reusedPasswordServices<T extends string>(accounts: Readonly<Partial<Record<T, { token: string }>>>): T[] {
  const groups = new Map<string, T[]>();
  for (const [service, account] of Object.entries(accounts) as [T, { token: string } | undefined][]) {
    if (!account) continue;
    const services = groups.get(account.token) ?? [];
    services.push(service);
    groups.set(account.token, services);
  }
  return [...groups.values()].filter(services => services.length > 1).flat();
}
