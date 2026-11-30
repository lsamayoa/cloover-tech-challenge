import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ClockPort, LoggerPort, PasswordHasherPort } from "./ports";
import type { SessionRepository, UserAccount, UserRepository } from "./model";
import { ApplicationError } from "./errors";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly hasher: PasswordHasherPort,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
  ) {}

  async register(raw: unknown): Promise<UserAccount> {
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const errors: Record<string, string> = {};
    const fullName = typeof value.fullName === "string" ? value.fullName.trim() : "";
    const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
    const password = typeof value.password === "string" ? value.password : "";
    if (!fullName || fullName.length > 200) errors.fullName = "Enter a name of 1 to 200 characters.";
    if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
    if (password.length < 12) errors.password = "Use at least 12 characters.";
    if (Object.keys(errors).length) throw new ApplicationError(422, "VALIDATION_ERROR", "Please review the highlighted fields.", errors);
    if (await this.users.findByEmail(email)) throw new ApplicationError(422, "VALIDATION_ERROR", "Please review the highlighted fields.", { email: "An account with this email already exists." });
    const user: UserAccount = { id: randomUUID(), fullName, email, passwordHash: await this.hasher.hash(password), role: "user", createdAt: this.clock.now() };
    await this.users.save(user);
    this.logger.info("auth.registered", { userId: user.id });
    return user;
  }

  async login(raw: unknown): Promise<{ user: UserAccount; token: string }> {
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
    const password = typeof value.password === "string" ? value.password : "";
    const user = email ? await this.users.findByEmail(email) : null;
    if (!user || !await this.hasher.verify(user.passwordHash, password)) {
      this.logger.warn("auth.login_rejected", { code: "INVALID_CREDENTIALS" });
      throw new ApplicationError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    const token = randomBytes(32).toString("base64url");
    await this.sessions.save({ id: randomUUID(), userId: user.id, tokenHash: hashToken(token), createdAt: this.clock.now(), expiresAt: new Date(this.clock.now().getTime() + SESSION_MS) });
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
