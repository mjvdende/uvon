import type { Prisma } from "@prisma/client";

/**
 * Event capacity rules (FEATURES.md rule 4.2.6).
 *
 * A seat is occupied by a PAID registration, or by a PENDING registration
 * created less than SEAT_HOLD_MINUTES ago (payment in progress).
 */
export const SEAT_HOLD_MINUTES = 30;

type RegistrationCounter = {
  registration: {
    count(args: { where: Prisma.RegistrationWhereInput }): Promise<number>;
  };
};

/** `null` or `0` means unlimited capacity. */
export function hasCapacityLimit(maxParticipants: number | null | undefined): maxParticipants is number {
  return typeof maxParticipants === "number" && maxParticipants > 0;
}

export function seatHoldCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - SEAT_HOLD_MINUTES * 60 * 1000);
}

/** Prisma filter for registrations that occupy a seat. */
export function occupiedSeatsFilter(
  now: Date = new Date()
): Prisma.RegistrationWhereInput {
  return {
    OR: [{ status: "PAID" }, { status: "PENDING", createdAt: { gt: seatHoldCutoff(now) } }],
  };
}

export async function countOccupiedSeats(
  client: RegistrationCounter,
  eventId: string,
  excludeUserId?: string | null
): Promise<number> {
  return client.registration.count({
    where: {
      eventId,
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
      ...occupiedSeatsFilter(),
    },
  });
}

/** Seats left, or `null` when the event has no limit. Never negative. */
export function remainingSeats(maxParticipants: number | null | undefined, occupied: number): number | null {
  if (!hasCapacityLimit(maxParticipants)) return null;
  return Math.max(0, maxParticipants - occupied);
}

export const EVENT_FULL_MESSAGE = "Deze bijeenkomst is helaas volgeboekt.";
