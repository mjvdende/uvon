import { NextResponse } from "next/server";
import { mailFromAddress } from "@/lib/mail";
import prisma from "@/lib/db";
import { checkRateLimit, getClientIp, RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";
import { createMollieClient } from "@mollie/api-client";
import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/escape-html";
import { getServerSession } from "next-auth";
import type { User } from "@prisma/client";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import {
  isActiveMemberHash,
  MEMBER_EMAIL_USE_LOGIN_MESSAGE,
  MEMBER_LOGIN_REQUIRED_MESSAGE,
} from "@/lib/account-status";
import { countOccupiedSeats, EVENT_FULL_MESSAGE, hasCapacityLimit } from "@/lib/capacity";
import { isMockPaymentAllowed, isValidMollieKey, PAYMENT_UNAVAILABLE_MESSAGE } from "@/lib/payments";

export async function POST(request: Request) {
  try {
    // Rate limit per client IP (FEATURES.md rule 4.1.8)
    if (!(await checkRateLimit(RATE_LIMITS.register, getClientIp(request.headers)))) {
      return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, { status: 429 });
    }

    const body = await request.json();
    const { eventId, isMember, name, email, phone, companyName } = body;

    // Validate request
    if (!eventId || (!isMember && (!name || !email || !phone))) {
      return NextResponse.json({ error: "Alle verplichte velden moeten worden ingevuld." }, { status: 400 });
    }

    // Fetch the event
    const event = await prisma.event.findUnique({
      where: { id: eventId },
    });

    // Draft (unpublished) events cannot be registered for (issue #22)
    if (!event || !event.published) {
      return NextResponse.json({ error: "Bijeenkomst niet gevonden." }, { status: 404 });
    }

    const today = new Date(new Date().setHours(0, 0, 0, 0));
    if (event.date < today) {
      return NextResponse.json({ error: "Deze bijeenkomst heeft al plaatsgevonden." }, { status: 400 });
    }

    // Resolve the account (rule 4.2.9). Members must be logged in: the session decides who
    // is registered, never an e-mail address from the request body.
    let existingUser: User | null;
    if (isMember) {
      const session = await getServerSession(authOptions);
      existingUser = session?.user?.id
        ? await prisma.user.findUnique({ where: { id: session.user.id } })
        : null;
      if (!existingUser || !isActiveMemberHash(existingUser.passwordHash)) {
        return NextResponse.json({ error: MEMBER_LOGIN_REQUIRED_MESSAGE }, { status: 401 });
      }
    } else {
      // Guest: reuse an earlier guest record or pending applicant, but never an active member
      existingUser = await prisma.user.findUnique({
        where: { email },
      });
      if (existingUser && isActiveMemberHash(existingUser.passwordHash)) {
        return NextResponse.json({ error: MEMBER_EMAIL_USE_LOGIN_MESSAGE }, { status: 409 });
      }
    }

    // Capacity pre-check (rule 4.2.8) before creating any guest account.
    // The authoritative check runs again inside the transaction below.
    if (hasCapacityLimit(event.maxParticipants)) {
      const occupied = await countOccupiedSeats(prisma, event.id, existingUser?.id);
      if (occupied >= event.maxParticipants) {
        return NextResponse.json({ error: EVENT_FULL_MESSAGE }, { status: 409 });
      }
    }

    let targetUserId = existingUser?.id ?? "";

    if (!existingUser) {
      // Guest registration without an account: create an inactive guest record
      const guest = await prisma.user.create({
        data: {
          email,
          passwordHash: "GUEST_USER_NO_PASSWORD",
          name,
          companyName: companyName || null,
          businessSector: "Gast",
          description: `Gastregistratie voor telefoonnummer: ${phone}`,
          role: "MEMBER",
        },
      });
      targetUserId = guest.id;
    }

    // Check, replace and create the registration in one transaction that locks
    // the event row, so concurrent sign-ups cannot both take the last seat.
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${event.id} FOR UPDATE`;

      const existingRegistration = await tx.registration.findUnique({
        where: {
          userId_eventId: {
            userId: targetUserId,
            eventId,
          },
        },
      });

      if (existingRegistration?.status === "PAID") {
        return { error: "Je bent al aangemeld en de betaling is reeds voltooid.", status: 400 } as const;
      }

      if (hasCapacityLimit(event.maxParticipants)) {
        const occupied = await countOccupiedSeats(tx, event.id, targetUserId);
        if (occupied >= event.maxParticipants) {
          return { error: EVENT_FULL_MESSAGE, status: 409 } as const;
        }
      }

      // A pending or failed registration of this user is replaced
      if (existingRegistration) {
        await tx.registration.delete({
          where: { id: existingRegistration.id },
        });
      }

      const created = await tx.registration.create({
        data: {
          userId: targetUserId,
          eventId,
          status: event.price === 0 ? "PAID" : "PENDING",
        },
        include: {
          user: true,
        },
      });
      return { registration: created } as const;
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const { registration } = result;

    // If event is free, directly complete the registration and return success
    if (event.price === 0) {
      // Send confirmation email
      await sendConfirmationEmail(registration.user.name, registration.user.email, event.title, event.location, event.date);
      return NextResponse.json({ success: true, message: "Aanmelding succesvol voltooid." });
    }

    // If event is paid, configure Mollie payment
    const mollieApiKey = process.env.MOLLIE_API_KEY;
    const appUrl = process.env.NEXTAUTH_URL 
      || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") 
      || "http://localhost:3000";

    if (isValidMollieKey(mollieApiKey)) {
      try {
        const mollieClient = createMollieClient({ apiKey: mollieApiKey });

        const payment = await mollieClient.payments.create({
          amount: {
            currency: "EUR",
            value: event.price.toFixed(2),
          },
          description: `UVON Noord-Brabant: ${event.title}`,
          redirectUrl: `${appUrl}/evenementen/${event.id}?payment=success`,
          webhookUrl: `${appUrl}/api/events/webhook`,
          metadata: {
            registrationId: registration.id,
          },
        });

        // Save Mollie payment ID in the registration
        await prisma.registration.update({
          where: { id: registration.id },
          data: {
            molliePaymentId: payment.id,
          },
        });

        return NextResponse.json({ success: true, paymentUrl: payment.getCheckoutUrl() });
      } catch (err) {
        // Never fall back to the mock checkout on a Mollie error: that would allow free "payments".
        console.error("Mollie API error while creating payment:", err);
        return failRegistration(registration.id);
      }
    }

    // No usable Mollie key. In production this is a configuration error: refuse instead of simulating.
    if (!isMockPaymentAllowed()) {
      console.error("MOLLIE_API_KEY missing or invalid in production; paid registration refused.");
      return failRegistration(registration.id);
    }

    // Local development only: use the simulated mock checkout.
    console.warn("Mollie API key missing. Running in MOCK payment mode (development only).");
    const mockPaymentUrl = `${appUrl}/api/events/register/mock-checkout?id=${registration.id}`;

    await prisma.registration.update({
      where: { id: registration.id },
      data: {
        molliePaymentId: `mock_tr_${registration.id}`,
      },
    });

    return NextResponse.json({ success: true, paymentUrl: mockPaymentUrl });
  } catch (error) {
    console.error("Error registering for event:", error);
    return NextResponse.json(
      { error: "Er is een serverfout opgetreden bij de inschrijving." },
      { status: 500 }
    );
  }
}

// Marks a paid registration as FAILED when no payment could be started.
async function failRegistration(registrationId: string) {
  await prisma.registration.update({
    where: { id: registrationId },
    data: { status: "FAILED" },
  });
  return NextResponse.json({ error: PAYMENT_UNAVAILABLE_MESSAGE }, { status: 503 });
}

// Mail confirmation helper
async function sendConfirmationEmail(name: string, email: string, eventTitle: string, location: string, date: Date) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASSWORD) {
    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: Number(SMTP_PORT) === 465,
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASSWORD,
        },
      });

      const formattedDate = date.toLocaleDateString("nl-NL", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      await transporter.sendMail({
        from: `"UVON Noord-Brabant" <${mailFromAddress()}>`,
        to: email,
        subject: `Bevestiging aanmelding: ${eventTitle}`,
        text: `Beste ${name},\n\nJe bent succesvol aangemeld voor de bijeenkomst "${eventTitle}".\n\nDetails:\nDatum: ${formattedDate}\nLocatie: ${location}\n\nWe kijken uit naar je komst!\n\nMet vriendelijke groet,\nBestuur UVON Noord-Brabant`,
        html: `
          <h3>Aanmeldingsbevestiging bijeenkomst</h3>
          <p>Beste <strong>${escapeHtml(name)}</strong>,</p>
          <p>Je bent succesvol aangemeld voor de bijeenkomst:</p>
          <blockquote style="font-size: 16px; font-weight: bold; color: #270d36; padding: 10px; border-left: 4px solid #ead5ff; background: #f9f6fc; margin: 15px 0;">
            ${escapeHtml(eventTitle)}
          </blockquote>
          <p><strong>Datum:</strong> ${escapeHtml(formattedDate)}</p>
          <p><strong>Locatie:</strong> ${escapeHtml(location)}</p>
          <br/>
          <p>We kijken uit naar je komst!</p>
          <br/>
          <p>Met vriendelijke groet,</p>
          <p><strong>Bestuur UVON Noord-Brabant</strong></p>
        `,
      });
      console.log(`Confirmation email sent to ${email}`);
    } catch (err) {
      console.error("Failed to send confirmation email:", err);
    }
  } else {
    console.log(`[MOCK EMAIL SENT] To: ${email} | Subject: Bevestiging aanmelding: ${eventTitle}`);
  }
}
