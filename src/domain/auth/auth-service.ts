import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AttemptLimiterPort, ClockPort, LoggerPort, PasswordHasherPort } from "../shared/ports";
import type { ExternalIdentity } from "./identity-provider";
import { EmailAlreadyRegisteredError, type SessionRepository, type StoredUser, type UserAccount, type UserRepository, type UserRole, withoutCredentials } from "./model";
import { ApplicationError, TooManyAttemptsError } from "../shared/errors";
import type { AuthDomainService, VerifiedIdentity } from "./service";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const keycloakSignInFailed = () => new ApplicationError(401, "KEYCLOAK_FAILED", "Keycloak sign-in failed. Try again.");
const accountAlreadyExists = () => new ApplicationError(409, "ACCOUNT_EXISTS", "An account with this email already exists; sign in with your password.");

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly domain: AuthDomainService,
    private readonly hasher: PasswordHasherPort,
    private readonly loginAttempts: AttemptLimiterPort,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
  ) {}

  async register(raw: unknown): Promise<UserAccount> {
    try {
      const user = await this.createAccount(raw, "user");
      this.logger.info("auth.registered", { userId: user.id });
      return user;
    } catch (error) {
      if (!(error instanceof EmailAlreadyRegisteredError)) throw error;
      throw new ApplicationError(422, "VALIDATION_ERROR", "Please review the highlighted fields.", { email: error.message });
    }
  }

  /** Creates the Admin account unless its email is already registered. Safe to repeat. */
  async ensureAdmin(raw: unknown): Promise<{ created: boolean }> {
    try {
      const admin = await this.createAccount(raw, "admin");
      this.logger.info("auth.admin_created", { userId: admin.id });
      return { created: true };
    } catch (error) {
      if (!(error instanceof EmailAlreadyRegisteredError)) throw error;
      this.logger.info("auth.admin_exists");
      return { created: false };
    }
  }

  private async createAccount(raw: unknown, role: UserRole): Promise<UserAccount> {
    const { fullName, email, password } = this.domain.parseRegistration(raw);
    const stored: StoredUser = { id: randomUUID(), fullName, email, role, passwordHash: await this.hasher.hash(password), keycloakSubject: null, createdAt: this.clock.now() };
    // No read-then-insert check: the unique email index decides, so concurrent sign-ups cannot both succeed.
    await this.users.create(stored);
    return withoutCredentials(stored);
  }

  async login(raw: unknown): Promise<{ user: UserAccount; token: string }> {
    const credentials = this.domain.parseLogin(raw);
    const attemptKey = credentials && `login:${credentials.email}`;
    if (attemptKey) {
      const retryAfterSeconds = this.loginAttempts.retryAfterSeconds(attemptKey, this.clock.now());
      if (retryAfterSeconds > 0) {
        this.logger.warn("auth.login_throttled", { code: "TOO_MANY_ATTEMPTS" });
        throw new TooManyAttemptsError(retryAfterSeconds);
      }
    }
    const stored = credentials ? await this.users.findStoredByEmail(credentials.email) : null;
    // An unknown email, or a Keycloak-only User with no password hash, still pays for one hash check, so response
    // time does not reveal which emails have a password account.
    const valid = credentials !== null && (stored?.passwordHash
      ? await this.hasher.verify(stored.passwordHash, credentials.password)
      : await this.hasher.verifyWithoutHash(credentials.password));
    if (!valid || !stored) {
      if (attemptKey) this.loginAttempts.recordFailure(attemptKey, this.clock.now());
      this.logger.warn("auth.login_rejected", { code: "INVALID_CREDENTIALS" });
      throw new ApplicationError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    if (attemptKey) this.loginAttempts.reset(attemptKey);
    const user = withoutCredentials(stored);
    const token = await this.startSession(user.id, null);
    this.logger.info("auth.logged_in", { userId: user.id, code: "PASSWORD" });
    return { user, token };
  }

  /**
   * Signs in with claims from a validated Keycloak ID token. The Keycloak subject identifies the User; the first
   * sign-in creates a regular User, or links an existing one with the same email only when Keycloak has verified
   * that email. Every sign-in refreshes name, email, and role from Keycloak, whose realm role is authoritative.
   */
  async signInWithIdentity(external: ExternalIdentity): Promise<{ user: UserAccount; token: string }> {
    const identity = this.domain.parseIdentity(external);
    if (!identity) throw this.rejectKeycloak("KEYCLOAK_CLAIMS_INVALID", keycloakSignInFailed());
    const linked = await this.users.findByKeycloakSubject(identity.subject);
    const user = await this.syncProfile(linked ?? await this.linkOrCreate(identity), identity);
    const token = await this.startSession(user.id, external.idToken);
    this.logger.info("auth.logged_in", { userId: user.id, code: "KEYCLOAK" });
    return { user, token };
  }

  /** First Keycloak sign-in for this subject: link the User who owns the email, or create a new one. */
  private async linkOrCreate(identity: VerifiedIdentity): Promise<UserAccount> {
    const existing = await this.users.findStoredByEmail(identity.email);
    if (!existing) return this.createFromIdentity(identity);
    // An unverified email must never take over an account; nor may a second Keycloak identity.
    if (!identity.emailVerified) throw this.rejectKeycloak("ACCOUNT_EXISTS", accountAlreadyExists(), existing.id);
    if (existing.keycloakSubject) throw this.rejectKeycloak("KEYCLOAK_SUBJECT_CONFLICT", keycloakSignInFailed(), existing.id);
    await this.users.linkKeycloakSubject(existing.id, identity.subject);
    this.logger.info("auth.keycloak_linked", { userId: existing.id });
    return withoutCredentials(existing);
  }

  private async createFromIdentity({ subject, fullName, email, role }: VerifiedIdentity): Promise<UserAccount> {
    const stored: StoredUser = { id: randomUUID(), fullName, email, role, passwordHash: null, keycloakSubject: subject, createdAt: this.clock.now() };
    try {
      await this.users.create(stored);
    } catch (error) {
      if (!(error instanceof EmailAlreadyRegisteredError)) throw error;
      // Another request registered this email between the lookup and the insert.
      throw this.rejectKeycloak("ACCOUNT_EXISTS", accountAlreadyExists());
    }
    this.logger.info("auth.registered", { userId: stored.id, code: "KEYCLOAK" });
    return withoutCredentials(stored);
  }

  /** Logs why a Keycloak sign-in was refused, then returns the error the caller throws. */
  private rejectKeycloak(reason: string, error: ApplicationError, userId?: string): ApplicationError {
    this.logger.warn("auth.keycloak_rejected", { code: reason, ...(userId ? { userId } : {}) });
    return error;
  }

  /** Copies name, email, and role from Keycloak. An email another User already has is skipped, not fatal. */
  private async syncProfile(user: UserAccount, identity: VerifiedIdentity): Promise<UserAccount> {
    const profile = { fullName: identity.fullName, email: identity.email, role: identity.role };
    if (profile.fullName === user.fullName && profile.email === user.email && profile.role === user.role) return user;
    try {
      return await this.users.updateProfile(user.id, profile);
    } catch (error) {
      if (!(error instanceof EmailAlreadyRegisteredError)) throw error;
      this.logger.warn("auth.profile_email_conflict", { userId: user.id, code: "EMAIL_IN_USE" });
      return this.users.updateProfile(user.id, { ...profile, email: user.email });
    }
  }

  private async startSession(userId: string, idToken: string | null): Promise<string> {
    const now = this.clock.now();
    await this.sessions.deleteExpiredForUser(userId, now);
    const token = randomBytes(32).toString("base64url");
    await this.sessions.save({ id: randomUUID(), userId, tokenHash: hashToken(token), idToken, createdAt: now, expiresAt: new Date(now.getTime() + SESSION_MS) });
    return token;
  }

  async currentUser(token: string | undefined): Promise<UserAccount> {
    if (!token) throw new ApplicationError(401, "UNAUTHENTICATED", "Sign in to continue.");
    const session = await this.sessions.findByHash(hashToken(token));
    if (!session || session.expiresAt <= this.clock.now()) {
      if (session) await this.sessions.deleteByHash(session.tokenHash);
      throw new ApplicationError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }
    const user = await this.users.findById(session.userId);
    if (!user) throw new ApplicationError(401, "UNAUTHENTICATED", "Sign in to continue.");
    return user;
  }

  /** Revokes the session. Returns its Keycloak ID token, if any, so the caller can end the Keycloak session too. */
  async logout(token: string | undefined): Promise<{ idToken: string | null }> {
    const session = token ? await this.sessions.deleteByHash(hashToken(token)) : null;
    this.logger.info("auth.logged_out", session ? { userId: session.userId } : {});
    return { idToken: session?.idToken ?? null };
  }
}
