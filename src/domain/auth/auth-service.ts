import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ClockPort, LoggerPort, PasswordHasherPort } from "../shared/ports";
import { EmailAlreadyRegisteredError, type SessionRepository, type StoredUser, type UserAccount, type UserRepository, type UserRole, withoutCredentials } from "./model";
import { ApplicationError } from "../shared/errors";
import type { AuthDomainService } from "./service";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly domain: AuthDomainService,
    private readonly hasher: PasswordHasherPort,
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
    const stored: StoredUser = { id: randomUUID(), fullName, email, role, passwordHash: await this.hasher.hash(password), createdAt: this.clock.now() };
    // No read-then-insert check: the unique email index decides, so concurrent sign-ups cannot both succeed.
    await this.users.create(stored);
    return withoutCredentials(stored);
  }

  async login(raw: unknown): Promise<{ user: UserAccount; token: string }> {
    const credentials = this.domain.parseLogin(raw);
    const stored = credentials ? await this.users.findStoredByEmail(credentials.email) : null;
    if (!credentials || !stored || !await this.hasher.verify(stored.passwordHash, credentials.password)) {
      this.logger.warn("auth.login_rejected", { code: "INVALID_CREDENTIALS" });
      throw new ApplicationError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    const user = withoutCredentials(stored);
    const now = this.clock.now();
    await this.sessions.deleteExpiredForUser(user.id, now);
    const token = randomBytes(32).toString("base64url");
    await this.sessions.save({ id: randomUUID(), userId: user.id, tokenHash: hashToken(token), createdAt: now, expiresAt: new Date(now.getTime() + SESSION_MS) });
    this.logger.info("auth.logged_in", { userId: user.id });
    return { user, token };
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

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.sessions.deleteByHash(hashToken(token));
    this.logger.info("auth.logged_out");
  }
}
