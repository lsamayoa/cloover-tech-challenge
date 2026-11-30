import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, relative, dirname, sep } from "node:path";
import { test } from "node:test";
import { openApiDocument } from "@/server/openapi";
import { quoteRequestSchema } from "@/domain/quote/validation";

test("every route method is documented, and nothing else", async () => {
  const root = join(process.cwd(), "src/app/api");
  const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith("route.ts"));
  const actual: string[] = [];
  for (const file of files) {
    const source = await readFile(join(root, file), "utf8");
    const path = `/api/${relative(root, dirname(join(root, file))).split(sep).map(part => part.replace(/^\[(.+)\]$/, "{$1}")).join("/")}`;
    for (const [, method] of source.matchAll(/export (?:async )?function (GET|POST|PUT|PATCH|DELETE)\s*\(/g)) {
      actual.push(`${method} ${path}`);
    }
  }
  const documented = Object.entries(openApiDocument.paths).flatMap(([path, operations]) =>
    Object.keys(operations).map(method => `${method.toUpperCase()} ${path}`),
  );
  assert.deepEqual(documented.sort(), actual.sort());
});

test("every schema reference resolves", () => {
  const names = new Set(Object.keys(openApiDocument.components.schemas));
  for (const [, name] of JSON.stringify(openApiDocument).matchAll(/"#\/components\/schemas\/([^\"]+)"/g)) {
    assert.ok(name && names.has(name), `Missing schema ${name}`);
  }
});

test("protected operations declare the session cookie and their 401 and 422 answers", () => {
  assert.deepEqual(openApiDocument.paths["/api/quotes"].post.security, [{ sessionCookie: [] }]);
  assert.deepEqual(openApiDocument.paths["/api/admin/quotes"].get.security, [{ sessionCookie: [] }]);
  for (const operation of [
    openApiDocument.paths["/api/auth/me"].get,
    openApiDocument.paths["/api/quotes"].get,
    openApiDocument.paths["/api/quotes"].post,
    openApiDocument.paths["/api/quotes/{id}"].get,
    openApiDocument.paths["/api/admin/quotes"].get,
  ]) {
    assert.ok("401" in operation.responses, "Protected operation must document unauthenticated access.");
  }
  for (const operation of [
    openApiDocument.paths["/api/auth/register"].post,
    openApiDocument.paths["/api/quotes"].post,
    openApiDocument.paths["/api/quotes"].get,
    openApiDocument.paths["/api/admin/quotes"].get,
  ]) {
    assert.ok("422" in operation.responses, "Validated operation must document invalid input.");
  }
});

test("Keycloak endpoints are documented as browser redirects", () => {
  for (const operation of [openApiDocument.paths["/api/auth/keycloak/start"].get, openApiDocument.paths["/api/auth/keycloak/callback"].get]) {
    assert.deepEqual(Object.keys(operation.responses), ["302"], "Keycloak endpoints are browser redirects.");
    assert.match(operation.description, /for browsers/i);
  }
});

test("the quote request example is valid and the cookie is named", () => {
  assert.equal(openApiDocument.components.securitySchemes.sessionCookie.name, "gq_session");
  assert.match(openApiDocument.paths["/api/quotes"].post.requestBody.description ?? "", /down payment.*less than/i);
  const quoteExample = openApiDocument.paths["/api/quotes"].post.requestBody.content["application/json"].example;
  assert.ok(quoteExample);
  quoteRequestSchema.parse(quoteExample);
});
