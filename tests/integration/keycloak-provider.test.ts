import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { IdentityProviderError } from "@/domain/auth/identity-provider";
import { keycloakIdentityProvider, keycloakSettingsFromEnv } from "@/domain/auth/keycloak-identity-provider";

/** A minimal OIDC discovery endpoint standing in for a Keycloak realm; it counts discovery requests. */
async function fakeRealm(port = 0) {
  let discoveries = 0;
  const server: Server = createServer((request, response) => {
    const issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}/realms/greenquote`;
    if (request.url === "/realms/greenquote/.well-known/openid-configuration") {
      discoveries++;
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({
        issuer,
        authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
        token_endpoint: `${issuer}/protocol/openid-connect/token`,
        jwks_uri: `${issuer}/protocol/openid-connect/certs`,
        end_session_endpoint: `${issuer}/protocol/openid-connect/logout`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"],
      }));
      return;
    }
    response.statusCode = 404;
    response.end();
  });
  await new Promise<void>(resolve => server.listen(port, "127.0.0.1", resolve));
  const actualPort = (server.address() as AddressInfo).port;
  return {
    issuer: new URL(`http://127.0.0.1:${actualPort}/realms/greenquote`),
    port: actualPort,
    discoveries: () => discoveries,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}

const settings = (issuer: URL) => ({ issuer, clientId: "greenquote-web", clientSecret: "test-secret" });
const failedWith = (code: IdentityProviderError["code"]) => (error: unknown) => error instanceof IdentityProviderError && error.code === code;

test("Keycloak is configured only when all three variables are set", () => {
  const env = { NODE_ENV: "test", KEYCLOAK_ISSUER: "http://localhost:8080/realms/greenquote", KEYCLOAK_CLIENT_ID: "greenquote-web", KEYCLOAK_CLIENT_SECRET: "s" } as const;
  assert.deepEqual(keycloakSettingsFromEnv(env), { issuer: new URL(env.KEYCLOAK_ISSUER), clientId: "greenquote-web", clientSecret: "s" });
  for (const key of ["KEYCLOAK_ISSUER", "KEYCLOAK_CLIENT_ID", "KEYCLOAK_CLIENT_SECRET"] as const) {
    assert.equal(keycloakSettingsFromEnv({ ...env, [key]: undefined }), null, `${key} missing`);
    assert.equal(keycloakSettingsFromEnv({ ...env, [key]: "" }), null, `${key} empty`);
  }
  assert.throws(() => keycloakSettingsFromEnv({ ...env, KEYCLOAK_ISSUER: "not a url" }), TypeError);
});

test("startSignIn builds a PKCE authorization URL and asks for registration only when told to", async () => {
  const realm = await fakeRealm();
  try {
    const provider = keycloakIdentityProvider(settings(realm.issuer));
    const redirectUri = "http://localhost:3000/api/auth/keycloak/callback";
    const { authorizationUrl, transaction } = await provider.startSignIn(redirectUri, { register: false });
    const url = new URL(authorizationUrl);
    assert.equal(`${url.origin}${url.pathname}`, `${realm.issuer.href}/protocol/openid-connect/auth`);
    assert.equal(url.searchParams.get("client_id"), "greenquote-web");
    assert.equal(url.searchParams.get("redirect_uri"), redirectUri);
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("scope"), "openid email profile");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.match(url.searchParams.get("code_challenge") ?? "", /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(url.searchParams.get("code_challenge"), transaction.codeVerifier, "only the challenge leaves the server");
    assert.equal(url.searchParams.get("state"), transaction.state);
    assert.equal(url.searchParams.get("nonce"), transaction.nonce);
    assert.equal(url.searchParams.has("prompt"), false);
    assert.equal(url.searchParams.has("client_secret"), false);

    const registering = await provider.startSignIn(redirectUri, { register: true });
    assert.equal(new URL(registering.authorizationUrl).searchParams.get("prompt"), "create");
    assert.notEqual(registering.transaction.state, transaction.state, "every sign-in gets fresh state, nonce, and verifier");
    assert.notEqual(registering.transaction.codeVerifier, transaction.codeVerifier);

    const logout = new URL(await provider.endSessionUrl("id-token-1", "http://localhost:3000/login"));
    assert.equal(logout.pathname, "/realms/greenquote/protocol/openid-connect/logout");
    assert.equal(logout.searchParams.get("id_token_hint"), "id-token-1");
    assert.equal(logout.searchParams.get("post_logout_redirect_uri"), "http://localhost:3000/login");
    assert.equal(realm.discoveries(), 1, "discovery runs once per provider");
  } finally {
    await realm.close();
  }
});

test("a cancelled Keycloak sign-in is recognised without contacting Keycloak", async () => {
  const provider = keycloakIdentityProvider(settings(new URL("http://127.0.0.1:9/realms/unreachable")));
  const callback = new URL("http://localhost:3000/api/auth/keycloak/callback?error=access_denied&state=s1");
  await assert.rejects(provider.completeSignIn(callback, { state: "s1", nonce: "n1", codeVerifier: "v1" }), failedWith("KEYCLOAK_CANCELLED"));
});

test("discovery failures surface as KEYCLOAK_FAILED and are retried on the next sign-in", async () => {
  // Reserve a free port, release it, and point the provider at it while nothing listens.
  const probe = await fakeRealm();
  const { issuer, port } = probe;
  await probe.close();
  const provider = keycloakIdentityProvider(settings(issuer));
  await assert.rejects(provider.startSignIn("http://localhost:3000/cb", { register: false }), failedWith("KEYCLOAK_FAILED"));
  await assert.rejects(provider.endSessionUrl("id-token", "http://localhost:3000/login"), failedWith("KEYCLOAK_FAILED"));

  const realm = await fakeRealm(port);
  try {
    const { authorizationUrl } = await provider.startSignIn("http://localhost:3000/cb", { register: false });
    assert.ok(authorizationUrl.startsWith(issuer.href));
    assert.equal(realm.discoveries(), 1);
  } finally {
    await realm.close();
  }
});

test("a callback whose code exchange fails is KEYCLOAK_FAILED", async () => {
  const realm = await fakeRealm();
  try {
    const provider = keycloakIdentityProvider(settings(realm.issuer));
    const callback = new URL("http://localhost:3000/api/auth/keycloak/callback?code=c1&state=s1");
    await assert.rejects(provider.completeSignIn(callback, { state: "s1", nonce: "n1", codeVerifier: "v1" }), failedWith("KEYCLOAK_FAILED"));
    await assert.rejects(
      provider.completeSignIn(new URL("http://localhost:3000/api/auth/keycloak/callback?code=c1&state=forged"), { state: "s1", nonce: "n1", codeVerifier: "v1" }),
      failedWith("KEYCLOAK_FAILED"),
      "a mismatched state is refused",
    );
  } finally {
    await realm.close();
  }
});
