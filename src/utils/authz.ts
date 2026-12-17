// Server-only authorization helpers. Do NOT import from Client Components.
//
// Every Server Action and Route Handler is a public HTTP endpoint: anyone can call it
// directly, even if the UI hides the button. Mutations must check the caller here.

import crypto from 'crypto';
import { getCurrentStudentSession, type StudentSessionPayload } from './studentAuth';
import type { StudentRole } from './studentTypes';

export const RANKED_ROLES: StudentRole[] = ['Leader', 'Finance', 'Admin', 'SuperAdmin'];

export function isRankedRole(role?: string | null): boolean {
  return !!role && (RANKED_ROLES as string[]).includes(role);
}

/** Returns the signed-in student session, or null. */
export async function getSession(): Promise<StudentSessionPayload | null> {
  return getCurrentStudentSession();
}

/** Returns the session only if the student is signed in AND has one of the given roles. */
export async function getSessionWithRole(
  roles: StudentRole[] = RANKED_ROLES
): Promise<StudentSessionPayload | null> {
  const session = await getCurrentStudentSession();
  if (!session || !roles.includes(session.role)) return null;
  return session;
}

export const UNAUTHORIZED_MESSAGE = 'กรุณาเข้าสู่ระบบก่อนดำเนินการ';
export const FORBIDDEN_MESSAGE =
  'คุณไม่มีสิทธิ์ทำรายการนี้ (สำหรับผู้มียศ Leader, Finance, Admin, SuperAdmin เท่านั้น)';

// ==========================================
// Simple in-memory rate limiter (per server instance).
// Not a hard guarantee on serverless, but stops naive brute-force loops.
// ==========================================
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/**
 * Returns true if the action identified by `key` is still allowed.
 * Call `recordFailure` only on failed attempts (e.g. wrong password).
 */
export function isRateLimited(key: string, maxAttempts: number): boolean {
  const bucket = buckets.get(key);
  if (!bucket) return false;
  if (Date.now() > bucket.resetAt) {
    buckets.delete(key);
    return false;
  }
  return bucket.count >= maxAttempts;
}

export function recordFailure(key: string, windowMs: number): void {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    bucket.count += 1;
  }
  // Keep memory bounded
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (now > b.resetAt) buckets.delete(k);
    }
  }
}

export function clearFailures(key: string): void {
  buckets.delete(key);
}

/**
 * Checks a shared secret for cron / machine-to-machine endpoints.
 * Accepts `Authorization: Bearer <CRON_SECRET>` or `?key=<CRON_SECRET>`.
 * If CRON_SECRET is not configured, the request is allowed (with a warning) so
 * existing cron jobs keep working until the secret is set.
 */
export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // Fail closed in production: without a secret anyone could trigger LINE pushes / data cleanup.
    if (process.env.NODE_ENV === 'production') {
      console.error('[security] CRON_SECRET is not set: rejecting cron request.');
      return false;
    }
    return true;
  }
  const header = request.headers.get('authorization') || '';
  if (safeEqual(header, `Bearer ${secret}`)) return true;
  try {
    const key = new URL(request.url).searchParams.get('key');
    if (key && safeEqual(key, secret)) return true;
  } catch {}
  return false;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
