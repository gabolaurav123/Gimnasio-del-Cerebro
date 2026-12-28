import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDatabase } from "../db/repository";
import { getCustomerById } from "../db/customer-repository";
import { getRuntimeValues } from "./runtime-env";
import { getCustomerSession, issueCustomerSession, type CustomerSession } from "./customer-auth";
import { type DB, type Tx, phoneNumber, init } from "./campaigns/contacts";
import { captureContact } from "./celebration/store";
import { DirectoryError } from "./inbox/intake.mjs";

const textName = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/\p{L}/u)
  .refine((v) => !/[<>\r\n]|https?:|www\.|@/i.test(v));
export const contact = z.object({
  name: textName,
  email: z.string().trim().email().max(180).toLowerCase(),
  phone: z.string().trim().max(40).default(""),
  country: z
    .string()
    .trim()
    .max(70)
    .regex(/^[^<>\r\n]*$/)
    .default(""),
});
export const password = z
  .string()
  .min(10)
  .max(72)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .refine((v) => !bcrypt.truncates(v));
export const passwordHint =
  "Usá 10 caracteres o más, con mayúscula, minúscula y número. El máximo es de 72 bytes.";
const automaticPrefix = "!automatic:";
const onboarding = z.object({
  accountMode: z.enum(["automatic", "personal"]).default("personal"),
  acceptedTerms: z.literal(true),
  acceptedPrivacy: z.literal(true),
});

export function parseContact(input: Record<string, unknown>) {
  const result = contact.safeParse(input);
  if (!result.success) throw new DirectoryError("Revisá tu nombre, correo y país.");
  const value = result.data;
  if (value.phone) {
    value.phone = phoneNumber(value.phone, value.country);
    if (!value.phone) throw new DirectoryError("Revisá el teléfono e incluí el código de país.");
  }
  return value;
}

export async function accountSetup(
  input: Record<string, unknown>,
  person: z.infer<typeof contact>,
  session: CustomerSession | null = null,
) {
  if (session && session.email !== person.email)
    throw new DirectoryError("Usá el correo de tu cuenta o cerrá sesión para cambiar de cuenta.");
  if (!session && input.accountMode === "signed")
    throw new DirectoryError("Tu sesión venció. Ingresá de nuevo o recargá la página.", 401);
  const mode = onboarding.safeParse(input);
  if (!session && !mode.success)
    throw new DirectoryError("Elegí cómo crear tu cuenta y aceptá los términos y el aviso de privacidad.");
  const automatic = mode.data?.accountMode === "automatic";
  if (!session && !automatic && !password.safeParse(input.password).success)
    throw new DirectoryError(passwordHint);
  await getDatabase();
  const terms = (await getRuntimeValues(["TERMS_VERSION"])).TERMS_VERSION || "2026-08-31";
  // A pending password is never an accepted login credential. Only the browser creating the account receives a session.
  const hash = session
    ? ""
    : automatic
      ? automaticPrefix + randomBytes(32).toString("hex")
      : await bcrypt.hash(input.password as string, 12);
  let token = "";
  async function enroll(tx: Tx, crmId: string) {
    if (session) return "Existente";
    const { email, name, phone, country } = person;
    const id = randomUUID(),
      at = new Date().toISOString();
    const [created] =
      await tx`INSERT INTO customer_users(id,name,email,password_hash,phone,country,active,terms_version,terms_accepted_at,privacy_accepted_at)
      SELECT ${id},${name},${email},${hash},${phone || null},${country || null},1,${terms},${at},${at}
      WHERE NOT EXISTS(SELECT 1 FROM users WHERE lower(email)=${email})
      AND NOT EXISTS(SELECT 1 FROM customer_users WHERE lower(email)=${email})
      ON CONFLICT(email) DO NOTHING RETURNING id`;
    if (!created) return "Existente";
    token = await issueCustomerSession({ id, name, email, passwordHash: hash });
    const label = automatic ? "Automática" : "Personalizada";
    await tx`INSERT INTO crm_tags(person,tag) VALUES(${crmId},${"Cuenta GDC · " + label}) ON CONFLICT DO NOTHING`;
    return label;
  }
  return { enroll, token: () => token, automatic };
}

export async function openAccount(sql: DB, input: Record<string, unknown>) {
  const person = parseContact(input);
  const account = await accountSetup(input, person);
  await init(sql);
  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    const id = await captureContact(tx, person, "Cuenta GDC", "Registro desde el sitio del Gimnasio");
    await account.enroll(tx, id);
    if (!account.token())
      throw new DirectoryError("Ya existe una cuenta con este correo. Ingresá o recuperá tu contraseña.", 409);
  });
  return account;
}

export async function currentProfile() {
  const session = await getCustomerSession();
  if (!session) return null;
  const c = await getCustomerById(session.customerId);
  if (!c?.active) return null;
  return {
    name: c.name,
    email: c.email,
    phone: c.phone || "",
    country: c.country || "",
    needsPassword: c.passwordHash.startsWith(automaticPrefix),
  };
}

export async function editProfile(sql: DB, session: CustomerSession, input: Record<string, unknown>) {
  const profile = parseContact(input);
  const current = await getCustomerById(session.customerId);
  if (!current?.active || current.email !== session.email)
    throw new DirectoryError("Volvé a ingresar a tu cuenta.", 401);
  const first = current.passwordHash.startsWith(automaticPrefix);
  const changeEmail = profile.email !== current.email;
  if (!first && (input.password || changeEmail)) {
    if (
      typeof input.currentPassword !== "string" ||
      input.currentPassword.length > 128 ||
      !(await bcrypt.compare(input.currentPassword, current.passwordHash))
    )
      throw new DirectoryError("Comprobá la contraseña actual.", 403);
  }
  if ((input.password || first) && !password.safeParse(input.password).success)
    throw new DirectoryError(passwordHint);
  const hash = input.password ? await bcrypt.hash(input.password as string, 12) : current.passwordHash;
  await init(sql);
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    if (
      changeEmail &&
      (
        await tx`SELECT id FROM customer_users WHERE lower(email)=${profile.email} UNION ALL SELECT id FROM users WHERE lower(email)=${profile.email}`
      ).length
    )
      throw new DirectoryError("Este correo ya está en uso.", 409);
    const [changed] =
      await tx`UPDATE customer_users SET name=${profile.name},email=${profile.email},phone=${profile.phone || null},country=${profile.country || null},password_hash=${hash},updated_at=CURRENT_TIMESTAMP
      WHERE id=${current.id} AND active=1 AND password_hash=${current.passwordHash} AND email=${current.email} RETURNING id`;
    if (!changed) throw new DirectoryError("La cuenta cambió. Volvé a ingresar.", 409);
    // Keep the original event and opt-ins at their submitted addresses. Never transfer a consent.
    const person = await captureContact(tx, profile, "Cuenta GDC", "Perfil del Gimnasio");
    if (!changeEmail) {
      await tx`UPDATE crm_directory SET
      name=CASE WHEN name=${current.name} AND NOT ('name'=ANY(string_to_array(manual,','))) THEN ${profile.name} ELSE name END,
      phone=CASE WHEN phone=${current.phone || ""} AND NOT ('phone'=ANY(string_to_array(manual,','))) THEN ${profile.phone} ELSE phone END,
      country=CASE WHEN country=${current.country || ""} AND NOT ('country'=ANY(string_to_array(manual,','))) THEN ${profile.country} ELSE country END
      WHERE id=${person}`;
    }
    return issueCustomerSession({
      id: current.id,
      name: profile.name,
      email: profile.email,
      passwordHash: hash,
    });
  });
}
