// Outgoing email. The API only knows this interface. This session ships two senders that
// never leave the machine; a real provider (Resend) is added in step 7, after Luke approves.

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
