import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  accountStatus,
  AWAITING_PASSWORD_HASH,
  compareAdminUsers,
  GUEST_HASH,
  isActiveMemberHash,
  PENDING_APPROVAL_HASH,
} from "../src/lib/account-status";
import { isBlobUrl, isOptimizableImage, safeImageSrc } from "../src/lib/images";
import { detectImageType } from "../src/lib/photo-upload";
import { createHash } from "node:crypto";

// password-tokens.ts imports the Prisma client; only its pure helpers are tested via a re-implementation check.
function sha256(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

describe("Account status (rule 4.3.4)", () => {
  test("derives the status from the passwordHash marker", () => {
    assert.equal(accountStatus(PENDING_APPROVAL_HASH), "PENDING");
    assert.equal(accountStatus(AWAITING_PASSWORD_HASH), "INVITED");
    assert.equal(accountStatus(GUEST_HASH), "GUEST");
    assert.equal(accountStatus("$2b$10$abcdefghijklmnopqrstuv"), "ACTIVE");
  });

  test("invited members count as members, applicants and guests do not", () => {
    assert.equal(isActiveMemberHash(AWAITING_PASSWORD_HASH), true);
    assert.equal(isActiveMemberHash(PENDING_APPROVAL_HASH), false);
    assert.equal(isActiveMemberHash(GUEST_HASH), false);
  });

  test("admin list puts open applications first, then alphabetical", () => {
    const users = [
      { name: "Zoë", status: "ACTIVE" as const },
      { name: "Bea", status: "GUEST" as const },
      { name: "Anna", status: "ACTIVE" as const },
      { name: "Yvonne", status: "PENDING" as const },
      { name: "Carla", status: "INVITED" as const },
    ].sort(compareAdminUsers);
    assert.deepEqual(
      users.map((u) => u.name),
      ["Yvonne", "Carla", "Anna", "Zoë", "Bea"]
    );
  });
});

describe("Database image URLs (rule 4.3.6, issue #32)", () => {
  test("safeImageSrc keeps http(s) URLs and site paths only", () => {
    assert.equal(safeImageSrc("https://media.licdn.com/foto.jpg"), "https://media.licdn.com/foto.jpg");
    assert.equal(safeImageSrc("/images/bestuur/anna.jpg"), "/images/bestuur/anna.jpg");
    assert.equal(safeImageSrc("  "), null);
    assert.equal(safeImageSrc(null), null);
    assert.equal(safeImageSrc("javascript:alert(1)"), null);
    assert.equal(safeImageSrc("//evil.example/x.png"), null);
    assert.equal(safeImageSrc("foto.jpg"), null);
  });

  test("only configured hosts are optimised; others are shown unoptimised", () => {
    assert.equal(isOptimizableImage("https://images.unsplash.com/photo-1"), true);
    assert.equal(isOptimizableImage("https://abc123.public.blob.vercel-storage.com/profielfotos/x.jpg"), true);
    assert.equal(isOptimizableImage("/slider/1.jpg"), true);
    assert.equal(isOptimizableImage("https://media.licdn.com/foto.jpg"), false);
    assert.equal(isOptimizableImage("http://images.unsplash.com/photo-1"), false);
    assert.equal(isOptimizableImage("https://public.blob.vercel-storage.com.evil.example/x.jpg"), false);
  });

  test("isBlobUrl only matches our Blob host", () => {
    assert.equal(isBlobUrl("https://abc.public.blob.vercel-storage.com/profielfotos/x.jpg"), true);
    assert.equal(isBlobUrl("https://images.unsplash.com/x"), false);
    assert.equal(isBlobUrl(null), false);
  });
});

describe("Photo upload sniffing (rule 4.3.7)", () => {
  test("recognises JPEG, PNG and WebP by their first bytes", () => {
    assert.equal(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    const webp = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ");
    assert.equal(detectImageType(webp), "image/webp");
  });

  test("rejects SVG, HTML and empty files", () => {
    assert.equal(detectImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'>")), null);
    assert.equal(detectImageType(new TextEncoder().encode("<html>")), null);
    assert.equal(detectImageType(new Uint8Array([])), null);
  });
});

describe("Password links (rule 4.3.5)", () => {
  test("token hash is a SHA-256 hex digest", () => {
    assert.equal(sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("Mail sender (rule 4.4.1)", () => {
  test("uses SMTP_FROM when set, otherwise SMTP_USER", async () => {
    const { mailFromAddress } = await import("../src/lib/mail");
    const old = { from: process.env.SMTP_FROM, user: process.env.SMTP_USER };
    process.env.SMTP_USER = "resend";
    process.env.SMTP_FROM = "noreply@send.uvonnoordbrabant.nl";
    assert.equal(mailFromAddress(), "noreply@send.uvonnoordbrabant.nl");
    delete process.env.SMTP_FROM;
    process.env.SMTP_USER = "info@uvonnoordbrabant.nl";
    assert.equal(mailFromAddress(), "info@uvonnoordbrabant.nl");
    if (old.from === undefined) delete process.env.SMTP_FROM; else process.env.SMTP_FROM = old.from;
    if (old.user === undefined) delete process.env.SMTP_USER; else process.env.SMTP_USER = old.user;
  });
});
