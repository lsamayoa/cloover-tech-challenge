import assert from "node:assert/strict";
import test from "node:test";
import { IdentityProviderError } from "@/domain/auth/identity-provider";
import { ApplicationError } from "@/domain/shared/errors";
import { clearTransactionCookie, loginErrorFor, loginErrorMessage, readTransaction, redirectToLogin, transactionCookie } from "@/server/keycloak";

const http = new Request("http://localhost:3000/api/auth/keycloak/start");
const https = new Request("https://greenquote.example/api/auth/keycloak/start");
const transaction = { state: "s1", nonce: "n1", codeVerifier: "v1" };
const cookieHeader = (setCookie: string) => `other=1; ${setCookie.split(";")[0]}`;

test("the transaction cookie round-trips and is scoped to the Keycloak routes", () => {
  const cookie = transactionCookie(transaction, http);
  assert.match(cookie, /^gq_oidc=[A-Za-z0-9_-]+; HttpOnly; SameSite=Lax; Path=\/api\/auth\/keycloak; Max-Age=600$/);
  assert.ok(transactionCookie(transaction, https).endsWith("; Secure"));
  assert.deepEqual(readTransaction(cookieHeader(cookie)), transaction);
  assert.equal(clearTransactionCookie(http), "gq_oidc=; HttpOnly; SameSite=Lax; Path=/api/auth/keycloak; Max-Age=0");
});

test("a missing or tampered transaction cookie reads as none", () => {
  const encode = (value: unknown) => `gq_oidc=${Buffer.from(JSON.stringify(value)).toString("base64url")}`;
  assert.equal(readTransaction(null), null);
  assert.equal(readTransaction("other=1"), null);
  assert.equal(readTransaction("gq_oidc="), null);
  assert.equal(readTransaction("gq_oidc=%%%not-base64"), null);
  assert.equal(readTransaction(`gq_oidc=${Buffer.from("{not json").toString("base64url")}`), null);
  assert.equal(readTransaction(encode({ state: "s1", nonce: "n1" })), null);
  assert.equal(readTransaction(encode({ ...transaction, state: "" })), null);
  assert.equal(readTransaction(encode([transaction])), null);
});

test("login error codes map to messages, and only listed codes do", () => {
  assert.equal(loginErrorMessage("keycloak_cancelled"), "Keycloak sign-in was cancelled.");
  assert.equal(loginErrorMessage("account_exists"), "An account with this email already exists; sign in with your password.");
  for (const value of ["__proto__", "constructor", "hasOwnProperty", "", undefined, ["keycloak_failed"], 1]) {
    assert.equal(loginErrorMessage(value), undefined, String(value));
  }
});

test("callback failures map to the login error the page explains", () => {
  assert.equal(loginErrorFor(new IdentityProviderError("KEYCLOAK_CANCELLED")), "keycloak_cancelled");
  assert.equal(loginErrorFor(new IdentityProviderError("KEYCLOAK_FAILED")), "keycloak_failed");
  assert.equal(loginErrorFor(new ApplicationError(409, "ACCOUNT_EXISTS", "x")), "account_exists");
  assert.equal(loginErrorFor(new ApplicationError(401, "KEYCLOAK_FAILED", "x")), "keycloak_failed");
  assert.equal(loginErrorFor(new Error("database down")), null, "unexpected failures are not disguised as sign-in errors");
  assert.equal(loginErrorFor("boom"), null);
});

test("redirectToLogin sends the error code and any cookies", () => {
  const response = redirectToLogin(http, "keycloak_unavailable", [clearTransactionCookie(http)]);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "http://localhost:3000/login?error=keycloak_unavailable");
  assert.equal(response.headers.getSetCookie().length, 1);
});
