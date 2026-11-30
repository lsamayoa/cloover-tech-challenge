import assert from "node:assert/strict";
import test from "node:test";
import { found } from "@/server/http";

const http = new Request("http://localhost:3000/api/auth/login");

test("found builds a mutable 302 with an absolute location and every cookie", () => {
  const response = found(http, "/login?error=keycloak_failed", ["a=1", "b=2"]);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "http://localhost:3000/login?error=keycloak_failed");
  assert.deepEqual(response.headers.getSetCookie(), ["a=1", "b=2"]);
  response.headers.set("X-Request-Id", "r1");
  assert.equal(response.headers.get("x-request-id"), "r1");
  assert.equal(found(http, "https://keycloak.test/auth").headers.get("location"), "https://keycloak.test/auth");
});
