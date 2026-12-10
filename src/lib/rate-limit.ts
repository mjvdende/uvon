import prisma from "@/lib/db";

export interface RateLimitRule {
  /** Name of the protected action, part of the database key. */
  name: string;
  /** Maximum number of requests per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

/** Limits per action (FEATURES.md rule 4.1.8). */
export const RATE_LIMITS = {
  loginIp: { name: "login-ip", limit: 20, windowSeconds: 15 * 60 },
  loginEmail: { name: "login-email", limit: 5, windowSeconds: 15 * 60 },
  contact: { name: "contact", limit: 5, windowSeconds: 60 * 60 },
  apply: { name: "apply", limit: 3, windowSeconds: 60 * 60 },
  register: { name: "register", limit: 10, windowSeconds: 60 * 60 },
  passwordResetIp: { name: "password-reset-ip", limit: 10, windowSeconds: 60 * 60 },
  passwordResetEmail: { name: "password-reset-email", limit: 3, windowSeconds: 60 * 60 },
  passwordSet: { name: "password-set", limit: 10, windowSeconds: 15 * 60 },
  photoUpload: { name: "photo-upload", limit: 20, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

export const RATE_LIMITED_MESSAGE = "Te veel pogingen. Probeer het later opnieuw.";
export const LOGIN_RATE_LIMITED_MESSAGE = "Te veel inlogpogingen. Probeer het over 15 minuten opnieuw.";

type HeaderSource = Headers | Record<string, string | string[] | undefined> | undefined;

/** Best-effort client IP. On Vercel the first x-forwarded-for entry is set by the platform. */
export function getClientIp(headers: HeaderSource): string {
  const read = (name: string): string | undefined => {
    if (!headers) return undefined;
    if (headers instanceof Headers) return headers.get(name) ?? undefined;
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const forwarded = read("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || read("x-real-ip")?.trim() || "unknown";
}

/**
 * Counts one request for `identifier` under `rule` and returns true when it is allowed.
 *
 * Fixed window, stored in Postgres so it works across serverless instances. Fails open:
 * if the database call fails (e.g. the migration has not run yet) the request is allowed
 * and the error is logged, so rate limiting can never take the site down.
 */
export async function checkRateLimit(rule: RateLimitRule, identifier: string): Promise<boolean> {
  const key = `${rule.name}:${identifier.toLowerCase()}`;
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "windowStart")
      VALUES (${key}, 1, NOW())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimit"."windowStart" < NOW() - make_interval(secs => ${rule.windowSeconds})
          THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE
          WHEN "RateLimit"."windowStart" < NOW() - make_interval(secs => ${rule.windowSeconds})
          THEN NOW() ELSE "RateLimit"."windowStart" END
      RETURNING "count"`;

    // Occasionally remove stale counters so the table stays small.
    if (Math.random() < 0.01) {
      await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "windowStart" < NOW() - INTERVAL '1 day'`;
    }

    return Number(rows[0]?.count ?? 0) <= rule.limit;
  } catch (error) {
    console.error(`[RateLimit] check failed for ${rule.name}, allowing request:`, error);
    return true;
  }
}
