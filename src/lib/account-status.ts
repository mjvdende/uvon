/** passwordHash marker for membership applicants awaiting board approval (cannot log in). */
export const PENDING_APPROVAL_HASH = "DEACTIVATED_PENDING_APPROVAL";

/** passwordHash marker for guest event registrants (no login, not members). */
export const GUEST_HASH = "GUEST_USER_NO_PASSWORD";

/**
 * passwordHash marker for approved members who have not set a password yet (FEATURES.md rule 4.3.4).
 * They are members (shown in the directory) but cannot log in until they use the link in the welcome mail
 * or "wachtwoord vergeten".
 */
export const AWAITING_PASSWORD_HASH = "APPROVED_AWAITING_PASSWORD";

export type AccountStatus = "PENDING" | "INVITED" | "ACTIVE" | "GUEST";

/** Derives the account status from the stored passwordHash (or marker). */
export function accountStatus(passwordHash: string): AccountStatus {
  if (passwordHash === PENDING_APPROVAL_HASH) return "PENDING";
  if (passwordHash === GUEST_HASH) return "GUEST";
  if (passwordHash === AWAITING_PASSWORD_HASH) return "INVITED";
  return "ACTIVE";
}

const STATUS_ORDER: Record<AccountStatus, number> = { PENDING: 0, INVITED: 1, ACTIVE: 2, GUEST: 3 };

/** Admin list order: open applications first, then invited, members and guests; alphabetical within each group. */
export function compareAdminUsers(
  a: { status: AccountStatus; name: string },
  b: { status: AccountStatus; name: string }
): number {
  return STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, "nl");
}

/** True for a real, approved account (not a pending applicant and not a guest record). */
export function isActiveMemberHash(passwordHash: string): boolean {
  return passwordHash !== PENDING_APPROVAL_HASH && passwordHash !== GUEST_HASH;
}

export const MEMBER_LOGIN_REQUIRED_MESSAGE = "Log in om je als lid aan te melden.";
export const MEMBER_EMAIL_USE_LOGIN_MESSAGE =
  "Dit e-mailadres hoort bij een lidmaatschap. Log in om je als lid aan te melden.";

export const PENDING_LOGIN_MESSAGE = "Uw lidmaatschapsaccount is nog in afwachting van goedkeuring door het bestuur.";
export const AWAITING_PASSWORD_LOGIN_MESSAGE =
  "Je hebt nog geen wachtwoord ingesteld. Gebruik de link in de welkomstmail, of kies 'Wachtwoord vergeten'.";

/** Minimum length for any password set by an admin or a member (FEATURES.md rule 4.3.2). */
export const MIN_PASSWORD_LENGTH = 12;
export const PASSWORD_TOO_SHORT_MESSAGE = `Het wachtwoord moet minimaal ${MIN_PASSWORD_LENGTH} tekens bevatten.`;
