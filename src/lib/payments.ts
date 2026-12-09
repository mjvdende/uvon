/**
 * Payment configuration helpers.
 * See FEATURES.md §2.1, §2.3 and §4.2 for the business rules.
 */

export const PAYMENT_UNAVAILABLE_MESSAGE =
  "Online betalen is op dit moment niet mogelijk. Probeer het later opnieuw of neem contact op met het bestuur.";

/** A Mollie key is usable when it is a test_ or live_ key. */
export function isValidMollieKey(key: string | undefined): key is string {
  return !!key && (key.startsWith("test_") || key.startsWith("live_"));
}

/** The simulated mock checkout may only be used outside production. */
export function isMockPaymentAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}
