import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, safeHttpUrl } from "../src/lib/escape-html";
import { PENDING_APPROVAL_HASH } from "../src/lib/account-status";

test("escapeHtml neutralises HTML in user input", () => {
  assert.equal(
    escapeHtml(`<a href="https://evil.example">Klik</a> & 'x'`),
    "&lt;a href=&quot;https://evil.example&quot;&gt;Klik&lt;/a&gt; &amp; &#39;x&#39;"
  );
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(null), "");
});

test("safeHttpUrl only allows http(s) links", () => {
  assert.equal(safeHttpUrl("https://uvonnoordbrabant.nl"), "https://uvonnoordbrabant.nl/");
  assert.equal(safeHttpUrl("javascript:alert(1)"), "");
  assert.equal(safeHttpUrl("data:text/html,hi"), "");
  assert.equal(safeHttpUrl("geen url"), "");
  assert.equal(safeHttpUrl(undefined), "");
});

test("toAdminUser never exposes the password hash", async () => {
  process.env.POSTGRES_PRISMA_URL ||= "postgresql://user:pass@localhost:5432/test";
  const { toAdminUser } = await import("../src/lib/admin-auth");
  const base = {
    id: "1",
    name: "Test",
    email: "test@example.com",
    companyName: null,
    businessSector: null,
    website: null,
    linkedin: null,
    boardFunction: null,
    role: "MEMBER" as const,
  };

  const active = toAdminUser({ ...base, passwordHash: "$2b$10$abcdefghijklmnopqrstuv" });
  assert.equal("passwordHash" in active, false);
  assert.equal(active.isPending, false);

  const pending = toAdminUser({ ...base, passwordHash: PENDING_APPROVAL_HASH });
  assert.equal("passwordHash" in pending, false);
  assert.equal(pending.isPending, true);
});

test("isActiveMemberHash excludes applicants and guests (rule 4.2.9)", async () => {
  const { isActiveMemberHash, GUEST_HASH } = await import("../src/lib/account-status");
  assert.equal(isActiveMemberHash("$2b$10$abcdefghijklmnopqrstuv"), true);
  assert.equal(isActiveMemberHash(PENDING_APPROVAL_HASH), false);
  assert.equal(isActiveMemberHash(GUEST_HASH), false);
});
