import { test, describe } from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import {
  countOccupiedSeats,
  hasCapacityLimit,
  occupiedSeatsFilter,
  remainingSeats,
  seatHoldCutoff,
  SEAT_HOLD_MINUTES,
} from "../src/lib/capacity";

describe("Event capacity rules (FEATURES.md 4.2.8)", () => {
  test("null and 0 mean unlimited capacity", () => {
    assert.equal(hasCapacityLimit(null), false);
    assert.equal(hasCapacityLimit(undefined), false);
    assert.equal(hasCapacityLimit(0), false);
    assert.equal(hasCapacityLimit(40), true);
  });

  test("remaining seats never go negative and are null without a limit", () => {
    assert.equal(remainingSeats(null, 10), null);
    assert.equal(remainingSeats(40, 35), 5);
    assert.equal(remainingSeats(40, 40), 0);
    assert.equal(remainingSeats(40, 42), 0);
  });

  test("PAID and recent PENDING registrations occupy a seat", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    assert.equal(seatHoldCutoff(now).getTime(), now.getTime() - SEAT_HOLD_MINUTES * 60_000);
    assert.deepEqual(occupiedSeatsFilter(now), {
      OR: [{ status: "PAID" }, { status: "PENDING", createdAt: { gt: new Date("2026-12-09T11:30:00Z") } }],
    });
  });

  test("countOccupiedSeats excludes the registering user's own registration", async () => {
    let captured: Prisma.RegistrationWhereInput | undefined;
    const fake = {
      registration: {
        count: async ({ where }: { where: Prisma.RegistrationWhereInput }) => {
          captured = where;
          return 3;
        },
      },
    };
    assert.equal(await countOccupiedSeats(fake, "evt-1", "user-1"), 3);
    assert.equal(captured?.eventId, "evt-1");
    assert.deepEqual(captured?.userId, { not: "user-1" });

    await countOccupiedSeats(fake, "evt-1");
    assert.equal(captured?.userId, undefined);
  });
});
