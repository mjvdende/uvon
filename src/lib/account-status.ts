/** passwordHash marker for membership applicants awaiting board approval (cannot log in). */
export const PENDING_APPROVAL_HASH = "DEACTIVATED_PENDING_APPROVAL";

/** passwordHash marker for guest event registrants (no login, not members). */
export const GUEST_HASH = "GUEST_USER_NO_PASSWORD";

/** True for a real, approved account (not a pending applicant and not a guest record). */
export function isActiveMemberHash(passwordHash: string): boolean {
  return passwordHash !== PENDING_APPROVAL_HASH && passwordHash !== GUEST_HASH;
}

export const MEMBER_LOGIN_REQUIRED_MESSAGE = "Log in om je als lid aan te melden.";
export const MEMBER_EMAIL_USE_LOGIN_MESSAGE =
  "Dit e-mailadres hoort bij een lidmaatschap. Log in om je als lid aan te melden.";

/** Minimum length for any password set by an admin or a member (FEATURES.md rule 4.3.2). */
export const MIN_PASSWORD_LENGTH = 12;
export const PASSWORD_TOO_SHORT_MESSAGE = `Het wachtwoord moet minimaal ${MIN_PASSWORD_LENGTH} tekens bevatten.`;
