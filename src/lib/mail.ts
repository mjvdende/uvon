import nodemailer from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sender address for all mails. SMTP_FROM when set (needed for services such as Resend or Brevo,
 * whose SMTP login is not an e-mail address), otherwise SMTP_USER (FEATURES.md rule 4.4.1).
 */
export function mailFromAddress(): string {
  return process.env.SMTP_FROM || process.env.SMTP_USER || "";
}

/** True when SMTP is configured, so mails are really sent instead of logged. */
export function isSmtpConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env;
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASSWORD);
}

/**
 * Sends a mail through SMTP. Without SMTP settings the mail is logged as
 * "[MOCK EMAIL SENT]" and the function returns false (AGENTS.md §5.D).
 * Returns true when the mail was handed to the SMTP server.
 */
export async function sendMail(message: MailMessage): Promise<boolean> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD) {
    console.log(`[MOCK EMAIL SENT] To: ${message.to} | Subject: ${message.subject}`);
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });

  await transporter.sendMail({
    from: `"UVON Noord-Brabant" <${mailFromAddress()}>`,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  return true;
}

/** Public base URL of the site, used for links in e-mails. */
export function appBaseUrl(): string {
  const url =
    process.env.NEXTAUTH_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";
  return url.replace(/\/+$/, "");
}
