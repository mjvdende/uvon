import { getServerSession, type Session } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import prisma from "@/lib/db";
import { accountStatus, type AccountStatus } from "@/lib/account-status";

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

  if (!dbUser || dbUser.role !== "ADMIN" || accountStatus(dbUser.passwordHash) !== "ACTIVE") {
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
  boardFunction: true,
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
  boardFunction: string | null;
  role: "MEMBER" | "ADMIN";
  passwordHash: string;
};

export type AdminUser = Omit<SelectedUser, "passwordHash"> & { isPending: boolean; status: AccountStatus };

/** Strips the password hash and replaces it with the derived status (FEATURES.md rule 4.3.4). */
export function toAdminUser(user: SelectedUser): AdminUser {
  const { passwordHash, ...rest } = user;
  const status = accountStatus(passwordHash);
  return { ...rest, isPending: status === "PENDING", status };
}

export { compareAdminUsers } from "@/lib/account-status";
