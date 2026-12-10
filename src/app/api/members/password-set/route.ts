import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import prisma from "@/lib/db";
import { accountStatus, MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE } from "@/lib/account-status";
import { findValidToken, INVALID_TOKEN_MESSAGE } from "@/lib/password-tokens";
import { checkRateLimit, getClientIp, RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";

/** POST: set a password with a one-time link (FEATURES.md rule 4.3.5). Body: { token, password }. */
export async function POST(request: Request) {
  try {
    if (!(await checkRateLimit(RATE_LIMITS.passwordSet, getClientIp(request.headers)))) {
      return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, { status: 429 });
    }

    const body = await request.json();
    const token = typeof body?.token === "string" ? body.token : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json({ error: PASSWORD_TOO_SHORT_MESSAGE }, { status: 400 });
    }

    const record = await findValidToken(token);
    const status = record ? accountStatus(record.user.passwordHash) : null;
    if (!record || (status !== "ACTIVE" && status !== "INVITED")) {
      return NextResponse.json({ error: INVALID_TOKEN_MESSAGE }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.passwordToken.deleteMany({ where: { userId: record.userId, usedAt: null } }),
    ]);

    console.log(`[Password Set] ${record.user.email} (${record.purpose})`);
    return NextResponse.json({ success: true, email: record.user.email });
  } catch (error) {
    console.error("Password set error:", error);
    return NextResponse.json({ error: "Er is een serverfout opgetreden." }, { status: 500 });
  }
}
