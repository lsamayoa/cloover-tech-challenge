import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import { IdentityProviderError, type ExternalIdentity, type IdentityProviderPort } from "@/domain/auth/identity-provider";
import { PASSWORD, cookiePair, request, startTestApp, uniqueEmail, type TestApp } from "./harness";

/** Drives the Keycloak start and callback routes through a stub provider instead of a running Keycloak. */
let app: TestApp;
let replaceIdentityProvider: (provider: IdentityProviderPort | null) => void;
let loginErrorMessage: (code: unknown) => string | undefined;

// The stub returns whatever identity the next callback should yield.
let next: ExternalIdentity | Error;
let started: { redirectUri: string; register: boolean }[];
const transaction = { state: "s1", nonce: "n1", codeVerifier: "v1" };
const stub: IdentityProviderPort = {
  async startSignIn(redirectUri, { register }) {
    started.push({ redirectUri, register });
    return { authorizationUrl: "http://keycloak.test/auth?state=s1", transaction };
  },
  async completeSignIn(_url, received) {
    assert.deepEqual(received, transaction, "the callback reads back the transaction set at start");
    if (next instanceof Error) throw next;
    return next;
  },
  async endSessionUrl(idToken, postLogoutRedirectUri) {
    return `http://keycloak.test/logout?id_token_hint=${idToken}&post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirectUri)}`;
  },
};

before(async () => {
  app = await startTestApp("keycloak");
  ({ replaceIdentityProvider } = await import("@/server/composition-root"));
  ({ loginErrorMessage } = await import("@/server/keycloak"));
});
after(() => app.close());
beforeEach(() => {
  next = new Error("no identity queued");
  started = [];
  replaceIdentityProvider(stub);
});
afterEach(() => replaceIdentityProvider(null));

/** A Keycloak identity with its own subject and email, so tests do not share Users. */
const identity = (overrides: Partial<ExternalIdentity> = {}): ExternalIdentity => {
  const id = randomUUID().slice(0, 8);
  return { subject: `kc-${id}`, email: `Kim-${id}@Example.com`, emailVerified: true, fullName: "Kim Keycloak", roles: ["default-roles-greenquote"], idToken: `id-token-${id}`, ...overrides };
};

/** The redirect target; a login page error must be one the page can explain. */
function location(response: Response) {
  assert.equal(response.status, 302);
  const target = response.headers.get("location");
  const error = target ? new URL(target).searchParams.get("error") : null;
  if (error) assert.ok(loginErrorMessage(error), `login page has no message for ${error}`);
  return target;
}

/** Runs start, then the callback with the transaction cookie, as a browser would. */
async function keycloakSignIn(external: ExternalIdentity | Error) {
  next = external;
  const cookie = cookiePair(await app.routes.keycloakStart(request("/api/auth/keycloak/start")), "gq_oidc");
  assert.ok(cookie);
  return app.routes.keycloakCallback(request("/api/auth/keycloak/callback?code=c1&state=s1", { cookie }));
}

/** The User behind a successful callback's session cookie. */
async function signedInUser(response: Response) {
  assert.equal(location(response), "http://localhost:3000/quotes/new");
  const session = cookiePair(response, "gq_session");
  assert.ok(session, "a successful Keycloak sign-in sets the session cookie");
  const me = await app.routes.me(request("/api/auth/me", { cookie: session }));
  assert.equal(me.status, 200);
  return { session, user: (await me.json()).user as { id: string; fullName: string; email: string; role: string } };
}

describe("start", () => {
  test("redirects to Keycloak with a short-lived, path-scoped transaction cookie", async () => {
    const response = await app.routes.keycloakStart(request("/api/auth/keycloak/start?register=1"));
    assert.equal(location(response), "http://keycloak.test/auth?state=s1");
    assert.deepEqual(started, [{ redirectUri: "http://localhost:3000/api/auth/keycloak/callback", register: true }]);
    const cookie = response.headers.getSetCookie().find(value => value.startsWith("gq_oidc=")) ?? "";
    for (const attribute of ["HttpOnly", "SameSite=Lax", "Path=/api/auth/keycloak", "Max-Age=600"]) assert.ok(cookie.includes(attribute), attribute);
  });

  test("falls back to the login page when Keycloak is not configured", async () => {
    replaceIdentityProvider(null);
    assert.equal(location(await app.routes.keycloakStart(request("/api/auth/keycloak/start"))), "http://localhost:3000/login?error=keycloak_unavailable");
  });
});

describe("callback failures return to the login page", () => {
  test("without a transaction cookie", async () => {
    const response = await app.routes.keycloakCallback(request("/api/auth/keycloak/callback?code=c1&state=s1"));
    assert.equal(location(response), "http://localhost:3000/login?error=keycloak_failed");
  });

  test("when the user cancels or Keycloak fails", async () => {
    assert.equal(location(await keycloakSignIn(new IdentityProviderError("KEYCLOAK_CANCELLED"))), "http://localhost:3000/login?error=keycloak_cancelled");
    assert.equal(location(await keycloakSignIn(new IdentityProviderError("KEYCLOAK_FAILED"))), "http://localhost:3000/login?error=keycloak_failed");
  });

  test("when the identity has no email", async () => {
    assert.equal(location(await keycloakSignIn(identity({ email: undefined }))), "http://localhost:3000/login?error=keycloak_failed");
  });

  test("only listed error codes show a message", () => {
    assert.equal(loginErrorMessage("toString"), undefined);
  });
});

describe("first sign-in", () => {
  test("creates a regular, Keycloak-only User and clears the transaction cookie", async () => {
    const kim = identity();
    const response = await keycloakSignIn(kim);
    assert.ok(response.headers.getSetCookie().find(value => value.startsWith("gq_oidc="))?.includes("Max-Age=0"));
    const { user } = await signedInUser(response);
    assert.deepEqual({ fullName: user.fullName, email: user.email, role: user.role }, { fullName: "Kim Keycloak", email: String(kim.email).toLowerCase(), role: "user" });

    const { UserSchema } = await import("@/domain/auth/entities");
    const row = await app.orm.em.fork().findOneOrFail(UserSchema.class, { id: user.id }, { populate: ["passwordHash"] });
    assert.equal(row.passwordHash, null);
    assert.equal(row.keycloakSubject, kim.subject);
    const passwordLogin = await app.routes.login(request("/api/auth/login", { body: { email: user.email, password: "any-long-password" } }));
    assert.equal(passwordLogin.status, 401, "a Keycloak-only User has no password");
  });

  test("links an existing password User when Keycloak has verified the email", async () => {
    const email = uniqueEmail("Alex");
    const { id } = await app.register("Alex Rivera", email);
    const { user } = await signedInUser(await keycloakSignIn(identity({ email, fullName: "Alex R." })));
    assert.equal(user.id, id);
    assert.equal(user.fullName, "Alex R.");
    assert.ok(await app.signIn(email), "the password still works after linking");
  });

  test("refuses to link when the email is unverified, and links nothing", async () => {
    const email = uniqueEmail("Unverified");
    const { id } = await app.register("Alex Rivera", email);
    assert.equal(location(await keycloakSignIn(identity({ email, emailVerified: false }))), "http://localhost:3000/login?error=account_exists");
    const { UserSchema } = await import("@/domain/auth/entities");
    assert.equal((await app.orm.em.fork().findOneOrFail(UserSchema.class, { id })).keycloakSubject, null);
  });
});

describe("later sign-ins", () => {
  test("re-read the realm role, name, and email each time", async () => {
    const kim = identity();
    const { user } = await signedInUser(await keycloakSignIn(kim));
    const newEmail = uniqueEmail("Renamed");
    const promoted = await signedInUser(await keycloakSignIn({ ...kim, roles: ["greenquote-admin"], fullName: "Kim K. Admin", email: newEmail }));
    assert.deepEqual(promoted.user, { id: user.id, fullName: "Kim K. Admin", email: newEmail, role: "admin" });
    const demoted = await signedInUser(await keycloakSignIn({ ...kim, email: newEmail }));
    assert.deepEqual({ role: demoted.user.role, fullName: demoted.user.fullName }, { role: "user", fullName: "Kim Keycloak" });
  });

  test("skip an email another User already has, but still sync the rest", async () => {
    const taken = uniqueEmail("Taken");
    await app.register("Someone Else", taken);
    const kim = identity();
    const { user } = await signedInUser(await keycloakSignIn(kim));
    const conflicted = await signedInUser(await keycloakSignIn({ ...kim, email: taken, fullName: "Kim Again" }));
    assert.deepEqual({ email: conflicted.user.email, fullName: conflicted.user.fullName }, { email: user.email, fullName: "Kim Again" });
  });
});

describe("logout", () => {
  test("returns the Keycloak ID token so the browser can end the Keycloak session", async () => {
    const kim = identity();
    const { session } = await signedInUser(await keycloakSignIn(kim));
    const scope = await app.createScope("test-logout");
    assert.deepEqual(await scope.auth.logout(session.slice("gq_session=".length)), { idToken: kim.idToken });
    assert.equal((await app.routes.me(request("/api/auth/me", { cookie: session }))).status, 401);
  });

  test("password sessions and unknown tokens have no ID token", async () => {
    const email = uniqueEmail("Password");
    await app.register("Password User", email);
    const scope = await app.createScope("test-logout");
    const { token } = await scope.auth.login({ email, password: PASSWORD });
    assert.deepEqual(await scope.auth.logout(token), { idToken: null });
    assert.deepEqual(await scope.auth.logout("unknown-token"), { idToken: null });
  });
});
