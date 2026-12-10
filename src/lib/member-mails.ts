import { escapeHtml } from "@/lib/escape-html";
import { appBaseUrl, sendMail } from "@/lib/mail";
import { passwordSetupPath } from "@/lib/password-tokens";

interface Recipient {
  name: string;
  email: string;
}

function wrapHtml(body: string): string {
  return `<div style="font-family: Arial, sans-serif; max-width: 560px; color: #270d36; line-height: 1.5;">${body}<p style="margin-top: 32px; font-size: 12px; color: #888;">UVON Noord-Brabant</p></div>`;
}

function button(url: string, label: string): string {
  return `<p style="margin: 24px 0;"><a href="${escapeHtml(url)}" style="background: #270d36; color: #fff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: bold;">${escapeHtml(label)}</a></p><p style="font-size: 12px; color: #666;">Werkt de knop niet? Kopieer deze link in je browser:<br/>${escapeHtml(url)}</p>`;
}

/** Welcome mail after approval (or when the board adds a member without a password). Returns true when sent. */
export async function sendWelcomeMail(user: Recipient, token: string): Promise<boolean> {
  const url = `${appBaseUrl()}${passwordSetupPath(token)}`;
  return sendMail({
    to: user.email,
    subject: "Welkom bij UVON Noord-Brabant: stel je wachtwoord in",
    text: `Beste ${user.name},\n\nWelkom bij UVON Noord-Brabant! Je lidmaatschap is goedgekeurd door het bestuur.\n\nStel via deze link je wachtwoord in (7 dagen geldig):\n${url}\n\nDaarna kun je inloggen op ${appBaseUrl()}/leden/login met je e-mailadres.\n\nHartelijke groet,\nHet bestuur van UVON Noord-Brabant`,
    html: wrapHtml(
      `<h2 style="font-family: Arial, sans-serif;">Welkom bij UVON Noord-Brabant!</h2>
       <p>Beste ${escapeHtml(user.name)},</p>
       <p>Je lidmaatschap is goedgekeurd door het bestuur. Stel via de knop hieronder je wachtwoord in. De link is 7 dagen geldig.</p>
       ${button(url, "Wachtwoord instellen")}
       <p>Daarna log je in met je e-mailadres (${escapeHtml(user.email)}) en kun je je profiel en foto aanvullen.</p>
       <p>Hartelijke groet,<br/>Het bestuur van UVON Noord-Brabant</p>`
    ),
  });
}

/** "Wachtwoord vergeten" mail. Returns true when sent. */
export async function sendPasswordResetMail(user: Recipient, token: string): Promise<boolean> {
  const url = `${appBaseUrl()}${passwordSetupPath(token)}`;
  return sendMail({
    to: user.email,
    subject: "Nieuw wachtwoord instellen voor UVON Noord-Brabant",
    text: `Beste ${user.name},\n\nJe hebt gevraagd om een nieuw wachtwoord. Stel het in via deze link (1 uur geldig):\n${url}\n\nHeb je dit niet zelf gevraagd? Dan kun je deze mail negeren; je wachtwoord blijft ongewijzigd.\n\nUVON Noord-Brabant`,
    html: wrapHtml(
      `<p>Beste ${escapeHtml(user.name)},</p>
       <p>Je hebt gevraagd om een nieuw wachtwoord voor de ledenomgeving van UVON Noord-Brabant. De link is 1 uur geldig.</p>
       ${button(url, "Nieuw wachtwoord instellen")}
       <p>Heb je dit niet zelf gevraagd? Dan kun je deze mail negeren; je wachtwoord blijft ongewijzigd.</p>`
    ),
  });
}

/** Polite rejection of a membership application. Returns true when sent. */
export async function sendRejectionMail(user: Recipient): Promise<boolean> {
  return sendMail({
    to: user.email,
    subject: "Je aanvraag voor het lidmaatschap van UVON Noord-Brabant",
    text: `Beste ${user.name},\n\nDank je wel voor je interesse in UVON Noord-Brabant. Het bestuur heeft je aanvraag bekeken en kan je op dit moment helaas geen lidmaatschap aanbieden. Je gegevens zijn verwijderd.\n\nHeb je vragen? Neem gerust contact met ons op via ${appBaseUrl()}/contact.\n\nHartelijke groet,\nHet bestuur van UVON Noord-Brabant`,
    html: wrapHtml(
      `<p>Beste ${escapeHtml(user.name)},</p>
       <p>Dank je wel voor je interesse in UVON Noord-Brabant. Het bestuur heeft je aanvraag bekeken en kan je op dit moment helaas geen lidmaatschap aanbieden. Je gegevens zijn verwijderd.</p>
       <p>Heb je vragen? Neem gerust <a href="${escapeHtml(`${appBaseUrl()}/contact`)}">contact</a> met ons op.</p>
       <p>Hartelijke groet,<br/>Het bestuur van UVON Noord-Brabant</p>`
    ),
  });
}
