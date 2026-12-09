import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import { isMockPaymentAllowed, isValidMollieKey } from "../src/lib/payments";
import { GET as mockGET, POST as mockPOST } from "../src/app/api/events/register/mock-checkout/route";

const env = process.env as Record<string, string | undefined>;
const originalNodeEnv = env.NODE_ENV;

afterEach(() => {
  env.NODE_ENV = originalNodeEnv;
});

describe("Payment helpers", () => {
  test("recognises both test_ and live_ Mollie keys", () => {
    assert.equal(isValidMollieKey("test_abc"), true);
    assert.equal(isValidMollieKey("live_abc"), true);
    assert.equal(isValidMollieKey(""), false);
    assert.equal(isValidMollieKey(undefined), false);
    assert.equal(isValidMollieKey("abc"), false);
  });

  test("mock payments are disabled in production", () => {
    env.NODE_ENV = "production";
    assert.equal(isMockPaymentAllowed(), false);
    env.NODE_ENV = "development";
    assert.equal(isMockPaymentAllowed(), true);
  });
});

describe("Mock checkout (/api/events/register/mock-checkout) in production", () => {
  test("GET returns 404", async () => {
    env.NODE_ENV = "production";
    const res = await mockGET(new Request("http://localhost:3000/api/events/register/mock-checkout?id=any"));
    assert.equal(res.status, 404);
  });

  test("POST returns 404 and does not mark anything paid", async () => {
    env.NODE_ENV = "production";
    const body = new FormData();
    body.set("registrationId", "any");
    body.set("status", "paid");
    const res = await mockPOST(
      new Request("http://localhost:3000/api/events/register/mock-checkout", { method: "POST", body })
    );
    assert.equal(res.status, 404);
  });
});
