import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { IdentityProviderError, type ExternalIdentity, type IdentityProviderPort } from "@/domain/auth/identity-provider";

test("Keycloak sign-in links, creates, and syncs Users and ends in a GreenQuote session", async () => {
  const directory = await mkdtemp(join(tmpdir(), "greenquote-keycloak-"));
  process.env.DATABASE_URL = join(directory, "test.sqlite");
  process.env.LOG_LEVEL = "silent";
  const { getOrm, createScope, replaceIdentityProvider } = await import("@/server/composition-root");
  const { UserSchema, SessionSchema } = await import("@/domain/auth/entities");
  const start = (await import("@/app/api/auth/keycloak/start/route")).GET;
  const callback = (await import("@/app/api/auth/keycloak/callback/route")).GET;
  const register = (await import("@/app/api/auth/register/route")).POST;
  const login = (await import("@/app/api/auth/login/route")).POST;
  const me = (await import("@/app/api/auth/me/route")).GET;
  const { loginErrorMessage } = await import("@/server/keycloak");
  const orm = await getOrm();
  await orm.migrator.up();

  // The stub stands in for Keycloak: it returns whatever identity the next callback should yield.
  let next: ExternalIdentity | Error = new Error("no identity queued");
  const started: { redirectUri: string; register: boolean }[] = [];
  const stub: IdentityProviderPort = {
    async startSignIn(redirectUri, { register }) {
      started.push({ redirectUri, register });
      return { authorizationUrl: "http://keycloak.test/auth?state=s1", transaction: { state: "s1", nonce: "n1", codeVerifier: "v1" } };
    },
    async completeSignIn(_url, transaction) {
      assert.deepEqual(transaction, { state: "s1", nonce: "n1", codeVerifier: "v1" });
      if (next instanceof Error) throw next;
      return next;
    },
    async endSessionUrl(idToken, postLogoutRedirectUri) {
      return `http://keycloak.test/logout?id_token_hint=${idToken}&post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirectUri)}`;
    },
  };
  replaceIdentityProvider(stub);

  const request = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) => new Request(`http://localhost:3000${path}`, {
    method: init.method ?? "GET",
    headers: { ...(init.body === undefined ? {} : { "Content-Type": "application/json" }), ...(init.cookie ? { cookie: init.cookie } : {}) },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const cookieNamed = (response: Response, name: string) => response.headers.getSetCookie().find(cookie => cookie.startsWith(`${name}=`));
  /** The redirect target; a login page error must be one the page can explain. */
  const location = (response: Response) => {
    assert.equal(response.status, 302);
    const target = response.headers.get("location");
    const error = target ? new URL(target).searchParams.get("error") : null;
    if (error) assert.ok(loginErrorMessage(error), `login page has no message for ${error}`);
    return target;
  };
  const identity = (overrides: Partial<ExternalIdentity> = {}): ExternalIdentity => ({
    subject: "kc-kim", email: "Kim@Example.com", emailVerified: true, fullName: "Kim Keycloak", roles: ["default-roles-greenquote"], idToken: "id-token-1", ...overrides,
  });
  /** Runs start, then the callback with the transaction cookie, as a browser would. */
  const signIn = async (external: ExternalIdentity | Error) => {
    next = external;
    const transaction = cookieNamed(await start(request("/api/auth/keycloak/start")), "gq_oidc")?.split(";")[0];
    assert.ok(transaction);
    return callback(request("/api/auth/keycloak/callback?code=c1&state=s1", { cookie: transaction }));
  };
  const currentUser = async (response: Response) => {
    const session = cookieNamed(response, "gq_session")?.split(";")[0];
    assert.ok(session, "a successful Keycloak sign-in sets the session cookie");
    const result = await me(request("/api/auth/me", { cookie: session }));
    assert.equal(result.status, 200);
    return { session, user: (await result.json()).user as { id: string; fullName: string; email: string; role: string } };
  };

  try {
    const redirect = await start(request("/api/auth/keycloak/start?register=1"));
    assert.equal(location(redirect), "http://keycloak.test/auth?state=s1");
    assert.deepEqual(started.at(-1), { redirectUri: "http://localhost:3000/api/auth/keycloak/callback", register: true });
    const transactionCookie = cookieNamed(redirect, "gq_oidc") ?? "";
    for (const attribute of ["HttpOnly", "SameSite=Lax", "Path=/api/auth/keycloak", "Max-Age=600"]) assert.ok(transactionCookie.includes(attribute), attribute);

    assert.equal(location(await callback(request("/api/auth/keycloak/callback?code=c1&state=s1"))), "http://localhost:3000/login?error=keycloak_failed", "no transaction cookie, no sign-in");
    assert.equal(location(await signIn(new IdentityProviderError("KEYCLOAK_CANCELLED"))), "http://localhost:3000/login?error=keycloak_cancelled");
    assert.equal(location(await signIn(new IdentityProviderError("KEYCLOAK_FAILED"))), "http://localhost:3000/login?error=keycloak_failed");
    assert.equal(location(await signIn(identity({ email: undefined }))), "http://localhost:3000/login?error=keycloak_failed", "a User needs an email");

    // First sign-in creates a regular, Keycloak-only User.
    const first = await signIn(identity());
    assert.equal(location(first), "http://localhost:3000/quotes/new");
    assert.ok(cookieNamed(first, "gq_oidc")?.includes("Max-Age=0"), "the callback clears the transaction cookie");
    const kim = await currentUser(first);
    assert.deepEqual({ ...kim.user, id: undefined }, { id: undefined, fullName: "Kim Keycloak", email: "kim@example.com", role: "user" });
    const kimRow = await orm.em.fork().findOneOrFail(UserSchema.class, { email: "kim@example.com" }, { populate: ["passwordHash"] });
    assert.equal(kimRow.passwordHash, null);
    assert.equal(kimRow.keycloakSubject, "kc-kim");
    assert.equal((await login(request("/api/auth/login", { method: "POST", body: { email: "kim@example.com", password: "any-long-password" } }))).status, 401, "a Keycloak-only User has no password");

    // The realm role is authoritative and re-read at each sign-in, along with name and email.
    const promoted = await currentUser(await signIn(identity({ roles: ["greenquote-admin"], fullName: "Kim K. Admin", email: "kim.k@example.com" })));
    assert.deepEqual({ ...promoted.user }, { id: kim.user.id, fullName: "Kim K. Admin", email: "kim.k@example.com", role: "admin" });
    const demoted = await currentUser(await signIn(identity({ email: "kim.k@example.com" })));
    assert.equal(demoted.user.role, "user");
    assert.equal(demoted.user.fullName, "Kim Keycloak");

    // An existing password User is linked only when Keycloak has verified the email.
    const registered = await register(request("/api/auth/register", { method: "POST", body: { fullName: "Alex Rivera", email: "alex@example.com", password: "a-long-test-password" } }));
    const alexId = (await registered.json()).user.id;
    const alexIdentity = identity({ subject: "kc-alex", email: "alex@example.com", fullName: "Alex R.", idToken: "id-token-alex" });
    assert.equal(location(await signIn({ ...alexIdentity, emailVerified: false })), "http://localhost:3000/login?error=account_exists");
    assert.equal((await orm.em.fork().findOneOrFail(UserSchema.class, { id: alexId })).keycloakSubject, null, "an unverified email links nothing");
    const alex = await currentUser(await signIn(alexIdentity));
    assert.equal(alex.user.id, alexId);
    assert.equal(alex.user.fullName, "Alex R.");
    assert.equal((await login(request("/api/auth/login", { method: "POST", body: { email: "alex@example.com", password: "a-long-test-password" } }))).status, 200, "the password still works after linking");

    // An email another User already has is skipped; the rest of the profile still syncs.
    const conflicted = await currentUser(await signIn(identity({ email: "alex@example.com", fullName: "Kim Again" })));
    assert.deepEqual({ email: conflicted.user.email, fullName: conflicted.user.fullName }, { email: "kim.k@example.com", fullName: "Kim Again" });

    // Logout hands back the ID token so the browser can end the Keycloak session; password sessions have none.
    const scope = await createScope("test-logout");
    const sessionToken = alex.session.slice("gq_session=".length);
    assert.deepEqual(await scope.auth.logout(sessionToken), { idToken: "id-token-alex" });
    assert.equal((await me(request("/api/auth/me", { cookie: alex.session }))).status, 401);
    const passwordSession = await scope.auth.login({ email: "alex@example.com", password: "a-long-test-password" });
    assert.deepEqual(await scope.auth.logout(passwordSession.token), { idToken: null });
    assert.deepEqual(await scope.auth.logout("unknown-token"), { idToken: null });
    assert.ok((await orm.em.fork().count(SessionSchema.class, {})) > 0, "other sessions survive");

    replaceIdentityProvider(null);
    assert.equal(location(await start(request("/api/auth/keycloak/start"))), "http://localhost:3000/login?error=keycloak_unavailable");
    assert.equal(loginErrorMessage("toString"), undefined, "only listed codes show a message");
  } finally {
    replaceIdentityProvider(null);
    await orm.close();
    await rm(directory, { recursive: true, force: true });
  }
});
