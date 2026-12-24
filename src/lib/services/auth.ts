import crypto from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  carts,
  profiles,
  restaurants,
  sessions,
  tokens,
  users,
  type Diet,
  type Profile,
} from "@/db/schema";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { AppError } from "@/lib/errors";

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  userId: string;
  email: string;
  isEval: boolean;
  profile: Profile;
}

export async function getCityCenter(
  db: AppDb,
  cityInput: string
): Promise<{ city: string; lat: number; lng: number }> {
  const rows = await db
    .select({
      city: restaurants.city,
      lat: restaurants.lat,
      lng: restaurants.lng,
    })
    .from(restaurants)
    .where(sql`lower(${restaurants.city}) = lower(${cityInput.trim()})`);

  if (rows.length === 0) {
    throw new AppError(
      "INVALID_CITY",
      `City "${cityInput}" is not supported. Supported cities: Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai.`,
      400
    );
  }

  const lat = rows.reduce((sum, r) => sum + r.lat, 0) / rows.length;
  const lng = rows.reduce((sum, r) => sum + r.lng, 0) / rows.length;
  return {
    city: rows[0]!.city,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export async function createSession(db: AppDb, userId: string): Promise<string> {
  const rawToken = randomToken("sess_", 32);
  const id = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    id,
    userId,
    expiresAt,
  });

  return rawToken;
}

export async function revokeSession(db: AppDb, rawToken: string): Promise<void> {
  const id = sha256Hex(rawToken);
  await db.delete(sessions).where(eq(sessions.id, id));
}

export async function getAuthUserFromSessionToken(
  db: AppDb,
  rawToken: string | undefined | null
): Promise<AuthUser | null> {
  if (!rawToken) return null;
  const id = sha256Hex(rawToken);

  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      isEval: users.isEval,
      profile: profiles,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(profiles, eq(users.id, profiles.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);

  return rows[0] ?? null;
}

export async function createMcpToken(
  db: AppDb,
  userId: string,
  label = "MCP Token"
): Promise<{ id: string; label: string; token: string; createdAt: Date }> {
  const rawToken = randomToken("twg_", 32);
  const tokenHash = sha256Hex(rawToken);

  const [row] = await db
    .insert(tokens)
    .values({ userId, tokenHash, label })
    .returning({
      id: tokens.id,
      label: tokens.label,
      createdAt: tokens.createdAt,
    });

  return {
    id: row!.id,
    label: row!.label,
    token: rawToken,
    createdAt: row!.createdAt,
  };
}

export async function listMcpTokens(db: AppDb, userId: string) {
  return db
    .select({
      id: tokens.id,
      label: tokens.label,
      lastUsedAt: tokens.lastUsedAt,
      revokedAt: tokens.revokedAt,
      createdAt: tokens.createdAt,
    })
    .from(tokens)
    .where(eq(tokens.userId, userId));
}

export async function revokeMcpToken(
  db: AppDb,
  userId: string,
  tokenId: string
): Promise<boolean> {
  const updated = await db
    .update(tokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(tokens.id, tokenId), eq(tokens.userId, userId), isNull(tokens.revokedAt)))
    .returning({ id: tokens.id });
  return updated.length > 0;
}

export async function getAuthUserFromBearerToken(
  db: AppDb,
  rawToken: string | undefined | null
): Promise<AuthUser | null> {
  if (!rawToken || rawToken.trim() === "") return null;
  const tokenHash = sha256Hex(rawToken.trim());

  const rows = await db
    .select({
      tokenId: tokens.id,
      userId: users.id,
      email: users.email,
      isEval: users.isEval,
      profile: profiles,
    })
    .from(tokens)
    .innerJoin(users, eq(tokens.userId, users.id))
    .innerJoin(profiles, eq(users.id, profiles.userId))
    .where(and(eq(tokens.tokenHash, tokenHash), isNull(tokens.revokedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  // Best-effort update last_used_at
  await db
    .update(tokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(tokens.id, row.tokenId));

  return {
    userId: row.userId,
    email: row.email,
    isEval: row.isEval,
    profile: row.profile,
  };
}

export async function signupUser(
  db: AppDb,
  input: {
    email: string;
    password: string;
    name?: string;
    city: string;
    address_text?: string;
    lat?: number;
    lng?: number;
    diet: Diet;
    allergens: string[];
    default_budget?: number | null;
  }
): Promise<{ user: AuthUser; sessionToken: string }> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email.toLowerCase()))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(
      "EMAIL_EXISTS",
      "An account with this email already exists.",
      409
    );
  }

  const center = await getCityCenter(db, input.city);
  const passwordHash = await bcrypt.hash(input.password, 10);

  const result = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        email: input.email.toLowerCase(),
        passwordHash,
        isEval: false,
      })
      .returning();

    const [p] = await tx
      .insert(profiles)
      .values({
        userId: u!.id,
        name: input.name ?? input.email.split("@")[0] ?? "Twiggy User",
        addressText: input.address_text ?? `${center.city} City Center`,
        city: center.city,
        lat: input.lat ?? center.lat,
        lng: input.lng ?? center.lng,
        diet: input.diet,
        allergens: input.allergens.map((a) => a.trim()).filter(Boolean),
        defaultBudget: input.default_budget ?? null,
      })
      .returning();

    await tx.insert(carts).values({ userId: u!.id, constraints: {} });

    return { user: u!, profile: p! };
  });

  const sessionToken = await createSession(db, result.user.id);
  return {
    user: {
      userId: result.user.id,
      email: result.user.email,
      isEval: result.user.isEval,
      profile: result.profile,
    },
    sessionToken,
  };
}

export async function loginUser(
  db: AppDb,
  email: string,
  password: string
): Promise<{ user: AuthUser; sessionToken: string }> {
  const rows = await db
    .select({
      user: users,
      profile: profiles,
    })
    .from(users)
    .innerJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  const ok = await bcrypt.compare(password, row.user.passwordHash);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  const sessionToken = await createSession(db, row.user.id);
  return {
    user: {
      userId: row.user.id,
      email: row.user.email,
      isEval: row.user.isEval,
      profile: row.profile,
    },
    sessionToken,
  };
}

export async function updateUserProfile(
  db: AppDb,
  userId: string,
  patch: {
    name?: string;
    address_text?: string;
    city?: string;
    lat?: number;
    lng?: number;
    diet?: Diet;
    allergens?: string[];
    default_budget?: number | null;
  }
): Promise<Profile> {
  const [current] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Profile not found.", 404);
  }

  let city = current.city;
  let lat = patch.lat ?? current.lat;
  let lng = patch.lng ?? current.lng;

  if (patch.city && patch.city.toLowerCase() !== current.city.toLowerCase()) {
    const center = await getCityCenter(db, patch.city);
    city = center.city;
    if (patch.lat === undefined) lat = center.lat;
    if (patch.lng === undefined) lng = center.lng;
  }

  const [updated] = await db
    .update(profiles)
    .set({
      name: patch.name ?? current.name,
      addressText: patch.address_text ?? current.addressText,
      city,
      lat,
      lng,
      diet: patch.diet ?? current.diet,
      allergens: patch.allergens ?? current.allergens,
      defaultBudget:
        patch.default_budget !== undefined ? patch.default_budget : current.defaultBudget,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId))
    .returning();

  return updated!;
}

/**
 * Required contract for POST /api/eval/token:
 * Creates a fresh user with the given diet/allergens/city/budget and returns a bearer token.
 * Address coordinates are set to the city's center (average of that city's restaurants).
 */
export async function createEvalUserWithToken(
  db: AppDb,
  input: {
    diet: Diet;
    allergens: string[];
    city: string;
    budget?: number;
  }
): Promise<{ userId: string; token: string; city: string; lat: number; lng: number }> {
  const center = await getCityCenter(db, input.city);
  const uniqueEmail = `eval-${crypto.randomUUID()}@eval.twiggy.local`;
  // Eval users cannot log in via password; hash a random secret
  const passwordHash = await bcrypt.hash(randomToken("pw_", 24), 4);
  const rawToken = randomToken("twg_", 32);
  const tokenHash = sha256Hex(rawToken);

  const userId = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ email: uniqueEmail, passwordHash, isEval: true })
      .returning({ id: users.id });

    await tx.insert(profiles).values({
      userId: u!.id,
      name: `Eval User (${center.city})`,
      addressText: `${center.city} City Center`,
      city: center.city,
      lat: center.lat,
      lng: center.lng,
      diet: input.diet,
      allergens: input.allergens.map((a) => a.trim()).filter(Boolean),
      defaultBudget: input.budget ?? null,
    });

    await tx.insert(carts).values({ userId: u!.id, constraints: {} });
    await tx.insert(tokens).values({
      userId: u!.id,
      tokenHash,
      label: "Eval Token",
    });

    return u!.id;
  });

  return {
    userId,
    token: rawToken,
    city: center.city,
    lat: center.lat,
    lng: center.lng,
  };
}
