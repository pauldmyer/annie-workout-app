// Outgoing email. The API only knows this interface. Which sender runs is chosen by configuration
// (server/production.ts): Resend in production, the console in development and on trial versions,
// the in-memory outbox in tests. No test ever reaches Resend.

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  send(email: Email): Promise<void>;
}

/** `npm run dev`: prints the email (with the code or invite link) to the terminal. */
export class ConsoleEmailSender implements EmailSender {
  async send(email: Email) {
    console.log(`\n[email · not sent] to ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
  }
}

/** Tests and the dev outbox: keeps emails in memory so a test can read the code. */
export class MemoryOutbox implements EmailSender {
  sent: Email[] = [];
  constructor(private also?: EmailSender) {}
  async send(email: Email) {
    this.sent.push(email);
    if (this.sent.length > 200) this.sent.shift();
    await this.also?.send(email);
  }
  last(to?: string): Email | undefined {
    return [...this.sent].reverse().find((e) => !to || e.to === to);
  }
}

type PostOnly = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/**
 * Production: sends through Resend (resend.com), from a verified domain in Paul's account. The key
 * and the sender address come from Vercel's environment (RESEND_API_KEY, EMAIL_FROM); the email's
 * text (it holds sign-in codes) is never logged. `fetch` is injectable so tests never send.
 */
export class ResendEmailSender implements EmailSender {
  constructor(private readonly apiKey: string, private readonly from: string, private readonly fetchFn: PostOnly = fetch as unknown as PostOnly) {
    if (!apiKey) throw new Error('RESEND_API_KEY is missing');
    if (!/<[^@\s>]+@[^@\s>]+>$|^[^@\s]+@[^@\s]+$/.test(from.trim())) throw new Error('EMAIL_FROM must be an address, e.g. Annie <workouts@example.com>');
  }
  async send(email: Email) {
    let res: Awaited<ReturnType<PostOnly>>;
    try {
      res = await this.fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: this.from, to: [email.to], subject: email.subject, text: email.text }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (e) {
      throw new Error(`Resend not reachable: ${(e as Error).message}`);
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Resend refused the email (${res.status}): ${detail}`);
    }
  }
}
