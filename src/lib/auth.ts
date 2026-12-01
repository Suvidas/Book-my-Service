import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { loginTokens, salonUsers, type SalonUser } from "@/db/schema";

const COOKIE = "bms_session";
const SESSION_DAYS = 30;
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET || "dev-only-secret-change-me");

export type SessionUser = Pick<SalonUser, "id" | "name" | "email" | "role" | "storeId">;

export async function createSession(user: SalonUser) {
  const token = await new SignJWT({ uid: user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  await db.update(salonUsers).set({ lastLoginAt: new Date() }).where(eq(salonUsers.id, user.id));
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** The logged-in portal user, re-read from the database on every request. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const uid = Number(payload.uid);
    const [u] = await db
      .select({
        id: salonUsers.id,
        name: salonUsers.name,
        email: salonUsers.email,
        role: salonUsers.role,
        storeId: salonUsers.storeId,
      })
      .from(salonUsers)
      .where(eq(salonUsers.id, uid));
    return u ?? null;
  } catch {
    return null;
  }
}

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export function checkPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Create a one-time login link token (30 minutes). Only its hash is stored. */
export async function createLoginToken(userId: number) {
  const raw = randomBytes(32).toString("base64url");
  await db.insert(loginTokens).values({
    userId,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + 30 * 60_000),
  });
  return raw;
}

export async function consumeLoginToken(raw: string) {
  const [row] = await db
    .update(loginTokens)
    .set({ usedAt: new Date() })
    .where(
      and(eq(loginTokens.tokenHash, sha256(raw)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, new Date())),
    )
    .returning();
  if (!row) return null;
  const [user] = await db.select().from(salonUsers).where(eq(salonUsers.id, row.userId));
  return user ?? null;
}

/**
 * Which salon a portal request acts on. Managers and staff always get their own salon;
 * the owner may pick any salon with ?store=ID.
 */
export function resolveStoreId(user: SessionUser, requested?: string | number | null): number | null {
  if (user.role !== "owner") return user.storeId;
  const id = Number(requested);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export const canManage = (u: SessionUser) => u.role === "owner" || u.role === "manager";
