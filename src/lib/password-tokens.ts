import { createHash, randomBytes } from "node:crypto";
import type { PasswordTokenPurpose } from "@prisma/client";
import prisma from "@/lib/db";

/** How long a link stays valid (FEATURES.md rule 4.3.5). */
export const TOKEN_LIFETIME_MS: Record<PasswordTokenPurpose, number> = {
  WELCOME: 7 * 24 * 60 * 60 * 1000,
  RESET: 60 * 60 * 1000,
};

export const INVALID_TOKEN_MESSAGE =
  "Deze link is ongeldig of verlopen. Vraag via 'Wachtwoord vergeten' een nieuwe link aan.";

/** SHA-256 of the raw token. Only this hash is stored, so a database leak does not expose usable links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** A new random, URL-safe token (256 bits). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Creates a one-time token for the user and returns the raw token (to put in the mail link).
 * Earlier unused tokens of the user are invalidated, so only the newest link works.
 */
export async function createPasswordToken(userId: string, purpose: PasswordTokenPurpose): Promise<string> {
  const token = generateToken();
  await prisma.$transaction([
    prisma.passwordToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        purpose,
        expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS[purpose]),
      },
    }),
  ]);
  return token;
}

/** Returns the valid (unused, not expired) token record for a raw token, or null. */
export async function findValidToken(token: string) {
  if (!token || token.length > 200) return null;
  const record = await prisma.passwordToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, name: true, email: true, passwordHash: true } } },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) return null;
  return record;
}

/** Link to the page where the member sets a password. */
export function passwordSetupPath(token: string): string {
  return `/leden/wachtwoord-instellen?token=${encodeURIComponent(token)}`;
}
