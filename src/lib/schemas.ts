import { z } from "zod";

// Error messages are translation keys (DictKey) resolved in the UI.
const name = z.string().trim().min(2, "err.name").max(50, "err.name");

export function isValidDob(value: string, today = new Date()): "ok" | "err.dobFuture" | "err.dobRange" {
  const d = new Date(value + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return "err.dobRange";
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  if (d.getTime() > todayUtc) return "err.dobFuture";
  const age = (todayUtc - d.getTime()) / (365.25 * 24 * 3600 * 1000);
  if (age < 10 || age > 90) return "err.dobRange";
  return "ok";
}

const base = {
  firstName: name,
  lastName: name,
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "err.required")
    .superRefine((v, ctx) => {
      const r = isValidDob(v);
      if (r !== "ok") ctx.addIssue({ code: z.ZodIssueCode.custom, message: r });
    }),
  level: z.string().trim().min(1, "err.required").max(10),
  className: z.string().trim().min(1, "err.required").max(20),
  email: z.string().trim().toLowerCase().email("err.email").max(254),
  password: z
    .string()
    .min(8, "err.password")
    .max(72, "err.password")
    .regex(/[A-Za-z]/, "err.password")
    .regex(/\d/, "err.password"),
  privacyAccepted: z.literal(true, { errorMap: () => ({ message: "err.privacy" }) }),
  // Honeypot: must stay empty
  website: z.string().max(0).optional().default(""),
};

export const studentRegistrationSchema = z.object({ ...base, role: z.literal("student") });
export const teacherRegistrationSchema = z.object({
  ...base,
  role: z.literal("teacher"),
  subject: z.string().trim().min(2, "err.required").max(80),
  verificationInfo: z.string().trim().min(5, "err.required").max(1000),
});
export const registrationSchema = z.discriminatedUnion("role", [studentRegistrationSchema, teacherRegistrationSchema]);
export type RegistrationInput = z.infer<typeof registrationSchema>;

export const signInSchema = z.object({
  email: z.string().trim().email("err.email"),
  password: z.string().min(1, "err.required"),
});
