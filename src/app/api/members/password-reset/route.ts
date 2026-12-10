import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { accountStatus } from "@/lib/account-status";
import { sendPasswordResetMail, sendWelcomeMail } from "@/lib/member-mails";
import { createPasswordToken } from "@/lib/password-tokens";
import { checkRateLimit, getClientIp, RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";

const RESET_REQUESTED_MESSAGE =
  "Als dit e-mailadres bij een lid hoort, ontvang je binnen enkele minuten een e-mail met een link om je wachtwoord in te stellen.";

/**
 * POST: "Wachtwoord vergeten" (FEATURES.md rule 4.3.5). Body: { email }.
 * Always answers with the same message, so it does not reveal which addresses are members.
 */
export async function POST(request: Request) {
  try {
    if (!(await checkRateLimit(RATE_LIMITS.passwordResetIp, getClientIp(request.headers)))) {
      return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, { status: 429 });
    }

    const body = await request.json();
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    if (!email || !email.includes("@") || email.length > 254) {
      return NextResponse.json({ error: "Vul een geldig e-mailadres in." }, { status: 400 });
    }

    if (!(await checkRateLimit(RATE_LIMITS.passwordResetEmail, email))) {
      // Same answer as success: do not reveal anything about the address.
      return NextResponse.json({ success: true, message: RESET_REQUESTED_MESSAGE });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true, passwordHash: true },
    });

    if (user) {
      const status = accountStatus(user.passwordHash);
      try {
        if (status === "ACTIVE") {
          const token = await createPasswordToken(user.id, "RESET");
          await sendPasswordResetMail(user, token);
        } else if (status === "INVITED") {
          // Approved but never set a password: send a fresh welcome link instead.
          const token = await createPasswordToken(user.id, "WELCOME");
          await sendWelcomeMail(user, token);
        }
      } catch (error) {
        console.error("Password reset mail failed:", error);
      }
    }

    return NextResponse.json({ success: true, message: RESET_REQUESTED_MESSAGE });
  } catch (error) {
    console.error("Password reset request error:", error);
    return NextResponse.json({ error: "Er is een serverfout opgetreden." }, { status: 500 });
  }
}
