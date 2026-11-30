import assert from "node:assert/strict";
import test from "node:test";
import { clearSessionCookie, cookieValue, sessionCookie, sessionCookieOptions, sessionToken } from "@/server/cookies";

const http = new Request("http://localhost:3000/api/auth/login");
const https = new Request("https://greenquote.example/api/auth/login");

test("cookieValue reads one exact cookie name from a Cookie header", () => {
  const header = "gq_session_old=stale; theme=dark;  gq_session=abc=def ; other=1";
  assert.equal(cookieValue(header, "gq_session"), "abc=def", "values may contain '=' and names may share a prefix");
  assert.equal(cookieValue(header, "theme"), "dark");
  assert.equal(cookieValue(header, "missing"), undefined);
  assert.equal(cookieValue(null, "gq_session"), undefined);
  assert.equal(cookieValue("", "gq_session"), undefined);
  assert.equal(sessionToken("gq_session=token-1"), "token-1");
  assert.equal(sessionToken("xgq_session=token-1"), undefined);
});

test("session cookies are HttpOnly, Lax, site-wide, and Secure only over HTTPS", () => {
  assert.equal(sessionCookie("t", http), "gq_session=t; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800");
  assert.equal(sessionCookie("t", https), "gq_session=t; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800; Secure");
  assert.equal(clearSessionCookie(http), "gq_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  assert.ok(clearSessionCookie(https).endsWith("; Secure"));
  assert.deepEqual(sessionCookieOptions(true), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 604800, secure: true });
  assert.deepEqual(sessionCookieOptions(false, 0), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0, secure: false });
});
