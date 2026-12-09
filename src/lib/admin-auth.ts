import { getServerSession, type Session } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import prisma from "@/lib/db";
import { GUEST_HASH, PENDING_APPROVAL_HASH } from "@/lib/account-status";

/**
 * Returns the session when the caller is an admin, otherwise null.
 *
 * The role in the JWT can be up to 30 days old, so the database is checked
 * as well: a board member who was removed or demoted loses access at once.
 */
export async function requireAdmin(): Promise<Session | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, passwordHash: true },
  });

  if (
    !dbUser ||
    dbUser.role !== "ADMIN" ||
    dbUser.passwordHash === PENDING_APPROVAL_HASH ||
    dbUser.passwordHash === GUEST_HASH
  ) {
    return null;
  }

  return session;
}

/** Fields of a user that may be sent to the admin dashboard. Never includes passwordHash. */
export const adminUserSelect = {
  id: true,
  name: true,
  email: true,
  companyName: true,
  businessSector: true,
  website: true,
  linkedin: true,
  role: true,
  passwordHash: true,
} as const;

type SelectedUser = {
  id: string;
  name: string;
  email: string;
  companyName: string | null;
  businessSector: string | null;
  website: string | null;
  linkedin: string | null;
  role: "MEMBER" | "ADMIN";
  passwordHash: string;
};

export type AdminUser = Omit<SelectedUser, "passwordHash"> & { isPending: boolean };

/** Strips the password hash and replaces it with the derived pending flag. */
export function toAdminUser(user: SelectedUser): AdminUser {
  const { passwordHash, ...rest } = user;
  return { ...rest, isPending: passwordHash === PENDING_APPROVAL_HASH };
}
