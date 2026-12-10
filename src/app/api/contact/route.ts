import { NextResponse } from "next/server";
import { mailFromAddress } from "@/lib/mail";
import nodemailer from "nodemailer";
import { checkRateLimit, getClientIp, RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";
import { escapeHtml } from "@/lib/escape-html";

export async function POST(request: Request) {
  try {
    // Rate limit per client IP (FEATURES.md rule 4.1.8)
    if (!(await checkRateLimit(RATE_LIMITS.contact, getClientIp(request.headers)))) {
      return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, { status: 429 });
    }

    const body = await request.json();
    const { name, email, subject, message } = body;

    // Simple validation
    if (!name || !email || !subject || !message) {
      return NextResponse.json({ error: "Alle verplichte velden moeten worden ingevuld." }, { status: 400 });
    }

    console.log(`[Contact Form Submission] From: ${name} <${email}> | Subject: ${subject}`);
    console.log(`Message: ${message}`);

    // Check if SMTP is configured in environment variables
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, CONTACT_EMAIL_TO } = process.env;

    if (SMTP_HOST && SMTP_USER && SMTP_PASSWORD) {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: Number(SMTP_PORT) === 465, // true for 465, false for other ports
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASSWORD,
        },
      });

      const mailOptions = {
        from: { name: `${String(name).replace(/[\r\n"<>]/g, "")} via UVON Website`, address: mailFromAddress() },
        replyTo: email,
        to: CONTACT_EMAIL_TO || "info@uvonnoordbrabant.nl",
        subject: `Contactformulier: ${subject}`,
        text: `Naam: ${name}\nE-mailadres: ${email}\nOnderwerp: ${subject}\n\nBericht:\n${message}`,
        html: `
          <h3>Nieuw bericht via het contactformulier</h3>
          <p><strong>Naam:</strong> ${escapeHtml(name)}</p>
          <p><strong>E-mailadres:</strong> ${escapeHtml(email)}</p>
          <p><strong>Onderwerp:</strong> ${escapeHtml(subject)}</p>
          <br/>
          <p><strong>Bericht:</strong></p>
          <p style="white-space: pre-line;">${escapeHtml(message)}</p>
        `,
      };

      await transporter.sendMail(mailOptions);
      console.log("Email sent successfully via Nodemailer.");
    } else {
      console.warn("SMTP configuration is missing. Logging email instead of sending.");
      // Simulating slight delay for user experience in mock mode
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    return NextResponse.json({ success: true, message: "Bericht succesvol verzonden." });
  } catch (error) {
    console.error("Error handling contact submission:", error);
    return NextResponse.json({ error: "Er is een serverfout opgetreden bij het verzenden van het bericht." }, { status: 500 });
  }
}
