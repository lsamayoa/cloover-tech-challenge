import "server-only";
import { UniqueConstraintViolationException, type MikroORM } from "@mikro-orm/sqlite";
import { EmailAlreadyRegisteredError, type SessionRecord, type SessionRepository, type StoredUser, type UserAccount, type UserRepository } from "./model";
import { SessionSchema, UserSchema } from "./entities";

type EntityManager = MikroORM["em"];
type UserRow = InstanceType<typeof UserSchema.class>;
type SessionRow = InstanceType<typeof SessionSchema.class>;

export const toUserAccount = (row: UserRow): UserAccount => ({
  id: row.id, fullName: row.fullName, email: row.email, role: row.role, createdAt: row.createdAt,
});
const toSession = (row: SessionRow): SessionRecord => ({
  id: row.id, userId: row.user.id, tokenHash: row.tokenHash, expiresAt: row.expiresAt, createdAt: row.createdAt,
});

export class MikroUserRepository implements UserRepository {
  constructor(private readonly em: EntityManager) {}

  async findById(id: string) {
    const row = await this.em.findOne(UserSchema.class, { id });
    return row ? toUserAccount(row) : null;
  }

  async findStoredByEmail(email: string): Promise<StoredUser | null> {
    const row = await this.em.findOne(UserSchema.class, { email }, { populate: ["passwordHash"] });
    return row ? { ...toUserAccount(row), passwordHash: row.passwordHash } : null;
  }

  async create(user: StoredUser) {
    this.em.create(UserSchema.class, user);
    try {
      await this.em.flush();
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      // Drop the rejected entity so the request's EntityManager stays usable.
      this.em.clear();
      throw new EmailAlreadyRegisteredError();
    }
  }
}

export class MikroSessionRepository implements SessionRepository {
  constructor(private readonly em: EntityManager) {}

  async findByHash(tokenHash: string) {
    const row = await this.em.findOne(SessionSchema.class, { tokenHash });
    return row ? toSession(row) : null;
  }

  async save(session: SessionRecord) {
    const { userId, ...fields } = session;
    this.em.create(SessionSchema.class, { ...fields, user: userId });
    await this.em.flush();
  }

  async deleteByHash(tokenHash: string) {
    await this.em.nativeDelete(SessionSchema.class, { tokenHash });
  }

  deleteExpiredForUser(userId: string, now: Date) {
    return this.em.nativeDelete(SessionSchema.class, { user: userId, expiresAt: { $lte: now } });
  }
}
