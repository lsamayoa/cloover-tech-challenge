import { z } from "zod";
import type { UserRole } from "./model";

/** The Keycloak realm role that makes a Keycloak-linked User an Admin. */
export const KEYCLOAK_ADMIN_ROLE = "greenquote-admin";

const emailSchema = z.string({ error: "Enter an email address." }).trim().toLowerCase()
  .pipe(z.email("Enter a valid email address, like name@example.com.").max(320, "Use at most 320 characters."));
export const registrationSchema = z.object({
  fullName: z.string({ error: "Enter your full name." }).trim().min(1, "Enter your full name.").max(200, "Use at most 200 characters."),
  email: emailSchema,
  password: z.string({ error: "Enter a password." }).min(12, "Use at least 12 characters.").max(256, "Use at most 256 characters."),
});
export const loginSchema = z.object({ email: emailSchema, password: z.string() });

const identitySchema = z.object({
  subject: z.string().min(1),
  email: emailSchema,
  emailVerified: z.boolean().catch(false),
  fullName: z.string().trim().max(200).catch(""),
  roles: z.array(z.string()).catch([]),
});

export type VerifiedIdentity = { subject: string; email: string; emailVerified: boolean; fullName: string; role: UserRole };

export class AuthDomainService {
  parseRegistration(raw: unknown) {
    return registrationSchema.parse(raw);
  }

  parseLogin(raw: unknown) {
    const result = loginSchema.safeParse(raw);
    return result.success ? result.data : null;
  }

  /**
   * Normalizes Keycloak claims the same way as registration. Returns null when the ID token lacks a usable
   * email, since a User needs one. A missing name falls back to the email; the realm role decides Admin.
   */
  parseIdentity(raw: unknown): VerifiedIdentity | null {
    const result = identitySchema.safeParse(raw);
    if (!result.success) return null;
    const { subject, email, emailVerified, fullName, roles } = result.data;
    return { subject, email, emailVerified, fullName: fullName || email, role: roles.includes(KEYCLOAK_ADMIN_ROLE) ? "admin" : "user" };
  }
}

export const authDomainService = new AuthDomainService();
