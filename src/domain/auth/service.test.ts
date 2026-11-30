import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { AuthDomainService, KEYCLOAK_ADMIN_ROLE } from "./service";

const domain = new AuthDomainService();

test("registration trims and lowercases the email and requires a 12-character password", () => {
  assert.deepEqual(
    domain.parseRegistration({ fullName: "  Alex Rivera ", email: " ALEX@Example.COM ", password: "twelve-chars" }),
    { fullName: "Alex Rivera", email: "alex@example.com", password: "twelve-chars" },
  );
  const invalid = [
    { fullName: "Alex", email: "alex@example.com", password: "eleven-char" },
    { fullName: "   ", email: "alex@example.com", password: "a-long-password" },
    { fullName: "x".repeat(201), email: "alex@example.com", password: "a-long-password" },
    { fullName: "Alex", email: "not-an-email", password: "a-long-password" },
    { fullName: "Alex", email: `${"a".repeat(310)}@example.com`, password: "a-long-password" },
    { email: "alex@example.com", password: "a-long-password" },
  ];
  for (const raw of invalid) assert.throws(() => domain.parseRegistration(raw), z.ZodError, JSON.stringify(raw));
});

test("registration does not trim passwords", () => {
  assert.equal(domain.parseRegistration({ fullName: "Alex", email: "a@example.com", password: "  spaced pw  " }).password, "  spaced pw  ");
});

test("login parsing normalizes the email and returns null instead of throwing", () => {
  assert.deepEqual(domain.parseLogin({ email: " Alex@Example.com", password: "x" }), { email: "alex@example.com", password: "x" });
  assert.equal(domain.parseLogin({ email: "alex@example.com" }), null);
  assert.equal(domain.parseLogin({ email: "nope", password: "x" }), null);
  assert.equal(domain.parseLogin(null), null);
  assert.equal(domain.parseLogin("alex@example.com"), null);
});

test("Keycloak claims become a normalized identity whose role comes from the realm role", () => {
  const claims = { subject: "kc-1", email: " Kim@Example.com ", emailVerified: true, fullName: " Kim ", roles: ["offline_access"] };
  assert.deepEqual(domain.parseIdentity(claims), { subject: "kc-1", email: "kim@example.com", emailVerified: true, fullName: "Kim", role: "user" });
  assert.equal(domain.parseIdentity({ ...claims, roles: [KEYCLOAK_ADMIN_ROLE, "other"] })?.role, "admin");
});

test("malformed optional Keycloak claims fall back to safe defaults", () => {
  const identity = domain.parseIdentity({ subject: "kc-1", email: "kim@example.com", emailVerified: "true", fullName: 42, roles: "greenquote-admin" });
  assert.deepEqual(identity, { subject: "kc-1", email: "kim@example.com", emailVerified: false, fullName: "kim@example.com", role: "user" });
  assert.equal(domain.parseIdentity({ subject: "kc-1", email: "kim@example.com", fullName: "   " })?.fullName, "kim@example.com", "a blank name falls back to the email");
  assert.equal(domain.parseIdentity({ subject: "kc-1", email: "kim@example.com", fullName: "x".repeat(201) })?.fullName, "kim@example.com");
});

test("Keycloak claims without a subject or a usable email are refused", () => {
  assert.equal(domain.parseIdentity({ subject: "", email: "kim@example.com" }), null);
  assert.equal(domain.parseIdentity({ email: "kim@example.com" }), null);
  assert.equal(domain.parseIdentity({ subject: "kc-1" }), null);
  assert.equal(domain.parseIdentity({ subject: "kc-1", email: "kim" }), null);
});
