import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(320));
export const registrationSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: emailSchema,
  password: z.string().min(12),
});
export const loginSchema = z.object({ email: emailSchema, password: z.string() });

export class AuthDomainService {
  parseRegistration(raw: unknown) {
    return registrationSchema.parse(raw);
  }

  parseLogin(raw: unknown) {
    const result = loginSchema.safeParse(raw);
    return result.success ? result.data : null;
  }
}

export const authDomainService = new AuthDomainService();
