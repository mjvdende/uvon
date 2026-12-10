import NextAuth, { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import prisma from "@/lib/db";
import bcrypt from "bcrypt";
import {
  AWAITING_PASSWORD_HASH,
  AWAITING_PASSWORD_LOGIN_MESSAGE,
  GUEST_HASH,
  PENDING_APPROVAL_HASH,
  PENDING_LOGIN_MESSAGE,
} from "@/lib/account-status";
import { checkRateLimit, getClientIp, LOGIN_RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Vul a.u.b. zowel uw e-mailadres als wachtwoord in.");
        }

        // Brute-force protection (FEATURES.md rule 4.1.8): limit per client IP and per e-mail address.
        const ipAllowed = await checkRateLimit(RATE_LIMITS.loginIp, getClientIp(req?.headers));
        const emailAllowed = await checkRateLimit(RATE_LIMITS.loginEmail, credentials.email);
        if (!ipAllowed || !emailAllowed) {
          throw new Error(LOGIN_RATE_LIMITED_MESSAGE);
        }

        // Fetch user from DB
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });

        // Verify user exists and check for deactivated state
        if (!user) {
          throw new Error("Ongeldig e-mailadres of wachtwoord.");
        }

        if (user.passwordHash === PENDING_APPROVAL_HASH) {
          throw new Error(PENDING_LOGIN_MESSAGE);
        }

        if (user.passwordHash === AWAITING_PASSWORD_HASH) {
          throw new Error(AWAITING_PASSWORD_LOGIN_MESSAGE);
        }

        if (user.passwordHash === GUEST_HASH) {
          throw new Error("Ongeldig e-mailadres of wachtwoord.");
        }

        // Verify password
        const isValidPassword = await bcrypt.compare(credentials.password, user.passwordHash);

        if (!isValidPassword) {
          throw new Error("Ongeldig e-mailadres of wachtwoord.");
        }

        // Return user fields for token
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        if (token.id) session.user.id = token.id;
        if (token.role) session.user.role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: "/leden/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  // No hard-coded fallback: this repository is public, so a default secret would let anyone
  // forge session tokens. NextAuth refuses to run in production without NEXTAUTH_SECRET and
  // generates a temporary secret in development.
  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
export default handler;
